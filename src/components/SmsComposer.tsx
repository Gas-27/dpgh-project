import { isSenderRejected } from "@/lib/supportReply";
import { useEffect, useMemo, useRef, useState } from "react";
import { createWorker } from "tesseract.js";
import { supabase } from "@/integrations/supabase/client";
import { assertNumbersNotBlocked } from "@/lib/assertNumbersNotBlocked";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Check, ChevronDown, Clock, Info, KeyRound, Loader2, Send, Sparkles, TriangleAlert, Upload, UserPlus, Video, Wallet } from "lucide-react";
import { SMS_BLOCKED_NOTE, SMS_SINGLE_PAGE, countSmsCharacters, countSmsPages, sanitizeSmsText, type SmsQuote } from "@/lib/smsText";
import { Switch } from "@/components/ui/switch";
import OrderContactPicker from "@/components/OrderContactPicker";
import SmsNumberGenerator from "@/components/SmsNumberGenerator";
import SmsNumberBundleOption from "@/components/SmsNumberBundleOption";
import { getPublicPackPrice, type NumberPackNetwork } from "@/lib/numberPacks";
import BulkSmsHowToVideo from "@/components/BulkSmsHowToVideo";
import { SHOW_USSD } from "@/lib/ussdVisibility";
import { usePrimaryUssd } from "@/hooks/useUssdCodes";

type SmsComposerProps = { ownerType: "customer" | "agent" | "subagent" | "subsubagent"; ownerId?: string; storeUrl?: string; publicMode?: boolean; hideSenderPhone?: boolean };
type SmsAudience = "all" | "recent" | "inactive" | "custom";
type Sender = {
  id: string;
  sender_id: string;
  status: "pending" | "approved" | "rejected";
  moolre_status?: string | null;
  is_global?: boolean;
  created_at?: string;
  reviewed_at?: string | null;
  phone_number?: string | null;
};

type SmsCallResult = { data: Record<string, any> | null; message: string; status: number | null; authFailure: boolean; blocked: string[] };
const callSmsService = async (body: Record<string, unknown>, accessToken: string): Promise<SmsCallResult> => {
  const { data, error } = await supabase.functions.invoke("txtconnect-sms", { body, headers: { Authorization: `Bearer ${accessToken}` } });
  if (!error && !data?.error) return { data, message: "", status: 200, authFailure: false, blocked: [] };
  let context = "";
  try { context = error?.context ? await error.context.clone().text() : ""; } catch { /* response body may not be readable */ }
  let parsed: any = null;
  try { parsed = context ? JSON.parse(context) : null; } catch { /* keep raw context */ }
  const raw = String(data?.error || parsed?.error || context || error?.message || "Please try again.");
  const authFailure = raw === "Authentication required";
  const blockedRaw = data?.blocked_characters ?? parsed?.blocked_characters;
  const blocked: string[] = Array.isArray(blockedRaw) ? blockedRaw.map(String) : [];
  // Provider names, URLs and network internals must never be shown to customers.
  const message = blocked.length === 0 && /txtconnect|https?:\/\/|\bapi\.|dns|name resolution|error sending request|fetch failed|failed to send a request|connect|timed? ?out|network|socket|econn|enotfound|edge function/i.test(raw)
    ? "SMS service is temporarily busy. Please try again in a moment."
    : raw;
  return { data: null, message, status: Number(error?.context?.status) || null, authFailure, blocked };
};

const MAX_BATCH_PAUSE_SECONDS = 9;

/**
 * Smart Ghana phone number normalizer.
 * Handles +233 / 233 / 00233 country codes, spaces, dashes, brackets, and
 * missing leading zero. Returns a clean 10-digit local number (0XXXXXXXXX) or null.
 */
const normalizeGh = (raw: string): string | null => {
  let d = (raw || "").replace(/\D/g, "");
  if (!d) return null;
  // Strip country code variants -> local leading zero
  if (d.startsWith("00233")) d = "0" + d.slice(5);
  else if (d.startsWith("233") && d.length >= 12) d = "0" + d.slice(3);
  // A 9-digit number missing its leading zero (e.g. 241234567)
  if (d.length === 9 && /^[2-5]/.test(d)) d = "0" + d;
  // If OCR glued extra leading digits, try to recover a trailing valid number
  if (d.length > 10) {
    const tail10 = d.slice(-10);
    const tail9 = d.slice(-9);
    if (/^0[2-5]\d{8}$/.test(tail10)) d = tail10;
    else if (/^[2-5]\d{8}$/.test(tail9)) d = "0" + tail9;
  }
  return /^0[2-5]\d{8}$/.test(d) ? d : null;
};

/** Extract every valid Ghana number from a free-form blob of text / OCR output. */
const extractNumbers = (text: string): string[] => {
  // Keep each candidate bounded to a Ghana local number or country-code number;
  // this prevents OCR from joining adjacent WhatsApp numbers into one value.
  const chunks = text.match(/(?:\+?233|00233|0)?(?:[\s.\-()]*\d){9,10}/g) || [];
  const out = new Set<string>();
  for (const chunk of chunks) {
    const n = normalizeGh(chunk);
    if (n) out.add(n);
  }
  return Array.from(out);
};

/** Convert common video links (YouTube/Vimeo) into an embeddable URL. */
const preprocessScreenshot = async (file: File): Promise<HTMLCanvasElement> => {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(3, Math.max(1.5, 1800 / bitmap.width));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return canvas;
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  for (let index = 0; index < image.data.length; index += 4) {
    const gray = (image.data[index] * 0.299) + (image.data[index + 1] * 0.587) + (image.data[index + 2] * 0.114);
    const contrast = Math.max(0, Math.min(255, ((gray - 128) * 1.45) + 128));
    image.data[index] = contrast;
    image.data[index + 1] = contrast;
    image.data[index + 2] = contrast;
  }
  context.putImageData(image, 0, 0);
  bitmap.close();
  return canvas;
};

/**
 * Sender ID rules enforced before an approval request is created. The same
 * checks run on the server so a locked or invalid ID can never be submitted.
 */
