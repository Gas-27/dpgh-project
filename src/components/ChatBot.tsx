'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Send, X, MessageCircle, Copy, RotateCcw, Check,
  Search, AlertTriangle, Clock, CheckCircle, XCircle,
  RefreshCcw, Flag, ChevronDown, ChevronUp, Loader2, Upload, Smartphone,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { callLocalEngine } from '@/lib/chatEngine';
import { publicSupabase } from '@/integrations/supabase/public-client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { announceOrderReported, ORDER_REPORTED_EVENT } from '@/hooks/useReportedOrders';
import { canReportChatOrder, chatOrderStatus, isDeliveredChatOrder } from '@/lib/chatOrderStatus';

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const EDGE_FUNCTION_URL =
  'https://api.dataplug.store/functions/v1/dataplug-chat';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface OrderRow {
  order_id: string;
  date: string;
  status: string;
  network: string;
  package: string;
  amount: string;
  recipient: string;
  refunded: boolean;
  can_report: boolean;
}

interface TrackingResult {
  found: boolean;
  count?: number;
  orders?: OrderRow[];
  message?: string;
  error?: string;
}

type MessageType = 'text' | 'tracking' | 'report_form' | 'report_submitted';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  type: MessageType;
  content: string;                    // always set — plain text or markdown
  trackingData?: TrackingResult;      // set when type === 'tracking'
  reportOrder?: OrderRow;             // set when type === 'report_form'
  reportRef?: string;                 // set when type === 'report_submitted'
  timestamp: number;
  error?: boolean;
}

interface ChatBotProps {
  page: string;
}

// ---------------------------------------------------------------------------
// Suggested questions
// ---------------------------------------------------------------------------

const SUGGESTED_QUESTIONS = [
  'What data bundles do you have?',
  'How do I buy data?',
  'Track my order',
  'Check my complaint status',
  'What does each order status mean?',
  'How do I report an order not received?',
  'How do I become an agent?',
  'What is the AFA bundle?',
  'How do I register for AFA?',
  'How long does delivery take?',
  'How do I get a refund?',
  'I made a wrong order, what can I do?',
  'How do I reset my password?',
  'How do I sign up?',
  'What payment methods do you accept?',
  'How do I top up my wallet?',
  'What is the premium subscription?',
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildStorageKey(page: string) {
  return `chatbot_ai_${page}`;
}

function formatTime(ts: number) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function statusColor(status: string) {
  const s = status.toLowerCase();
  if (s === 'delivered') return 'text-green-400 bg-green-400/10 border-green-500/30';
  if (s === 'pending')   return 'text-yellow-400 bg-yellow-400/10 border-yellow-500/30';
  if (s === 'processing') return 'text-blue-400 bg-blue-400/10 border-blue-500/30';
  if (s === 'failed')    return 'text-red-400 bg-red-400/10 border-red-500/30';
  if (s === 'refunded')  return 'text-purple-400 bg-purple-400/10 border-purple-500/30';
  return 'text-slate-400 bg-slate-400/10 border-slate-500/30';
}

function statusIcon(status: string) {
  const s = status.toLowerCase();
  if (s === 'delivered')  return <CheckCircle className="h-3.5 w-3.5" />;
  if (s === 'pending')    return <Clock className="h-3.5 w-3.5" />;
  if (s === 'processing') return <RefreshCcw className="h-3.5 w-3.5" />;
  if (s === 'failed')     return <XCircle className="h-3.5 w-3.5" />;
  if (s === 'refunded')   return <RefreshCcw className="h-3.5 w-3.5" />;
  return <Clock className="h-3.5 w-3.5" />;
}

// ---------------------------------------------------------------------------
// Fetch complaints by phone number for in-chat status lookup
// ---------------------------------------------------------------------------
async function fetchComplaintsByPhone(phone: string) {
  const { data, error } = await publicSupabase
    .from('complaints')
    .select('id, complaint_title, complaint_details, status, created_at')
    .eq('customer_number', phone)
    .order('created_at', { ascending: false })
    .limit(5);
  if (error) throw error;
  return (data || []) as Array<{
    id: string;
    complaint_title: string;
    complaint_details: string;
    status: string;
    created_at: string;
  }>;
}

// ---------------------------------------------------------------------------
// Detect if the user message is about tracking
// ---------------------------------------------------------------------------

function isTrackingIntent(text: string): boolean {
  const t = text.toLowerCase();
  return (
    /track(ing)?\s*(my\s*)?order/.test(t) ||
    /where\s*is\s*my\s*order/.test(t) ||
    /order\s*status/.test(t) ||
    /check\s*(my\s*)?order/.test(t) ||
    /my\s*order/.test(t) ||
    /find\s*(my\s*)?order/.test(t)
  );
}

function looksLikePhone(text: string): boolean {
  return /^(\+233|0)[2-9][0-9]{8}$/.test(text.replace(/\s+/g, ''));
}

// ---------------------------------------------------------------------------
// Call edge function (returns raw JSON for structured responses)
// ---------------------------------------------------------------------------

async function callEdgeFunction(
  message: string,
  conversation: { role: string; content: string }[],
): Promise<{ reply?: string; tracking?: TrackingResult; error?: string }> {
  const res = await fetch(EDGE_FUNCTION_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ message, conversation }),
  });

  if (res.status === 429) throw new Error('rate_limited');
  if (!res.ok) throw new Error(`edge_${res.status}`);

  const data = await res.json();
  return data;
}

// ---------------------------------------------------------------------------
// Fetch orders directly via publicSupabase client (correct column names)
// ---------------------------------------------------------------------------

async function fetchOrdersByPhone(phone: string): Promise<TrackingResult> {
  const normalised = phone.replace(/^\+233/, '0').replace(/\s+/g, '').trim();

  try {
    const { data: rpcData, error } = await publicSupabase.rpc('search_orders_public', { p_term: normalised });
    const data = ((rpcData as Record<string, unknown>[] | null) ?? []).slice(0, 8);

    if (error) {
      console.error('[ChatBot] fetchOrdersByPhone error:', error.message);
      return {
        found: false,
        error: 'Could not retrieve orders right now. Please check your connection or try again shortly.',
      };
    }

    if (!data || data.length === 0) {
      return {
        found: false,
        message: `No orders found for **${normalised}**. Make sure you are using the same number that was entered when placing the order.`,
      };
    }

    const orders: OrderRow[] = (data as Record<string, unknown>[]).map(r => {
      const status = chatOrderStatus(r);
      const sizeGb = r.size_gb ? `${r.size_gb}GB Bundle` : 'Data Bundle';
      const rawAmount = typeof r.amount === 'number' ? r.amount : Number(r.amount ?? 0);
      const dateStr = r.created_at
        ? new Date(String(r.created_at)).toLocaleString('en-GH', {
            timeZone: 'Africa/Accra',
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })
        : 'Unknown date';

      return {
        order_id: String(r.id ?? ''),
        date: dateStr,
        status,
        network: String(r.network ?? 'Unknown'),
        package: sizeGb,
        amount: `GHS ${rawAmount.toFixed(2)}`,
        recipient: String(r.customer_number ?? normalised),
        refunded: status === 'refunded' || Boolean(r.refunded_amount && Number(r.refunded_amount) > 0),
        can_report: isDeliveredChatOrder(r),
      };
    });

    return { found: true, count: orders.length, orders };
  } catch (err) {
    console.error('[ChatBot] fetchOrdersByPhone exception:', err);
    return {
      found: false,
      error: 'Could not retrieve orders right now. Please try again shortly.',
    };
  }
}

async function fetchCurrentOrder(orderId: string): Promise<Record<string, unknown> | null> {
  const { data, error } = await publicSupabase.rpc('search_orders_public', { p_term: orderId });
  if (error) throw error;
  return (data as Record<string, unknown>[] | null)?.[0] ?? null;
}

async function fetchReportedOrderIds(orderIds: string[]): Promise<Set<string>> {
  if (!orderIds.length) return new Set();
  const rpc = publicSupabase.rpc as unknown as (name: string, args: { p_order_ids: string[] }) => PromiseLike<{
    data: Array<{ order_id: string }> | null;
    error: { message: string } | null;
  }>;
  const { data, error } = await rpc.call(publicSupabase, 'get_reported_order_ids', { p_order_ids: orderIds });
  if (error) throw error;
  return new Set((data ?? []).map(row => String(row.order_id)));
}

// ---------------------------------------------------------------------------
// Submit complaint directly via publicSupabase (correct complaints table columns)
// ---------------------------------------------------------------------------

