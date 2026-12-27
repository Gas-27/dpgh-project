import { UssdCodesBlock } from "@/components/UssdCodesBlock";
import { useEffect, useMemo, useState, useRef, useCallback, lazy, Suspense } from "react";
import { useSearchParams, Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { assertNumbersNotBlocked } from "@/lib/assertNumbersNotBlocked";
import { cachedQuery } from "@/lib/cachedQuery";
import { startVisiblePolling } from "@/lib/visiblePolling";
import { isFinalOrder, startOrderPolling } from "@/lib/orderPolling";
import { useCachedData } from "@/hooks/useCachedData";
import Navbar from "@/components/Navbar";
import NotificationPopup from "@/components/NotificationPopup";
import StorefrontSectionCards from "@/components/StorefrontSectionCards";
import HubtelPurchasePanel from "@/components/HubtelPurchasePanel";
import SocialBoostPurchasePanel from "@/components/SocialBoostPurchasePanel";
import PublicProductsSection from "@/components/PublicProductsSection";
import PaymentDialog from "@/components/PaymentDialog";
import PaymentVerifier from "@/components/PaymentVerifier";
import WhatsAppFloatingButton from "@/components/WhatsAppFloatingButton";
import WhatsAppChannelPopup from "@/components/WhatsAppChannelPopup";
import WhatsAppChannelBanner from "@/components/WhatsAppChannelBanner";
import FreeDataPromoButton from "@/components/FreeDataPromoButton";
import DigitalServicesCatalog, { Service } from "@/components/DigitalServicesCatalog";
import ServicePurchaseDialog from "@/components/ServicePurchaseDialog";
// Lazy-loaded to break circular dependency (ReferenceError: Cannot access 'J' before initialization)
import { useReportedOrders } from "@/hooks/useReportedOrders";
import AlreadyReportedButton from "@/components/AlreadyReportedButton";
const ReportComplaintDialog = lazy(() => import("@/components/ReportComplaintDialog"));
const ClaimFreeDataDialog = lazy(() => import("@/components/ClaimFreeDataDialog"));
import ChatBot from "@/components/ChatBot";
import AFAPackagesDisplay from "@/components/AFAPackagesDisplay";
import AFARegistrationSuccess from "@/components/AFARegistrationSuccess";
import AFARegistrationTracker from "@/components/AFARegistrationTracker";
import { ComplaintNotesThread } from "@/components/ComplaintNotesThread";
import { DeliveryEvidence } from "@/components/DeliveryEvidence";
import DraggableFAB from "@/components/DraggableFAB";
import NetworkIndicator from "@/components/NetworkIndicator";
import PackageStatusIndicator, { PackageStatus } from "@/components/PackageStatusIndicator";
import DeliveryProgressCard from "@/components/DeliveryProgressCard";
import ActiveTabMaintenance from "@/components/ActiveTabMaintenance";
import NetworkTabs from "@/components/NetworkTabs";
import { useMtnBmiEnabled, filterMtnBmi } from "@/lib/mtnBmi";
import TrackOrderDropdown from "@/components/TrackOrderDropdown";
import { SpinToWinCard } from "@/components/SpinToWinCard";
import SmsComposer from "@/components/SmsComposer";
import { detectNetwork, isValidPhoneLength } from "@/lib/phoneUtils";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Wifi, Search, Package, CheckCircle, Clock, XCircle, X,
  Loader2, Check, Mail, MessageCircle, Rocket, Gift, Trophy, UserPlus, Layers, FileSpreadsheet, RotateCcw,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { normalizeOrderStatus, orderStatusLabel } from "@/utils/orderStatus";
import { useOrderStatusRefresh } from "@/hooks/useOrderStatusRefresh";
import { filterVisiblePackages, getNetworkFamily, getNetworkLabel, getPackageDisplayName, isSpecialNetwork, packageMatchesNetwork } from "@/lib/networkConfig";
import { filterPackagesForNetwork } from "@/lib/mtnInstant";
import { scrubProviderNames } from "@/lib/scrubProviderNames";

// ──────────────────────────────────────────────────────────── Types ─────
type Network = "mtn" | "mtn_express" | "airteltigo" | "telecel" | "mtn_special" | "mtn_bmi" | "telecel_special" | "mashup" | "mtn_express_special" | "mtn_instant" | "mtn_bundles" | "mtn_express_bundles";

interface DataPackage {
  id: string;
  network: string;
  size_gb: number;
  size_gb_text?: string;
  bundle_name?: string | null;
  package_name?: string | null;
  name?: string | null;
  title?: string | null;
  description?: string | null;
  details?: string | null;
  mins?: number;
  price: number;
  agent_price?: number;
  api_price?: number;
  active?: boolean;
  is_online?: boolean;
  offline_reason?: string;
  inactive_note?: string | null;
}

interface Order {
  id: string;
  customer_number: string;
  network: string;
  size_gb: number;
  amount: number;
  status: string;
  fulfillment_status: string;
  order_status: string;
  created_at: string;
  agent_store_id?: string | null;
  subagent_store_id?: string | null;
  sub_subagent_store_id?: string | null;
  mtn_beneficiary_status?: string | null;
  mtn_failure_reason?: string | null;
  mtn_beneficiary_submitted_at?: string | null;
  mtn_retry_eligible_at?: string | null;
  customer_id?: string | null;
}

interface SpinSegment {
  type: "gb" | "message" | "extra_spin";
  value: number | string;
  label: string;
  weight: number;
}

// ───────────────────────────────────────────────────────── Constants ──
const networkConfig: Record<Network, { label: string; color: string }> = {
  mtn: { label: "MTN", color: "text-yellow-400" },
  mtn_express: { label: "MTN Express", color: "text-amber-500" },
  airteltigo: { label: "AirtelTigo", color: "text-blue-400" },
  telecel: { label: "Telecel", color: "text-red-400" },
  mtn_special: { label: "MTN Special", color: "text-yellow-400" },
  mtn_bmi: { label: "MTN BMI", color: "text-yellow-400" },
  telecel_special: { label: "Telecel Special", color: "text-red-400" },
  mashup: { label: "MTN MashUp", color: "text-orange-400" },
  mtn_express_special: { label: "MTN Special", color: "text-yellow-400" },
  mtn_instant: { label: "MTN Instant", color: "text-yellow-400" },
  mtn_bundles: { label: "MTN", color: "text-yellow-400" },
  mtn_express_bundles: { label: "MTN Express", color: "text-amber-500" },
};

const SPIN_COOLDOWN_MS = 8 * 60 * 60 * 1000;

const WHEEL_COLORS = [
  "#c0392b", "#2980b9", "#f39c12", "#27ae60",
  "#8e44ad", "#16a085", "#e67e22", "#2c3e50",
  "#d35400", "#1abc9c",
];

// Variable segment angles (in degrees) for prize slots
const FIXED_ANGLES: Record<number, number> = {
  1: 50,   // 1 GB – slightly bigger
  2: 35,   // 2 GB – smaller
  5: 15,   // 5 GB – very small
};

// ──────────────────────────────────────────────────────── Helpers ────
const formatNetworkName = (n: string) =>
  n === "mtn" ? "MTN" : n === "airteltigo" ? "AirtelTigo" : n === "telecel" ? "Telecel" : isSpecialNetwork(n) ? getNetworkLabel(n) : n;

const isValidPhone = (n: string) => /^\d{10}$/.test(n);
const getSpinCooldownKey = (p: string) => `spin_cooldown_${p}`;
const getSpinCountKey = (p: string) => `spin_count_${p}`;

const getCooldownRemaining = (phone: string): number => {
  const raw = localStorage.getItem(getSpinCooldownKey(phone));
  if (!raw) return 0;
  const rem = parseInt(raw, 10) - Date.now();
  return rem > 0 ? rem : 0;
};

const formatCountdown = (ms: number): string => {
  if (ms <= 0) return "0:00:00";
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

// ─────────────────────────────────────────── Synthesised Sound Engine ──
const createAudioCtx = (): AudioContext | null => {
  try { return new (window.AudioContext || (window as any).webkitAudioContext)(); } catch { return null; }
};

let _audioCtx: AudioContext | null = null;
const getAudioCtx = () => { if (!_audioCtx) _audioCtx = createAudioCtx(); return _audioCtx; };

const playTone = (freq: number, type: OscillatorType, dur: number, vol = 0.25, delay = 0) => {
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.connect(g); g.connect(ctx.destination);
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
    g.gain.setValueAtTime(0, ctx.currentTime + delay);
    g.gain.linearRampToValueAtTime(vol, ctx.currentTime + delay + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + dur);
    osc.start(ctx.currentTime + delay);
    osc.stop(ctx.currentTime + delay + dur + 0.05);
  } catch { /* ignore */ }
};

const sounds = {
  tick: () => playTone(520, "square", 0.03, 0.12),
  slowTick: () => playTone(300, "square", 0.06, 0.18),
  win: () => {
    [523, 659, 784, 1047, 1319].forEach((f, i) => playTone(f, "sine", 0.55, 0.38, i * 0.11));
    setTimeout(() => [1568, 2093].forEach((f, i) => playTone(f, "sine", 0.3, 0.22, i * 0.09)), 700);
  },
  noWin: () => { playTone(220, "sawtooth", 0.28, 0.22); playTone(180, "sawtooth", 0.22, 0.18, 0.18); },
};

// ──��────────────────────────��────────────────── Order Tracking Card (UPDATED: delivered at 300 minutes) ──
const OrderTrackingCard = ({ order, toast, onReportClick }: { order: Order; toast: any; onReportClick: (order: Order) => void }) => {
  const { isReported } = useReportedOrders([order]);
  const isReportedOrder = isReported(order.id);
  const [complaintStatus, setComplaintStatus] = useState<string | null>(null);
  const [complaintId, setComplaintId] = useState<string | null>(null);
  const [complaintEvidence, setComplaintEvidence] = useState<unknown>(null);
  const [pendingNotes, setPendingNotes] = useState(0);
  const [totalNotes, setTotalNotes] = useState(0);

  // Fetch complaint status + ID for this order
  useEffect(() => {
    const fetchComplaintStatus = async () => {
      try {
        const { data, error } = await supabase
          .from("complaints")
          .select("id, status, evidence")
          .eq("order_id", order.id)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (!error && data) {
          setComplaintStatus(data.status);
          setComplaintId(data.id);
          setComplaintEvidence((data as any).evidence ?? null);
        }
      } catch (e) {
        // No complaint found, that's okay
      }
    };

    fetchComplaintStatus();
    return startVisiblePolling(fetchComplaintStatus, 60_000);
  }, [order.id]);

  // ── Status-based step logic (no time dependency) ──
  // Check both order_status and status fields — refunded may be set on either
  const orderStatus = normalizeOrderStatus(order);
  let step = 1, msg = "", note: string | null = null;
  const isPaystackRefund = String((order as any).payment_method || "").toLowerCase().includes("paystack") || Boolean(order.paystack_reference);

  if (orderStatus === "delivered") {
    step = 4;
    msg = "Your data bundle has been delivered successfully.";
    note = order.network === "mtn" ? "Check your MTNUP2U and MTN messages."
      : order.network === "airteltigo" ? "Check your AirtelTigo iShare and BigTime messages."
        : order.network === "telecel" || order.network === "telecel_special" ? "Check your Telecel messages."
          : (order.network === "mtn_special" || order.network === "mtn_instant") ? "Check your MTN messages." : "Check your messages.";
  } else if ((orderStatus === "waiting" || orderStatus === "in-queue")) {
    const net = (order.network || "").toLowerCase();
    const isNonMtn = net === "telecel" || net === "telecel_special" || net === "airteltigo" || net === "at-bigtime" || net === "at bigtime" || net === "atbigtime";
    step = 2;
    if (isNonMtn) {
      msg = "Your order is in the queue.";
      note = `Your ${formatNetworkName(order.network)} order has been received and is currently queued for processing. It will be picked up and sent to the network shortly. No action is needed on your part — please check back in a few minutes.`;
    } else {
      msg = "Your number is being added to our beneficiary list.";
      note = "MTN's new rule requires your number to be part of our beneficiary list before you can make purchases through our MTN portal. Your number is now being added and we're submitting your contact to MTN for approval. This is a one-time process. Once MTN approves and adds your contact to their list, your order will start processing immediately. Every new order from your contact will then go smoothly straight to processing.";
    }
  } else if (orderStatus === "processing") {
    step = 3;
    msg = `Order sent to ${formatNetworkName(order.network)} for delivery.`;
    note = "Your order is being processed by the network. The status will update automatically once delivered.";
  } else if (orderStatus === "refunded") {
    step = 4;
    const isFromStore = !!(order.agent_store_id || order.subagent_store_id || (order as any).sub_subagent_store_id);
    msg = "REFUNDED";
    const isMtn = ["mtn", "mtn_express"].includes((order.network || "").toLowerCase());
    const eligibleAt = order.mtn_retry_eligible_at ? new Date(order.mtn_retry_eligible_at) : null;
    const days = eligibleAt ? Math.max(0, Math.ceil((eligibleAt.getTime() - Date.now()) / 86400000)) : 5;
  const genericRefundNote = isPaystackRefund
  ? "A refund has been initiated through Paystack and will be sent back to the wallet/account used to make the payment. Paystack refunds can take a few minutes to up to two days."
  : "Your order has been refunded to your wallet on the site. Visit your dashboard to see your refund.";
  const mtnRefundNote = isMtn
  ? `MTN delivery failed because MTN now requires your number to be approved on our beneficiary list before delivery. We have captured your number and sent it to MTN for approval. Approval can take up to 4 days. You can retry using ${order.network === "mtn" ? "MTN Express" : "MTN"} while waiting, but please wait ${days} day${days === 1 ? "" : "s"} before retrying this same MTN option. ${isFromStore ? "Your agent will retry it for you using the other MTN option, or may choose to refund you directly if that retry also fails. If the retry fails, your agent will refund you shortly." : "These are MTN rules, and we are sorry for the inconvenience."}`
  : null;
  note = mtnRefundNote ? `${genericRefundNote} ${mtnRefundNote}` : genericRefundNote;
  } else if (orderStatus === "failed") {
    step = 1;
    msg = "This order could not be fulfilled.";
    note = "Please contact support for assistance.";
  } else if (orderStatus === "pending") {
    step = 1;
    msg = "Order is placed and sent to the portal and now waiting for the portal to pick it up for processing.";
    note = "Your order has been received and is in the queue. It will be picked up by the portal for processing shortly.";
  } else {
    // any other status defaults to processing step
    step = 3;
    msg = `Order sent to ${formatNetworkName(order.network)} for delivery.`;
    note = "Waiting for the network to deliver your data.";
  }

  const getDetailedReportMessage = (): string => {
    const orderDate = new Date(order.created_at).toLocaleString();
    const networkName = formatNetworkName(order.network);
    const amountFormatted = `GHC ${Number(order.amount).toFixed(2)}`;
    const orderStatusStr = `${order.status} / ${order.fulfillment_status}`;

    return `Hello, I am reporting that my order shows as "Delivered" but I have not received the data.

Order Details:
- Order Date: ${orderDate}
- Network: ${networkName}
- Data: ${(order as any).size_gb_text || (isSpecialNetwork(order.network) ? "" : order.size_gb + "GB")}
- Amount: ${amountFormatted}
- Customer Number: ${order.customer_number}
- Order Status: ${orderStatusStr}
- Order ID: ${order.id}

Please investigate and assist. Thank you.`;
  };

  const reportMessage = getDetailedReportMessage();
  const waLink = `https://wa.me/233200511211?text=${encodeURIComponent(reportMessage)}`;
  const mailtoLink = `mailto:dataplugstore@gmail.com?subject=${encodeURIComponent("Order Support - Delivered but not received")}&body=${encodeURIComponent(reportMessage)}`;

  // All networks now use 4 steps: Order Placed → Number Verifying → Processing → Delivered/Refunded
  const isRefunded = orderStatus === "refunded";
  const lastLabel = isRefunded ? "Refunded" : "Delivered";
  const labels = ["Order Placed", "Number Verifying", "Processing", lastLabel];

  if (step === 4) return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">Delivery Status</span>
        {isRefunded ? (
          <Badge className="bg-red-600/20 text-red-400 border-red-600/30 font-semibold tracking-wide">
            <CheckCircle className="h-3 w-3 mr-1" />Refunded
          </Badge>
        ) : (
          <Badge className="bg-green-600/20 text-green-400 border-green-600/30">
            <CheckCircle className="h-3 w-3 mr-1" />Delivered
          </Badge>
        )}
      </div>
      <div className="relative">
        <div className="flex justify-between">
          {labels.map((l, i) => (
            <div key={i} className="flex flex-col items-center flex-1">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center ${isRefunded ? "bg-red-600/20 text-red-400" : "bg-green-600/20 text-green-400"}`}>
                <Check className="h-4 w-4" />
              </div>
              <span className={`text-xs text-center mt-1 ${i === 3 && isRefunded ? "text-red-400 font-semibold" : "text-muted-foreground"}`}>{l}</span>
            </div>
          ))}
        </div>
        <div className={`absolute top-4 left-0 w-full h-0.5 -z-10 ${isRefunded ? "bg-red-600/30" : "bg-green-600/30"}`} />
      </div>
      {isRefunded ? (
        <div className="p-3 rounded-lg bg-red-600/10 border border-red-600/30">
          <p className="text-sm font-semibold text-red-400 uppercase tracking-wide">{msg}</p>
          {note && <p className="text-xs text-muted-foreground mt-2 pt-2 border-t border-red-600/20">{note}</p>}
          {isRefunded && isPaystackRefund && <a href="https://support.paystack.com/en/articles/2127106" target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs font-semibold text-red-400 underline underline-offset-2 hover:text-red-300">Read Paystack refund policy</a>}
        </div>
      ) : (
        <div className="p-3 rounded-lg bg-green-600/10 border border-green-600/30">
          <p className="text-sm font-medium">{msg}</p>
          {note && <p className="text-xs text-muted-foreground mt-2 pt-2 border-t border-green-600/20">{note}</p>}
        </div>
      )}
      {/* Report is only allowed for delivered orders */}
      {orderStatus === "delivered" && !complaintStatus && isReportedOrder && <AlreadyReportedButton full />}
      {orderStatus === "delivered" && !complaintStatus && !isReportedOrder && (
        <Button 
          variant="outline" 
          size="sm" 
          className="w-full border-yellow-600/50 text-yellow-600 hover:bg-yellow-600/10"
          onClick={() => onReportClick(order)}
        >
          <MessageCircle className="h-4 w-4 mr-2" />
          Only tap on this Report: If it Shows <br />Delivered but you have not received it
        </Button>
      )}
      
      {/* Static status box — always shown when a complaint exists */}
      {complaintStatus && complaintStatus !== "resolved" && (
        <div className="space-y-3">
          <div className="p-3 rounded-lg bg-blue-600/10 border border-blue-600/30 flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-medium text-blue-400">
                Report has been sent — we are working on it
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Status: {complaintStatus === "in-progress" ? "In Progress" : "Pending"}
              </p>
            </div>
            {pendingNotes > 0 && (
              <span className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded-full px-2 py-0.5">
                {pendingNotes} question{pendingNotes > 1 ? "s" : ""} from support
              </span>
            )}
          </div>
          {/* Thread: always mounted (to detect notes), only visible when admin has notes */}
          {complaintId && (
            <div className={totalNotes > 0 ? "rounded-lg border border-border bg-card/50 p-3" : "hidden"}>
              <ComplaintNotesThread
                complaintId={complaintId}
                isAdmin={false}
                onPendingCountChange={setPendingNotes}
                onTotalNotesChange={setTotalNotes}
              />
            </div>
          )}
          <DeliveryEvidence evidence={complaintEvidence} />
        </div>
      )}

      {complaintStatus === "resolved" && (
        <div className="space-y-3">
          <div className="p-3 rounded-lg bg-green-600/10 border border-green-600/30 flex items-start justify-between gap-2">
            <p className="text-sm font-medium text-green-400">
              Your complaint has been resolved
            </p>
            {pendingNotes > 0 && (
              <span className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded-full px-2 py-0.5">
                {pendingNotes} question{pendingNotes > 1 ? "s" : ""} from support
              </span>
            )}
          </div>
          {complaintId && (
            <div className={totalNotes > 0 ? "rounded-lg border border-border bg-card/50 p-3" : "hidden"}>
              <ComplaintNotesThread
                complaintId={complaintId}
                isAdmin={false}
                onPendingCountChange={setPendingNotes}
                onTotalNotesChange={setTotalNotes}
              />
            </div>
          )}
          <DeliveryEvidence evidence={complaintEvidence} />
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="relative">
        <div className="flex justify-between">
          {labels.map((l, i) => {
            const n = i + 1;
            // For mashup/mtn_mashup at delivered (step 3), show check mark instead of loader
            const isMashupDelivered = (order.network === "mashup" || order.network === "mtn_mashup") && step === 3 && n === step;
            const icon = n < step ? <Check className="h-4 w-4 text-green-400" /> : n === step && !isMashupDelivered ? <Loader2 className="h-4 w-4 text-primary animate-spin" /> : n === step && isMashupDelivered ? <Check className="h-4 w-4 text-green-400" /> : <Clock className="h-4 w-4 text-muted-foreground" />;
            return (
              <div key={i} className="flex flex-col items-center flex-1">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center ${n < step ? "bg-green-600/20" : n === step ? isMashupDelivered ? "bg-green-600/20" : "bg-primary/20 border border-primary/50" : "bg-muted"}`}>{icon}</div>
                <span className={`text-xs text-center mt-1 ${n === step ? isMashupDelivered ? "text-green-400 font-medium" : "text-primary font-medium" : "text-muted-foreground"}`}>{l}</span>
              </div>
            );
          })}
        </div>
        <div className="absolute top-4 left-0 w-full h-0.5 bg-muted -z-10">
          <div className="h-full bg-primary transition-all duration-500" style={{ width: `${((step - 1) / 3) * 100}%` }} />
        </div>
      </div>
      <div className="p-3 rounded-lg bg-primary/5 border border-primary/20">
        <p className="text-sm font-medium">{msg}</p>
        {note && <p className="text-xs text-muted-foreground mt-2 pt-2 border-t border-primary/20">{note}</p>}

      </div>
    </div>
  );
};