const senderIdRules = (value: string, existing: string[]) => {
  const trimmed = value.trim();
  return [
    { label: "Sender ID can be at most 10 characters", ok: trimmed.length > 0 && trimmed.length <= 10 },
    { label: "No special characters (!@#$%^&*)", ok: trimmed.length > 0 && /^[A-Za-z0-9 ]+$/.test(trimmed) },
    { label: "Letters and numbers are allowed", ok: /[A-Za-z0-9]/.test(trimmed) },
    { label: "Cannot be only numbers", ok: trimmed.length > 0 && !/^\d+$/.test(trimmed.replace(/\s+/g, "")) },
    { label: "Spaces are permitted", ok: trimmed.length > 0 },
    { label: "Must not contain the word \"DATA\" (MTN does not allow it)", ok: !/data/i.test(trimmed) },
    { label: "Must be unique", ok: trimmed.length > 0 && !existing.includes(trimmed.replace(/\s+/g, " ").toUpperCase()) },
  ];
};

/** Sender IDs are reviewed Monday to Friday; weekend requests wait for Monday. */
const approvalWindowNotice = () => {
  const day = new Date().getDay();
  if (day === 6 || day === 0) return "Today is a weekend, so this request will be queued and reviewed on Monday.";
  if (day === 5) return "Requests sent late on Friday may be queued and reviewed on Monday.";
  return "Requests are reviewed on the next working day during Monday to Friday hours.";
};