async function submitReport(args: {
  phone_number: string;
  order_id?: string;
  network?: string;
  checked_master_beneficiary: boolean;
  owes_airtime: boolean;
  owes_momo: boolean;
  owes_bundles: boolean;
  notes?: string;
  order_status?: string;
  screenshot_url?: string;
  sms_screenshot_url?: string;
}): Promise<{ success: boolean; complaint_id?: string; message: string; blocked?: boolean; reason?: string }> {
  try {
    const orderStatus = (args.order_status ?? '').trim().toLowerCase();
    if (!args.order_id || orderStatus !== 'delivered') {
      return { success: false, message: 'Only delivered orders can be reported. Please track your order again to check its current status.' };
    }
    const defaultDetails = 'Customer reports data bundle was not received after delivery was confirmed. Submitted via support chat.';
    const basePayload: Record<string, unknown> = {
      complaint_type: 'not_received',
      complaint_title: 'Delivered but Data Not Received',
      complaint_details: args.notes ?? defaultDetails,
      customer_number: args.phone_number,
      status: 'in-progress',
    };
    if (args.order_id) basePayload.order_id = args.order_id;

    if (args.screenshot_url)     basePayload.screenshot_url     = args.screenshot_url;
    if (args.sms_screenshot_url) basePayload.sms_screenshot_url = args.sms_screenshot_url;

    // Try tier 1: full payload with owing fields
    const tier1 = { ...basePayload, owing_airtime: args.owes_airtime, owing_bundle: args.owes_bundles, owing_momo: args.owes_momo };
    // No .select(): guests cannot read complaints back.
    let result = await publicSupabase.from('complaints').insert(tier1);

    if (result.error && ['PGRST204', '42703'].includes(result.error.code || '')) {
      // Tier 2: base only (schema may not have owing columns)
      result = await publicSupabase.from('complaints').insert(basePayload);
    }

    if (result.error) {
      console.error('[ChatBot] submitReport error:', result.error.message);
      const dbMessage = String(result.error.message || '');
      return {
        success: false,
        message: dbMessage.includes('ORDER_ALREADY_REPORTED')
          ? 'A complaint for this order has already been submitted. We are working on it.'
          : dbMessage.includes('ORDER_NOT_DELIVERED')
            ? 'Only delivered orders can be reported. Please track your order again to check its current status.'
            : 'Could not submit the report right now. Please go to the Track Order tab, find the delivered order, and tap the Report button there.',
      };
    }

    const id = `REF-${Date.now()}`;
    return {
      success: true,
      complaint_id: id,
      message: `Report submitted. Reference: **${id}**. The team will review it and follow up with you.`,
    };
  } catch (err) {
    console.error('[ChatBot] submitReport exception:', err);
    return {
      success: false,
      message: 'Could not submit the report right now. Please go to the Track Order tab, find the Delivered order, and tap the Report button there.',
    };
  }
}

// ---------------------------------------------------------------------------
// Order Tracking Card component
// ---------------------------------------------------------------------------

function statusExplanation(status: string, network: string): string | null {
  const s = status.toLowerCase();
  const net = (network || '').toLowerCase();
  const isNonMtn = ['telecel', 'telecel_special', 'airteltigo', 'at-bigtime', 'at bigtime', 'atbigtime'].includes(net);
  if (s === 'delivered' || s === 'completed') {
    return 'Your data bundle has been delivered successfully. Check your network messages.';
  }
  if (s === 'waiting' || s === 'in-queue') {
    return isNonMtn
      ? 'Your order is in the queue. It has been received and will be sent to the network shortly. No action is needed, please check back in a few minutes.'
      : 'Your number is being added to our beneficiary list. MTN requires this one-time approval before delivery. Once MTN approves, your order will start processing immediately.';
  }
  if (s === 'processing') {
    return 'Your order has been sent to the network for delivery. The status will update automatically once it is delivered.';
  }
  if (s === 'pending') {
    return 'Your order is placed and waiting for the portal to pick it up for processing. This usually takes a short while.';
  }
  if (s === 'failed') {
    return 'This order could not be fulfilled. Please contact support for assistance.';
  }
  if (s === 'refunded') {
    return 'This order has been refunded. Check your wallet or payment account for the refund.';
  }
  return null;
}