// ─����─────────────────────────────────�����──────────��� Spin Wheel Popup (unchanged) ──
export interface SpinWheelPopupProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  config: {
    enabled: boolean;
    default_network: Network;
    payment_required: boolean;
    payment_amount: number;
    segments: SpinSegment[];
    chance_2gb?: number;
    chance_1gb?: number;
    chance_extra_spin?: number;
    auto_disable_enabled?: boolean;
    auto_disable_order_limit?: number;
    current_spin_orders?: number;
    display_spin_orders?: number;
 eligibility_mode?: "unrestricted" | "order_count" | "order_amount" | "order_gb";
  eligibility_period?: "day" | "week";
  minimum_order_count?: number;
  minimum_order_amount?: number;
  minimum_order_gb?: number;
  } | null;
  }

type SpinPhase = "idle" | "freewheeling" | "decelerating";

interface SpinDraw {
  draw_id: string;
  segment_index: number;
  segment: SpinSegment;
  prize_gb: number | null;
  won: boolean;
}

export const SpinWheelPopup = ({ open, onOpenChange, config }: SpinWheelPopupProps) => {
  const { toast } = useToast();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);

  // Animation state in refs (avoids re‑renders in rAF)
  const phaseRef = useRef<SpinPhase>("idle");
  const angleRef = useRef(0);      // current wheel rotation (degrees)
  const velocityRef = useRef(0);   // deg/frame during freewheeling
  const targetRef = useRef(0);     // final angle for deceleration
  const winIdxRef = useRef(-1);
  const lastTickRef = useRef(0);
  const drawRef = useRef<SpinDraw | null>(null); // result decided by the server
  const [drawLoading, setDrawLoading] = useState(false);

  const [phase, setPhase] = useState<SpinPhase>("idle");
  const [winningIdx, setWinningIdx] = useState<number | null>(null);

  // Phone / spins
  const [phone, setPhone] = useState("");
  const [phoneConfirmed, setPhoneConfirmed] = useState(false);
  const [eligibility, setEligibility] = useState<{ eligible: boolean; order_count: number; order_amount: number; order_gb: number } | null>(null);
  const [eligibilityLoading, setEligibilityLoading] = useState(false);
  const [spinCount, setSpinCount] = useState(0);
  const [cooldownMs, setCooldownMs] = useState(0);

  // Result / prize
  const [successGb, setSuccessGb] = useState(0);
  const [resultMsg, setResultMsg] = useState("");
  const [claimLoading, setClaimLoading] = useState(false);
  const [showWinBanner, setShowWinBanner] = useState(false);
  const [wonGbForBanner, setWonGbForBanner] = useState(0);

  // Payment
  const [paymentLoading, setPaymentLoading] = useState(false);

  // Segments (after shuffle & weight adjustment)
  const [segments, setSegments] = useState<SpinSegment[]>([]);

  const selectedNetwork = config?.default_network ?? "mtn";
  const paymentRequired = config?.payment_required ?? true;
  const eligibilityPeriod = config?.eligibility_period === "week" ? "this week" : "today";