const toEmbedUrl = (url: string): string => {
  const yt = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{6,})/);
  if (yt) return `https://www.youtube.com/embed/${yt[1]}`;
  const vimeo = url.match(/vimeo\.com\/(\d+)/);
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}`;
  return url;
};

export default function SmsComposer({ ownerType, ownerId, storeUrl: providedStoreUrl, publicMode = false, hideSenderPhone = false }: SmsComposerProps) {
  const { code: primaryUssdCode, dial: primaryUssdDial } = usePrimaryUssd();
  const [audience, setAudience] = useState<SmsAudience>("all");
  const [audienceLoading, setAudienceLoading] = useState(false);
  const [customInactiveDays, setCustomInactiveDays] = useState("60");
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [recipients, setRecipients] = useState("");
  const [senderId, setSenderId] = useState("");
  const [message, setMessage] = useState("");
  const [senders, setSenders] = useState<Sender[]>([]);
  const [senderOpen, setSenderOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [custom, setCustom] = useState("");
  const [senderPhone, setSenderPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<{ total: number; processed: number; sent: number; waitSeconds: number } | null>(null);
  const [contactPrice, setContactPrice] = useState(0.07);
  const [pagePrice, setPagePrice] = useState(1.5);
  const [bundleCount, setBundleCount] = useState(0);
  const [bundleNetwork, setBundleNetwork] = useState<NumberPackNetwork>("mixed");
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoOpen, setVideoOpen] = useState(true);
  const [senderSearch, setSenderSearch] = useState("");
  const [lookupPhone, setLookupPhone] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResults, setLookupResults] = useState<Sender[]>([]);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [storeLink, setStoreLink] = useState(providedStoreUrl || "");
  const [ussdAccessCode, setUssdAccessCode] = useState("");
  const [includeStoreLink, setIncludeStoreLink] = useState(false);
  const [generationType, setGenerationType] = useState("promotion");
  const [aiBrief, setAiBrief] = useState("");
  const [generating, setGenerating] = useState(false);
  const [blockedNote, setBlockedNote] = useState(false);
  const [quote, setQuote] = useState<SmsQuote | null>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);

  const existingSenderIds = useMemo(() => senders.map((row) => row.sender_id.replace(/\s+/g, " ").toUpperCase()), [senders]);
  const senderChecks = useMemo(() => senderIdRules(custom, existingSenderIds), [custom, existingSenderIds]);
  const senderChecksPassed = senderChecks.every((rule) => rule.ok);
  const numbers = useMemo(() => extractNumbers(recipients), [recipients]);
  const ussdMessage = SHOW_USSD && ussdAccessCode && primaryUssdCode ? `USSD: ${primaryUssdDial(ownerType === "agent" ? ussdAccessCode : null)}` : "";
  const outgoingMessage = useMemo(() => {
    const cleanMessage = message.trim().replace(/https?:\/\/\S+/gi, "").replace(/\s{2,}/g, " ").trim();
    const withUssdDetails = ownerType !== "customer" && ussdMessage && !cleanMessage.includes(ussdMessage)
      ? `${cleanMessage}${cleanMessage ? "\n\n" : ""}${ussdMessage}`.trim()
      : cleanMessage;
    return includeStoreLink && storeLink ? `${withUssdDetails} ${storeLink}`.trim() : withUssdDetails;
  }, [message, ownerType, ussdMessage, includeStoreLink, storeLink]);
  const messageUnits = useMemo(() => countSmsCharacters(outgoingMessage), [outgoingMessage]);
  const pages = useMemo(() => countSmsPages(messageUnits), [messageUnits]);
  const overOnePage = messageUnits > SMS_SINGLE_PAGE;
  const bundlePrice = publicMode ? getPublicPackPrice(bundleCount) : 0;
  const localSmsCost = contactPrice * numbers.length + pagePrice * pages;
  const smsCost = quote && numbers.length > 0 ? Number(quote.charge) : localSmsCost;
  const totalCost = Math.round((smsCost + bundlePrice) * 100) / 100;
  const sendBlocked = quote ? !quote.allowed : false;
  const addUssdToMessage = () => {
    if (!ussdMessage) {
      toast({ title: "Access code unavailable", description: "Your store access code could not be loaded.", variant: "destructive" });
      return;
    }
    setMessage((current) => current.includes(ussdMessage) ? current : `${current.trim()}${current.trim() ? "\n\n" : ""}${ussdMessage}`);
  };

  const handleMessageChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    const raw = event.target.value;
    const caret = event.target.selectionStart ?? raw.length;
    const { text, removed } = sanitizeSmsText(raw);
    setBlockedNote(removed.length > 0);
    setMessage(text);
    if (text !== raw) {
      const nextCaret = sanitizeSmsText(raw.slice(0, caret)).text.length;
      requestAnimationFrame(() => messageRef.current?.setSelectionRange(nextCaret, nextCaret));
    }
  };

  useEffect(() => {
    if (!outgoingMessage) { setQuote(null); return; }
    let cancelled = false;
    const timer = setTimeout(async () => {
      const body: Record<string, unknown> = { action: "quote", message: outgoingMessage, recipient_count: Math.max(numbers.length, 1), owner_type: ownerType };
      if (publicMode) body.sales_channel = providedStoreUrl ? "storefront" : "packages";
      const { data, error } = await supabase.functions.invoke("txtconnect-sms", { body });
      let result: any = data;
      if (!result && error?.context) {
        try { result = await error.context.clone().json(); } catch { result = null; }
      }
      if (cancelled) return;
      setQuote(result && typeof result.allowed === "boolean" ? (result as SmsQuote) : null);
    }, 400);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [outgoingMessage, numbers.length, ownerType, publicMode, providedStoreUrl]);

  const loadSenders = async () => {
    const { data: auth } = await supabase.auth.getUser();
    const uid = auth.user?.id;
    const { data } = await (supabase as any)
      .from("sms_sender_ids")
      .select("id,sender_id,status,moolre_status,is_global,user_id")
      .or(`is_global.eq.true${uid ? `,user_id.eq.${uid}` : ""}`)
      .order("created_at", { ascending: false });
    // Only official (global) sender IDs are shared with everyone; a personal
    // sender ID is only visible to the user who requested it.
    const seen = new Set<string>();
    const list: Sender[] = [];
    for (const row of (data || []) as Sender[]) {
      if (!row.is_global && row.user_id !== uid) continue;
      const key = row.sender_id.toUpperCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(row);
    }
    setSenders(list);
  };

  const lookupSenderIds = async () => {
    const phone = normalizeGh(lookupPhone);
    if (!phone) {
      toast({ title: "Enter a valid phone number", description: "Use a Ghana number such as 0241234567 or +233241234567.", variant: "destructive" });
      return;
    }
    setLookupLoading(true);
    setLookupResults([]);
    try {
      const { data, error } = await supabase.rpc("lookup_sms_sender_ids", { p_phone_number: phone });
      if (error) throw error;
      setLookupResults((data || []) as Sender[]);
      if (!data?.length) toast({ title: "No sender IDs found", description: "No sender IDs match that phone number." });
    } catch (error) {
      console.error("[v0] Sender ID lookup failed:", error);
      toast({ title: "Lookup failed", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" });
    } finally {
      setLookupLoading(false);
    }
  };

  const loadWalletAndStore = async () => {
    const { data: auth } = await supabase.auth.getUser();
    const uid = auth.user?.id;
    if (!uid) { setWalletBalance(null); return; }
    const normalizedOwnerType = ownerType === "customer" ? "customer" : ownerType;
    let balance: number | null = null;
    if (ownerId && normalizedOwnerType !== "customer") {
      if (normalizedOwnerType === "agent") {
        const { data: agentBalance } = await (supabase as any).rpc("get_my_wallet_balance", { p_owner_type: "agent", p_owner_id: ownerId });
        if (agentBalance !== null && agentBalance !== undefined) balance = Number(agentBalance);
      } else {
        const { data: ownerPrivate } = await (supabase as any).rpc("get_my_store_private", {
          p_kind: normalizedOwnerType === "subagent" ? "subagent" : "sub_subagent",
          p_store_id: ownerId,
        });
        if (ownerPrivate) balance = Number(ownerPrivate.wallet_balance ?? 0);
      }
    }
    if (balance === null) {
      const { data: bal } = await supabase.rpc("get_sms_wallet", { p_user_id: uid, p_owner_type: normalizedOwnerType });
      balance = Number(bal ?? 0);
    }
    setWalletBalance(balance);
    if (providedStoreUrl) {
      setStoreLink(providedStoreUrl);
      return;
    }
    if (ownerType === "customer") {
      setStoreLink("https://dataplug.store/packages");
      return;
    }
    const ownerTable = ownerType === "agent" ? "agent_stores" : ownerType === "subagent" ? "subagent_stores" : "sub_subagent_stores";
    const query = ownerId
      ? supabase.from(ownerTable).select("store_name_slug,id,access_code,topup_reference").eq("id", ownerId).maybeSingle()
      : supabase.from(ownerTable).select("store_name_slug,id,access_code,topup_reference").eq("user_id", uid).maybeSingle();
    const { data } = await query;
    if (data) {
      setStoreLink(`https://dataplug.store/store/${data.store_name_slug || data.id}`);
      setUssdAccessCode(String(data.access_code || data.topup_reference || "").trim());
    }
  };

  const loadAudience = async (nextAudience: SmsAudience) => {
    setAudience(nextAudience);
    if (publicMode || nextAudience === "all") return;
    setAudienceLoading(true);
    try {
      const column = ownerType === "agent" ? "agent_store_id" : ownerType === "subagent" ? "subagent_store_id" : ownerType === "subsubagent" ? "sub_subagent_store_id" : "customer_id";
      let query = supabase.from("orders").select("customer_number,created_at").not("customer_number", "is", null).order("created_at", { ascending: false }).limit(100);
      if (ownerType === "customer") {
        const { data: auth } = await supabase.auth.getUser();
        if (!auth.user?.id) throw new Error("Your sign-in session has expired.");
        query = query.eq("customer_id", auth.user.id);
      } else if (ownerId) query = query.eq(column, ownerId);
      else throw new Error("Your store could not be identified. Please reload and try again.");
      const { data, error } = await query;
      if (error) throw error;
      const inactiveDays = Math.max(1, Number(customInactiveDays) || 30);
      const cutoff = Date.now() - (nextAudience === "custom" ? inactiveDays : 30) * 24 * 60 * 60 * 1000;
      const phones = new Set<string>();
      for (const order of data || []) {
        const phone = normalizeGh(String(order.customer_number || ""));
        if (!phone) continue;
        const recent = new Date(order.created_at).getTime() >= cutoff;
        if ((nextAudience === "recent" && recent) || ((nextAudience === "inactive" || nextAudience === "custom") && !recent) || nextAudience === "all") phones.add(phone);
      }
      setRecipients(Array.from(phones).join(","));
      toast({ title: "Audience loaded", description: `${phones.size} unique customer number${phones.size === 1 ? "" : "s"} selected.` });
    } catch (error) {
      toast({ title: "Could not load audience", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" });
    } finally { setAudienceLoading(false); }
  };

  const loadSettings = async () => {
    const { data: smsSettings } = await supabase.from("sms_settings").select("video_url").eq("id", true).maybeSingle();
    const pricingKey = publicMode || providedStoreUrl ? "sms_storefront_recipient_price, sms_storefront_page_price" : ownerType === "customer" ? "sms_dashboard_recipient_price, sms_dashboard_page_price" : "sms_storefront_recipient_price, sms_storefront_page_price";
    const { data: pricing } = await supabase.from("app_settings").select(pricingKey).eq("id", 1).maybeSingle();
    const values = pricing as Record<string, number> | null;
    setContactPrice(Number(values?.[pricingKey.split(",")[0].trim()] ?? 0.07));
    setPagePrice(Number(values?.[pricingKey.split(",")[1].trim()] ?? 1.5));
    setVideoUrl((smsSettings as { video_url?: string | null } | null)?.video_url ?? null);
  };

  useEffect(() => {
  void loadSenders();
  void loadSettings();
  void loadWalletAndStore();
  }, [ownerType, ownerId, providedStoreUrl]);


  const submitSender = async () => {
    const value = custom.trim().replace(/\s+/g, " ").toUpperCase();
    const failedRule = senderIdRules(custom, existingSenderIds).find((rule) => !rule.ok);
    if (failedRule) {
      toast({ title: "Sender ID does not meet the guidelines", description: failedRule.label, variant: "destructive" });
      return;
    }
    const { data: isBlocked } = await supabase.rpc("is_sms_sender_blocked", { p_sender_id: value });
    if (isBlocked) {
      toast({ title: "Sender ID not allowed", description: `${value} is locked and cannot be submitted or used.`, variant: "destructive" });
      return;
    }
  const requiresSenderPhone = publicMode && !hideSenderPhone;
  const phone = requiresSenderPhone ? normalizeGh(senderPhone) : null;
  if (requiresSenderPhone && !phone) {
    toast({ title: "Phone number required", description: "Enter the Ghana number that should own this sender ID.", variant: "destructive" });
    return;
  }
  setSubmitting(true);
  let data: any = null;
  let error: any = null;
  const result = await supabase.rpc("submit_sms_sender_id", { p_sender_id: value, p_phone_number: phone });
  data = result.data;
  error = result.error;
  setSubmitting(false);
  if (error || data?.error) {
      const message = error?.message || "Sender approval requires a completed storefront payment. Please return to the storefront after payment and try again.";
      const blocked = /locked|blocked|cannot be used/i.test(message);
      toast({ title: blocked ? "Sender ID is blocked" : "Could not submit sender ID", description: blocked ? `${value} is already blocked by an administrator and cannot be sent for approval.` : message, variant: "destructive" });
      return;
    }
    setCustom("");
    setModalOpen(false);
    await loadSenders();
    toast({
      title: "Submitted for approval",
      description: `${value} is pending approval. ${approvalWindowNotice()}`,
    });
  };

  const extractScreenshots = async (files: FileList) => {
    setOcrLoading(true);
    try {
      const worker = await createWorker("eng");
      let found = 0;
      let combined = recipients;
      for (const file of Array.from(files)) {
        let text = "";
        if (file.type.startsWith("image/")) {
          const prepared = await preprocessScreenshot(file);
          const result = await worker.recognize(prepared);
          text = result.data.text;
        } else if (/\.(txt|csv|tsv)$/i.test(file.name) || file.type.includes("text") || file.type.includes("csv")) {
          text = await file.text();
        }
        const extracted = extractNumbers(text);
        found += extracted.length;
        combined = extractNumbers(`${combined},${extracted.join(",")}`).join(",");
      }
      await worker.terminate();
      if (!found) {
        toast({ title: "No phone numbers found", description: "Try clearer screenshots with the numbers visible." });
      } else {
        setRecipients(combined);
        toast({ title: "Contacts extracted", description: `${extractNumbers(combined).length} unique number(s) ready.` });
      }
    } catch {
      toast({ title: "Screenshot extraction failed", description: "Please try another image.", variant: "destructive" });
    } finally {
      setOcrLoading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const generateMessage = async () => {
    setGenerating(true);
    try {
      const brief = aiBrief.trim() || generationType;
      const linkToKeep = includeStoreLink && storeLink ? storeLink : "";
      const fitToOnePage = (raw: string) => {
        const clean = sanitizeSmsText(raw).text.trim();
        if (countSmsCharacters(clean) <= SMS_SINGLE_PAGE) return clean;
        const cutAtSpace = (text: string, budget: number) => {
          let units = 0;
          let end = 0;
          for (const ch of text) {
            units += countSmsCharacters(ch);
            if (units > budget) break;
            end += ch.length;
          }
          const slice = text.slice(0, end);
          if (end >= text.length) return slice.trim();
          const lastSpace = slice.lastIndexOf(" ");
          return (lastSpace > 0 ? slice.slice(0, lastSpace) : slice).trim();
        };
        if (linkToKeep && clean.includes(linkToKeep)) {
          const body = clean.split(linkToKeep).join(" ").replace(/\s{2,}/g, " ").trim();
          const budget = SMS_SINGLE_PAGE - countSmsCharacters(linkToKeep) - 1;
          return budget > 0 ? `${cutAtSpace(body, budget)} ${linkToKeep}`.trim() : cutAtSpace(clean, SMS_SINGLE_PAGE);
        }
        return cutAtSpace(clean, SMS_SINGLE_PAGE);
      };

      let finalText = "";
      const body: Record<string, unknown> = { action: "generate", brief, type: generationType };
      if (linkToKeep) body.store_link = linkToKeep;
      const { data: genData, error: genError } = await supabase.functions.invoke("txtconnect-sms", { body });
      if (!genError && genData && typeof genData.message === "string" && genData.message.trim()) {
        finalText = fitToOnePage(genData.message);
      } else {
        const aiResponse = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: `Write one polished SMS for ${generationType}. User brief: ${brief}. Keep it under 160 characters, plain text only, no emojis or special characters. Return only the SMS text, without quotes or explanation.${publicMode || !storeLink ? " Do not include a link." : ` Include this link exactly once: ${storeLink}`}`,
            conversation: [],
          }),
        });
        const aiData = await aiResponse.json().catch(() => ({}));
        if (!aiResponse.ok || !aiData.reply) throw new Error(aiData.error || "The main AI service could not generate a message");
        const generated = String(aiData.reply || "").trim()
          .replace(/\[store\s*name\]|\[your\s*store\s*name\]|\[store\s*link\]/gi, "")
          .replace(/https?:\/\/\S+/gi, "")
          .replace(/\s{2,}/g, " ")
          .trim();
        finalText = fitToOnePage(linkToKeep ? `${generated} ${linkToKeep}`.trim() : generated);
      }
      const generatedWithLink = finalText;
  setBlockedNote(false);
  setMessage(generatedWithLink);
  toast({ title: "Message generated", description: includeStoreLink && storeLink ? "Your store link was added after the message." : "Review the message before sending." });
    } catch (error) {
      toast({ title: "Could not generate message", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" });
    } finally { setGenerating(false); }
  };

  useEffect(() => {
    if (!progress) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [progress !== null]);

  const send = async () => {
    if (!senderId || !message.trim() || !numbers.length) {
      toast({ title: "Complete the SMS form", description: "Choose an approved sender, add recipients, and write a message.", variant: "destructive" });
      return;
    }
    const { data: blockedBeforeSend, error: blockedCheckError } = await supabase.rpc("is_sms_sender_blocked", { p_sender_id: senderId.trim().replace(/\s+/g, " ").toUpperCase() });
    if (blockedCheckError) {
      toast({ title: "Sender ID could not be checked", description: "Please try again before sending.", variant: "destructive" });
      return;
    }
    if (blockedBeforeSend) {
      toast({ title: "Sender ID is already taken", description: "This sender ID is already in use by another person and cannot be assigned to you.", variant: "destructive" });
      await loadSenders();
      return;
    }
    try {
      await assertNumbersNotBlocked(numbers);
    } catch (blockedErr: any) {
      toast({ title: "Number blocked", description: blockedErr.message, variant: "destructive" });
      return;
    }
    setLoading(true);
    if (publicMode) {
      const email = `sms-${numbers[0]}@dataplug.store`;
      const { data: payment, error: paymentError } = await supabase.functions.invoke("initialize-payment", { body: { phone: numbers[0], amount: totalCost, callback_url: `${window.location.origin}${window.location.pathname}?payment=verifying&sms_payment=success`, metadata: { type: "sms_campaign", recipients: numbers, sender_id: senderId, message: outgoingMessage, generate_count: bundleCount, generate_network: bundleNetwork, owner_type: "customer", owner_id: null, sales_channel: providedStoreUrl ? "storefront" : "packages" } } });
      setLoading(false);
      let paymentDetails = payment?.error || paymentError?.message || "Could not start Paystack payment.";
      if (paymentError?.context) { try { const body = await paymentError.context.clone().json(); paymentDetails = body?.error || paymentDetails; } catch { /* keep the generic message */ } }
      if (paymentError || payment?.error || !payment?.authorization_url) { toast({ title: "Payment unavailable", description: paymentDetails, variant: "destructive" }); return; }
      sessionStorage.setItem("pending_sms_payment", payment.reference);
      window.location.assign(payment.authorization_url);
      return;
    }
    const { data: sessionData, error: sessionError } = await supabase.auth.refreshSession();
    if (sessionError || !sessionData.session?.access_token) {
      setLoading(false);
      toast({ title: "Sign-in session expired", description: "Please sign in again before sending SMS.", variant: "destructive" });
      return;
    }
    const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const call = async (payload: Record<string, unknown>) => {
      const { data: current } = await supabase.auth.getSession();
      const token = current.session?.access_token || sessionData.session.access_token;
      return callSmsService(payload, token);
    };
    const started = await call({ action: "start", owner_type: ownerType, owner_id: ownerId, recipients: numbers, sender_id: senderId, message: outgoingMessage });
    if (!started.data) {
      setLoading(false);
      toast({ title: started.authFailure ? "Sign-in session expired" : "SMS was not sent", description: started.authFailure ? "Please sign out and sign in again before sending SMS." : `${started.message}${started.blocked.length ? ` (${started.blocked.join(" ")})` : ""}`, variant: "destructive" });
      return;
    }
    const campaignId = String(started.data.id);
    const batchSize = Math.max(1, Number(started.data.batch_size) || 25);
    let queue: string[] = Array.isArray(started.data.recipients) ? started.data.recipients : numbers;
    const total = queue.length;
    let sentTotal = 0;
    let processedTotal = 0;
    let stalled = 0;
    setProgress({ total, processed: 0, sent: 0, waitSeconds: 0 });
    while (queue.length) {
      const batch = await call({ action: "batch", id: campaignId, recipients: queue.slice(0, batchSize) });
      if (!batch.data) {
        if (batch.status === 409 || ++stalled >= 4) break;
        await pause(3000);
        continue;
      }
      const handled = new Set<string>(batch.data.handled || []);
      queue = queue.filter((number) => !handled.has(number));
      sentTotal = Number(batch.data.sent_total ?? sentTotal);
      processedTotal = Number(batch.data.processed_total ?? processedTotal);
      setProgress({ total, processed: processedTotal, sent: sentTotal, waitSeconds: 0 });
      const waitFor = Math.min(Number(batch.data.retry_after) || 0, MAX_BATCH_PAUSE_SECONDS);
      if (waitFor > 0) {
        stalled = handled.size === 0 ? stalled + 1 : 0;
        if (stalled >= 6) break;
        for (let remainingSeconds = waitFor; remainingSeconds > 0; remainingSeconds--) {
          setProgress({ total, processed: processedTotal, sent: sentTotal, waitSeconds: remainingSeconds });
          await pause(1000);
        }
        setProgress({ total, processed: processedTotal, sent: sentTotal, waitSeconds: 0 });
      } else {
        stalled = 0;
      }
    }
    let finished = await call({ action: "finish", id: campaignId });
    if (!finished.data) { await pause(2000); finished = await call({ action: "finish", id: campaignId }); }
    setLoading(false);
    setProgress(null);
    if (!finished.data) {
      toast({ title: "Sending could not be completed", description: "Some messages were not delivered. Any undelivered amount will be refunded to your wallet.", variant: "destructive" });
      return;
    }
    const delivered = Number(finished.data.sent || 0);
    const undelivered = Number(finished.data.failed || 0);
    const refunded = Number(finished.data.refunded || 0);
    const refundNote = refunded > 0 ? ` GHS ${refunded.toFixed(2)} refunded to your wallet.` : "";
    if (delivered === 0) {
      toast({ title: "SMS was not sent", description: `No messages were delivered.${refundNote}`, variant: "destructive" });
      return;
    }
    if (undelivered > 0) {
      toast({ title: "SMS partly sent", description: `${delivered} sent, ${undelivered} not delivered.${refundNote}` });
    } else {
      toast({ title: "SMS sent", description: `${delivered} recipient(s) processed - ${pages} page(s) each.` });
    }
    setRecipients("");
    setMessage("");
  };

  const approved = senders.filter((item) => item.status === "approved" && !isSenderRejected(item) && item.sender_id.toLowerCase().includes(senderSearch.toLowerCase())).sort((a, b) => Number(Boolean(b.is_global)) - Number(Boolean(a.is_global)));
  const pending = senders.filter((item) => item.status === "pending" && !isSenderRejected(item));
  const rejected = senders.filter((item) => isSenderRejected(item));

  return (
    <div className="storefront-light-form space-y-6">
      <BulkSmsHowToVideo />
      {videoUrl && (
        <Card className="border-primary/20 overflow-hidden">
          <CardHeader className="pb-3">
            <Button type="button" variant="ghost" className="w-full justify-between px-0" onClick={() => setVideoOpen((open) => !open)} aria-expanded={videoOpen}>
              <span className="flex items-center gap-2"><Video className="h-5 w-5 text-primary" />How to send SMS</span>
              <ChevronDown className={`h-5 w-5 transition-transform ${videoOpen ? "rotate-180" : ""}`} />
            </Button>
          </CardHeader>
          {videoOpen && (
            <CardContent>
              <div className="relative w-full overflow-hidden rounded-lg border bg-muted" style={{ paddingTop: "56.25%" }}>
                <iframe
                  src={toEmbedUrl(videoUrl)}
                  title="SMS tutorial video"
                  className="absolute inset-0 h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            </CardContent>
          )}
        </Card>
      )}

      <Card className="border-primary/20">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Send className="h-5 w-5 text-primary" />
            Send SMS
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Send to one or many contacts. SMS charges are deducted per recipient, per page.
          </p>
          {!publicMode && <div className="flex items-center gap-3 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3">
            <Wallet className="h-5 w-5 text-primary" />
            <div><p className="text-xs text-muted-foreground">Wallet balance</p><p className="font-semibold">GHS {walletBalance === null ? "—" : walletBalance.toFixed(2)}</p></div>
          </div>}
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Sender ID */}
  <div className="space-y-2">
  {publicMode && <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 space-y-2">
    <Label htmlFor="sender-phone-lookup">Find your sender ID by phone number</Label>
    <div className="flex gap-2">
      <Input id="sender-phone-lookup" value={lookupPhone} onChange={(event) => setLookupPhone(event.target.value)} placeholder="0241234567 or +233241234567" inputMode="tel" />
      <Button type="button" variant="secondary" onClick={lookupSenderIds} disabled={lookupLoading}>{lookupLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Search"}</Button>
    </div>
    {lookupResults.length > 0 && <div className="space-y-2 pt-1">{lookupResults.map((sender) => <div key={sender.id} className="flex items-center justify-between rounded-md border bg-background px-3 py-2 text-sm"><div><span className="font-semibold">{sender.sender_id}</span><p className="text-xs text-muted-foreground">Started {sender.created_at ? new Date(sender.created_at).toLocaleDateString() : "—"}</p></div><div className="flex items-center gap-2"><Badge variant={sender.status === "approved" ? "default" : "outline"}>{sender.status === "approved" ? "Registered" : "Pending"}</Badge>{sender.status === "approved" && <Button type="button" size="sm" onClick={() => { setSenderId(sender.sender_id); setSenderOpen(false); }}>Use</Button>}</div></div>)}</div>}
  </div>}
  <Label>Sender ID</Label>
            <div className="relative">
              <Button
                type="button"
                variant="outline"
                className="w-full justify-between"
                onClick={() => {
                  setSenderOpen(!senderOpen);
                  if (!senderOpen) void loadSenders();
                }}
              >
                {senderId || "Choose an approved sender ID"}
                <ChevronDown className="h-4 w-4" />
              </Button>
              {senderOpen && (
                <div className="absolute z-20 mt-1 w-full rounded-lg border bg-background p-2 shadow-lg">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="mb-2 w-full"
                    onClick={() => {
                      setSenderOpen(false);
                      setModalOpen(true);
                    }}
                  >
                    <UserPlus className="mr-2 h-4 w-4" />
                    Add new sender ID
                  </Button>
                  <Input value={senderSearch} onChange={(event) => setSenderSearch(event.target.value)} placeholder="Search approved sender IDs..." aria-label="Search approved sender IDs" className="mb-2" />
                  <p className="px-3 pb-2 text-xs text-muted-foreground">Official sender IDs appear first. Public approved IDs are visible to everyone.</p>
                  {approved.length === 0 && (
                    <p className="px-3 py-2 text-sm text-muted-foreground">No approved sender IDs yet.</p>
                  )}
                  {approved.map((sender) => (
                    <button
                      type="button"
                      key={sender.id}
                      className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm hover:bg-muted"
                      onClick={() => {
                        setSenderId(sender.sender_id);
                        setSenderOpen(false);
                      }}
                    >
                      <span className="flex items-center gap-2">
                        {sender.sender_id}
                        {sender.is_global && <Badge variant="secondary" className="text-[10px]">Official</Badge>}
                        <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/15 text-[10px] text-emerald-600">Registered</Badge>
                      </span>
                      {senderId === sender.sender_id && <Check className="h-4 w-4 text-primary" />}
                    </button>
                  ))}
                  {pending.map((sender) => (
                    <div
                      key={sender.id}
                      className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm text-muted-foreground"
                    >
                      {sender.sender_id}
                      <span className="flex items-center gap-1 text-xs text-amber-600">
                        <Clock className="h-3 w-3" />
                        Pending
                      </span>
                    </div>
                  ))}
                  {rejected.map((sender) => (
                    <div
                      key={sender.id}
                      aria-disabled="true"
                      className="w-full cursor-not-allowed rounded-md px-3 py-2 text-left text-sm text-muted-foreground"
                    >
                      <span className="flex items-center justify-between">
                        {sender.sender_id}
                        <Badge variant="outline" className="border-red-500/30 bg-red-500/15 text-[10px] text-red-600">Rejected</Badge>
                      </span>
                      <p className="mt-1 text-xs text-red-600">This sender ID was not approved. Please request a different one.</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

  {/* Recipients */}
  {!publicMode && (ownerType === "agent" || ownerType === "subagent" || ownerType === "subsubagent") && <OrderContactPicker ownerType={ownerType} ownerId={ownerId} onContacts={setRecipients} />}
  {!publicMode && ownerType === "customer" && <div className="flex flex-col gap-2 rounded-lg border border-primary/20 bg-primary/5 p-3">
  <Label>Customer audience</Label>
    <div className="flex flex-wrap gap-2" role="tablist" aria-label="Customer audience">
      {(["all", "recent", "inactive", "custom"] as SmsAudience[]).map((item) => (
        <Button key={item} type="button" size="sm" variant={audience === item ? "default" : "outline"} disabled={audienceLoading} onClick={() => void loadAudience(item)}>
          {item === "all" ? "All customers" : item === "recent" ? "Bought in 30 days" : item === "inactive" ? "No purchase in 30 days" : "Custom"}
        </Button>
      ))}
    </div>
    {audience === "custom" && <div className="flex items-center gap-2"><Input type="number" min="1" value={customInactiveDays} onChange={(event) => setCustomInactiveDays(event.target.value)} className="w-24" aria-label="Days without purchase" /><span className="text-sm text-muted-foreground">days without a purchase</span><Button type="button" size="sm" onClick={() => void loadAudience("custom")} disabled={audienceLoading}>Apply</Button></div>}
    <p className="text-xs text-muted-foreground">For agent and subagent SMS, the order source and date picker above controls the exact customer numbers added here.</p>
  </div>}
  {!publicMode && <SmsNumberGenerator
    ownerType={ownerType}
    ownerId={ownerId}
    walletBalance={walletBalance}
    onBalanceChange={setWalletBalance}
    onGenerated={(generated) => setRecipients((current) => {
      const existing = current.split(/[\s,;]+/).map((item) => item.trim()).filter(Boolean);
      return Array.from(new Set([...existing, ...generated])).join(",");
    })}
  />}
  {publicMode && <SmsNumberBundleOption count={bundleCount} network={bundleNetwork} onCountChange={setBundleCount} onNetworkChange={setBundleNetwork} />}
  <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Recipients ({numbers.length})</Label>
            </div>
            <Textarea
              value={recipients}
              onChange={(event) => setRecipients(event.target.value)}
              onCopy={(event) => event.preventDefault()}
              onCut={(event) => event.preventDefault()}
              onDragStart={(event) => event.preventDefault()}
              onContextMenu={(event) => event.preventDefault()}
              onKeyDown={(event) => {
                if ((event.ctrlKey || event.metaKey) && ["c", "x", "insert"].includes(event.key.toLowerCase())) event.preventDefault();
              }}
              className="select-none"
              placeholder="Paste numbers, one per line or comma-separated. +233 numbers are auto-converted to 0..."
              rows={4}
            />
            <p className="text-xs text-muted-foreground">You can paste contacts here, but numbers in this box cannot be copied out.</p>
            <div className="flex flex-col gap-2 rounded-lg border border-dashed p-3">
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => fileRef.current?.click()}
                disabled={ocrLoading}
              >
                {ocrLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                Upload screenshots or TXT/CSV files
              </Button>
              <p className="text-center text-xs text-muted-foreground text-pretty">
                Upload a WhatsApp group screenshot to extract numbers. Or even upload multiple screenshots, or if you have your
                contacts saved you can repeat this as often as needed.
              </p>
              <input
                ref={fileRef}
                type="file"
                accept="image/*,.txt,.csv,.tsv,text/plain,text/csv"
                multiple
                className="hidden"
                onChange={(event) => {
                  if (event.target.files?.length) void extractScreenshots(event.target.files);
                }}
              />
            </div>
          </div>

          {/* Message */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Label>Message</Label><select value={generationType} onChange={(event) => setGenerationType(event.target.value)} className="ml-auto rounded-md border bg-background px-2 py-1 text-sm"><option value="promotion">Promotion</option><option value="marketing">Marketing</option><option value="greeting">Greeting</option><option value="announcement">Announcement</option><option value="reminder">Reminder</option></select>
              <Button type="button" size="sm" variant="outline" onClick={() => void generateMessage()} disabled={generating}><Sparkles className="mr-2 h-4 w-4" />{generating ? "Generating…" : "Generate with AI"}</Button>
              {SHOW_USSD && ownerType !== "customer" && <Button type="button" size="sm" variant="outline" onClick={addUssdToMessage} disabled={!ussdAccessCode}><KeyRound className="mr-2 h-4 w-4" />Add USSD + Access Code</Button>}
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              <div className="flex items-center gap-2"><Switch checked={includeStoreLink} onCheckedChange={setIncludeStoreLink} id="include-store-link" /><label htmlFor="include-store-link">Include my store link by default</label></div>
              {SHOW_USSD && ownerType !== "customer" && <span className="text-xs">Adds {primaryUssdCode}{ownerType === "agent" ? " with this store's access code" : ""}.</span>}
            </div>
            <div className="space-y-1">
              <Label htmlFor="ai-brief" className="text-xs text-muted-foreground">Describe what the AI should write (optional)</Label>
              <Textarea id="ai-brief" value={aiBrief} onChange={(event) => setAiBrief(event.target.value)} placeholder="e.g. Flash sale on MTN 5GB bundle at GHS 20, ends Friday" rows={2} />
            </div>
            <Textarea
              ref={messageRef}
              value={message}
              onChange={handleMessageChange}
              placeholder="Type your message here..."
              rows={5}
              maxLength={1600}
            />
            <p className="text-xs text-muted-foreground">AI messages are kept to 1 page (160 characters)</p>
            {blockedNote && <p className="text-xs font-medium text-destructive" role="alert">{SMS_BLOCKED_NOTE}</p>}
            {includeStoreLink && storeLink && (
              <p className="text-xs text-muted-foreground">Store link will be added immediately after your message: <span className="font-medium text-primary">{storeLink}</span></p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className={overOnePage ? "font-medium text-amber-600" : "text-muted-foreground"}>{messageUnits} / {SMS_SINGLE_PAGE} characters · {pages} page{pages === 1 ? "" : "s"}</span>
              <span className="font-semibold text-primary">Cost: GHS {totalCost.toFixed(2)}</span>
            </div>
            {quote?.warning && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-700" role="status">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <div><p>{quote.warning}</p><p className="font-semibold">Extra cost: GHS {Number(quote.extra_cost).toFixed(2)}</p></div>
              </div>
            )}
            {quote && !quote.allowed && quote.error && <p className="text-sm font-medium text-destructive" role="alert">{quote.error}{quote.blocked_characters?.length ? ` (${quote.blocked_characters.join(" ")})` : ""}</p>}
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs leading-5 text-muted-foreground">
              <p className="font-semibold text-foreground">How SMS pricing works</p>
              <p>We charge GHS {contactPrice.toFixed(2)} for each contact, plus GHS {pagePrice.toFixed(2)} for each SMS page. One page holds 160 characters; after that each page holds 153. Longer messages cost more. Plain text only.</p>
              {bundlePrice > 0 && <p className="font-medium text-foreground">Includes {bundleCount} generated numbers: GHS {bundlePrice.toFixed(2)}</p>}
              <p>Example: 5 contacts and 1 page = GHS {(contactPrice * 5 + pagePrice).toFixed(2)}.</p>
            </div>
          </div>

          {progress && (
            <div className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-3" role="status" aria-live="polite">
              <div className="flex items-center justify-between text-sm font-semibold text-foreground">
                <span>Sending in batches</span>
                <span>{progress.processed} of {progress.total}</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress.total ? Math.round((progress.processed / progress.total) * 100) : 0}%` }} />
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{progress.sent} delivered</span>
                <span>{Math.max(progress.total - progress.processed, 0)} left to send</span>
              </div>
              <p className="text-xs text-muted-foreground">
                {progress.waitSeconds > 0 ? `Pausing ${progress.waitSeconds}s to keep delivery steady, then continuing automatically.` : "Please keep this page open until sending finishes."}
              </p>
              <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">
                Do not refresh or close this page until sending is completed. Leaving now will stop the remaining messages from being sent.
              </p>
            </div>
          )}

          <Button type="button" className="w-full" size="lg" onClick={(event) => { event.preventDefault(); void send(); }} disabled={loading || sendBlocked}>
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
            {loading && progress ? `Sending ${progress.processed} of ${progress.total}...` : `Send Now (${numbers.length} recipient${numbers.length === 1 ? "" : "s"})`}
          </Button>
        </CardContent>
      </Card>

      {/* Add New Sender ID modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add New Sender ID</DialogTitle>
              <DialogDescription>{hideSenderPhone ? "Submit a sender ID for approval. You can select it once it has been approved." : "Submit a sender ID with your phone number for approval. Use that number later to check its status and select it once approved."}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="sender-name">Sender ID Name *</Label>
                <span className="text-xs text-muted-foreground">{custom.length}/10</span>
              </div>
              <Input
                id="sender-name"
                value={custom}
                maxLength={10}
                onChange={(event) => setCustom(event.target.value.replace(/[^A-Za-z0-9 ]/g, "").toUpperCase().slice(0, 10))}
                placeholder="e.g. MY STORE"
              />
              <p className="text-xs text-muted-foreground">Letters, numbers, and spaces allowed (max 10 characters)</p>
              <div role="note" className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p>Your sender ID cannot be only a person&apos;s name (for example KWAME or AMA SERWAA). The networks (MTN and others) reject personal names because they can be used to scam people. Use your business, shop or brand name instead, for example KWAME DATA or AMA STORES. Maximum 10 characters: letters, numbers and spaces only.</p>
              </div>
            </div>

            <div className="rounded-lg border bg-muted/40 p-3">
              <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
                <Sparkles className="h-4 w-4 text-muted-foreground" />
                Sender ID Guidelines
              </p>
              <ul className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
                {senderChecks.map((rule) => (
                  <li key={rule.label} className="flex items-start gap-2 text-xs">
                    {rule.ok
                      ? <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                      : <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-destructive" aria-hidden="true" />}
                    <span className={rule.ok ? "text-muted-foreground" : "text-foreground"}>{rule.label}</span>
                  </li>
                ))}
                <li className="flex items-start gap-2 text-xs">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-muted-foreground" aria-hidden="true" />
                  <span>Must not be only a person&apos;s name (use a business or brand name)</span>
                </li>
              </ul>
            </div>

  {!hideSenderPhone && <div className="space-y-2">
  <Label htmlFor="sender-phone">Phone number *</Label>
  <Input id="sender-phone" value={senderPhone} onChange={(event) => setSenderPhone(event.target.value)} placeholder="0241234567 or +233241234567" inputMode="tel" />
  <p className="text-xs text-muted-foreground">Use this same number later to search for the sender ID and check approval.</p>
  </div>}

            <div className="rounded-lg border p-3">
              <p className="mb-2 text-xs text-muted-foreground">How it will appear to recipients:</p>
              <div className="rounded-md bg-primary p-3 text-primary-foreground">
                <p className="text-xs opacity-80">From: {custom || "SENDER ID"}</p>
                <p className="text-sm font-medium">Your message will appear here...</p>
              </div>
            </div>

            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
              <p className="flex items-center gap-2 text-sm font-medium text-amber-700">
                <Clock className="h-4 w-4" />
                Approval Required
              </p>
              <p className="mt-1 text-xs text-amber-700/90">
                Custom sender IDs require approval from the network provider and may take 24-48 hours to activate. Once you submit,
                it will show as pending approval until an admin approves it.
              </p>
              <p className="mt-2 text-xs font-medium text-amber-700">
                Approvals are processed Monday to Friday only. A sender ID sent on Friday evening, Saturday, or Sunday is queued and approved on Monday.
              </p>
              <p className="mt-1 text-xs text-amber-700/90">{approvalWindowNotice()}</p>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={() => void submitSender()} disabled={submitting || !senderChecksPassed}>
              {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Submit for Approval
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