function OrderCard({
  order,
  onReport,
  reported,
}: {
  order: OrderRow;
  onReport: (order: OrderRow) => void;
  reported: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const delivered = order.status === 'delivered';

  return (
    <div className="bg-slate-900 border border-slate-700 rounded-lg overflow-hidden text-xs">
      {/* Top row */}
      <div className="flex items-center justify-between px-3 py-2 bg-slate-800/60">
        <div className="flex items-center gap-1.5">
          <span className={`flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${statusColor(order.status)}`}>
            {statusIcon(order.status)}
            {order.status.charAt(0).toUpperCase() + order.status.slice(1)}
          </span>
          <span className="text-slate-400 font-mono">{order.network}</span>
        </div>
        <button
          onClick={() => setExpanded(v => !v)}
          className="text-slate-500 hover:text-slate-300 transition-colors"
          aria-label="Toggle order details"
        >
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {statusExplanation(order.status, order.network) && (
        <p className="px-3 py-2 text-[11px] leading-relaxed text-slate-300 border-t border-slate-700/60">
          {statusExplanation(order.status, order.network)}
        </p>
      )}

      {/* Summary row */}
      <div className="px-3 py-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-slate-200 font-medium truncate">{order.package}</p>
          <p className="text-slate-500">{order.recipient} &middot; {order.amount}</p>
        </div>
        {canReportChatOrder(order) && reported && (
          <span className="text-slate-300 font-semibold">Already reported</span>
        )}
        {canReportChatOrder(order) && !reported && (
          <button
            onClick={() => onReport(order)}
            className="flex items-center gap-1 bg-orange-600 hover:bg-orange-500 text-white px-2.5 py-1.5 rounded-md font-semibold text-[10px] whitespace-nowrap transition-colors flex-shrink-0"
            title="Report this order as not received"
          >
            <Flag className="h-3 w-3" />
            Report
          </button>
        )}
      </div>

      {/* Expanded details */}
      {expanded && (
        <div className="px-3 pb-3 pt-1 border-t border-slate-700/60 space-y-1 text-slate-400">
          <div className="flex justify-between"><span>Order ID</span><span className="text-slate-300 font-mono text-[10px]">{order.order_id.slice(0, 16)}...</span></div>
          <div className="flex justify-between"><span>Date</span><span className="text-slate-300">{order.date}</span></div>
          <div className="flex justify-between"><span>Network</span><span className="text-slate-300">{order.network}</span></div>
          <div className="flex justify-between"><span>Package</span><span className="text-slate-300">{order.package}</span></div>
          <div className="flex justify-between"><span>Amount</span><span className="text-slate-300">{order.amount}</span></div>
          <div className="flex justify-between"><span>Recipient</span><span className="text-slate-300">{order.recipient}</span></div>
          {order.refunded && <p className="text-purple-400 text-[10px] pt-1">Refund processed to wallet</p>}
          {delivered && canReportChatOrder(order) && !reported && (
            <p className="text-orange-400/80 text-[10px] pt-1">
              Data not showing? Tap Report above after checking *124# &rarr; Master Beneficiary Data Bundle.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tracking message bubble
// ---------------------------------------------------------------------------

export function TrackingBubble({
  data,
  onReport,
}: {
  data: TrackingResult;
  onReport: (order: OrderRow) => void;
}) {
  const queryClient = useQueryClient();
  const orderIds = (data.orders ?? []).map(order => order.order_id).filter(Boolean);
  const queryKey = ['chat-order-report-status', orderIds.join(',')];
  const { data: current, isError } = useQuery({
    queryKey,
    enabled: orderIds.length > 0,
    queryFn: async () => {
      const [orders, reported] = await Promise.all([
        Promise.all(orderIds.map(fetchCurrentOrder)),
        fetchReportedOrderIds(orderIds),
      ]);
      return { orders, reported: Array.from(reported) };
    },
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    const refresh = () => void queryClient.invalidateQueries({ queryKey: ['chat-order-report-status'] });
    window.addEventListener(ORDER_REPORTED_EVENT, refresh);
    return () => window.removeEventListener(ORDER_REPORTED_EVENT, refresh);
  }, [queryClient]);

  if (data.error) {
    return (
      <div className="bg-red-900/30 border border-red-700/50 rounded-lg px-3 py-2 text-xs text-red-300">
        <AlertTriangle className="h-3.5 w-3.5 inline mr-1" />
        {data.error}
      </div>
    );
  }

  if (!data.found || !data.orders?.length) {
    return (
      <div className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-400">
        {data.message || 'No orders found for that number.'}
      </div>
    );
  }

  const orders = data.orders.map(order => {
    const latest = isError ? undefined : current?.orders.find(row => String(row?.id) === order.order_id);
    return {
      ...order,
      status: latest ? chatOrderStatus(latest) : order.status,
      refunded: latest ? chatOrderStatus(latest) === 'refunded' : order.refunded,
      can_report: latest ? isDeliveredChatOrder(latest) : false,
    };
  });
  const deliveredCount = orders.filter(order => canReportChatOrder(order) && !current?.reported.includes(order.order_id)).length;

  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-400 px-1">
        Found <span className="text-white font-semibold">{data.count}</span> order{data.count !== 1 ? 's' : ''}.
        {deliveredCount > 0 && (
          <span className="text-orange-400 ml-1">
            {deliveredCount} delivered — tap <strong>Report</strong> if data not received.
          </span>
        )}
      </p>
      {isError && <p className="text-xs text-slate-300">Unable to check report eligibility. Please track your order again.</p>}
      {orders.map(order => (
        <OrderCard key={order.order_id} order={order} reported={current?.reported.includes(order.order_id) ?? false} onReport={onReport} />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Report Form (inline in chat)
// ---------------------------------------------------------------------------

interface ReportFormProps {
  order: OrderRow;
  onSubmit: (result: { success: boolean; complaint_id?: string; message: string }) => void;
  onCancel: () => void;
}

function ReportForm({ order, onSubmit, onCancel }: ReportFormProps) {
  const [step, setStep] = useState<'phone' | 'precheck' | 'submitting' | 'done'>('phone');
  const [phoneNumber, setPhoneNumber] = useState(order.recipient || '');
  const [checkedMaster, setCheckedMaster] = useState<boolean | null>(null);
  const [owesAirtime, setOwesAirtime] = useState<boolean | null>(null);
  const [owesMomo, setOwesMomo]       = useState<boolean | null>(null);
  const [owesBundles, setOwesBundles] = useState<boolean | null>(null);
  const [notes, setNotes]             = useState('');
  const [blockReason, setBlockReason] = useState('');
  // Screenshot uploads
  const [screenshot1, setScreenshot1]       = useState<File | null>(null);
  const [screenshot2, setScreenshot2]       = useState<File | null>(null);
  const [screenshot1Preview, setS1Preview] = useState<string | null>(null);
  const [screenshot2Preview, setS2Preview] = useState<string | null>(null);
  const [uploadError, setUploadError]       = useState('');
  const file1Ref = useRef<HTMLInputElement>(null);
  const file2Ref = useRef<HTMLInputElement>(null);

  const network = order.network?.toLowerCase() ?? '';
  const isMtn   = network.includes('mtn');

  const allPreChecksPassed =
    checkedMaster === true &&
    owesAirtime === false &&
    owesMomo === false &&
    owesBundles === false;

  // Screenshot 1 required always; screenshot 2 required for MTN only
  const canSubmit =
    allPreChecksPassed &&
    screenshot1 !== null &&
    (!isMtn || screenshot2 !== null);

  function handleFileChange(
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (f: File | null) => void,
    previewSetter: (s: string | null) => void,
  ) {
    setUploadError('');
    const file = e.target.files?.[0] ?? null;
    if (!file) { setter(null); previewSetter(null); return; }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setUploadError('Only JPG or PNG files are accepted.');
      setter(null); previewSetter(null); return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError('File is too large — max 5MB.');
      setter(null); previewSetter(null); return;
    }
    setter(file);
    const reader = new FileReader();
    reader.onload = (ev) => previewSetter(ev.target?.result as string);
    reader.readAsDataURL(file);
  }

  async function uploadScreenshot(file: File, path: string): Promise<string | null> {
    try {
      const { error } = await publicSupabase.storage
        .from('complaint-screenshots')
        .upload(path, file, { contentType: file.type, upsert: false });
      if (error) { console.error('[ChatBot] screenshot upload:', error.message); return null; }
      const { data } = publicSupabase.storage.from('complaint-screenshots').getPublicUrl(path);
      return data.publicUrl ?? null;
    } catch { return null; }
  }

  async function handleSubmit() {
    if (!canSubmit) return;

    setStep('submitting');

    // Upload screenshots
    const ts = Date.now();
    const s1Url = screenshot1
      ? await uploadScreenshot(screenshot1, `chatbot/${order.order_id || ts}_balance.${screenshot1.name.split('.').pop()}`)
      : null;
    const s2Url = screenshot2
      ? await uploadScreenshot(screenshot2, `chatbot/${order.order_id || ts}_sms.${screenshot2.name.split('.').pop()}`)
      : null;

    const result = await submitReport({
      phone_number: phoneNumber,
      order_id: order.order_id,
      network: order.network,
      checked_master_beneficiary: true,
      owes_airtime: false,
      owes_momo: false,
      owes_bundles: false,
      notes: notes.trim() || undefined,
      order_status: order.status,
      screenshot_url: s1Url ?? undefined,
      sms_screenshot_url: s2Url ?? undefined,
    });
    setStep('done');
    onSubmit(result);
  }

  const YesNo = ({
    value,
    onChange,
  }: {
    value: boolean | null;
    onChange: (v: boolean) => void;
  }) => (
    <div className="flex gap-2">
      <button
        onClick={() => onChange(true)}
        className={`flex-1 py-1.5 rounded text-xs font-semibold border transition-colors ${
          value === true
            ? 'bg-cyan-600 border-cyan-500 text-white'
            : 'bg-slate-700 border-slate-600 text-slate-300 hover:bg-slate-600'
        }`}
      >
        Yes
      </button>
      <button
        onClick={() => onChange(false)}
        className={`flex-1 py-1.5 rounded text-xs font-semibold border transition-colors ${
          value === false
            ? 'bg-slate-500 border-slate-400 text-white'
            : 'bg-slate-700 border-slate-600 text-slate-300 hover:bg-slate-600'
        }`}
      >
        No
      </button>
    </div>
  );

  if (step === 'submitting') {
    return (
      <div className="bg-slate-800 border border-slate-700 rounded-lg px-4 py-6 text-center">
        <Loader2 className="h-6 w-6 text-cyan-400 animate-spin mx-auto mb-2" />
        <p className="text-xs text-slate-400">Submitting your report...</p>
      </div>
    );
  }

  // Phone entry step
  if (step === 'phone') {
    const isPhoneValid = looksLikePhone(phoneNumber);
    return (
      <div className="bg-slate-800 border border-orange-700/40 rounded-lg p-3 space-y-2">
        <p className="text-xs font-semibold text-orange-300 flex items-center gap-1">
          <Smartphone className="h-3.5 w-3.5" />
          Enter Your Phone Number
        </p>
        <p className="text-xs text-slate-400">So we can track your order and follow up with you.</p>
        <input
          type="tel"
          value={phoneNumber}
          onChange={(e) => setPhoneNumber(e.target.value)}
          placeholder="0XXXXXXXXX or +233XXXXXXXXX"
          className="w-full bg-slate-700 border border-slate-600 rounded px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400"
        />
        <div className="flex gap-2 pt-1">
          <button
            onClick={onCancel}
            className="flex-1 py-1.5 rounded text-xs font-semibold border border-slate-600 text-slate-300 hover:bg-slate-700 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => setStep('precheck')}
            disabled={!isPhoneValid}
            className={`flex-1 py-1.5 rounded text-xs font-semibold border transition-colors ${
              isPhoneValid
                ? 'bg-cyan-600 border-cyan-500 text-white hover:bg-cyan-500'
                : 'bg-slate-700 border-slate-600 text-slate-500 cursor-not-allowed'
            }`}
          >
            Continue
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-slate-800 border border-orange-700/40 rounded-lg overflow-hidden">
      {/* Header */}
      <div className="bg-orange-700/20 px-3 py-2 border-b border-orange-700/30 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Flag className="h-3.5 w-3.5 text-orange-400" />
          <span className="text-xs font-semibold text-orange-300">Report Order</span>
        </div>
        <button onClick={onCancel} className="text-slate-500 hover:text-slate-300 transition-colors">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="px-3 py-3 space-y-3">
        {/* Order summary */}
        <div className="bg-slate-900 rounded px-2.5 py-2 text-xs space-y-0.5">
          <p className="text-slate-300 font-medium">{order.package} &middot; {order.network}</p>
          <p className="text-slate-500">{order.recipient} &middot; {order.amount} &middot; {order.date}</p>
        </div>

        {/* Pre-checks */}
        <div className="space-y-3">
          {/* Q1 */}
          <div className="space-y-1.5">
            <p className="text-xs text-slate-300 leading-snug">
              Did you check <strong className="text-white">*124# → Master Beneficiary Data Bundle</strong>?
              <span className="text-slate-500 block text-[10px] mt-0.5">Not Mashup Data — they are different sections.</span>
            </p>
            <YesNo value={checkedMaster} onChange={setCheckedMaster} />
            {checkedMaster === false && (
              <p className="text-[10px] text-orange-400 bg-orange-900/20 border border-orange-700/30 rounded px-2 py-1.5">
                Please dial *124# first, select Data Balance → Balance Breakdown, and look for Master Beneficiary Data Bundle. Come back after checking.
              </p>
            )}
          </div>

          {/* Q2 — only show once Q1 answered */}
          {checkedMaster === true && (
            <div className="space-y-1.5">
              <p className="text-xs text-slate-300">Does the SIM owe any <strong className="text-white">airtime</strong>?</p>
              <YesNo value={owesAirtime} onChange={setOwesAirtime} />
              {owesAirtime === true && (
                <p className="text-[10px] text-orange-400 bg-orange-900/20 border border-orange-700/30 rounded px-2 py-1.5">
                  Outstanding airtime debt can hold the bundle. Clear the debt, then check *124# again — the data may already be there.
                </p>
              )}
            </div>
          )}

          {/* Q3 */}
          {checkedMaster === true && owesAirtime === false && (
            <div className="space-y-1.5">
              <p className="text-xs text-slate-300">Does the SIM owe any <strong className="text-white">Mobile Money</strong>?</p>
              <YesNo value={owesMomo} onChange={setOwesMomo} />
              {owesMomo === true && (
                <p className="text-[10px] text-orange-400 bg-orange-900/20 border border-orange-700/30 rounded px-2 py-1.5">
                  Outstanding MoMo debt can block bundle delivery. Clear it first, then check *124# again.
                </p>
              )}
            </div>
          )}

          {/* Q4 */}
          {checkedMaster === true && owesAirtime === false && owesMomo === false && (
            <div className="space-y-1.5">
              <p className="text-xs text-slate-300">Does the SIM owe any <strong className="text-white">bundle subscriptions</strong>?</p>
              <YesNo value={owesBundles} onChange={setOwesBundles} />
              {owesBundles === true && (
                <p className="text-[10px] text-orange-400 bg-orange-900/20 border border-orange-700/30 rounded px-2 py-1.5">
                  Clear any active bundle subscriptions on the line first, then re-check *124#.
                </p>
              )}
            </div>
          )}

          {/* Screenshots + notes — only show when all pre-checks passed */}
          {allPreChecksPassed && (
            <>
              {/* Screenshot 1 — balance screenshot */}
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-white">Screenshot 1 — Data Balance <span className="text-red-400">*</span></p>
                <div className="bg-slate-900/60 rounded px-2.5 py-2 text-[10px] text-slate-400 space-y-0.5 border border-slate-700">
                  <p className="font-medium text-slate-300">How to get the screenshot:</p>
                  <p>1. Dial <strong className="text-white">*124#</strong> on the MTN line</p>
                  <p>2. Select <strong className="text-white">Data Balance</strong></p>
                  <p>3. Take a screenshot of the full Balance Details screen</p>
                  <p>4. Look for <strong className="text-white">Master Beneficiary Data Bundle</strong> — that is where your bundle appears</p>
                </div>
                <input
                  ref={file1Ref}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={e => handleFileChange(e, setScreenshot1, setS1Preview)}
                />
                {screenshot1Preview ? (
                  <div className="relative">
                    <img src={screenshot1Preview} alt="Balance screenshot" className="w-full rounded border border-slate-600 max-h-32 object-cover" />
                    <button
                      onClick={() => { setScreenshot1(null); setS1Preview(null); if (file1Ref.current) file1Ref.current.value = ''; }}
                      className="absolute top-1 right-1 bg-slate-900/80 text-slate-300 rounded-full p-0.5 hover:text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => file1Ref.current?.click()}
                    className="w-full border-2 border-dashed border-slate-600 hover:border-cyan-500 rounded py-4 flex flex-col items-center gap-1 text-slate-400 hover:text-cyan-400 transition-colors"
                  >
                    <Upload className="h-5 w-5" />
                    <span className="text-[10px]">Tap to upload screenshot</span>
                    <span className="text-[9px] text-slate-500">JPG, PNG — max 5MB</span>
                    {!screenshot1 && allPreChecksPassed && (
                      <span className="text-[9px] text-red-400">A screenshot is required to submit this report</span>
                    )}
                  </button>
                )}
              </div>

              {/* Screenshot 2 — SMS confirmation (MTN only) */}
              {isMtn && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-white">Screenshot 2 — MTN SMS Confirmation <span className="text-red-400">*</span></p>
                  <div className="bg-slate-900/60 rounded px-2.5 py-2 text-[10px] text-slate-400 border border-slate-700">
                    <p>Open your MTN SMS/message inbox, go to messages from MTN, and take a screenshot showing the bundle credit confirmation message.</p>
                  </div>
                  <input
                    ref={file2Ref}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={e => handleFileChange(e, setScreenshot2, setS2Preview)}
                  />
                  {screenshot2Preview ? (
                    <div className="relative">
                      <img src={screenshot2Preview} alt="SMS screenshot" className="w-full rounded border border-slate-600 max-h-32 object-cover" />
                      <button
                        onClick={() => { setScreenshot2(null); setS2Preview(null); if (file2Ref.current) file2Ref.current.value = ''; }}
                        className="absolute top-1 right-1 bg-slate-900/80 text-slate-300 rounded-full p-0.5 hover:text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => file2Ref.current?.click()}
                      className="w-full border-2 border-dashed border-slate-600 hover:border-cyan-500 rounded py-4 flex flex-col items-center gap-1 text-slate-400 hover:text-cyan-400 transition-colors"
                    >
                      <Upload className="h-5 w-5" />
                      <span className="text-[10px]">Tap to upload SMS screenshot</span>
                      <span className="text-[9px] text-slate-500">JPG, PNG — max 5MB</span>
                      {!screenshot2 && (
                        <span className="text-[9px] text-red-400">Required for MTN complaints</span>
                      )}
                    </button>
                  )}
                </div>
              )}

              {/* Upload error */}
              {uploadError && (
                <p className="text-[10px] text-red-400 bg-red-900/20 border border-red-700/30 rounded px-2 py-1.5">{uploadError}</p>
              )}

              {/* Notes */}
              <div className="space-y-1.5">
                <p className="text-xs text-slate-400">Any extra details? (optional)</p>
                <textarea
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="e.g. checked twice, waited 2 hours..."
                  rows={2}
                  className="w-full bg-slate-700 border border-slate-600 rounded text-xs text-white placeholder-slate-500 px-2 py-1.5 focus:outline-none focus:border-cyan-500 resize-none"
                />
              </div>
            </>
          )}
        </div>

        {/* Block reason */}
        {blockReason && (
          <div className="bg-orange-900/20 border border-orange-700/30 rounded px-2.5 py-2 text-[10px] text-orange-300">
            {blockReason}
          </div>
        )}

        {/* Submit */}
        <button
          onClick={handleSubmit}
          disabled={!canSubmit}
          className="w-full bg-orange-600 hover:bg-orange-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold py-2 rounded transition-colors flex items-center justify-center gap-1.5"
        >
          <Upload className="h-3.5 w-3.5" />
          Upload Screenshots to Submit
        </button>

        <p className="text-[10px] text-slate-500 text-center">
          Reports are reviewed by the support team. You will be contacted once processed.
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main ChatBot component
// ---------------------------------------------------------------------------

export default function ChatBot({ page }: ChatBotProps) {
  const [isOpen, setIsOpen]           = useState(false);
  const [messages, setMessages]       = useState<Message[]>([]);
  const [input, setInput]             = useState('');
  const [isLoading, setIsLoading]     = useState(false);
  const [showLabel, setShowLabel]     = useState(true);
  const [rateLimited, setRateLimited] = useState(false);
  const [copiedId, setCopiedId]       = useState<string | null>(null);
  // Offline mode — admin can disable chat via app_settings.chatbot_enabled
  const [chatbotEnabled, setChatbotEnabled] = useState<boolean | null>(null); // null = loading

  // Tracking flow
  const [awaitingPhone, setAwaitingPhone]               = useState(false);
  const [isTracking, setIsTracking]                     = useState(false);
  // When user types a bare phone number, we ask them to confirm before tracking
  const [pendingTrackPhone, setPendingTrackPhone]       = useState<string | null>(null);
  // Complaint phone lookup — separate flag to avoid colliding with tracking flow
  const [awaitingComplaintPhone, setAwaitingComplaintPhone] = useState(false);
  // How many times user has asked for admin/contact in this session
  const [adminAskCount, setAdminAskCount]               = useState(0);

  // Active report form — id of the message that has the form open
  const [activeReportMsgId, setActiveReportMsgId] = useState<string | null>(null);
  const [activeReportOrder, setActiveReportOrder] = useState<OrderRow | null>(null);

  // Drag
  const [isDragging, setIsDragging]   = useState(false);
  const [position, setPosition]       = useState({ x: 0, y: 0 });
  const dragStartRef                  = useRef({ x: 0, y: 0 });

  const messagesEndRef  = useRef<HTMLDivElement>(null);
  const chatWindowRef   = useRef<HTMLDivElement>(null);
  const inputRef        = useRef<HTMLInputElement>(null);

  // Hide label after 5s
  useEffect(() => {
    const t = setTimeout(() => setShowLabel(false), 5000);
    return () => clearTimeout(t);
  }, []);

  // Check if admin has disabled the chatbot
  useEffect(() => {
    publicSupabase
      .from('app_settings')
      .select('chatbot_enabled')
      .eq('id', 1)
      .single()
      .then(({ data }) => {
        // If column doesn't exist yet, default to enabled
        setChatbotEnabled(data?.chatbot_enabled !== false);
      })
      .catch(() => setChatbotEnabled(true));
  }, []);

  // Load persisted messages
  useEffect(() => {
    const saved = localStorage.getItem(`chatbot_ai_${page}`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as Message[];
        // Ensure old messages without type field get a default
        setMessages(parsed.map(m => ({ ...m, type: m.type ?? 'text' })));
      } catch { /* ignore */ }
    }
  }, [page]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading, activeReportMsgId]);

  useEffect(() => {
    if (isOpen) setTimeout(() => inputRef.current?.focus(), 150);
    // Notify other floating buttons (e.g. WhatsApp) so they can hide themselves
    window.dispatchEvent(new CustomEvent('chatbot-open-change', { detail: { isOpen } }));
  }, [isOpen]);

  const persist = useCallback((msgs: Message[]) => {
    // Don't persist report_form messages — they should not restore mid-flow
    const toSave = msgs.map(m =>
      m.type === 'report_form' ? { ...m, type: 'text' as MessageType } : m
    );
    localStorage.setItem(`chatbot_ai_${page}`, JSON.stringify(toSave));
  }, [page]);

  // ---------- Drag ----------

  const handleDragStart = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button') || (e.target as HTMLElement).closest('input') || (e.target as HTMLElement).closest('textarea')) return;
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY };
  };

  useEffect(() => {
    if (!isDragging) return;
    const onMove = (e: MouseEvent) => {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      setPosition(prev => ({ x: prev.x + dx, y: prev.y + dy }));
      dragStartRef.current = { x: e.clientX, y: e.clientY };
    };
    const onUp = () => setIsDragging(false);
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    return () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
  }, [isDragging]);

  // ---------- Send message ----------

  // Helper: run tracking for a given phone number
  const runTracking = useCallback(async (phone: string, base: Message[]) => {
    setIsTracking(true);
    const lookingMsg: Message = {
      id: `l-${Date.now()}`,
      role: 'assistant',
      type: 'text',
      content: `Got it — looking up orders for **${phone}** now. One moment.`,
      timestamp: Date.now(),
    };
    const withLooking = [...base, lookingMsg];
    setMessages(withLooking);
    persist(withLooking);

    try {
      const result = await fetchOrdersByPhone(phone);
      const trackMsg: Message = {
        id: `t-${Date.now()}`,
        role: 'assistant',
        type: 'tracking',
        content: '',
        trackingData: result,
        timestamp: Date.now(),
      };
      const final = [...withLooking, trackMsg];
      setMessages(final);
      persist(final);
    } catch {
      const errMsg: Message = {
        id: `e-${Date.now()}`,
        role: 'assistant',
        type: 'text',
        content: 'I was not able to retrieve your orders right now. Please check the Track Order tab on your dashboard.',
        timestamp: Date.now(),
        error: true,
      };
      const final = [...withLooking, errMsg];
      setMessages(final);
      persist(final);
    } finally {
      setIsTracking(false);
    }
  }, [persist]);

  const sendMessage = useCallback(async (text: string, currentMessages?: Message[]) => {
    const trimmed = text.trim();
    if (!trimmed || isLoading || isTracking) return;

    const base = currentMessages ?? messages;

    const userMsg: Message = {
      id: `u-${Date.now()}`,
      role: 'user',
      type: 'text',
      content: trimmed,
      timestamp: Date.now(),
    };

    const withUser = [...base, userMsg];
    setMessages(withUser);
    persist(withUser);
    setInput('');

    // --- Handle "yes/no" response to the track-confirm prompt ---
    if (pendingTrackPhone) {
      const lower = trimmed.toLowerCase();
      const isYes = /^(yes|yeah|yep|sure|ok|okay|y|track it|do it|go ahead)/.test(lower);
      const isNo  = /^(no|nope|n|cancel|never mind|nah)/.test(lower);
      if (isYes) {
        const phone = pendingTrackPhone;
        setPendingTrackPhone(null);
        await runTracking(phone, withUser);
        return;
      }
      if (isNo) {
        setPendingTrackPhone(null);
        const cancelMsg: Message = {
          id: `c-${Date.now()}`,
          role: 'assistant',
          type: 'text',
          content: 'No problem. Let me know if there is anything else I can help with.',
          timestamp: Date.now(),
        };
        const final = [...withUser, cancelMsg];
        setMessages(final);
        persist(final);
        return;
      }
      // They typed something else — clear the pending phone and continue normally
      setPendingTrackPhone(null);
    }

    // --- Handle complaint phone input (after being asked for it) ---
    if (awaitingComplaintPhone && looksLikePhone(trimmed)) {
      setAwaitingComplaintPhone(false);
      setIsLoading(true);
      try {
        const complaints = await fetchComplaintsByPhone(trimmed);
        let content: string;
        if (complaints.length === 0) {
          content = `I could not find any complaints on file for **${trimmed}**. Make sure you are using the same number you used when submitting the report.`;
        } else {
          const mkIcon = (s: string) => s === 'resolved' ? '[Resolved]' : s === 'in-progress' ? '[In Progress]' : '[Pending]';
          const lines = complaints.map(c =>
            `• **${c.complaint_title}** — ${mkIcon(c.status)}\n  Submitted: ${new Date(c.created_at).toLocaleDateString()}`
          ).join('\n\n');
          content = `Here are the complaints on file for **${trimmed}**:\n\n${lines}\n\nIf the issue is unresolved please reply here or check the **Complaints** section in your dashboard.`;
        }
        const replyMsg: Message = { id: `cr2-${Date.now()}`, role: 'assistant', type: 'text', content, timestamp: Date.now() };
        const final = [...withUser, replyMsg];
        setMessages(final);
        persist(final);
      } catch {
        const errMsg: Message = { id: `ce2-${Date.now()}`, role: 'assistant', type: 'text', content: 'Could not retrieve your complaint right now. Please check the Complaints section in your dashboard.', timestamp: Date.now(), error: true };
        const final = [...withUser, errMsg];
        setMessages(final);
        persist(final);
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // --- Handle tracking phone number input (after being asked for it) ---
    if (awaitingPhone && looksLikePhone(trimmed)) {
      setAwaitingPhone(false);
      await runTracking(trimmed, withUser);
      return;
    }

    // --- Bare phone number typed — ask if they want to track ---
    if (!awaitingPhone && looksLikePhone(trimmed)) {
      setPendingTrackPhone(trimmed);
      const confirmMsg: Message = {
        id: `cf-${Date.now()}`,
        role: 'assistant',
        type: 'text',
        content: `I see a phone number **${trimmed}**. Should I track orders for this number?`,
        timestamp: Date.now(),
      };
      const withConfirm = [...withUser, confirmMsg];
      setMessages(withConfirm);
      persist(withConfirm);
      return;
    }

    // --- Handle tracking intent — ask for phone number ---
    if (isTrackingIntent(trimmed)) {
      setIsLoading(true);

      // Check if they already gave a phone in the same message
      const phoneMatch = trimmed.match(/(\+233|0)[2-9][0-9]{8}/);
      if (phoneMatch) {
        setIsLoading(false);
        await runTracking(phoneMatch[0], withUser);
        return;
      }

      // No phone yet — ask for it
      const askMsg: Message = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        type: 'text',
        content: 'Sure. What phone number was used when placing the order? I will pull up the orders for that number.',
        timestamp: Date.now(),
      };
      const withAsk = [...withUser, askMsg];
      setMessages(withAsk);
      persist(withAsk);
      setIsLoading(false);
      setAwaitingPhone(true);
      return;
    }

    // --- Admin/contact intent — track count, show email on 2nd ask ---
    const isAdminIntent = /contact.*admin|admin.*contact|speak.*admin|admin.*email|reach.*admin|support.*email|email.*support|how.*contact/i.test(trimmed);
    if (isAdminIntent) {
      const newCount = adminAskCount + 1;
      setAdminAskCount(newCount);
      if (newCount >= 2) {
        // Show email on second+ ask
        const emailMsg: Message = {
          id: `em-${Date.now()}`,
          role: 'assistant',
          type: 'text',
          content: 'Since you need to reach the team directly, you can email **dataplugstore@gmail.com**. They respond during business hours.',
          timestamp: Date.now(),
        };
        const final = [...withUser, emailMsg];
        setMessages(final);
        persist(final);
        return;
      }
    }

    // --- Complaint status lookup ---
    const isComplaintIntent = /my.*complaint|complaint.*status|check.*complaint|complaint.*check|did.*complaint|complaint.*update|complaint.*ref|report.*status|status.*report|check.*report/i.test(trimmed);
    if (isComplaintIntent) {
      // Try to find phone number in the message, else ask
      const phoneMatch = trimmed.match(/(\+233|0)[2-9][0-9]{8}/);
      if (phoneMatch) {
        setIsLoading(true);
        try {
          const complaints = await fetchComplaintsByPhone(phoneMatch[0]);
          let content: string;
          if (complaints.length === 0) {
            content = `I could not find any complaints on file for **${phoneMatch[0]}**. Make sure you are using the same number you used when submitting the report.`;
          } else {
            const statusIcon = (s: string) => s === 'resolved' ? '[Resolved]' : s === 'in-progress' ? '[In Progress]' : '[Pending]';
            const lines = complaints.map(c =>
              `• **${c.complaint_title}** — ${statusIcon(c.status)}\n  Submitted: ${new Date(c.created_at).toLocaleDateString()}`
            ).join('\n\n');
            content = `Here are the complaints on file for **${phoneMatch[0]}**:\n\n${lines}\n\nIf you need more details or the issue is unresolved, keep checking the **Complaints** section in your dashboard or reply here.`;
          }
          const replyMsg: Message = { id: `cr-${Date.now()}`, role: 'assistant', type: 'text', content, timestamp: Date.now() };
          const final = [...withUser, replyMsg];
          setMessages(final);
          persist(final);
        } catch {
          const errMsg: Message = { id: `ce-${Date.now()}`, role: 'assistant', type: 'text', content: 'I could not retrieve your complaint right now. Please check the Complaints section in your dashboard.', timestamp: Date.now(), error: true };
          const final = [...withUser, errMsg];
          setMessages(final);
          persist(final);
        } finally {
          setIsLoading(false);
        }
        return;
      }
      // No phone — ask for it
      const askMsg: Message = {
        id: `ca-${Date.now()}`, role: 'assistant', type: 'text',
        content: 'Sure. What phone number did you use when submitting the complaint? I will look it up for you.',
        timestamp: Date.now(),
      };
      const withAsk = [...withUser, askMsg];
      setMessages(withAsk);
      persist(withAsk);
      setAwaitingComplaintPhone(true);
      return;
    }

    // --- Report Not Received intent ---
    // This must run before the generic "can receive data" matcher so a
    // missing-delivery complaint can never receive the unrelated network reply.
    const isReportNotReceivedIntent = /report.*(not|did not|didn['’]t).*receiv|order.*(delivered|complete).*not.*receiv|delivered.*(but|and).*not.*receiv|data.*not.*receiv|not.*receiv.*(data|order)|how.*report.*order/i.test(trimmed);
    if (isReportNotReceivedIntent) {
      const phoneMatch = trimmed.match(/(\\+233|0)[2-9][0-9]{8}/);
      if (phoneMatch) {
        setIsLoading(true);
        try {
          await runTracking(phoneMatch[0], withUser);
        } finally {
          setIsLoading(false);
        }
        return;
      }

      const reportGuide: Message = {
        id: `report-guide-${Date.now()}`,
        role: 'assistant',
        type: 'text',
        timestamp: Date.now(),
        content: `To report an order that shows **Delivered** but you did not receive the data:\n\n1. Go to the **Track Order** tab.\n2. Find the order in the table.\n3. If the status is **Delivered**, a **Report** button will appear on that row.\n4. Click **Report**.\n5. Answer the pre-check questions:\n   - Have you checked **Master Beneficiary Data Bundle** and not Mashup Data?\n   - Does the SIM owe airtime?\n   - Does the SIM owe Mobile Money?\n6. Upload a screenshot of your data balance. On MTN, dial *124# and open the balance screen.\n7. Submit the report. The team will review it and follow up.\n\nThe **Report** button only appears on **Delivered** orders.\n\nTo let me check your orders here, enter the phone number used for the order, including the leading 0. Example: **0241234567**.`,
      };
      const final = [...withUser, reportGuide];
      setMessages(final);
      persist(final);
      setAwaitingPhone(true);
      return;
    }

    // --- Number can receive data? ---
    const isReceiveDataIntent = /can.*number.*receive|receive.*data|number.*work|will.*number.*get|does.*number.*receive|will.*it.*receive|accept.*data|number.*accept/i.test(trimmed);
    if (isReceiveDataIntent) {
      const reply: Message = {
        id: `rd-${Date.now()}`, role: 'assistant', type: 'text', timestamp: Date.now(),
        content: `Yes, any active MTN, Telecel or AirtelTigo number can receive data bundles.\n\nYou have nothing to worry about — when you place an order, our system automatically checks whether the number can receive the bundle before processing the payment. If for any reason the delivery fails, you will get a **full refund** straight to your wallet on your account (or to the wallet of the agent store you bought from, who will then send your money back to you). So your money is always safe.`,
      };
      const final = [...withUser, reply];
      setMessages(final);
      persist(final);
      return;
    }

    // --- API price intent — fetch live api_price from packages table ---
    const isApiPriceIntent = /api.*price|price.*api|api.*package|api.*bundle|how much.*api|api.*cost|api.*rate|developer.*price|resell.*price/i.test(trimmed);
    if (isApiPriceIntent) {
      setIsLoading(true);
      try {
        const { data: pkgs } = await publicSupabase
          .from('packages')
          .select('size_gb, network, api_price, agent_price')
          .eq('is_active', true)
          .order('network')
          .order('size_gb');
        if (pkgs && pkgs.length > 0) {
          const grouped: Record<string, string[]> = {};
          for (const p of pkgs as any[]) {
            const net = (p.network || 'other').toUpperCase();
            const price = Number(p.api_price || p.agent_price || 0);
            if (!grouped[net]) grouped[net] = [];
            grouped[net].push(`${p.size_gb}GB — GHC ${price.toFixed(2)}`);
          }
          const lines = Object.entries(grouped)
            .map(([net, items]) => `**${net}**\n${items.map(i => `  • ${i}`).join('\n')}`)
            .join('\n\n');
          const apiReply: Message = {
            id: `ap-${Date.now()}`, role: 'assistant', type: 'text', timestamp: Date.now(),
            content: `Here are the current API prices for our data packages:\n\n${lines}\n\nTo access our API, you need an API key. Contact us or check the API section in your dashboard for documentation and your key.`,
          };
          const final = [...withUser, apiReply];
          setMessages(final);
          persist(final);
        } else {
          throw new Error('no data');
        }
      } catch {
        const fallback: Message = {
          id: `apf-${Date.now()}`, role: 'assistant', type: 'text', timestamp: Date.now(),
          content: 'Our API packages start from GHC 3.85 per GB and above depending on the network and size. Please check the API section in your dashboard for full pricing and your API key.',
        };
        const final = [...withUser, fallback];
        setMessages(final);
        persist(final);
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // --- Regular AI message ---
    setIsLoading(true);

    try {
      const conversation = withUser
        .filter(m => !m.error && m.type === 'text')
        .map(m => ({ role: m.role as 'user' | 'assistant', content: m.content }));

      let reply: string;

      try {
        const data = await callEdgeFunction(trimmed, conversation.slice(-20));
        reply = data.reply ?? 'I could not generate a response. Please try again.';
      } catch (err) {
        if (err instanceof Error && err.message === 'rate_limited') {
          setRateLimited(true);
          setTimeout(() => setRateLimited(false), 60_000);
          throw err;
        }
        // Fallback to local engine
        const local = callLocalEngine(trimmed, conversation.slice(-20));
        reply = local.reply;
      }

      const aiMsg: Message = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        type: 'text',
        content: reply,
        timestamp: Date.now(),
      };
      const final = [...withUser, aiMsg];
      setMessages(final);
      persist(final);
    } catch (err: unknown) {
      const isRateLimited = err instanceof Error && err.message === 'rate_limited';
      const errMsg: Message = {
        id: `e-${Date.now()}`,
        role: 'assistant',
        type: 'text',
        content: isRateLimited
          ? 'You have sent quite a few messages in a short time — please wait a moment before trying again.'
          : 'I was not able to get a response right now. Please try again in a moment.',
        timestamp: Date.now(),
        error: true,
      };
      const final = [...withUser, errMsg];
      setMessages(final);
      persist(final);
    } finally {
      setIsLoading(false);
    }
  }, [messages, isLoading, isTracking, awaitingPhone, awaitingComplaintPhone, pendingTrackPhone, adminAskCount, persist, runTracking]);

  const handleSendMessage = () => sendMessage(input);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  // ---------- Report flow ----------

  const checkingReportRef = useRef(false);
  const handleOpenReport = useCallback(async (order: OrderRow, sourceMsgId: string) => {
    if (!canReportChatOrder(order) || checkingReportRef.current) return;
    checkingReportRef.current = true;
    try {
      const [latest, reported] = await Promise.all([
        fetchCurrentOrder(order.order_id),
        fetchReportedOrderIds([order.order_id]),
      ]);
      let message: Message;
      if (reported.has(order.order_id)) {
        announceOrderReported(order.order_id);
        message = { id: `rs-${Date.now()}`, role: 'assistant', type: 'text', content: 'A report for this order has already been submitted. Our team will review it.', timestamp: Date.now() };
      } else if (!latest || !isDeliveredChatOrder(latest)) {
        message = { id: `rs-${Date.now()}`, role: 'assistant', type: 'text', content: 'Only delivered orders can be reported. Please track your order again to check its current status.', timestamp: Date.now() };
      } else {
        const currentOrder = { ...order, status: chatOrderStatus(latest), can_report: true };
        setActiveReportMsgId(sourceMsgId);
        setActiveReportOrder(currentOrder);
        message = { id: `rf-${Date.now()}`, role: 'assistant', type: 'report_form', content: '', reportOrder: currentOrder, timestamp: Date.now() };
      }
      setMessages(prev => {
        const updated = [...prev, message];
        persist(updated);
        return updated;
      });
    } catch {
      const message: Message = { id: `rs-${Date.now()}`, role: 'assistant', type: 'text', content: 'Could not check this order right now. Please try again shortly.', timestamp: Date.now(), error: true };
      setMessages(prev => {
        const updated = [...prev, message];
        persist(updated);
        return updated;
      });
    } finally {
      checkingReportRef.current = false;
    }
  }, [persist]);

  const handleReportSubmitted = useCallback((
    formMsgId: string,
    result: { success: boolean; complaint_id?: string; message: string },
  ) => {
    if (activeReportOrder && (result.success || result.message.includes('already been submitted'))) {
      announceOrderReported(activeReportOrder.order_id);
    }
    setActiveReportMsgId(null);
    setActiveReportOrder(null);

    const resultMsg: Message = {
      id: `rs-${Date.now()}`,
      role: 'assistant',
      type: 'report_submitted',
      content: result.success
        ? `Report submitted. Your reference number is **${result.complaint_id}**. The team will review it and follow up with you. Keep this reference — you can ask me "What is the status of report ${result.complaint_id}?" anytime.`
        : result.message,
      reportRef: result.complaint_id,
      timestamp: Date.now(),
    };

    setMessages(prev => {
      const updated = prev
        .filter(m => m.id !== formMsgId)   // remove the form
        .concat(resultMsg);
      persist(updated);
      return updated;
    });
  }, [activeReportOrder, persist]);

  const handleCancelReport = useCallback((formMsgId: string) => {
    setActiveReportMsgId(null);
    setActiveReportOrder(null);
    setMessages(prev => {
      const updated = prev.filter(m => m.id !== formMsgId);
      persist(updated);
      return updated;
    });
  }, [persist]);

  // ---------- Retry ----------

  const handleRetry = useCallback((failedMsgId: string) => {
    const idx = messages.findIndex(m => m.id === failedMsgId);
    if (idx < 1) return;
    const userMsg = messages[idx - 1];
    if (userMsg?.role !== 'user') return;
    const pruned = messages.filter((_, i) => i !== idx);
    setMessages(pruned);
    persist(pruned);
    sendMessage(userMsg.content, pruned.filter((_, i) => i < idx - 1));
  }, [messages, persist, sendMessage]);

  // ---------- Copy ----------

  const handleCopy = (msgId: string, content: string) => {
    navigator.clipboard.writeText(content).then(() => {
      setCopiedId(msgId);
      setTimeout(() => setCopiedId(null), 2000);
    });
  };

  // ---------- Clear chat ----------

  const handleClearChat = () => {
    if (window.confirm('Clear all messages?')) {
      setMessages([]);
      setAwaitingPhone(false);
      setAwaitingComplaintPhone(false);
      setPendingTrackPhone(null);
      setActiveReportMsgId(null);
      setActiveReportOrder(null);
      localStorage.removeItem(`chatbot_ai_${page}`);
    }
  };

  // ---------- Render ----------

  const loadingLabel = isTracking ? 'Looking up orders...' : 'Typing...';

  return (
    <>
      {/* Floating button — desktop */}
      {!isOpen && (
        <div
          className="fixed z-40 hidden md:flex"
          style={{
            transform: `translate(${position.x}px, ${position.y}px)`,
            bottom: position.y === 0 ? '32px' : 'auto',
            right:  position.x === 0 ? '32px' : 'auto',
          }}
        >
          <button
            onMouseDown={handleDragStart}
            onClick={() => setIsOpen(true)}
            className="flex items-center gap-2 bg-cyan-500 hover:bg-cyan-600 text-white rounded-full px-4 py-3 shadow-lg transition-all hover:scale-105 cursor-grab active:cursor-grabbing"
            title="Support chat"
          >
            <MessageCircle className="h-5 w-5 flex-shrink-0" />
            {showLabel && (
              <span className="font-semibold text-sm animate-pulse">Support</span>
            )}
          </button>
        </div>
      )}

      {/* Floating button — mobile */}
      {!isOpen && (
        <div
          className="fixed z-40 flex md:hidden"
          style={{
            transform: `translate(${position.x}px, ${position.y}px)`,
            bottom: position.y === 0 ? '24px' : 'auto',
            right:  position.x === 0 ? '24px' : 'auto',
          }}
        >
          <button
            onMouseDown={handleDragStart}
            onClick={() => setIsOpen(true)}
            className="flex items-center gap-2 bg-cyan-500 hover:bg-cyan-600 text-white rounded-full px-4 py-3 shadow-lg transition-all hover:scale-105 cursor-grab active:cursor-grabbing"
            title="Support chat"
          >
            <MessageCircle className="h-6 w-6 flex-shrink-0" />
            {showLabel && (
              <span className="font-semibold text-sm animate-pulse">Support</span>
            )}
          </button>
        </div>
      )}

      {/* Chat window */}
      {isOpen && (
        <div
          ref={chatWindowRef}
          className={`fixed z-40 w-full md:w-[420px] h-full md:h-[640px] bg-slate-900 rounded-none md:rounded-xl shadow-2xl flex flex-col border border-slate-700 ${
            position.x === 0 && position.y === 0
              ? 'bottom-0 right-0 md:bottom-8 md:right-8 animate-in slide-in-from-bottom-2 duration-200'
              : ''
          }`}
          style={{
            transform: `translate(${position.x}px, ${position.y}px)`,
            cursor: isDragging ? 'grabbing' : 'default',
            ...(position.x !== 0 || position.y !== 0 ? { bottom: 'auto', right: 'auto' } : {}),
          }}
        >
          {/* Header */}
          <div
            onMouseDown={handleDragStart}
            className="flex items-center justify-between bg-slate-950 border-b border-slate-700 px-4 py-3 cursor-grab hover:bg-slate-900 transition-colors select-none rounded-none md:rounded-t-xl"
          >
            <div className="flex items-center gap-2.5">
              <div className="relative">
                <div className="h-8 w-8 rounded-full bg-cyan-600 flex items-center justify-center">
                  <MessageCircle className="h-4 w-4 text-white" />
                </div>
                <div className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-green-400 border-2 border-slate-950" />
              </div>
              <div>
                <h2 className="font-semibold text-white text-sm">Support</h2>
                <p className={`text-[10px] ${chatbotEnabled === false ? 'text-red-400' : 'text-green-400'}`}>
                  {chatbotEnabled === false ? 'Unavailable' : 'Online'}
                </p>
              </div>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              className="flex items-center justify-center w-8 h-8 rounded-full bg-slate-700 hover:bg-red-600 text-white transition-colors"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Offline banner — shown when admin disables chat */}
          {chatbotEnabled === false && (
            <div className="flex-1 flex flex-col items-center justify-center bg-slate-900 p-8 text-center">
              <div className="h-14 w-14 rounded-full bg-red-600/20 border border-red-500/30 flex items-center justify-center mb-4">
                <AlertTriangle className="h-7 w-7 text-red-400" />
              </div>
              <h3 className="text-sm font-semibold text-white mb-2">We are currently unavailable</h3>
              <p className="text-xs text-slate-400 max-w-xs leading-relaxed">
                Our support team is offline at the moment. Please come back later and we will be happy to help you.
              </p>
            </div>
          )}

          {/* Messages */}
          {chatbotEnabled !== false && (
          <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-900">
            {messages.length === 0 ? (
              /* Empty state */
              <div className="flex flex-col items-center h-full text-center text-slate-400 pb-6">
                <div className="h-14 w-14 rounded-full bg-cyan-600/20 border border-cyan-500/30 flex items-center justify-center mb-3 mt-6">
                  <MessageCircle className="h-7 w-7 text-cyan-400" />
                </div>
                <p className="text-sm font-semibold text-white mb-1">Hi, how can I help?</p>
                <p className="text-xs mb-5 opacity-70 max-w-xs">
                  Ask about packages, orders, AFA, agents, accounts, and more.
                </p>

                {/* Quick action chips */}
                <div className="flex gap-2 mb-4 flex-wrap justify-center px-2">
                  <button
                    onClick={() => sendMessage('Track my order')}
                    className="flex items-center gap-1.5 text-xs bg-cyan-600 hover:bg-cyan-500 text-white px-3 py-1.5 rounded-full transition-all font-medium"
                  >
                    <Search className="h-3 w-3" />
                    Track Order
                  </button>
                  <button
                    onClick={() => sendMessage('How do I report an order that shows Delivered but I did not receive the data?')}
                    className="flex items-center gap-1.5 text-xs bg-orange-600 hover:bg-orange-500 text-white px-3 py-1.5 rounded-full transition-all font-medium"
                  >
                    <Flag className="h-3 w-3" />
                    Report Not Received
                  </button>
                  <button
                    onClick={() => sendMessage('What does each order status mean?')}
                    className="text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 px-3 py-1.5 rounded-full transition-all"
                  >
                    Order Status Guide
                  </button>
                </div>

                {/* Suggested questions */}
                <div className="w-full px-1 space-y-1.5 max-h-64 overflow-y-auto">
                  {SUGGESTED_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      onClick={() => sendMessage(q)}
                      className="w-full text-left text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white p-2.5 rounded-lg border border-slate-700 hover:border-cyan-500 transition-all"
                      title={q}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                // ---------- Tracking message ----------
                if (msg.type === 'tracking' && msg.trackingData) {
                  return (
                    <div key={msg.id} className="flex justify-start">
                      <div className="max-w-full w-full">
                        <TrackingBubble
                          data={msg.trackingData}
                          onReport={(order) => handleOpenReport(order, msg.id)}
                        />
                        <p className="text-[10px] text-slate-600 mt-1 pl-1">{formatTime(msg.timestamp)}</p>
                      </div>
                    </div>
                  );
                }

                // ---------- Report form ----------
                if (msg.type === 'report_form' && msg.reportOrder) {
                  return (
                    <div key={msg.id} className="flex justify-start">
                      <div className="max-w-full w-full">
                        <ReportForm
                          order={msg.reportOrder}
                          onSubmit={(result) => handleReportSubmitted(msg.id, result)}
                          onCancel={() => handleCancelReport(msg.id)}
                        />
                      </div>
                    </div>
                  );
                }

                // ---------- Regular text message ----------
                return (
                  <div
                    key={msg.id}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`relative group max-w-xs lg:max-w-sm px-4 py-2.5 rounded-2xl text-sm ${
                        msg.role === 'user'
                          ? 'bg-cyan-600 text-white rounded-br-sm'
                          : msg.error
                            ? 'bg-red-900/50 text-red-200 rounded-bl-sm border border-red-700/50'
                            : 'bg-slate-800 text-slate-200 rounded-bl-sm border border-slate-700'
                      }`}
                    >
                      {msg.role === 'assistant' ? (
                        <div className="prose prose-invert prose-sm max-w-none leading-relaxed
                          prose-p:my-1 prose-ul:my-1 prose-ol:my-1 prose-li:my-0.5
                          prose-strong:text-white prose-a:text-cyan-400 prose-a:no-underline hover:prose-a:underline
                          prose-headings:text-white prose-headings:text-sm
                          prose-code:bg-slate-700 prose-code:px-1 prose-code:rounded">
                          <ReactMarkdown>{msg.content}</ReactMarkdown>
                        </div>
                      ) : (
                        <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                      )}

                      <div className="flex items-center justify-between mt-1 gap-2">
                        <p className="text-[10px] opacity-50">{formatTime(msg.timestamp)}</p>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          {msg.role === 'assistant' && !msg.error && (
                            <button
                              onClick={() => handleCopy(msg.id, msg.content)}
                              className="p-0.5 rounded hover:bg-slate-700 transition-colors"
                              aria-label="Copy"
                            >
                              {copiedId === msg.id
                                ? <Check className="h-3 w-3 text-green-400" />
                                : <Copy className="h-3 w-3 text-slate-400" />
                              }
                            </button>
                          )}
                          {msg.error && (
                            <button
                              onClick={() => handleRetry(msg.id)}
                              className="p-0.5 rounded hover:bg-slate-700 transition-colors"
                              aria-label="Retry"
                            >
                              <RotateCcw className="h-3 w-3 text-red-400" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}

            {/* Typing / loading indicator */}
            {(isLoading || isTracking) && (
              <div className="flex justify-start">
                <div className="bg-slate-800 border border-slate-700 rounded-2xl rounded-bl-sm px-4 py-3">
                  <div className="flex gap-1 items-center">
                    <div className="h-2 w-2 bg-cyan-400 rounded-full animate-bounce" />
                    <div className="h-2 w-2 bg-cyan-400 rounded-full animate-bounce" style={{ animationDelay: '0.12s' }} />
                    <div className="h-2 w-2 bg-cyan-400 rounded-full animate-bounce" style={{ animationDelay: '0.24s' }} />
                    {isTracking && (
                      <span className="text-[10px] text-slate-500 ml-2">{loadingLabel}</span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Rate limit banner */}
            {rateLimited && (
              <div className="bg-yellow-900/40 border border-yellow-700/50 rounded-lg px-3 py-2 text-xs text-yellow-300 text-center">
                Too many messages. Please wait a moment before sending again.
              </div>
            )}

            {/* Awaiting phone hint */}
            {awaitingPhone && !isTracking && (
              <div className="bg-cyan-900/20 border border-cyan-700/30 rounded-lg px-3 py-2 text-[11px] text-cyan-300 text-center">
                Enter the Ghana phone number (e.g. 0241234567)
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
          )} {/* end chatbotEnabled !== false */}

          {/* Input footer — hidden when offline */}
          {chatbotEnabled !== false && (
          <div className="border-t border-slate-700 px-4 py-3 bg-slate-800 rounded-none md:rounded-b-xl space-y-2">
            {messages.length > 0 && (
              <button
                onClick={handleClearChat}
                className="text-[11px] text-slate-500 hover:text-slate-400 transition"
              >
                Clear chat
              </button>
            )}
            <div className="flex gap-2">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={awaitingPhone ? 'Enter phone number, e.g. 0241234567' : 'Ask me anything...'}
                disabled={isLoading || isTracking || rateLimited}
                className="flex-1 bg-slate-700 border border-slate-600 rounded-xl px-3 py-2 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
              />
              <button
                onClick={handleSendMessage}
                disabled={!input.trim() || isLoading || isTracking || rateLimited}
                className="bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl px-3 py-2 transition"
                aria-label="Send message"
              >
                {isTracking
                  ? <Loader2 className="h-4 w-4 animate-spin" />
                  : <Send className="h-4 w-4" />
                }
              </button>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="w-full rounded-lg border border-slate-600 py-2 text-xs font-semibold text-slate-300 transition hover:bg-slate-700 hover:text-white"
            >
              Cancel
            </button>
            <p className="text-[10px] text-slate-600 text-center">
              Press Enter to send &middot; 24/7 support
            </p>
          </div>
          )} {/* end chatbotEnabled !== false */}
        </div>
      )}
    </>
  );
}