const eligibilityMessage = config?.eligibility_mode === "order_count" && (config.minimum_order_count ?? 0) > 0
 ? `Complete ${config.minimum_order_count} order${config.minimum_order_count === 1 ? "" : "s"} ${eligibilityPeriod} before spinning.`
 : config?.eligibility_mode === "order_amount" && (config.minimum_order_amount ?? 0) > 0
 ? `Buy at least GHC ${Number(config.minimum_order_amount).toFixed(2)} ${eligibilityPeriod} before spinning.`
 : config?.eligibility_mode === "order_gb" && (config.minimum_order_gb ?? 0) > 0
 ? `Order at least ${Number(config.minimum_order_gb)}GB or have a total of ${Number(config.minimum_order_gb)}GB in orders ${eligibilityPeriod} before spinning.`
 : "Meet the Spin to Win requirement below before spinning.";

  // Same order as spin_config.segments so the server's segment_index lines up
  const segs = segments;

  // Variable segment angles
  const segAngles = useMemo(() => {
    const a: number[] = [];
    let used = 0, gbCount = 0;
    segs.forEach(s => {
      if (s.type === "gb" && typeof s.value === "number") {
        const gb = s.value;
        const angle = FIXED_ANGLES[gb] || 15;
        a.push(angle);
        used += angle;
        gbCount++;
      } else {
        a.push(0);
      }
    });
    const remaining = 360 - used;
    const normalCount = segs.length - gbCount;
    const normalAngle = normalCount > 0 ? remaining / normalCount : 0;
    return a.map(angle => angle === 0 ? normalAngle : angle);
  }, [segs]);

  // Cumulative start angles
  const segStarts = useMemo(() => {
    let cum = 0;
    return segAngles.map(a => { const s = cum; cum += a; return s; });
  }, [segAngles]);

  // ── Reset when dialog opens ──
  useEffect(() => {
    if (!open) return;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    phaseRef.current = "idle";
    angleRef.current = 0;
    velocityRef.current = 0;
    winIdxRef.current = -1;
    lastTickRef.current = 0;
    setPhase("idle");
    setWinningIdx(null);
    setPhone(""); setPhoneConfirmed(false); setEligibility(null);
    setSpinCount(0); setCooldownMs(0);
    setSuccessGb(0); setResultMsg("");
    setShowWinBanner(false); setWonGbForBanner(0);

    drawRef.current = null;
    setDrawLoading(false);
    setSegments(config?.segments ?? []);
  }, [open]);

  // ── Cooldown ticker (free spins) ──
  useEffect(() => {
    if (!phoneConfirmed || paymentRequired) return;
    const tick = () => setCooldownMs(getCooldownRemaining(phone));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [phoneConfirmed, phone, paymentRequired]);

  // ── Draw wheel with variable segments ──
  const draw = useCallback((rotDeg: number, hlIdx: number | null) => {
    const canvas = canvasRef.current;
    if (!canvas || segs.length === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const sz = canvas.width, cx = sz / 2, cy = sz / 2, R = sz / 2 - 8;
    ctx.clearRect(0, 0, sz, sz);

    for (let i = 0; i < segs.length; i++) {
      const saDeg = rotDeg + segStarts[i];
      const eaDeg = saDeg + segAngles[i];
      const sa = saDeg * Math.PI / 180;
      const ea = eaDeg * Math.PI / 180;
      const ma = saDeg + segAngles[i] / 2;
      const midRad = ma * Math.PI / 180;
      const hl = hlIdx === i;

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, R, sa, ea);
      ctx.closePath();
      ctx.fillStyle = hl ? "#FFD700" : WHEEL_COLORS[i % WHEEL_COLORS.length];
      ctx.fill();
      ctx.strokeStyle = hl ? "#fff" : "rgba(255,255,255,0.45)";
      ctx.lineWidth = hl ? 2.5 : 1;
      ctx.stroke();

      // Text
      ctx.save();
      ctx.translate(cx + R * 0.65 * Math.cos(midRad), cy + R * 0.65 * Math.sin(midRad));
      ctx.rotate(midRad + Math.PI / 2);
      let l1 = "", l2 = "";
      const seg = segs[i];
      if (seg.type === "gb") { l1 = `${seg.value}GB`; l2 = "Data"; }
      else if (seg.type === "extra_spin") { l1 = "+1"; l2 = "Spin"; }
      else {
        const ws = seg.label.split(" ");
        const h = Math.ceil(ws.length / 2);
        l1 = ws.slice(0, h).join(" ").slice(0, 9);
        l2 = ws.slice(h).join(" ").slice(0, 9);
      }
      const fs = Math.max(7, Math.min(13, sz / 8));
      ctx.font = `bold ${fs}px sans-serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0,0,0,0.85)"; ctx.shadowBlur = 4;
      ctx.fillStyle = "#fff";
      ctx.fillText(l1, 0, -fs * 0.7);
      ctx.fillText(l2, 0, fs * 0.7);
      ctx.restore();
    }
    // Center knob
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.1, 0, Math.PI * 2);
    const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.1);
    gr.addColorStop(0, "#fff"); gr.addColorStop(1, "#bbb");
    ctx.fillStyle = gr; ctx.fill();
    ctx.strokeStyle = "#333"; ctx.lineWidth = 1.5; ctx.stroke();
  }, [segs, segStarts, segAngles]);

  useEffect(() => { draw(angleRef.current, winningIdx); }, [draw, winningIdx]);

  // ── Find segment closest to the pointer (270°) given final rotation ──
  const getSegmentUnderPointer = useCallback((finalAngle: number): number => {
    let bestIdx = 0, bestDist = Infinity;
    for (let i = 0; i < segs.length; i++) {
      const segCenter = segStarts[i] + segAngles[i] / 2;
      const canvasAngle = ((segCenter + finalAngle) % 360 + 360) % 360;
      const dist = Math.min(Math.abs(canvasAngle - 270), 360 - Math.abs(canvasAngle - 270));
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    return bestIdx;
  }, [segs, segStarts, segAngles]);

  // ── Finalise spin ──
  const finaliseSpin = useCallback(() => {
    const spin = drawRef.current;
    const winner = spin ? spin.segment_index : getSegmentUnderPointer(angleRef.current);
    winIdxRef.current = winner;
    setWinningIdx(winner);
    draw(angleRef.current, winner);

    phaseRef.current = "idle";
    setPhase("idle");

    const seg = spin?.segment ?? segs[winner];
    const prizeGb = spin?.won ? Number(spin.prize_gb) : 0;

    if (seg.type === "extra_spin") {
      const newCount = spinCount;
      setSpinCount(newCount + 1);
      if (!paymentRequired) {
        localStorage.setItem(getSpinCountKey(phone), String(newCount + 1));
      }
      sounds.win();
      setResultMsg("🎁 Extra Spin! +1 added!");
      toast({ title: "Extra spin!", description: "You earned an extra spin!" });
    } else if (prizeGb > 0) {
      sounds.win();
      setSuccessGb(prizeGb);
      setResultMsg(`���� You won ${seg.value}GB!`);

      setSpinCount(0);
      if (!paymentRequired) {
        localStorage.removeItem(getSpinCountKey(phone));
        localStorage.setItem(getSpinCooldownKey(phone), String(Date.now() + SPIN_COOLDOWN_MS));
      }
    } else {
      sounds.noWin();
      const newCount = spinCount - 1;
      setSpinCount(newCount);
      if (!paymentRequired) {
        if (newCount === 0) {
          localStorage.setItem(getSpinCooldownKey(phone), String(Date.now() + SPIN_COOLDOWN_MS));
          localStorage.removeItem(getSpinCountKey(phone));
        } else {
          localStorage.setItem(getSpinCountKey(phone), String(newCount));
        }
      }
      setResultMsg(seg.label || "Better luck next time!");
    }
  }, [spinCount, paymentRequired, phone, segs, draw, toast, getSegmentUnderPointer]);

  // ── rAF loop ──
  const runLoop = useCallback(() => {
    const loop = () => {
      if (phaseRef.current === "idle") return;

      if (phaseRef.current === "freewheeling") {
        angleRef.current += velocityRef.current;
        if (angleRef.current - lastTickRef.current >= 30) {
          sounds.tick();
          lastTickRef.current = angleRef.current;
        }
        draw(angleRef.current, null);
        rafRef.current = requestAnimationFrame(loop);
      } else if (phaseRef.current === "decelerating") {
        const remaining = targetRef.current - angleRef.current;
        if (remaining <= 0.08) {
          angleRef.current = targetRef.current;
          finaliseSpin();
          return;
        }
        const step = Math.max(0.12, remaining * 0.045);
        angleRef.current += step;
        if (angleRef.current - lastTickRef.current >= 18) {
          sounds.slowTick();
          lastTickRef.current = angleRef.current;
        }
        draw(angleRef.current, null);
        rafRef.current = requestAnimationFrame(loop);
      }
    };
    rafRef.current = requestAnimationFrame(loop);
  }, [draw, finaliseSpin]);

  // ── Spin button ──
  const handleSpin = useCallback(async () => {
    if (phaseRef.current !== "idle" || segs.length === 0 || drawLoading) return;
    if (spinCount <= 0) { toast({ title: "No spins left", variant: "destructive" }); return; }
    if (config?.eligibility_mode !== "unrestricted" && eligibility?.eligible !== true) { toast({ title: "Not eligible yet", description: eligibilityMessage, variant: "destructive" }); return; }
    if (!paymentRequired && cooldownMs > 0) return;
    
    // Validate phone number for spin wheel - must be MTN
    if (!isValidPhoneLength(phone)) {
      toast({ title: "Invalid phone number", description: "Please enter exactly 10 digits", variant: "destructive" });
      return;
    }
    
    const detectedNetwork = detectNetwork(phone);
    if (detectedNetwork === "unknown") {
      toast({ title: "Invalid phone prefix", description: "Please check your phone number. The prefix is not recognized.", variant: "destructive" });
      return;
    }
    
    if (detectedNetwork !== "mtn") {
      toast({ title: "MTN Only", description: "The spin wheel is only available for MTN phone numbers. Your number appears to be " + detectedNetwork.toUpperCase() + ".", variant: "destructive" });
      return;
    }

    setSuccessGb(0); setResultMsg(""); setShowWinBanner(false); setWonGbForBanner(0);
    setWinningIdx(null);
    drawRef.current = null;

    setDrawLoading(true);
    let spin: SpinDraw | undefined;
    try {
      const { data, error } = await supabase.rpc("spin_wheel_draw", { p_phone: phone });
      if (error) {
        toast({ title: "Cannot spin", description: scrubProviderNames(String(error.message ?? "")), variant: "destructive" });
        return;
      }
      spin = (Array.isArray(data) ? data[0] : data) as SpinDraw | undefined;
    } finally {
      setDrawLoading(false);
    }
    if (!spin || spin.segment_index < 0 || spin.segment_index >= segs.length) {
      toast({ title: "Cannot spin", description: "The spin could not be started. Please try again.", variant: "destructive" });
      return;
    }
    drawRef.current = spin;

    velocityRef.current = 18;
    lastTickRef.current = angleRef.current;
    phaseRef.current = "freewheeling";
    setPhase("freewheeling");
    runLoop();
  }, [segs, spinCount, paymentRequired, cooldownMs, toast, runLoop, phone, drawLoading, config, eligibility, eligibilityMessage]);

  // ── Stop button: ease onto the segment the server already chose ──
  const handleStop = useCallback(() => {
    if (phaseRef.current !== "freewheeling") return;
    const spin = drawRef.current;
    if (!spin || spin.segment_index < 0 || spin.segment_index >= segs.length) {
      phaseRef.current = "idle";
      setPhase("idle");
      toast({ title: "Spin error", description: "Could not land the wheel. Please try again.", variant: "destructive" });
      return;
    }
    const chosenIdx = spin.segment_index;
    const segCentre = segStarts[chosenIdx] + segAngles[chosenIdx] / 2;
    const targetMod = ((270 - segCentre) % 360 + 360) % 360;
    const currentMod = ((angleRef.current % 360) + 360) % 360;
    const delta = ((targetMod - currentMod) % 360 + 360) % 360;
    const extraTurns = 360 * 2.5;
    targetRef.current = angleRef.current + delta + extraTurns;
    winIdxRef.current = chosenIdx;

    phaseRef.current = "decelerating";
    setPhase("decelerating");
  }, [segs, segStarts, segAngles, toast]);

  // ── Claim prize ──
  const handleClaim = async () => {
    if (!successGb || !phone) return;
    setClaimLoading(true);
    const gb = successGb;
    try {
      await assertNumbersNotBlocked([phone]);
    } catch (blockedErr: any) {
      toast({ title: "Number blocked", description: scrubProviderNames(String(blockedErr.message ?? "")), variant: "destructive" });
      setClaimLoading(false);
      return;
    }
    try {
      const { data, error } = await supabase.rpc("create_spin_order", {
        p_phone: phone, p_network: "mtn", p_size_gb: gb, p_package_id: null,
      });
      if (error) throw error;
      
      // Increment spin order count for auto-disable feature
      if (config?.auto_disable_enabled) {
        await supabase.rpc("increment_spin_orders");
      }

      supabase.functions.invoke("agent-purchase", {
        body: { storeName: "cheap bundles", reference: "9795", network: selectedNetwork, sizeGb: gb, phone },
      }).catch(() => { });

      setWonGbForBanner(gb);
      setShowWinBanner(true);
    } catch {
      setWonGbForBanner(gb);
      setShowWinBanner(true);
      toast({ title: "���️ Prize registered", description: `${gb}GB will be processed shortly.` });
    } finally {
      setClaimLoading(false);
      setSuccessGb(0);
      setWinningIdx(null);
    }
  };

  // ── Payment & free spins ──
  const handlePay = async () => {
    if (!isValidPhone(phone)) { toast({ title: "Invalid phone", description: "Enter 10 digits", variant: "destructive" }); return; }
    if (!config?.payment_amount) { toast({ title: "Invalid amount", description: "Payment amount not set", variant: "destructive" }); return; }
    
    setPaymentLoading(true);
    try {
      await assertNumbersNotBlocked([phone]);
      const payloadBody = {
        amount: config.payment_amount,
        email: `player_${phone}@spin.dataplug.store`,
        phone: phone,
        callback_url: `${window.location.origin}/packages`,
        metadata: { 
          type: "spin_wheel", 
          phone: phone, 
          network: selectedNetwork || "mtn"
        }
      };
      
      console.log("[v0] Payment payload:", payloadBody);
      
      const res = await supabase.functions.invoke("initialize-payment", {
        body: payloadBody,
      });
      
      console.log("[v0] Payment response:", res);
      
      if (res.error) throw new Error(res.error.message);
      if (!res.data?.authorization_url) throw new Error("No authorization URL in response");
      
      sessionStorage.setItem("pending_spin_payment", res.data.reference);
      sessionStorage.setItem("pending_spin_phone", phone);
      window.location.href = res.data.authorization_url;
    } catch (e: any) { 
      console.error("[v0] Payment error:", e);
      toast({ title: "Payment error", description: scrubProviderNames(String(e.message ?? "")), variant: "destructive" }); 
    }
    finally { setPaymentLoading(false); }
  };

  // Verify pending payment on open
  useEffect(() => {
    if (!open || !paymentRequired) return;
    const ref = sessionStorage.getItem("pending_spin_payment");
    if (!ref) return;
    const savedPhone = sessionStorage.getItem("pending_spin_phone") || "";
    setPaymentLoading(true);
    supabase.functions.invoke("verify-payment", { body: { reference: ref } })
      .then(({ data }) => {
        if (data?.grant_spins) {
          const n = data.spins || 2;
          setSpinCount(n);
          if (savedPhone) { setPhone(savedPhone); setPhoneConfirmed(true); }
          toast({ title: "Payment confirmed!", description: `You have ${n} spins!` });
          sessionStorage.removeItem("pending_spin_payment");
          sessionStorage.removeItem("pending_spin_phone");
        }
      })
      .finally(() => setPaymentLoading(false));
  }, [open]);

  // Check for recent orders (within 30 minutes)
  const [recentOrderBlock, setRecentOrderBlock] = useState(false);
  const [checkingOrder, setCheckingOrder] = useState(false);

  const handlePhoneConfirm = async () => {
    if (!isValidPhone(phone)) { toast({ title: "Invalid number", description: "Enter 10 digits", variant: "destructive" }); return; }
    
    setCheckingOrder(true);
    const { data: eligibilityData, error: eligibilityError } = await supabase.rpc("check_spin_eligibility", { p_phone: phone, p_mode: config?.eligibility_mode ?? "unrestricted", p_period: config?.eligibility_period ?? "day", p_minimum_count: config?.minimum_order_count ?? 0, p_minimum_amount: config?.minimum_order_amount ?? 0, p_minimum_gb: config?.minimum_order_gb ?? 0 });
    if (eligibilityError) { toast({ title: "Eligibility check failed", description: scrubProviderNames(String(eligibilityError.message ?? "")), variant: "destructive" }); setCheckingOrder(false); return; }
    const verifiedEligibility = eligibilityData as { eligible: boolean; order_count: number; order_amount: number; order_gb: number };
    setEligibility(verifiedEligibility);
    if (!verifiedEligibility.eligible) { toast({ title: "Not eligible yet", description: eligibilityMessage, variant: "destructive" }); setCheckingOrder(false); return; }

    // Only eligible users are subject to the recent-order cooldown.
    try {
      const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000).toISOString();
      const { data: recentAt } = await supabase.rpc("phone_recent_order_at", { p_phone: phone, p_since: thirtyMinutesAgo });
      const recentOrders = recentAt ? [{ created_at: recentAt as string }] : [];
      if (recentOrders && recentOrders.length > 0) {
        const orderTime = new Date(recentOrders[0].created_at);
        const timeSince = Math.round((Date.now() - orderTime.getTime()) / 60000);
        const remaining = 30 - timeSince;
        setRecentOrderBlock(true);
        toast({ title: "Please wait", description: `You made an order ${timeSince} minute${timeSince !== 1 ? "s" : ""} ago. Please wait ${remaining} more minute${remaining !== 1 ? "s" : ""} before spinning.`, variant: "destructive" });
        setCheckingOrder(false);
        return;
      }
    } catch (err) {
      console.error("Error checking recent orders:", err);
    }
    setCheckingOrder(false);
    
    if (!paymentRequired) {
      const stored = parseInt(localStorage.getItem(getSpinCountKey(phone)) || "0", 10);
      setSpinCount(stored);
    }
    setPhoneConfirmed(true);
  };

  const handleGetFreeSpins = () => {
    if (getCooldownRemaining(phone) > 0) { toast({ title: "Cooldown active", variant: "destructive" }); return; }
    setSpinCount(2);
    localStorage.setItem(getSpinCountKey(phone), "2");
  };

  if (!config) return null;

  const SZ = 300;
  const isFreewheeling = phase === "freewheeling";
  const isDecelerating = phase === "decelerating";
  const isIdle = phase === "idle";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="w-full max-w-sm mx-auto border-purple-500/30 overflow-y-auto"
        style={{ maxHeight: "92vh", background: "linear-gradient(160deg,#100025 0%,#2a005a 55%,#100025 100%)", color: "#fff" }}
      >
        <DialogHeader>
          <DialogTitle className="text-xl font-black text-center text-white">🎡 Spin &amp; Win Data!</DialogTitle>
          <DialogDescription className="text-center text-purple-300 text-xs">
            {paymentRequired ? `Pay GHC${config.payment_amount} for 2 spins` : "Free — 2 spins every 8 hours per number"}
          </DialogDescription>
          <div className="rounded-lg border border-yellow-300/30 bg-yellow-400/10 px-3 py-2 text-center text-xs text-yellow-100">{eligibilityMessage}{eligibility && config.eligibility_mode === "order_count" ? ` Progress: ${eligibility.order_count}/${config.minimum_order_count ?? 0} completed orders.` : eligibility && config.eligibility_mode === "order_amount" ? ` Progress: GHC ${Number(eligibility.order_amount).toFixed(2)}/GHC ${Number(config.minimum_order_amount ?? 0).toFixed(2)}.` : eligibility && config.eligibility_mode === "order_gb" ? ` Progress: ${Number(eligibility.order_gb)}GB/${Number(config.minimum_order_gb ?? 0)}GB.` : ""}</div>
        </DialogHeader>

        <div className="space-y-3 pb-2">
          <div className="text-center">
            <p className="text-xs text-purple-400 uppercase tracking-widest">Prize Network</p>
            <p className={`text-2xl font-black mt-0.5 ${networkConfig[selectedNetwork]?.color}`}>{networkConfig[selectedNetwork]?.label}</p>
          </div>

          <div>
            <Label className="text-purple-200 text-xs mb-1 block">Phone number (10 digits)</Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  placeholder="0501234567"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  className="bg-white/10 text-white border-white/20 placeholder:text-white/30 text-sm pr-8"
                  disabled={phoneConfirmed}
                />
                {phone && !phoneConfirmed && (
                  <button
                    type="button"
                    onClick={() => setPhone("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-white/50 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              {phoneConfirmed ? (
                <Button 
                  onClick={() => {
                    setPhone("");
                    setPhoneConfirmed(false);
                    setSpinCount(0);
                    setCooldownMs(0);
                    setSuccessGb(0);
                    setResultMsg("");
                    setShowWinBanner(false);
                  }} 
                  variant="outline" 
                  className="shrink-0 text-sm px-3 bg-white/10 border-white/20 text-white hover:bg-white/20"
                >
                  Clear
                </Button>
              ) : (
                <Button onClick={handlePhoneConfirm} disabled={!isValidPhone(phone) || checkingOrder} className="bg-purple-600 hover:bg-purple-700 shrink-0 text-sm px-3">
                  {checkingOrder ? <Loader2 className="h-4 w-4 animate-spin" /> : "OK"}
                </Button>
              )}
            </div>
            <NetworkIndicator phone={phone} />
          </div>

          {phoneConfirmed && !paymentRequired && cooldownMs > 0 && (
            <div className="rounded-lg bg-orange-900/40 border border-orange-500/40 p-3 text-center">
              <p className="text-orange-300 text-sm font-bold">⏳ Cooldown Active</p>
              <p className="font-mono text-white text-lg font-black">{formatCountdown(cooldownMs)}</p>
              <p className="text-orange-300/70 text-xs mt-1">2 free spins every 8 hours per number</p>
            </div>
          )}

          {phoneConfirmed && spinCount > 0 && (
            <div className="text-center">
              <Badge className="bg-yellow-500 text-black font-black px-4 py-1">🎲 {spinCount} spin{spinCount !== 1 ? "s" : ""} left</Badge>
            </div>
          )}

          {phoneConfirmed && spinCount === 0 && isIdle && cooldownMs === 0 && !showWinBanner && (
            paymentRequired ? (
              <Button onClick={handlePay} disabled={paymentLoading} className="w-full bg-green-600 hover:bg-green-700 font-bold">
                {paymentLoading ? <Loader2 className="animate-spin mr-2 h-4 w-4" /> : <Gift className="mr-2 h-4 w-4" />}
                Pay GHC{config.payment_amount} for 2 Spins
              </Button>
            ) : (
              <Button onClick={handleGetFreeSpins} className="w-full bg-green-600 hover:bg-green-700 font-bold">
                <Gift className="mr-2 h-4 w-4" />Get 2 Free Spins
              </Button>
            )
          )}

          {/* ── WHEEL ── */}
          <div className="flex flex-col items-center gap-0 select-none">
            <div style={{ width: 0, height: 0, borderLeft: "13px solid transparent", borderRight: "13px solid transparent", borderTop: "22px solid #ef4444", filter: "drop-shadow(0 2px 8px rgba(239,68,68,0.9))", zIndex: 10 }} />
            <canvas
              ref={canvasRef} width={SZ} height={SZ}
              style={{ borderRadius: "50%", maxWidth: "100%", display: "block", boxShadow: "0 0 40px rgba(168,85,247,0.5), 0 0 80px rgba(168,85,247,0.18)" }}
            />
          </div>

          {/* ── Controls ── */}
          {phoneConfirmed && !showWinBanner && (
            <div className="flex gap-2">
              {isFreewheeling && (
                <Button onClick={handleStop} className="flex-1 bg-red-600 hover:bg-red-700 font-black text-lg animate-pulse">
                  ⏹ STOP!
                </Button>
              )}
              {isDecelerating && (
                <Button disabled className="flex-1 bg-gray-700 text-gray-300 font-bold">
                  <Loader2 className="animate-spin mr-2 h-4 w-4" />Landing…
                </Button>
              )}
              {isIdle && successGb > 0 && (
                <Button onClick={handleClaim} disabled={claimLoading} className="flex-1 bg-yellow-500 hover:bg-yellow-400 text-black font-black">
                  {claimLoading ? <Loader2 className="animate-spin mr-2 h-4 w-4" /> : <Trophy className="mr-2 h-4 w-4" />}
                  Claim {successGb}GB!
                </Button>
              )}
              {isIdle && successGb === 0 && spinCount > 0 && (
                <Button onClick={handleSpin} disabled={drawLoading || (!paymentRequired && cooldownMs > 0)} className="flex-1 bg-gradient-to-r from-pink-600 to-purple-700 hover:from-pink-700 hover:to-purple-800 font-black text-lg">
                  {drawLoading ? <Loader2 className="animate-spin h-5 w-5" /> : "🎲 SPIN"}
                </Button>
              )}
            </div>
          )}

          {isIdle && resultMsg && successGb === 0 && !showWinBanner && (
            <div className="text-center font-bold text-base bg-black/30 rounded-lg p-3 border border-white/10">{resultMsg}</div>
          )}

          {showWinBanner && (
            <div className="rounded-xl bg-gradient-to-br from-yellow-400/20 to-green-500/20 border-2 border-yellow-400/60 p-4 space-y-3">
              <div className="text-center space-y-1">
                <p className="text-3xl font-black text-yellow-300">🎉 Order Placed!</p>
                <p className="text-white text-sm font-medium">Your <strong className="text-yellow-300">{wonGbForBanner}GB</strong> prize has been ordered for:</p>
                <p className="font-mono font-black text-xl text-yellow-200 bg-black/30 rounded px-3 py-1">{phone}</p>
              </div>
              <div className="bg-black/30 rounded-lg p-3 text-xs text-purple-200 space-y-1.5 leading-relaxed">
                <p>✅ Your data bundle is being processed and will be delivered to <strong className="text-white">{phone}</strong> shortly.</p>
                <p>📍 To track your order, scroll up to <strong className="text-white">"Track Your Order"</strong> and enter:</p>
                <p className="font-mono bg-white/10 rounded px-2 py-1.5 text-white text-center text-sm tracking-wider">{phone}</p>
                <p className="text-purple-300">Delivery typically takes 30–150 minutes. You'll receive an SMS when it's done.</p>
              </div>
              <Button variant="outline" onClick={() => onOpenChange(false)} className="w-full border-white/20 text-white hover:bg-white/10 text-sm">
                ✕ Close &amp; Track My Order
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

// ���������─────────────────────���──�����───────────────────────── Packages Page (UPDATED: phone search strips spaces) ─���
const Packages = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();
  const navigate = useNavigate();
  const { user: authUser, isAgent, hasPendingAgentStore } = useAuth();

  // Agent store ID — when an agent buys from the Packages page their order must be
  // attributed to their store so that refunds correctly credit their agent wallet.
  const [agentStoreIdForPayment, setAgentStoreIdForPayment] = useState<string | null>(null);
  const [customerWalletId, setCustomerWalletId] = useState<string | null>(null);
  useEffect(() => {
    if (!authUser) { setCustomerWalletId(null); return; }
    supabase.from("customers").select("id").eq("user_id", authUser.id).maybeSingle().then(({ data }) => setCustomerWalletId(data?.id ?? null));
  }, [authUser]);
  useEffect(() => {
    if (!authUser || !isAgent || hasPendingAgentStore) {
      setAgentStoreIdForPayment(null);
      return;
    }
    supabase
      .from("agent_stores")
      .select("id")
      .eq("user_id", authUser.id)
      .eq("approved", true)
      .maybeSingle()
      .then(({ data }) => {
        setAgentStoreIdForPayment(data?.id ?? null);
      });
  }, [authUser, isAgent, hasPendingAgentStore]);

  const [showLoginRequired, setShowLoginRequired] = useState(false);
  const openPackageCheckout = useCallback((pkg: DataPackage) => {
  if (!authUser) {
    setShowLoginRequired(true);
    return;
  }
  if (isAgent && agentStoreIdForPayment) {
    toast({ title: "Buy data from your dashboard", description: "Approved agents must purchase data from the Buy Data tab in the Agent Dashboard." });
    navigate("/agent");
    return;
  }
  setPaymentPkg(pkg);
  }, [authUser, isAgent, agentStoreIdForPayment, navigate, toast]);
  
  // Paystack returns guests here after a digital-service payment. Verify the reference
  // server-side and keep the confirmation visible instead of leaving the visitor unsure.
  useEffect(() => {
    if (searchParams.get("service_payment") !== "verifying") return;
    const pendingRaw = sessionStorage.getItem("pending_service_payment");
    if (!pendingRaw) return;
    const pending = JSON.parse(pendingRaw) as { reference: string; serviceName?: string; serviceType?: string; privateDeliveryMode?: string; price?: number; phone?: string };
    supabase.functions.invoke("verify-payment", { body: { reference: pending.reference } }).then(async ({ data, error }) => {
      if (error || data?.error) {
        let detail = data?.error || error?.message || "The payment could not be verified yet.";
        try { const body = error?.context ? await error.context.clone().json() : null; detail = body?.error || detail; } catch { /* keep fallback */ }
        toast({ title: "Service payment needs attention", description: detail, variant: "destructive" });
        return;
      }
      sessionStorage.removeItem("pending_service_payment");
      const isPrivateWhatsApp = pending.serviceType === "private_shared" && pending.privateDeliveryMode === "whatsapp";
      if (isPrivateWhatsApp) {
        toast({ title: "Service payment successful", description: "Opening WhatsApp with your private-share purchase details." });
        const whatsappText = encodeURIComponent(`Private service purchase confirmed.\n\nService: ${pending.serviceName || "Digital service"}\nPaid: GHC ${Number(pending.price || 0).toFixed(2)}\nCustomer phone: ${pending.phone || "Not provided"}\nOrder code: ${pending.reference}\n\nPlease process my purchase.`);
        window.location.assign(`https://wa.me/233274467682?text=${whatsappText}`);
      } else {
        toast({ title: "Service payment successful", description: pending.serviceType === "public_shared" ? "Your payment is confirmed. Open the service, then enter your phone number and 4-digit access code to see your login." : "Your private access is ready on this site." });
      }
    });
  }, [searchParams, toast]);

  const [packages, setPackages] = useState<DataPackage[]>([]);
  const [catalogNames, setCatalogNames] = useState<Record<string, string>>({});
  const bmiEnabled = useMtnBmiEnabled();
  const [showApiPrice, setShowApiPrice] = useState(true);
  const [showAgentPrice, setShowAgentPrice] = useState(true);
  const [selectedNetwork, setSelectedNetwork] = useState<Network>(() => {
    const n = searchParams.get("network");
    return n === "mtn" || n === "mtn_express" || n === "airteltigo" || n === "telecel" || n === "mtn_special" || n === "mtn_bmi" || n === "telecel_special" || n === "mashup" || n === "mtn_express_special" || n === "mtn_instant" || n === "mtn_bundles" || n === "mtn_express_bundles" ? n : "mtn";
  });
  const [telecelPackageTab, setTelecelPackageTab] = useState<"cheap" | "special">("cheap");
  const [loading, setLoading] = useState(true);
  const [paymentPkg, setPaymentPkg] = useState<DataPackage | null>(null);
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [searchPerformed, setSearchPerformed] = useState(false);
  const checkingOrderIds = useOrderStatusRefresh(orders, setOrders);
  type PackageCategory = "data" | "afa" | "vouchers" | "services" | "subscription" | "bulk" | "sms" | "products";
  const categoryPaths: Record<PackageCategory, string> = {
    data: "/packages", afa: "/afa-bundles", vouchers: "/instant-data", services: "/services", subscription: "/subscription", bulk: "/bulk-orders", sms: "/bulk-sms", products: "/products",
  };
  const handleStorefrontSectionSelect = (section: "data" | "afa" | "instant" | "services" | "subscription" | "bulk" | "sms" | "products") => {
  if (section === "subscription" && subscriptionComingSoon) {
    setShowSubscriptionComingSoon(true);
    return;
  }
  changeCategory(section === "instant" ? "vouchers" : section);
  };
  const pathCategories: Record<string, PackageCategory> = Object.fromEntries(Object.entries(categoryPaths).map(([category, path]) => [path, category as PackageCategory]));
  const initialCategory = pathCategories[window.location.pathname] ?? "data";
  const [activeCategory, setActiveCategory] = useState<PackageCategory>(initialCategory);
  useEffect(() => {
    const category = pathCategories[window.location.pathname] ?? "data";
    if (category !== activeCategory) setActiveCategory(category);
  }, [searchParams]);

  const changeCategory = (category: PackageCategory) => {
    setActiveCategory(category);
    setSearchParams({}, { replace: false });
    navigate(categoryPaths[category]);
  };

  const [showSpinWheel, setShowSpinWheel] = useState(false);

  useEffect(() => {
    if (searchParams.get("spin") === "true") setShowSpinWheel(true);
  }, [searchParams]);
  const [showBecomeAgent, setShowBecomeAgent] = useState(false);
  const [subscriptionComingSoon, setSubscriptionComingSoon] = useState(false);
  const [showSubscriptionComingSoon, setShowSubscriptionComingSoon] = useState(false);
  const [spinConfig, setSpinConfig] = useState<{
    enabled: boolean; default_network: Network; payment_required: boolean; payment_amount: number; segments: SpinSegment[];
    chance_2gb?: number; chance_1gb?: number; chance_extra_spin?: number;
    auto_disable_enabled?: boolean; auto_disable_order_limit?: number; current_spin_orders?: number; display_spin_orders?: number;
  eligibility_mode?: "unrestricted" | "order_count" | "order_amount"; eligibility_period?: "day" | "week"; minimum_order_count?: number; minimum_order_amount?: number; placement_targets?: string[];
  } | null>(null);
  const [reportDialogOpen, setReportDialogOpen] = useState(false);
  const [reportOrder, setReportOrder] = useState<Order | null>(null);
  
  // Bulk Orders state
  const [bulkNetwork, setBulkNetwork] = useState<Network>("mtn");
  const [bulkRecipients, setBulkRecipients] = useState("");
  const [bulkGlobalSize, setBulkGlobalSize] = useState<number | null>(null);
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const bulkFileInputRef = useRef<HTMLInputElement>(null);

  // Handle bulk payment callback - show success message after returning from Paystack
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("bulk_payment") === "true" && urlParams.get("reference")) {
      toast({
        title: "Bulk Order Placed Successfully!",
        description: "Your orders have been placed. You can track them using the Track Order section.",
        duration: 8000,
      });
      // Clear URL params without reload
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [toast]);

  useEffect(() => {
    cachedQuery("spin_config:storefront", () => supabase.from("spin_config").select("enabled,default_network,payment_required,payment_amount,segments,chance_2gb,chance_1gb,chance_extra_spin,auto_disable_enabled,auto_disable_order_limit,current_spin_orders,display_spin_orders,eligibility_mode,eligibility_period,minimum_order_count,minimum_order_amount,placement_targets").single())
      .then(({ data, error }) => {
        setSpinConfig(error || !data
          ? { enabled: false, default_network: "mtn", payment_required: true, payment_amount: 2, segments: [], chance_2gb: 4, chance_1gb: 9, chance_extra_spin: 12, auto_disable_enabled: false, auto_disable_order_limit: 100, current_spin_orders: 0, display_spin_orders: 0 }
          : { ...data, default_network: data.default_network as Network, segments: (data.segments as SpinSegment[]).filter(s => !(s.type === "gb" && Number(s.value) === 10)) }
        );
      });
    // Load customer-facing pricing display settings
    cachedQuery("app_settings:storefront", () => supabase.from("app_settings").select("show_api_price,show_agent_price").eq("id", 1).single())
      .then(({ data }) => {
        if (data) {

          setShowApiPrice(data.show_api_price !== false);
          setShowAgentPrice(data.show_agent_price !== false);
                  const comingSoon = data.subscription_coming_soon === true;
          setSubscriptionComingSoon(comingSoon);
          if (comingSoon && activeCategory === "subscription") setShowSubscriptionComingSoon(true);
        }
      });
  }, []);

  useEffect(() => {
  supabase.from("network_bundle_catalog" as any).select("network,amount,name,short_name").eq("active", true)
  .then(({ data: rows, error }) => {
    if (error) {
      console.error("[v0] Failed to fetch bundle catalog:", error);
      return;
    }
    const names: Record<string, string> = {};
    for (const row of rows ?? []) {
      const network = row.network === "mtn_express" ? "mtn" : row.network;
      names[`${network}:${Number(row.amount).toFixed(2)}`] = row.name || row.short_name;
    }
    setCatalogNames(names);
  });

  // Fetch packages with caching - include size_gb_text for mtn_mashup packages
  cachedQuery("data_packages:storefront", () => supabase.from("data_packages").select("id,network,size_gb,size_gb_text,bundle_id,price,agent_price,api_price,active,view_count,inactive_note").order("size_gb", { ascending: true }))
      .then(({ data, error }) => {
        if (error) console.error("[v0] Failed to fetch data packages:", error);
        setPackages(filterVisiblePackages(data ?? []));
        setLoading(false);
      });
  }, []);

  // Use cached data for packages with 30-second revalidation
  const { data: cachedPackages, isLoading: packagesLoading } = useCachedData<DataPackage[]>(
    "packages-list",
    async () => {
      const { data, error } = await cachedQuery("data_packages:storefront", () => supabase
        .from("data_packages")
        .select("id,network,size_gb,size_gb_text,bundle_id,price,agent_price,api_price,active,view_count,inactive_note")
        .order("size_gb", { ascending: true }));
      if (error) throw error;
      return filterVisiblePackages(data ?? []);
    },
    { revalidateInterval: 30000, fallbackData: packages }
  );

  // Update packages if cached version is newer
  useEffect(() => {
    if (cachedPackages && cachedPackages.length > 0 && !packagesLoading) {
      setPackages(cachedPackages);
    }
  }, [cachedPackages, packagesLoading]);

  // Poll packages and site config every 5 minutes instead of real-time.
  // This is a public page visited by all guests — WebSocket subscriptions on
  // entire tables (no filter) were the biggest source of Supabase realtime
  // message volume. Packages and site config change rarely, so polling is fine.
  useEffect(() => {
    const refreshPackages = async () => {
      const { data } = await cachedQuery("data_packages:storefront", () => supabase
        .from("data_packages")
        .select("id,network,size_gb,size_gb_text,bundle_id,price,agent_price,api_price,active,view_count,inactive_note")
        .order("size_gb", { ascending: true }));
      if (data) setPackages(filterVisiblePackages(data));
    };

    // TODO: the `site_config` table does not exist in the database, so the periodic
    // refresh was removed. The spin_config query above remains the source of site settings.
    return startVisiblePolling(refreshPackages, 5 * 60 * 1000);
  }, []);

  // Poll non-final orders with backoff (10s -> 30s -> 60s), pause while the tab is
  // hidden, stop once every order is final or after 30 minutes. The effect is keyed
  // on the list of pending order ids so a status change never stacks a second loop.
  const [orderPollingStopped, setOrderPollingStopped] = useState(false);
  const [orderPollRun, setOrderPollRun] = useState(0);
  const pendingOrderKey = useMemo(
    () => orders
      .filter((o) => o.id && !isFinalOrder(o))
      .map((o) => o.id)
      .sort()
      .join(","),
    [orders],
  );
  const fetchOrderStatuses = async (ids: string[]) => {
    const { data: polled } = await supabase.rpc("orders_by_ids_public", { p_ids: ids });
    const data = (polled as any[] | null) ?? null;
    if (data) {
      setOrders((prev) =>
        prev.map((order) => {
          const updated = data.find((d) => d.id === order.id);
          return updated ? { ...order, ...updated } : order;
        })
      );
    }
    return data;
  };
  useEffect(() => {
    setOrderPollingStopped(false);
    if (!pendingOrderKey) return;
    const ids = pendingOrderKey.split(",").filter(Boolean);
    if (ids.length === 0) return;
    const networkById = new Map(orders.map((o) => [o.id, o.network]));
    return startOrderPolling({
      task: async () => {
        const data = await fetchOrderStatuses(ids);
        if (!data) return true;
        return data.some((row) => !isFinalOrder({ ...row, network: row.network ?? networkById.get(row.id) }));
      },
      onExhausted: () => setOrderPollingStopped(true),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingOrderKey, orderPollRun]);
  const refreshOrderStatuses = async () => {
    const ids = pendingOrderKey.split(",").filter(Boolean);
    if (ids.length === 0) { setOrderPollingStopped(false); return; }
    await fetchOrderStatuses(ids);
    setOrderPollRun((n) => n + 1);
  };

  // Fetch Special MTN Mashup pricing
  useEffect(() => {
    const n = searchParams.get("network");
    if (n === "mtn" || n === "mtn_express" || n === "airteltigo" || n === "telecel" || n === "mtn_special" || n === "mtn_bmi" || n === "telecel_special" || n === "mashup" || n === "mtn_express_special" || n === "mtn_instant" || n === "mtn_bundles" || n === "mtn_express_bundles") setSelectedNetwork(n as Network);
  }, [searchParams]);

  useEffect(() => {
    if (!bmiEnabled && selectedNetwork === "mtn_bmi") setSelectedNetwork("mtn");
  }, [bmiEnabled, selectedNetwork]);

  const filtered = useMemo(() => filterPackagesForNetwork(filterMtnBmi(packages, bmiEnabled), selectedNetwork, packageMatchesNetwork), [packages, selectedNetwork, bmiEnabled]);

const searchOrders = async (input?: string) => {
  const searchTerm = input ?? searchQuery;
  if (!searchTerm.trim()) return;

    setSearching(true); setSearchPerformed(true);
    let q = searchTerm.trim();
    // Remove all spaces from the query – so "059 944 9202" becomes "0599449202"
    q = q.replace(/\s/g, "");
    const { data: rpcData, error } = await supabase.rpc("search_orders_public", { p_term: q });
    const data = (rpcData as any[] | null) ?? null;
    if (error || !data) { setOrders([]); setSearching(false); return; }
    const refreshedData = await Promise.all(data.map(async (order: any) => {
    const existingStatuses = [order.order_status, order.status, order.fulfillment_status].map((value) => String(value ?? "").toLowerCase());
    if (existingStatuses.includes("refunded")) return { ...order, order_status: "refunded", status: "refunded", fulfillment_status: "refunded" };
    if (existingStatuses.some((status) => ["delivered", "completed", "failed", "failure", "cancelled", "canceled"].includes(status))) return order;
    const network = String(order.network ?? "").toLowerCase();
    if (network !== "mtn_express" && network !== "atbigtime") return order;
      const { data: checked, error: checkError } = await supabase.functions.invoke("check-order", {
        body: { order_id: order.id },
      });
      if (checkError) console.error("[v0] Order status check failed:", checkError);
      return checked?.order_status ? { ...order, order_status: checked.order_status, fulfillment_status: checked.order_status, status: checked.order_status } : order;
    }));
    // For mtn_mashup and mashup orders, fetch size_gb_text and data_package_id from data_packages
    const enrichedOrders = await Promise.all(refreshedData.map(async (order: any) => {
      if ((order.network === "mtn_mashup" || order.network === "mashup") && order.package_id) {
        const { data: pkg } = await supabase.from("data_packages").select("size_gb_text, bundle_id").eq("id", order.package_id).maybeSingle();
        return { ...order, size_gb_text: pkg?.size_gb_text, bundle_id: pkg?.bundle_id };
      }
      if (isSpecialNetwork(order.network) && order.package_id && !order.size_gb_text) {
        const { data: pkg } = await supabase.from("data_packages").select("size_gb_text").eq("id", order.package_id).maybeSingle();
        return { ...order, size_gb_text: pkg?.size_gb_text };
      }
      return order;
    }));
    
    setOrders(enrichedOrders as Order[]);
    setSearching(false);
  };

  const clearSearch = () => { setSearchQuery(""); setOrders([]); setSearchPerformed(false); };

  const getStatusIcon = (s: string) =>
    s === "refunded" ? <XCircle className="h-4 w-4 text-amber-400" />
      : s === "completed" || s === "paid" ? <CheckCircle className="h-4 w-4 text-green-400" />
        : s === "pending" ? <Clock className="h-4 w-4 text-yellow-400" />
          : <XCircle className="h-4 w-4 text-red-400" />;
  const getStatusText = (s: string) => s === "refunded" ? "Refunded" : s === "completed" || s === "paid" ? "Payment Completed" : s === "pending" ? "Waiting for portal" : s;

  const renderComingSoon = () => (
    <div className="text-center py-16">
      <div className="inline-flex items-center justify-center w-24 h-24 rounded-full bg-primary/10 mb-6"><Rocket className="h-12 w-12 text-primary" /></div>
      <h2 className="text-2xl font-bold text-foreground mb-2">Coming Soon!</h2>
      <p className="text-muted-foreground max-w-md mx-auto">We're working hard to bring you this feature. Stay tuned!</p>
    </div>
  );

  const catIcons: Record<string, React.ReactNode> = {
    data: <Wifi className="h-4 w-4 mr-2" />, afa: <Package className="h-4 w-4 mr-2" />,
    vouchers: <CheckCircle className="h-4 w-4 mr-2" />, services: <Wifi className="h-4 w-4 mr-2" />,
  };
  const catLabels: Record<string, string> = { data: "Cheap Data", afa: "AFA Bundles", vouchers: "Airtime & Data", services: "Services", bulk: "Bulk Orders", sms: "Bulk SMS" };

  return (
    <div className="storefront-readable min-h-screen bg-background">
      <NotificationPopup surface="packages" />
      <Navbar />
      <WhatsAppChannelBanner className="mt-16" />
      <div className="container pt-24 pb-16">
        <h2 className="font-display text-3xl md:text-4xl font-bold text-center mb-2">Our <span className="text-primary">Products</span></h2>
        <p className="text-muted-foreground text-center mb-4">Choose a category and get connected instantly</p>


  <StorefrontSectionCards active={activeCategory === "vouchers" ? "instant" : activeCategory} onSelect={handleStorefrontSectionSelect} onBecomeAgent={() => setShowBecomeAgent(true)} />
  <ActiveTabMaintenance active={activeCategory === "vouchers" ? "instant" : activeCategory} label={catLabels[activeCategory] || activeCategory} onReturn={() => changeCategory("data")} />
  <Dialog open={showSubscriptionComingSoon} onOpenChange={setShowSubscriptionComingSoon}>
    <DialogContent className="border-amber-400/50 bg-slate-950 text-white sm:max-w-md">
      <DialogHeader>
        <DialogTitle className="font-display text-xl text-white">Premium Subscription is coming soon</DialogTitle>
        <DialogDescription className="text-slate-300">We&apos;re preparing exclusive discounted bundles, priority processing, and monthly rewards. Check back soon.</DialogDescription>
      </DialogHeader>
      <Button onClick={() => setShowSubscriptionComingSoon(false)} className="w-full bg-primary text-primary-foreground">Got it</Button>
    </DialogContent>
  </Dialog>
  <div id="storefront-section-content" className="scroll-mt-6" />
        {activeCategory === "products" ? (
          <PublicProductsSection siteWide allProductsOnly className="-mx-8 w-auto sm:mx-0 sm:w-full" />
        ) : activeCategory === "data" ? (
          <>
            <div className="mx-auto mb-6 w-full max-w-5xl">
              <TrackOrderDropdown source="packages" hasResults={searchPerformed} searching={searching} onCancel={clearSearch} onTrack={(value) => { setSearchQuery(value); void searchOrders(value); }} />
              <UssdCodesBlock pageKey="packages" className="mt-4" />
              <SpinToWinCard target="packages" />
            </div>
            <div className="max-w-4xl mx-auto mb-6">
                  {searchPerformed && (
                    <div className="mt-6">
                      {searching ? (
                        <div className="text-center py-8"><div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent mx-auto mb-3" /><p className="text-muted-foreground">Searching…</p></div>
                      ) : orders.length === 0 ? (
                        <div className="text-center py-8 border border-border rounded-lg bg-background/50">
                          <Package className="h-10 w-10 text-muted-foreground mx-auto mb-2" />
                          <p className="text-muted-foreground">No orders found for "{searchQuery}".</p>
                          <p className="text-xs text-muted-foreground mt-1">Check your phone number or order ID.</p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-medium text-foreground">Found {orders.length} order(s):</p>
                            {orderPollingStopped && (
                              <Button type="button" size="sm" variant="outline" onClick={() => { void refreshOrderStatuses(); }}>Refresh status</Button>
                            )}
                          </div>
                          <div className="max-h-[500px] overflow-y-auto pr-2 space-y-4">
                            {orders.map((order) => (
                              <div key={order.id} className="dark-surface flex flex-col p-4 border border-slate-700 rounded-lg bg-slate-950 hover:bg-slate-900 transition-colors">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border/50">
                                  <div className="space-y-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <Badge variant="outline" className="font-mono text-xs">{order.id.slice(0, 8)}…</Badge>
                                      <span className="text-sm font-medium text-foreground">{order.customer_number}</span>
                                    </div>
                                    <div className="flex items-center gap-3 text-sm">
                                      <span className="uppercase text-muted-foreground">{isSpecialNetwork(order.network) ? getNetworkLabel(order.network) : order.network}</span>
                                      <span className="font-bold">{(order as any).size_gb_text || (isSpecialNetwork(order.network) ? "" : order.size_gb + "GB")}</span>
                                      <span className="text-primary">GHC {Number(order.amount).toFixed(2)}</span>
                                    </div>
                                    <p className="text-xs text-muted-foreground">{new Date(order.created_at).toLocaleString()}</p>
                                  </div>
                                  <div className="flex items-center gap-2">
{getStatusIcon(normalizeOrderStatus(order))}
 <Badge className={normalizeOrderStatus(order) === "delivered" ? "bg-green-600/20 text-green-400 border-green-600/30" : normalizeOrderStatus(order) === "pending" ? "bg-yellow-600/20 text-yellow-400 border-yellow-600/30" : "bg-red-600/20 text-red-400 border-red-600/30"}>
 {orderStatusLabel(order)}
                                    </Badge>
                                    {checkingOrderIds.has(order.id) && <span className="text-[11px] text-muted-foreground whitespace-nowrap">checking latest status…</span>}
                                  </div>
                                </div>
                                <div className="pt-3">
                                  <OrderTrackingCard 
                                    order={order} 
                                    toast={toast} 
                                    onReportClick={(o) => {
                                      setReportOrder(o);
                                      setReportDialogOpen(true);
                                    }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
            </div>
            <section aria-labelledby="data-bundles-heading" className="mx-auto w-full max-w-md pb-12">
              <h2 id="data-bundles-heading" className="sr-only">Data Bundles</h2>
              <DeliveryProgressCard selectedNetwork={getNetworkFamily(selectedNetwork)} />
              <NetworkTabs value={selectedNetwork} onChange={setSelectedNetwork} packages={packages} className="mb-4 justify-center" />
              {loading ? (
                <div className="flex justify-center py-10" aria-label="Loading data bundles"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div>
              ) : filtered.length === 0 ? (
                <Card><CardContent className="p-8 text-center text-muted-foreground">No data bundles are available for this network right now.</CardContent></Card>
              ) : (
                <div className="flex flex-col gap-4">
                  {filtered.map((pkg) => {
                    const catalogName = isSpecialNetwork(pkg.network) ? undefined : catalogNames[`${pkg.network === "mtn_express" ? "mtn" : pkg.network}:${Number(pkg.price).toFixed(2)}`];
  const packageName = catalogName || getPackageDisplayName(pkg);
                    const available = pkg.active !== false;
                    return (
                      <Card key={pkg.id} style={{ backgroundColor: "#2f176d", color: "#ffffff" }} className={`package-reference-card border-0 shadow-none ${available ? "" : "opacity-45"}`}>
                        <CardContent className="flex flex-col items-center gap-2 px-4 py-5 text-center">
  {!available && <PackageStatusIndicator status="not_available" note={pkg.inactive_note} />}
  <p className="font-display text-4xl font-extrabold leading-none text-white">{packageName}</p>
  <p className={`text-sm font-bold uppercase ${networkConfig[selectedNetwork].color}`}>{networkConfig[selectedNetwork].label}</p>
  {(pkg.bundle_name || pkg.package_name || pkg.name || pkg.title) && <p className="text-sm font-semibold text-white">{pkg.bundle_name || pkg.package_name || pkg.name || pkg.title}</p>}
  {(pkg.description || pkg.details) && <p className="max-w-md text-xs leading-relaxed text-white/70">{pkg.description || pkg.details}</p>}
<div className="flex items-center justify-center gap-3 text-sm font-semibold text-white/75">
  {showApiPrice && <><span>API price: <strong className="text-cyan-300">{Number(pkg.api_price ?? pkg.price).toFixed(2)}</strong></span><span className="text-white/50">|</span></>}
  {showAgentPrice && <><span>Agent price: <strong className="text-cyan-300">{Number(pkg.agent_price ?? pkg.price).toFixed(2)}</strong></span><span className="text-white/50">|</span></>}
  <span>User price: <strong className="text-cyan-300">{Number(pkg.price).toFixed(2)}</strong></span>
  </div>
                          <Button type="button" variant="outline" disabled={!available} onClick={() => openPackageCheckout(pkg)} className="mt-1 h-9 w-full rounded-full border-white/30 bg-white/10 text-sm font-bold text-white hover:bg-white/20 hover:text-white">
                            {available ? "Buy Now" : "Not Available"}
                          </Button>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        ) : activeCategory === "subscription" ? (
          <div className="-mx-8 w-auto sm:mx-0 sm:w-full">
            <DigitalServicesCatalog onBuy={(service) => {
              setSelectedService(service);
              toast({ title: "Service selected", description: `${service.name} is ready for secure activation.` });
            }} />
          </div>
        ) : activeCategory === "services" ? (
          <div className="storefront-light-form -mx-8 w-auto sm:mx-0 sm:w-full"><HubtelPurchasePanel mode="services" /></div>
        ) : activeCategory === "vouchers" ? (
          <div className="storefront-light-form -mx-8 w-auto sm:mx-0 sm:w-full"><HubtelPurchasePanel mode="instant" /></div>
  ) : activeCategory === "sms" ? (
  <section className="storefront-light-form -mx-8 w-auto sm:mx-0 sm:w-full" aria-labelledby="packages-sms-heading">
    <Card className="rounded-none border-x-0 border-primary/30 bg-primary/5 sm:rounded-lg sm:border-x">
      <CardContent className="p-4 sm:p-6">
        <h2 id="packages-sms-heading" className="mb-2 text-center font-display text-2xl font-bold">Bulk SMS</h2>
        <p className="mb-6 text-center text-sm text-muted-foreground">Send SMS and pay securely with Paystack. Sign-in is not required.</p>
        <SmsComposer ownerType="customer" publicMode />
      </CardContent>
    </Card>
  </section>
  ) : activeCategory === "bulk" ? (
  
  <div className="storefront-light-form -mx-8 w-auto sm:mx-0 sm:w-full">
            <Card className="rounded-none border-x-0 border-yellow-500/30 bg-yellow-500/5 sm:rounded-lg sm:border-x">
              <CardContent className="p-6 space-y-6">
                <div className="text-center mb-4">
                  <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-yellow-500/20 mb-4">
                    <Layers className="h-8 w-8 text-yellow-500" />
                  </div>
                  <h2 className="text-2xl font-bold">Bulk Orders</h2>
                  <p className="text-muted-foreground">Send data to multiple recipients at once via Paystack</p>
                </div>

                {/* Step 1: Select Network */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="flex items-center justify-center w-7 h-7 rounded-full bg-primary text-primary-foreground text-sm font-bold">1</span>
                    <span className="font-semibold text-lg">SELECT NETWORK</span>
                  </div>
                  <div className="flex gap-3 flex-wrap">
                    <Button variant={bulkNetwork === "mtn" ? "default" : "outline"} className={`px-8 py-6 text-lg font-bold ${bulkNetwork === "mtn" ? "bg-yellow-500 hover:bg-yellow-600 text-black" : ""}`} onClick={() => setBulkNetwork("mtn")}>MTN</Button>
                    <Button variant={bulkNetwork === "telecel" ? "default" : "outline"} className={`px-8 py-6 text-lg font-bold ${bulkNetwork === "telecel" ? "bg-red-600 hover:bg-red-700" : ""}`} onClick={() => setBulkNetwork("telecel")}>Telecel</Button>
                    <Button variant={bulkNetwork === "airteltigo" ? "default" : "outline"} className={`px-8 py-6 text-lg font-bold ${bulkNetwork === "airteltigo" ? "bg-blue-600 hover:bg-blue-700" : ""}`} onClick={() => setBulkNetwork("airteltigo")}>AirtelTigo</Button>
                  </div>
                </div>

                {/* Step 2: Recipients */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="flex items-center justify-center w-7 h-7 rounded-full bg-primary text-primary-foreground text-sm font-bold">2</span>
                    <span className="font-semibold text-lg">RECIPIENTS</span>
                  </div>
                  
                  {/* CSV Upload */}
                  <div className="border-2 border-dashed border-muted-foreground/30 rounded-xl p-6 text-center hover:border-primary/50 transition-colors cursor-pointer" onClick={() => bulkFileInputRef.current?.click()}>
                    <input ref={bulkFileInputRef} type="file" accept=".csv,.xlsx,.xls,.txt" className="hidden" onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = (evt) => {
                        const text = evt.target?.result as string;
                        const lines = text.split("\n").filter(l => l.trim()).map(l => {
                          const parts = l.split(/[,\t]/).map(p => p.trim());
                          return `${parts[0]} ${parts[1] || ""}`.trim();
                        }).join("\n");
                        setBulkRecipients(lines);
                      };
                      reader.readAsText(file);
                      e.target.value = "";
                    }} />
                    <FileSpreadsheet className="h-10 w-10 mx-auto text-muted-foreground mb-2" />
                    <p className="font-semibold">Upload CSV / Excel / Text file</p>
                    <p className="text-sm text-muted-foreground">Column A: phone - Column B: GB size (optional)</p>
                  </div>

                  <div className="flex items-center gap-3 my-4">
                    <div className="flex-1 h-px bg-border"></div>
                    <span className="text-sm text-muted-foreground">or type manually</span>
                    <div className="flex-1 h-px bg-border"></div>
                  </div>

                  {/* Manual Input */}
                  <textarea
                    placeholder={`0241234567 2\n0551234567 5\n0591234567 10`}
                    value={bulkRecipients}
                    onChange={(e) => setBulkRecipients(e.target.value)}
                    rows={8}
                    className="w-full font-mono text-sm bg-secondary/50 border border-border rounded-lg p-3 resize-none focus:outline-none focus:ring-2 focus:ring-primary"
                  />

                  {/* Format Guide */}
                  <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-4 space-y-2">
                    <p className="font-semibold text-yellow-500">Format: 0241234567 2 (phone then GB size per line)</p>
                    <p className="text-sm text-muted-foreground">Or use the global package below if all numbers get the same bundle.</p>
                    <p className="text-xs text-muted-foreground">
                      Valid prefixes: {bulkNetwork === "mtn" ? "024, 025, 053, 054, 055, 059" : bulkNetwork === "telecel" ? "020, 050" : "026, 027, 056, 057"}
                    </p>
                  </div>
                </div>

                {/* Step 3: Global Package (optional) */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="flex items-center justify-center w-7 h-7 rounded-full bg-primary text-primary-foreground text-sm font-bold">3</span>
                    <span className="font-semibold text-lg">GLOBAL PACKAGE (Optional)</span>
                  </div>
                  <p className="text-sm text-muted-foreground">If set, all recipients without a specified GB size will receive this package.</p>
                  <select
                    value={bulkGlobalSize?.toString() || "none"}
                    onChange={(e) => setBulkGlobalSize(e.target.value === "none" ? null : Number(e.target.value))}
                    className="w-full md:w-64 bg-secondary/50 border border-border rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="none">None (use per-line sizes)</option>
                    {packages.filter(p => p.network.toLowerCase() === bulkNetwork && p.active).map(p => (
                      <option key={p.id} value={p.size_gb.toString()}>{p.size_gb}GB - GHC {p.price.toFixed(2)}</option>
                    ))}
                  </select>
                </div>

                {/* Summary & Actions */}
                <div className="border-t pt-4 space-y-4">
                  {(() => {
                    const lines = bulkRecipients.split("\n").filter(l => l.trim());
                    const parsed = lines.map(line => {
                      const parts = line.trim().split(/\s+/);
                      const phone = parts[0]?.replace(/\D/g, "") || "";
                      const size = parts[1] ? Number(parts[1]) : bulkGlobalSize;
                      return { phone, size };
                    }).filter(r => r.phone.length === 10 && r.size && r.size > 0);
                    
                    const totalGb = parsed.reduce((sum, r) => sum + (r.size || 0), 0);
                    const totalCost = parsed.reduce((sum, r) => {
                      const pkg = packages.find(p => p.network.toLowerCase() === bulkNetwork && p.size_gb === r.size);
                      return sum + (pkg?.price || 0);
                    }, 0);
                    const paystackFee = Math.ceil(totalCost * 0.0198 * 100) / 100;
                    const grandTotal = totalCost + paystackFee;
                    
                    return (
                      <>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                          <div className="text-center p-3 bg-secondary/50 rounded-lg">
                            <p className="text-2xl font-bold">{parsed.length}</p>
                            <p className="text-xs text-muted-foreground">Valid Recipients</p>
                          </div>
                          <div className="text-center p-3 bg-secondary/50 rounded-lg">
                            <p className="text-2xl font-bold">{totalGb}GB</p>
                            <p className="text-xs text-muted-foreground">Total Data</p>
                          </div>
                          <div className="text-center p-3 bg-secondary/50 rounded-lg">
                            <p className="text-2xl font-bold text-yellow-500">GHC {totalCost.toFixed(2)}</p>
                            <p className="text-xs text-muted-foreground">Data Cost</p>
                          </div>
                          <div className="text-center p-3 bg-secondary/50 rounded-lg">
                            <p className="text-2xl font-bold text-green-500">GHC {grandTotal.toFixed(2)}</p>
                            <p className="text-xs text-muted-foreground">Total (incl. fees)</p>
                          </div>
                        </div>
                        
                        {paystackFee > 0 && (
                          <p className="text-sm text-muted-foreground text-center">Paystack fee (1.98%): GHC {paystackFee.toFixed(2)}</p>
                        )}
                        
                        <div className="flex gap-3 flex-wrap">
                          <Button
                            variant="hero"
                            className="flex-1"
                            disabled={bulkProcessing || parsed.length === 0}
                            onClick={async () => {
                              if (parsed.length === 0) return;
                              setBulkProcessing(true);
                              
                              try {
                                // Create bulk order metadata
                                const recipients = parsed.map(r => {
                                  const pkg = packages.find(p => p.network.toLowerCase() === bulkNetwork && p.size_gb === r.size);
                                  return {
                                    phone: r.phone,
                                    size_gb: r.size,
                                    package_id: pkg?.id,
                                    price: pkg?.price || 0
                                  };
                                });
                                
                                const callbackUrl = `${window.location.origin}/packages?bulk_payment=true`;

                                await assertNumbersNotBlocked(recipients.map(r => r.phone));
                                
                                const { data, error } = await supabase.functions.invoke("initialize-payment", {
                                  body: {
                                    email: `bulk_${Date.now()}@datapluggh.com`,
                                    amount: grandTotal,
                                    phone: recipients[0]?.phone || "0000000000",
                                    callback_url: callbackUrl,
                                    metadata: {
                                      type: "bulk_order",
                                      network: bulkNetwork,
                                      recipients: recipients,
                                      total_gb: totalGb,
                                      recipient_count: parsed.length
                                    }
                                  }
                                });
                                
                                if (error) throw error;
                                if (data?.authorization_url) {
                                  window.location.href = data.authorization_url;
                                } else {
                                  throw new Error("No payment URL received");
                                }
                              } catch (err: any) {
                                toast({ title: "Payment Error", description: scrubProviderNames(String(err.message ?? "")), variant: "destructive" });
                              } finally {
                                setBulkProcessing(false);
                              }
                            }}
                          >
                            {bulkProcessing ? <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Processing...</> : <>Pay with Paystack (GHC {grandTotal.toFixed(2)})</>}
                          </Button>
                          <Button variant="outline" onClick={() => { setBulkRecipients(""); setBulkGlobalSize(null); }}>
                            <RotateCcw className="h-4 w-4 mr-2" /> Clear
                          </Button>
                        </div>
                      </>
                    );
                  })()}
                </div>
              </CardContent>
            </Card>
          </div>
        ) : activeCategory === "social-boost" ? (
  <div className="-mx-8 w-auto pb-20 sm:mx-0 sm:w-full">
    <SocialBoostPurchasePanel walletBalance={0} ownerType="storefront" checkoutMode="paystack" pricingMode="user" purchaseSource="Packages page" showHistory={false} requireAuth />
  </div>
        ) : activeCategory === "afa" ? (
  <div className="storefront-light-form -mx-8 w-auto pb-20 space-y-6 sm:mx-0 sm:w-full">
  <AFARegistrationTracker />
            <AFAPackagesDisplay
  onRegisterClick={(packageId, packageName, price) => {
  setPaymentPkg({
  id: packageId,
  size_gb: 0,
  price,
  network: "mtn"
  });
  }}
              themeColor="#3b82f6"
            />
          </div>
        ) : renderComingSoon()}
      </div>

      <ServicePurchaseDialog service={selectedService} ownerType="customer" ownerId={customerWalletId ?? undefined} onOpenChange={(open) => { if (!open) setSelectedService(null); }} />

      <Dialog open={showLoginRequired} onOpenChange={setShowLoginRequired}>
        <DialogContent className="max-w-sm text-center">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">Sign In Required</DialogTitle>
            <DialogDescription className="mt-1 text-sm">Please sign in to purchase Cheap Data packages.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3 pt-2">
            <Button variant="hero" className="w-full" onClick={() => { setShowLoginRequired(false); navigate("/login"); }}>Sign In</Button>
            <Button variant="outline" className="w-full" onClick={() => { setShowLoginRequired(false); navigate("/signup"); }}>Create Account</Button>
          </div>
        </DialogContent>
      </Dialog>
      {paymentPkg && (
        <PaymentDialog
          open={!!paymentPkg}
          onOpenChange={(v) => !v && setPaymentPkg(null)}
          package={paymentPkg as any}
          packageName={`${(paymentPkg as any).mins ? (paymentPkg as any).mins + " mins + " : ""}${(paymentPkg as any).size_gb_text || paymentPkg.size_gb + "GB"}`}
          network={paymentPkg.network}
          price={Number(paymentPkg.price)}
          packageId={paymentPkg.id}
          // When an active agent buys from the Packages page, attribute the order to
          // their store so refunds correctly credit their agent wallet.
          agentStoreId={agentStoreIdForPayment || undefined}
        />
      )}
      <PaymentVerifier />


      <SpinWheelPopup open={showSpinWheel} onOpenChange={setShowSpinWheel} config={spinConfig} />
      
      {/* Become an Agent Modal */}
      <Dialog open={showBecomeAgent} onOpenChange={setShowBecomeAgent}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl flex items-center gap-2">
              <UserPlus className="h-6 w-6 text-primary" /> Become an Agent
            </DialogTitle>
            <DialogDescription>
              Start your own data business today
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-6 py-4">
            {/* How It Works */}
            <div className="space-y-3">
              <h3 className="font-semibold text-lg">How It Works</h3>
              <div className="space-y-2 text-sm">
                <p className="flex items-start gap-2"><CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" /> Sign up as an agent on the platform</p>
                <p className="flex items-start gap-2"><CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" /> Get your own personalized storefront link</p>
                <p className="flex items-start gap-2"><CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" /> Set your own selling prices and profit margins</p>
                <p className="flex items-start gap-2"><CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" /> Sell data, airtime, utilities, result checker, digital products & more</p>
                <p className="flex items-start gap-2"><CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" /> Manage your own subagents from your dashboard</p>
                <p className="flex items-start gap-2"><CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" /> Set prices for your subagents</p>
                <p className="flex items-start gap-2"><CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" /> Earn commissions from subagent sales</p>
                <p className="flex items-start gap-2"><CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" /> Use the free flyer generator to promote your business</p>
                <p className="flex items-start gap-2"><CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" /> Track orders, transactions, customers & earnings easily</p>
                <p className="flex items-start gap-2"><CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" /> Withdraw your earnings anytime</p>
                <p className="flex items-start gap-2"><CheckCircle className="h-4 w-4 text-green-500 mt-0.5 shrink-0" /> Enjoy instant automated order processing 24/7</p>
              </div>
            </div>
            
            <div className="border-t border-border" />
            
            {/* Benefits */}
            <div className="space-y-3">
              <h3 className="font-semibold text-lg">Benefits</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                <p className="flex items-start gap-2"><CheckCircle className="h-4 w-4 text-primary mt-0.5 shrink-0" /> No capital required to start</p>
                <p className="flex items-start gap-2"><CheckCircle className="h-4 w-4 text-primary mt-0.5 shrink-0" /> Your own branded storefront</p>
                <p className="flex items-start gap-2"><CheckCircle className="h-4 w-4 text-primary mt-0.5 shrink-0" /> Set your own profit margins</p>
                <p className="flex items-start gap-2"><CheckCircle className="h-4 w-4 text-primary mt-0.5 shrink-0" /> Automated order processing</p>
                <p className="flex items-start gap-2"><CheckCircle className="h-4 w-4 text-primary mt-0.5 shrink-0" /> Withdraw earnings anytime</p>
                <p className="flex items-start gap-2"><CheckCircle className="h-4 w-4 text-primary mt-0.5 shrink-0" /> Manage subagents under you</p>
                <p className="flex items-start gap-2"><CheckCircle className="h-4 w-4 text-primary mt-0.5 shrink-0" /> Earn from subagent sales too</p>
                <p className="flex items-start gap-2"><CheckCircle className="h-4 w-4 text-primary mt-0.5 shrink-0" /> Full business dashboard included</p>
                <p className="flex items-start gap-2"><CheckCircle className="h-4 w-4 text-primary mt-0.5 shrink-0" /> Run your business from your phone</p>
                <p className="flex items-start gap-2"><CheckCircle className="h-4 w-4 text-primary mt-0.5 shrink-0" /> Multiple products & services</p>
                <p className="flex items-start gap-2"><CheckCircle className="h-4 w-4 text-primary mt-0.5 shrink-0" /> Free flyer generator included</p>
                <p className="flex items-start gap-2"><CheckCircle className="h-4 w-4 text-primary mt-0.5 shrink-0" /> No experience needed</p>
              </div>
            </div>
            
            <div className="border-t border-border" />
            
            {/* CTA */}
            <div className="space-y-3 text-center">
              <Button variant="hero" size="lg" className="w-full" asChild>
                <Link to="/signup">
                  <UserPlus className="h-5 w-5 mr-2" /> Sign Up as Agent Now
                </Link>
              </Button>
              <p className="text-sm text-muted-foreground">
                Already have an account? <Link to="/login" className="text-primary hover:underline">Login here</Link>
              </p>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Report Complaint Dialog — lazy-loaded to break circular dep */}
      <Suspense fallback={null}>
        {reportOrder && (
          <ReportComplaintDialog
            open={reportDialogOpen}
            onOpenChange={setReportDialogOpen}
            order={reportOrder}
            complaintType="storefront"
          />
        )}
      </Suspense>

      {!showSpinWheel && <WhatsAppFloatingButton />}
      <WhatsAppChannelPopup />



  {!showSpinWheel && <FreeDataPromoButton />}

      <AFARegistrationSuccess />
      

      <ChatBot page="packages" />
    </div>
  );
};

export default Packages;
