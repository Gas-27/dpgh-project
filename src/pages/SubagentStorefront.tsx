import { useState, useEffect, useCallback, useRef, lazy, Suspense } from "react";
import { useParams } from "react-router-dom";
import { useProvideGameHubStore } from "@/lib/gameHubStoreContext";
import { SHOW_USSD } from "@/lib/ussdVisibility";
import { ussdDial, ussdTelHref } from "@/lib/ussdCodes";
import { publicSupabase as supabase } from "@/integrations/supabase/public-client";
import { cachedQuery } from "@/lib/cachedQuery";
import { startVisiblePolling } from "@/lib/visiblePolling";
import { assertNumbersNotBlocked } from "@/lib/assertNumbersNotBlocked";
import { DOMAINS } from "@/config/domains";
import { findStoreByName, fetchAllStores } from "@/utils/storeUtils";
import { SUBAGENT_STOREFRONT_COLUMNS } from "@/lib/storePrivateDetails";
import { usePollingRefresh } from "@/hooks/usePollingRefresh";
import { isFinalOrder } from "@/lib/orderPolling";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import PaymentDialog from "@/components/PaymentDialog";
import PaymentVerifier from "@/components/PaymentVerifier";
import {
  Zap, Phone, Wifi, Clock, Search, Package,
  CheckCircle, XCircle, X, Loader2, Copy, Bell, Megaphone, Rocket,
  MessageCircle, Users, AlertTriangle, Check, Gift,
  FileSpreadsheet, RotateCcw, LinkIcon, Share2, ChevronDown, Layers,
  } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useReportedOrders } from "@/hooks/useReportedOrders";
import AlreadyReportedButton from "@/components/AlreadyReportedButton";
const ReportComplaintDialog = lazy(() => import("@/components/ReportComplaintDialog"));
import { ComplaintNotesThread } from "@/components/ComplaintNotesThread";
import { DeliveryEvidence } from "@/components/DeliveryEvidence";
const ClaimFreeDataDialog = lazy(() => import("@/components/ClaimFreeDataDialog"));
import DraggableFAB from "@/components/DraggableFAB";
import PromoCodeFreeDataIcon from "@/components/PromoCodeFreeDataIcon";
import SubSubagentRegistrationForm from "@/components/SubSubagentRegistrationForm";
import PackageStatusIndicator, { PackageStatus } from "@/components/PackageStatusIndicator";
  import DeliveryProgressCard from "@/components/DeliveryProgressCard";
import NetworkSubTabs from "@/components/NetworkSubTabs";
import { getNetworkFamily, getNetworkLabel, getPackageDisplayName, isSpecialNetwork, isMashupNetwork, filterVisiblePackages, packageMatchesNetwork, MASHUP_MTN_ONLY_MESSAGE, getMashupDefaultStorePrice, getMashupMaxStorePrice } from "@/lib/networkConfig";
  import NotificationPopup from "@/components/NotificationPopup";
import AnnouncementTicker from "@/components/AnnouncementTicker";
  import SmsComposer from "@/components/SmsComposer";
import RoleServicesPanel from "@/components/RoleServicesPanel";
import TrackOrderDropdown from "@/components/TrackOrderDropdown";
import { SpinToWinCard } from "@/components/SpinToWinCard";
import StorefrontSectionCards from "@/components/StorefrontSectionCards";
import { readSectionFromUrl, writeSectionToUrl } from "@/lib/storefrontSectionRoutes";
import SocialBoostPurchasePanel from "@/components/SocialBoostPurchasePanel";
import ActiveTabMaintenance from "@/components/ActiveTabMaintenance";
import HubtelPurchasePanel from "@/components/HubtelPurchasePanel";
import DigitalServicesCatalog, { type Service } from "@/components/DigitalServicesCatalog";
import ServicePurchaseDialog from "@/components/ServicePurchaseDialog";
import PublicProductsSection from "@/components/PublicProductsSection";
import ChatBot from "@/components/ChatBot";
import AFAPackagesDisplay from "@/components/AFAPackagesDisplay";
import AFARegistrationTracker from "@/components/AFARegistrationTracker";
import AFARegistrationSuccess from "@/components/AFARegistrationSuccess";
import AFARegistrationFormStandalone from "@/components/AFARegistrationFormStandalone";
import { normalizeOrderStatus, orderStatusLabel, PROCESSED_ORDER_MESSAGE } from "@/utils/orderStatus";
import { useOrderStatusRefresh } from "@/hooks/useOrderStatusRefresh";
import { scrubProviderNames } from "@/lib/scrubProviderNames";

// Utility function to update page metadata dynamically
const updatePageMetadata = (storeName: string, description?: string, imageUrl?: string) => {
  try {
    // Update document title
    document.title = `${storeName} - Buy Affordable Data Bundles Instantly`;

    // Update og:title
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', `${storeName} - Buy Affordable Data Bundles Instantly`);

    // Update twitter:title
    const twitterTitle = document.querySelector('meta[name="twitter:title"]');
    if (twitterTitle) twitterTitle.setAttribute('content', `${storeName} - Buy Affordable Data Bundles Instantly`);

    // Update og:description
    const ogDesc = document.querySelector('meta[property="og:description"]');
    const desc = description || `Get instant data bundles from ${storeName}. Buy affordable MTN, AirtelTigo & Telecel data bundles. Fast, reliable 24/7 service.`;
    if (ogDesc) ogDesc.setAttribute('content', desc);

    // Update twitter:description
    const twitterDesc = document.querySelector('meta[name="twitter:description"]');
    if (twitterDesc) twitterDesc.setAttribute('content', desc);

    // Update meta description
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', desc);

    // Update og:image if provided
    if (imageUrl) {
      const ogImage = document.querySelector('meta[property="og:image"]');
      if (ogImage) ogImage.setAttribute('content', imageUrl);

      const twitterImage = document.querySelector('meta[name="twitter:image"]');
      if (twitterImage) twitterImage.setAttribute('content', imageUrl);
    }
  } catch (error) {
    console.error("[v0] Error updating page metadata:", error);
  }
};

interface SubagentStore {
  id: string;
  store_name: string;
  whatsapp_number: string;
  support_number: string;
  whatsapp_group?: string | null;
  show_whatsapp_group_icon?: boolean;
  show_ussd_on_storefront?: boolean;
  topup_reference?: string;
  theme_config?: {
    primary: string;
    primary_foreground: string;
    background: string;
    card_background: string;
    gridColumns?: number;
    show_agent_price?: boolean;
    show_subsubagent_price?: boolean;
  };
  agent_store_id: string;
  approved?: boolean;
  suspended?: boolean;
}

interface DataPackage {
  id: string;
  network: string;
  size_gb: number;
  price: number;
  size_gb_text?: string;
  active?: boolean;
  is_online?: boolean;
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
}

interface Notification {
  id: string;
  message: string;
  created_at: string;
}

const formatNetworkName = (network: string) => {
  if (network === "mtn") return "MTN";
  if (network === "mtn_express") return "MTN Express";
  if (network === "mtn_mashup") return "MTN Special Mashup";
  if (network === "airteltigo") return "AirtelTigo";
  if (network === "telecel") return "Telecel";
  if (isSpecialNetwork(network)) return getNetworkLabel(network);
  return network;
};

// Note: slugify is now imported from @/utils/storeUtils

const getNetworkColor = (network: string) => {
  const colors: Record<string, string> = { mtn: "#fbbf24", mtn_express: "#f59e0b", airteltigo: "#3b82f6", telecel: "#ef4444", mtn_special: "#fbbf24", telecel_special: "#ef4444", mashup: "#f97316" };
  return colors[network] || "#22c55e";
};

const formatDisplayPhone = (phone: string): string => {
  if (!phone) return phone;
  const cleaned = phone.trim();
  if (cleaned.startsWith("+")) return cleaned;
  if (cleaned.startsWith("233")) return "+" + cleaned;
  if (cleaned.startsWith("0")) return "+233" + cleaned.slice(1);
  return cleaned;
};

const getInternationalDigits = (phone: string): string => {
  if (!phone) return "";
  const cleaned = phone.replace(/[^0-9]/g, "");
  if (cleaned.startsWith("233")) return cleaned;
  if (cleaned.startsWith("0")) return "233" + cleaned.slice(1);
  return cleaned;
};

const stripSpaces = (s: string) => s.replace(/\s+/g, "");

const defaultTheme = {
  primary: "#22c55e",
  primary_foreground: "#ffffff",
  background: "#09090b",
  card_background: "#18181b",
  gridColumns: 1,
};

// ─────────────────────────────────────────────────────────────────────────────
// ORDER TRACKING CARD (same as AgentStorefront)
// Delivery (step 4) only appears after 200 minutes.
// ───────────────────────────────────────────────────────────────────────────���─
const SubagentOrderTrackingCard = ({
  order,
  store,
  onReportClick,
}: {
  order: Order;
  store: SubagentStore;
  onReportClick: (order: Order) => void;
}): JSX.Element => {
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
  // Include fulfillment_status so sourced orders never fall back to Unknown.
  const orderStatus = normalizeOrderStatus(order);
  let currentStep = 1;
  let statusMessage = "";
  let extraNote: string | null = null;

  if (orderStatus === "delivered") {
    currentStep = 4;
    statusMessage = "Your data bundle has been delivered successfully.";
    if (order.network === "mtn")
      extraNote = "Please check your MTNUP2U and MTN messages for delivery confirmation.";
    else if (order.network === "airteltigo")
      extraNote = "Please check your AirtelTigo iShare and BigTime messages for delivery confirmation.";
    else if (order.network === "telecel")
      extraNote = "Please check your Telecel messages for delivery confirmation.";
    else
      extraNote = "Please check your messages for delivery confirmation.";
  } else if (orderStatus === "processed") {
    currentStep = 4;
    statusMessage = "Your order was processed.";
    extraNote = PROCESSED_ORDER_MESSAGE;
  } else if ((orderStatus === "waiting" || orderStatus === "in-queue")) {
    const net = (order.network || "").toLowerCase();
    const isNonMtn = net === "telecel" || net === "airteltigo" || net === "at-bigtime" || net === "at bigtime" || net === "atbigtime";
    currentStep = 2;
    if (isNonMtn) {
      statusMessage = "Your order is in the queue.";
      extraNote = `Your ${formatNetworkName(order.network)} order has been received and is currently queued for processing. It will be picked up and sent to the network shortly. No action is needed on your part — please check back in a few minutes.`;
    } else {
statusMessage = "Your number is new on our portal.";
  extraNote = "Due to MTN���s new rules, new numbers must be submitted to MTN for approval before orders can be delivered. We have submitted your number to MTN. This is a one-time process and can take 3–10 days. The approval is handled by MTN, so the timing is not in our hands. MTN must approve your number and the batch of numbers before the order can be delivered. Once MTN approves your number, your order will be processed and delivered shortly.";
    }
  } else if (orderStatus === "processing") {
    currentStep = 3;
    statusMessage = `Order sent to ${formatNetworkName(order.network)} for delivery.`;
    extraNote = "Your order is being processed by the network. The status will update automatically once delivered.";
  } else if (orderStatus === "refunded") {
    currentStep = 4;
    statusMessage = "REFUNDED";
    const isPaystackRefund = String((order as any).payment_method || "").toLowerCase().includes("paystack") || Boolean((order as any).paystack_reference);
  extraNote = isPaystackRefund
    ? "A refund has been initiated through Paystack and will be sent back to the wallet/account used to make the payment. Paystack refunds can take a few minutes to up to two days."
    : "Wallet refunded. The amount has been returned to the wallet used for this order.";
  } else if (orderStatus === "failed") {
    currentStep = 1;
    statusMessage = "This order could not be fulfilled.";
    extraNote = "Please contact support for assistance.";
  } else if (orderStatus === "pending") {
    currentStep = 1;
    statusMessage = "Order is placed and sent to the portal and now waiting for the portal to pick it up for processing.";
    extraNote = "Your order has been received and is in the queue. It will be picked up by the portal for processing shortly.";
  } else {
    // any other status defaults to processing step
    currentStep = 3;
    statusMessage = `Order sent to ${formatNetworkName(order.network)} for delivery.`;
    extraNote = "Waiting for the network to deliver your data.";
  }

  const orderDate = new Date(order.created_at).toLocaleString();


  const whatsappNumberDigits = getInternationalDigits(store.whatsapp_number);
  const whatsappMessage = encodeURIComponent(
    `Hello, I am reporting that my order shows as "Delivered" but I have not received the data.\n\nOrder Details:\n- Order Date: ${orderDate}\n- Network: ${isSpecialNetwork(order.network) ? getNetworkLabel(order.network) : order.network?.toUpperCase()}\n- Data: ${(order as any).size_gb_text || (isSpecialNetwork(order.network) ? "" : order.size_gb + "GB")}\n- Amount: GHC ${Number(order.amount).toFixed(2)}\n- Customer Number: ${order.customer_number}\n- Order Status: ${order.status} / ${order.fulfillment_status}\n- Order ID: ${order.id}\n\nPlease investigate and assist. Thank you.`
  );
  const whatsappLink = `https://wa.me/${whatsappNumberDigits}?text=${whatsappMessage}`;

  // Report button: show only when order status is "delivered"
  const showReportButton = orderStatus === "delivered" || orderStatus === "processed";

  const isRefunded = orderStatus === "refunded";
  const isProcessed = orderStatus === "processed";
  const stepLabels = ["Order Placed", "Number Verifying", "Processing", isRefunded ? "Refunded" : isProcessed ? "Processed" : "Delivered"];
  const theme = store.theme_config || defaultTheme;
  const primaryColor = theme.primary || defaultTheme.primary;

  // Delivered / Refunded state
  if (currentStep === 4) {
    return (
      <div className="space-y-4 mt-3 p-4 rounded-lg border border-border bg-background/50">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-foreground">Delivery Status</span>
          {isRefunded ? (
            <Badge className="bg-red-600/20 text-red-400 border-red-600/30 font-semibold tracking-wide">
              <CheckCircle className="h-3 w-3 mr-1" /> Refunded
            </Badge>
          ) : isProcessed ? (
            <Badge className="bg-indigo-600/20 text-indigo-400 border-indigo-600/30">
              <CheckCircle className="h-3 w-3 mr-1" /> Processed
            </Badge>
          ) : (
            <Badge className="bg-green-600/20 text-green-400 border-green-600/30">
              <CheckCircle className="h-3 w-3 mr-1" /> Delivered
            </Badge>
          )}
        </div>

        <div className="relative">
          <div className="flex items-center justify-between">
            {stepLabels.map((label, idx) => (
              <div key={idx} className="flex flex-col items-center flex-1">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center ${isRefunded ? "bg-red-600/20 text-red-400" : "bg-green-600/20 text-green-400"}`}>
                  <Check className="h-4 w-4" />
                </div>
                <span className={`text-xs text-center mt-1 ${idx === 3 && isRefunded ? "text-red-400 font-semibold" : "text-muted-foreground"}`}>{label}</span>
              </div>
            ))}
          </div>
          <div className={`absolute top-4 left-0 w-full h-0.5 -z-10 ${isRefunded ? "bg-red-600/30" : "bg-green-600/30"}`} />
        </div>

        {isRefunded ? (
          <div className="p-3 rounded-lg bg-red-600/10 border border-red-600/30">
            <p className="text-sm font-semibold text-red-400 uppercase tracking-wide">{statusMessage}</p>
            {extraNote && <p className="text-xs text-muted-foreground mt-2 border-t pt-2 border-red-600/20">{extraNote}</p>}
  {isRefunded && (String((order as any).payment_method || "").toLowerCase().includes("paystack") || Boolean((order as any).paystack_reference)) && <a href="https://support.paystack.com/en/articles/2127106" target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs font-semibold text-red-400 underline underline-offset-2 hover:text-red-300">Read Paystack refund policy</a>}
          </div>
        ) : (
          <div className="p-3 rounded-lg bg-green-600/10 border border-green-600/30">
            <p className="text-sm font-semibold text-green-400">{statusMessage}</p>
            {extraNote && <p className="text-xs text-muted-foreground mt-2 border-t pt-2 border-green-600/20">{extraNote}</p>}
          </div>
        )}

        {/* Report button - only if delivered (not refunded) and no complaint yet */}
        {showReportButton && !isRefunded && !complaintStatus && isReportedOrder && <AlreadyReportedButton full />}
        {showReportButton && !isRefunded && !complaintStatus && !isReportedOrder && (
          <Button
            variant="outline"
            size="sm"
            className="w-full border-yellow-600/50 text-yellow-600 hover:bg-yellow-600/10"
            onClick={() => onReportClick(order)}
          >
            <AlertTriangle className="h-4 w-4 mr-2" />
            Only tap on this Report: If it Shows <br />Delivered but you have not received it
          </Button>
        )}

        {/* Show status message if complaint submitted */}
        {complaintStatus && complaintStatus !== "resolved" && (
          <div className="space-y-3">
            <div className="p-3 rounded-lg bg-yellow-500/10 border border-yellow-500/30 text-sm flex items-start justify-between gap-2">
              <div>
                <p className="font-medium text-yellow-400 flex items-center gap-2">
                  <CheckCircle className="h-4 w-4" /> Report has been sent �� we are working on it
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
            <div className="p-3 rounded-lg bg-green-600/10 border border-green-600/30 text-sm">
              <p className="font-medium text-green-400 flex items-center gap-2">
                <CheckCircle className="h-4 w-4" /> Complaint resolved
              </p>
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

        {complaintStatus === "resolved" && (
          <div className="p-3 rounded-lg bg-green-600/10 border border-green-600/30">
            <p className="text-sm font-medium text-green-400 flex items-center gap-2">
              <CheckCircle className="h-4 w-4" /> Your complaint has been resolved
            </p>
          </div>
        )}
      </div>
    );
  }

  // In-progress state
  return (
    <div className="space-y-4 mt-3 p-4 rounded-lg border border-border bg-background/50">
      <div className="relative">
        <div className="flex items-center justify-between">
          {stepLabels.map((label, idx) => {
            const n = idx + 1;
            let icon;
            if (n < currentStep) icon = <Check className="h-4 w-4 text-green-400" />;
            else if (n === currentStep)
              icon = <Loader2 className="h-4 w-4 animate-spin" style={{ color: primaryColor }} />;
            else icon = <Clock className="h-4 w-4 text-muted-foreground" />;
            return (
              <div key={n} className="flex flex-col items-center flex-1">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center ${n < currentStep
                    ? "bg-green-600/20 text-green-400"
                    : n === currentStep
                      ? "border"
                      : "bg-muted text-muted-foreground"
                  }`}
                  style={n === currentStep ? { backgroundColor: `${primaryColor}20`, borderColor: `${primaryColor}50`, color: primaryColor } : {}}
                >
                  {icon}
                </div>
                <span
                  className={`text-xs text-center mt-1 ${n === currentStep ? "font-medium" : "text-muted-foreground"}`}
                  style={n === currentStep ? { color: primaryColor } : {}}
                >
                  {label}
                </span>
              </div>
            );
          })}
        </div>
        <div className="absolute top-4 left-0 w-full h-0.5 bg-muted -z-10">
          <div
            className="h-full transition-all duration-500"
            style={{ width: `${((currentStep - 1) / 3) * 100}%`, backgroundColor: primaryColor }}
          />
        </div>
      </div>

      <div className="p-3 rounded-lg border" style={{ backgroundColor: `${primaryColor}10`, borderColor: `${primaryColor}30` }}>
        <p className="text-sm text-foreground font-medium">{statusMessage}</p>
        {extraNote && (
          <p className="text-xs text-muted-foreground mt-2 border-t pt-2" style={{ borderColor: `${primaryColor}20` }}>
            {extraNote}
          </p>
        )}

      </div>

    </div>
  );
};

export function SubagentStorefront() {
  const { storeName: urlStoreName } = useParams();
  const { toast } = useToast();

  const [store, setStore] = useState<SubagentStore | null>(null);
  const [packages, setPackages] = useState<DataPackage[]>([]);
  const [subagentPrices, setSubagentPrices] = useState<Record<string, number>>({});
  const [networkFilter, setNetworkFilter] = useState("mtn");
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [paymentPkg, setPaymentPkg] = useState<DataPackage | null>(null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [customerPhone, setCustomerPhone] = useState("");
  const [agentInfo, setAgentInfo] = useState<{ whatsapp_number?: string; support_number?: string } | null>(null);
  
  // Order search
  const [searchQuery, setSearchQuery] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchPerformed, setSearchPerformed] = useState(false);
  const checkingOrderIds = useOrderStatusRefresh(orders, setOrders);
  
  // Notifications
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);

  // Report complaint dialog
  const [reportDialogOpen, setReportDialogOpen] = useState(false);
  const [reportOrder, setReportOrder] = useState<Order | null>(null);
  
  // Claim Free Data dialog
  const [claimFreeDataOpen, setClaimFreeDataOpen] = useState(false);
  const [freeDataEnabled, setFreeDataEnabled] = useState(false);
  
  // Bulk Orders
  const sectionUrlOptions = { reserved: [urlStoreName], allowAgent: true };
  const [initialUrlSection] = useState(() => readSectionFromUrl(sectionUrlOptions));
  const [activeSection, setActiveSection] = useState<"data" | "vouchers" | "afa" | "bulk" | "sms" | "services" | "products" | "social-boost" | "subscription">(
    () => (initialUrlSection && initialUrlSection !== "agent" ? (initialUrlSection === "instant" ? "vouchers" : initialUrlSection) : "data") as "data",
  );
  const selectSection = (id: string) => {
    setActiveSection((id === "instant" ? "vouchers" : id) as "data");
    writeSectionToUrl(id, sectionUrlOptions);
  };
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  useEffect(() => {
    if (initialUrlSection) return;
    const configured = (store?.theme_config as any)?.default_section;
    if (["data", "afa", "bulk", "sms", "services", "products"].includes(configured)) setActiveSection(configured as typeof activeSection);
  }, [store?.theme_config]);
  const [bulkNetwork, setBulkNetwork] = useState<"mtn" | "telecel" | "airteltigo">("mtn");
  const [bulkRecipients, setBulkRecipients] = useState("");
  const [bulkGlobalSize, setBulkGlobalSize] = useState<number | null>(null);
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const bulkFileInputRef = useRef<HTMLInputElement>(null);

  // Sub-Subagent Registration
  const [showSubSubagentForm, setShowSubSubagentForm] = useState(initialUrlSection === "agent");
  const changeSubSubagentForm = (open: boolean) => {
    setShowSubSubagentForm(open);
    if (open) writeSectionToUrl("agent", sectionUrlOptions);
    else writeSectionToUrl(activeSection === "vouchers" ? "instant" : activeSection, sectionUrlOptions);
  };

  // ── AFA Packages ──
  const [afaPaymentPkg, setAfaPaymentPkg] = useState<{ id: string; size_gb: number; price: number; network: string } | null>(null);
  const [afaPaymentOpen, setAfaPaymentOpen] = useState(false);

  const [selectedAFAPackage, setSelectedAFAPackage] = useState<{
    id: string;
    name: string;
    price: number;
  } | null>(null);

  // Handle bulk payment callback - show success message after returning from Paystack
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("bulk_payment") === "true" && urlParams.get("reference")) {
      toast({
        title: "Bulk Order Placed Successfully!",
        description: "Your orders have been placed. You can track them using the Track Order section above.",
        duration: 8000,
      });
      // Clear URL params without reload
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [toast]);

  // Theme
  const theme = store?.theme_config || defaultTheme;
  const primaryColor = theme.primary || defaultTheme.primary;
  const primaryForeground = theme.primary_foreground || defaultTheme.primary_foreground;
  useProvideGameHubStore(
    store?.id ? { kind: "subagent", storeId: store.id, storeName: store.store_name, primaryColor, primaryForeground } : null,
  );
  const bgColor = theme.background || defaultTheme.background;
  const cardBg = theme.card_background || defaultTheme.card_background;
  const gridColumns = Math.min(2, Math.max(1, Number(theme.gridColumns) || 1));

  // ── Update page metadata when store loads ��─
  useEffect(() => {
    if (store?.store_name) {
      updatePageMetadata(store.store_name);
    }
  }, [store?.store_name]);

  // Fetch store by name
  useEffect(() => {
    const fetchStore = async () => {
      if (!urlStoreName) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      // Fetch ALL subagent stores via pagination (bypasses the 1000-row cap)
      const stores = await fetchAllStores(supabase, "subagent_stores", SUBAGENT_STOREFRONT_COLUMNS);

      if (!stores || stores.length === 0) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      // Use unified store matching utility
      const matched = findStoreByName(urlStoreName, stores);

      if (!matched) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      matched.theme_config = { ...defaultTheme, ...(matched.theme_config || {}) };
      // Don't override show_whatsapp_group_icon - use database value directly
      setStore(matched);

      // Fetch packages and the two distinct subagent price levels.
      // The Agent's Subagent Prices tab is the subagent base price (base_price).
      // The Subagent's own storefront price is its sell_price.
      const [pkgRes, subagentOwnPriceRes, agentSubagentBasePriceRes, appSettingsRes, agentInfoRes] = await Promise.all([
        supabase.from("data_packages").select("*").order("size_gb"),
        supabase.from("subagent_package_prices").select("package_id, sell_price").eq("subagent_store_id", matched.id).order("created_at", { ascending: false }),
        supabase.from("subagent_package_prices").select("package_id, base_price").eq("agent_store_id", matched.agent_store_id).is("subagent_store_id", null).order("created_at", { ascending: false }),
        Promise.resolve({ data: null, error: null }),
        supabase.from("agent_stores").select("whatsapp_number, support_number").eq("id", matched.agent_store_id).single(),
      ]);

      setPackages(filterVisiblePackages(pkgRes.data || []));
      if (agentInfoRes.data) setAgentInfo(agentInfoRes.data);

      // Build the hierarchy: the price this subagent explicitly set for customers,
      // then the price their agent assigned them, then the admin-assigned agent price.
      const priceMap: Record<string, number> = {};
      (pkgRes.data || []).forEach((p: any) => {
        priceMap[p.id] = Number(p.agent_price ?? p.price);
      });
      const seenBasePrices = new Set<string>();
      (agentSubagentBasePriceRes.data || []).forEach((p: any) => {
        const pkg = (pkgRes.data || []).find((item: any) => item.id === p.package_id);
        const normalizedNetwork = String(pkg?.network || "").toLowerCase().trim().replace(/[\s-]+/g, "_");
        if (p.base_price != null && !seenBasePrices.has(p.package_id)) {
          priceMap[p.package_id] = Number(p.base_price);
          seenBasePrices.add(p.package_id);
        }
      });
      const baseCostMap: Record<string, number> = { ...priceMap };
      const seenOwnPrices = new Set<string>();
      (subagentOwnPriceRes.data || []).forEach((p: any) => {
        if (p.sell_price != null && !seenOwnPrices.has(p.package_id)) {
          priceMap[p.package_id] = Number(p.sell_price);
          seenOwnPrices.add(p.package_id);
        }
      });
      (pkgRes.data || []).forEach((p: any) => {
        if (!isMashupNetwork(p.network)) return;
        const cost = baseCostMap[p.id];
        priceMap[p.id] = seenOwnPrices.has(p.id)
          ? Math.min(priceMap[p.id], getMashupMaxStorePrice(cost))
          : getMashupDefaultStorePrice(cost);
      });
      
      setSubagentPrices(priceMap);
  const { data: promoSetting } = await supabase
    .from("promo_code_settings")
    .select("claim_visible")
    .or(`owner_id.eq.${matched.user_id},owner_id.eq.${matched.id}`)
        .eq("store_type", "subagent")
        .order("updated_at", { ascending: false })
        .limit(1);
      setFreeDataEnabled(promoSetting?.[0]?.claim_visible === true);
      
      setLoading(false);
    };

    fetchStore();
  }, [urlStoreName]);

  // Store settings (theme, etc.): poll the store row every 60s instead of postgres_changes.
  usePollingRefresh(["subagent-storefront-settings", store?.id], async () => {
    if (!store?.id) return;
    const { data } = await supabase
      .from("subagent_stores")
      .select(SUBAGENT_STOREFRONT_COLUMNS)
      .eq("id", store.id)
      .maybeSingle();
    const newData = data as any;
    if (!newData) return;
    setStore(prev => prev ? {
      ...prev,
      ...newData,
      theme_config: { ...prev.theme_config, ...(newData.theme_config || {}) }
    } : prev);
  }, { intervalMs: 60_000, enabled: !!store?.id });

  // Prices: rebuild the FULL merged price map (admin default -> agent base price -> subagent's
  // own sell price) every 30s, instead of replacing it with only the subagent's own
  // sell_price rows. Replacing it with just sell_price rows would drop the agent's base
  // price fallback for every package the subagent hasn't overridden.
  usePollingRefresh(["subagent-storefront-prices", store?.id, store?.agent_store_id], async () => {
    if (!store?.id) return;
    {
      const [subagentOwnPriceRes, agentSubagentBasePriceRes] = await Promise.all([
        supabase.from("subagent_package_prices").select("package_id, sell_price").eq("subagent_store_id", store.id).order("created_at", { ascending: false }),
        supabase.from("subagent_package_prices").select("package_id, base_price").eq("agent_store_id", store.agent_store_id).is("subagent_store_id", null).order("created_at", { ascending: false }),
      ]);

      const priceMap: Record<string, number> = {};
      packages.forEach((p: any) => { priceMap[p.id] = Number(p.agent_price ?? p.price); });
      const seenBasePrices = new Set<string>();
      (agentSubagentBasePriceRes.data || []).forEach((p: any) => {
        const pkg = packages.find((item: any) => item.id === p.package_id);
        const normalizedNetwork = String(pkg?.network || "").toLowerCase().trim().replace(/[\s-]+/g, "_");
        if (p.base_price != null && !seenBasePrices.has(p.package_id)) {
          priceMap[p.package_id] = Number(p.base_price);
          seenBasePrices.add(p.package_id);
        }
      });
      const baseCostMap: Record<string, number> = { ...priceMap };
      const seenOwnPrices = new Set<string>();
      (subagentOwnPriceRes.data || []).forEach((p: any) => {
        if (p.sell_price != null && !seenOwnPrices.has(p.package_id)) {
          priceMap[p.package_id] = Number(p.sell_price);
          seenOwnPrices.add(p.package_id);
        }
      });
      packages.forEach((p: any) => {
        if (!isMashupNetwork(p.network)) return;
        const cost = baseCostMap[p.id];
        priceMap[p.id] = seenOwnPrices.has(p.id)
          ? Math.min(priceMap[p.id], getMashupMaxStorePrice(cost))
          : getMashupDefaultStorePrice(cost);
      });
      setSubagentPrices(priceMap);
    }
  }, { intervalMs: 30_000, enabled: !!store?.id && packages.length > 0 });

  // Order status for a searched order list: poll every 30s only while an order is still in progress.
  const hasOpenOrders = searchPerformed && orders.some((order) => !isFinalOrder(order));
  usePollingRefresh(["subagent-storefront-orders", store?.id, searchQuery], async () => {
    const term = searchQuery.trim();
    if (!term || !store?.id) return;
    const [subagentRes, agentRes] = await Promise.all([
      supabase.rpc("search_orders_public", { p_term: term, p_subagent_store_id: store.id }),
      store.agent_store_id
        ? supabase.rpc("search_orders_public", { p_term: term, p_agent_store_id: store.agent_store_id, p_direct_agent_only: true })
        : Promise.resolve({ data: null, error: null }),
    ]);
    const rows = [
      ...(!subagentRes.error && subagentRes.data ? (subagentRes.data as any[]) : []),
      ...(!agentRes.error && agentRes.data ? (agentRes.data as any[]) : []),
    ];
    if (rows.length === 0) return;
    const latest = new Map(rows.map((row) => [row.id, row]));
    setOrders(prevOrders =>
      prevOrders.map(order => {
        const fresh = latest.get(order.id);
        return fresh
          ? { ...order, status: fresh.status, order_status: fresh.order_status, fulfillment_status: fresh.fulfillment_status }
          : order;
      })
    );
  }, { intervalMs: 30_000, enabled: hasOpenOrders });

  // Notifications
  const fetchNotifications = useCallback(async () => {
    if (!store?.id) return;
    const now = new Date().toISOString();
    const { data } = await supabase
      .from("subagent_notifications")
      .select("id, message, created_at")
      .eq("subagent_store_id", store.id)
      .eq("is_active", true)
      .or(`expires_at.is.null,expires_at.gt.${now}`)
      .order("created_at", { ascending: false }) as any;
    
    if (data) {
      let saved: string[] = [];
      try {
        saved = JSON.parse(localStorage.getItem(`dismissed_subagent_notifications_${store.id}`) || "[]");
      } catch {
        saved = [];
      }
      setNotifications(data);
      setDismissedIds(saved);
      if (data.some((n: any) => !saved.includes(n.id))) setModalOpen(true);
    }
  }, [store?.id]);

  useEffect(() => {
    if (store?.id) fetchNotifications();
  }, [store?.id, fetchNotifications]);

  const dismissNotification = (id: string) => {
    const next = [...dismissedIds, id];
    setDismissedIds(next);
    localStorage.setItem(`dismissed_subagent_notifications_${store?.id}`, JSON.stringify(next));
    if (notifications.filter((n) => !next.includes(n.id)).length === 0) setModalOpen(false);
  };

  const closeAllNotifications = () => {
    const allIds = notifications.map((n) => n.id);
    const next = [...dismissedIds, ...allIds];
    setDismissedIds(next);
    localStorage.setItem(`dismissed_subagent_notifications_${store?.id}`, JSON.stringify(next));
    setModalOpen(false);
  };

  const undismissedNotifications = notifications.filter((n) => !dismissedIds.includes(n.id));

  // Order search - searches both subagent orders and parent agent orders
const searchOrders = useCallback(async (input?: string) => {
  const searchTerm = input ?? searchQuery;
  if (!searchTerm.trim()) return;
    setSearchQuery(searchTerm.trim());
    setSearching(true);
    setSearchPerformed(true);

    const raw = searchTerm.trim();
    const noSpaces = stripSpaces(raw);
    
    let allOrders: Order[] = [];

    // Search subagent orders first
    const { data: subagentRpc, error: subagentError } = store?.id
      ? await supabase.rpc("search_orders_public", { p_term: raw, p_subagent_store_id: store.id })
      : { data: null, error: null };
    const subagentData = subagentRpc as any[] | null;
    if (!subagentError && subagentData) {
      allOrders = [...(subagentData as Order[])];
    }
    
    // Also search parent agent's orders
    if (store?.agent_store_id) {
      const { data: agentRpc, error: agentError } = await supabase.rpc("search_orders_public", {
        p_term: raw, p_agent_store_id: store.agent_store_id, p_direct_agent_only: true,
      });
      const agentData = agentRpc as any[] | null;
      if (!agentError && agentData) {
        allOrders = [...allOrders, ...(agentData as Order[])];
      }
    }
    
    // Sort all orders by date descending
    allOrders.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    
    const refreshedOrders = await Promise.all(allOrders.map(async (order: any) => {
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
  const enrichedOrders = await Promise.all(refreshedOrders.map(async (order) => {
      // COMMENTED OUT: mashup packages deactivated
      // For mtn_mashup and mashup orders, fetch size_gb_text and data_package_id from data_packages
      // This enriches the order with package details
      if ((order.network === "mtn_mashup" || order.network === "mashup") && order.package_id) {
        const { data: pkg } = supabase.from("data_packages").select("size_gb_text, bundle_id").eq("id", order.package_id).maybeSingle();
        return { ...order, size_gb_text: pkg?.size_gb_text, bundle_id: pkg?.bundle_id };
      }
      if (isSpecialNetwork(order.network) && order.package_id && !order.size_gb_text) {
        const { data: pkg } = await supabase.from("data_packages").select("size_gb_text").eq("id", order.package_id).maybeSingle();
        return { ...order, size_gb_text: pkg?.size_gb_text };
      }
      return order;
    }));
    
    setOrders(enrichedOrders);
    setSearching(false);
  }, [searchQuery, store?.id, store?.agent_store_id]);

  const clearSearch = () => {
    setSearchQuery("");
    setOrders([]);
    setSearchPerformed(false);
  };

  // Helpers
  const filteredPackages = packages.filter((p) => packageMatchesNetwork(p.network, networkFilter));
  const getPrice = (pkg: DataPackage) => subagentPrices[pkg.id] ?? pkg.price;
  const selectedPaymentPrice = paymentPkg ? getPrice(paymentPkg) : 0;

  const displayWhatsApp = store ? formatDisplayPhone(store.whatsapp_number || "") : "";
  const whatsappLink = store ? `https://wa.me/${getInternationalDigits(store.whatsapp_number || "")}` : "#";
  const groupLink = store?.show_whatsapp_group_icon && store?.whatsapp_group ? store.whatsapp_group : null;

  const getStatusIcon = (status: string) => {
    if (status === "refunded") return <XCircle className="h-4 w-4 text-amber-400" />;
    if (status === "completed" || status === "paid") return <CheckCircle className="h-4 w-4 text-green-400" />;
    if (status === "pending") return <Clock className="h-4 w-4 text-yellow-400" />;
    return <XCircle className="h-4 w-4 text-red-400" />;
  };

  const getStatusText = (status: string) => {
    if (status === "refunded") return "Refunded";
    if (status === "completed" || status === "paid") return "Payment Completed";
    if (status === "pending") return "Pending";
    return status;
  };

  // Loading
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: bgColor }}>
        <Zap className="h-10 w-10 animate-pulse" style={{ color: primaryColor }} />
      </div>
    );
  }

  // Not found
  if (notFound || !store) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: bgColor }}>
        <div className="text-center text-white">
          <Zap className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
          <h1 className="text-2xl font-bold mb-2">Store Not Found</h1>
          <p className="text-gray-400 mb-4">The store you are looking for does not exist.</p>
          <Button onClick={() => window.location.href = "https://agentsstore.shop"} style={{ background: primaryColor, color: primaryForeground }}>
            Go to AgentsStore
          </Button>
        </div>
      </div>
    );
  }

  return (
  <div className="storefront-readable min-h-screen font-sans" style={{ background: bgColor, color: "#fff" }}>
  <NotificationPopup surface="subagent-storefront" />
  {notifications.length > 0 && (
    <div className="px-3 pt-3">
      <AnnouncementTicker message={notifications.map((n) => n.message).join("  •  ")} />
    </div>
  )}
  {/* Notification Modal */}
      {modalOpen && undismissedNotifications.length > 0 && (
        <div className="fixed inset-0 z-[100] pointer-events-auto flex items-center justify-center bg-black/70 p-4">
          <div className="relative w-full max-w-md rounded-xl border border-border p-6 space-y-4" style={{ background: cardBg }}>
            <button onClick={closeAllNotifications} className="absolute top-3 right-3 text-muted-foreground hover:text-white"><X className="h-5 w-5" /></button>
            <div className="flex items-center gap-2 text-lg font-bold" style={{ color: primaryColor }}>
              <Megaphone className="h-5 w-5" /> Announcements
            </div>
            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
              {undismissedNotifications.map((n) => (
                <div key={n.id} className="relative rounded-lg p-3 text-sm" style={{ background: `${primaryColor}15`, borderLeft: `3px solid ${primaryColor}` }}>
                  <button onClick={() => dismissNotification(n.id)} className="absolute top-2 right-2 text-muted-foreground hover:text-white"><X className="h-4 w-4" /></button>
                  <p className="pr-6 text-gray-200 whitespace-pre-wrap">{n.message}</p>
                  <p className="text-xs text-muted-foreground mt-1">{new Date(n.created_at).toLocaleString()}</p>
                </div>
              ))}
            </div>
            <Button className="w-full" style={{ background: primaryColor, color: primaryForeground }} onClick={closeAllNotifications}>Dismiss All</Button>
          </div>
        </div>
      )}


      {/* Suspended Store Banner */}
      {store.suspended && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4">
          <div className="w-full max-w-md rounded-xl border border-red-500/50 bg-red-950/90 p-6 space-y-4 text-center">
            <div className="flex justify-center">
              <div className="rounded-full bg-red-500/20 p-4">
                <AlertTriangle className="h-12 w-12 text-red-500" />
              </div>
            </div>
            <h2 className="text-xl font-bold text-red-400">Store Suspended</h2>
            <p className="text-gray-300">
              This store has been temporarily suspended and cannot process orders at this time.
            </p>
            {agentInfo?.whatsapp_number && (
              <p className="text-sm text-gray-400">
                For assistance, contact the administrator at: <span className="text-white font-semibold">{agentInfo.whatsapp_number}</span>
              </p>
            )}
          </div>
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-border/50 backdrop-blur-md" style={{ background: `${cardBg}ee` }}>
        <div className="mx-auto max-w-6xl flex items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0" />
          <div className="flex items-center gap-2 flex-shrink-0">
            {undismissedNotifications.length > 0 && (
              <Button variant="ghost" size="icon" className="relative" onClick={() => setModalOpen(true)}>
                <Bell className="h-5 w-5" style={{ color: primaryColor }} />
                <span className="absolute -top-1 -right-1 h-4 w-4 rounded-full text-[10px] font-bold flex items-center justify-center" style={{ background: primaryColor, color: primaryForeground }}>{undismissedNotifications.length}</span>
              </Button>
            )}
            {groupLink && (
              <Button variant="ghost" size="icon" asChild>
                <a href={groupLink} target="_blank" rel="noopener noreferrer"><Users className="h-5 w-5" style={{ color: primaryColor }} /></a>
              </Button>
            )}
            <Button variant="ghost" size="icon" asChild>
              <a href={whatsappLink} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-5 w-5" style={{ color: primaryColor }} /></a>
            </Button>
          </div>
        </div>
      </header>

      {/* Store URL Banner - Redesigned for better appeal */}
      {store && (
        <>
        <div className="bg-[#11152f] px-4 py-7 text-center">
    <p className="text-2xl font-semibold uppercase tracking-wide text-white">Welcome to <span className="text-cyan-400">{store.store_name}</span></p>
    <button type="button" className="mt-5 rounded-full bg-emerald-400 px-8 py-3 text-lg font-semibold uppercase text-white shadow-lg" onClick={() => document.getElementById("storefront-services")?.scrollIntoView({ behavior: "smooth" })}>View Our Available Services</button>
    </div>
  <div id="storefront-services" className="relative px-4 py-6 overflow-hidden">
          <div className="absolute inset-0 opacity-30" style={{ background: `linear-gradient(135deg, ${primaryColor}30, ${primaryColor}10)` }} />
          <div className="max-w-6xl mx-auto relative z-10">
            <div className="rounded-[28px] border border-cyan-300/70 bg-gradient-to-r from-[#08152d] via-[#142b72] to-[#274fd1] p-5 text-white shadow-[0_0_24px_rgba(40,120,255,0.28)]">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
<div className="flex-1">
  <p className="text-xs font-semibold uppercase tracking-wide text-white/80 mb-2 flex items-center gap-2">
                    <Share2 className="h-3 w-3" /> Share Your Store
                  </p>
                                  <code 
                    className="block w-full rounded-lg px-3 py-2 font-mono text-sm font-semibold break-all"
                    style={{ color: primaryColor, backgroundColor: `${primaryColor}15`, border: `1px solid ${primaryColor}30` }}
                  >
                    {(DOMAINS.customDomainUrl((store as any).custom_domain, (store as any).custom_domain_status) ?? DOMAINS.getSubagentStoreUrl(store.store_name)).replace('https://', '')}
                  </code>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0 w-full sm:w-auto">
                  <Button 
                    size="sm" 
                    className="flex-1 sm:flex-auto rounded-full bg-white text-slate-900 font-semibold hover:bg-slate-100"
                    style={{ backgroundColor: primaryColor, color: primaryForeground }}
                    onClick={() => {
                      const url = DOMAINS.getSubagentStoreUrl(store.store_name);
                      if (navigator.share) {
                        navigator.share({
                          title: `${store.store_name} - Data Store`,
                          text: `Buy affordable data bundles from ${store.store_name}`,
                          url: url,
                        }).catch(() => {});
                      } else {
                        navigator.clipboard.writeText(url);
                        toast({
                          title: "Link copied!",
                          description: "Store link copied to clipboard",
                        });
                      }
                    }}
                  >
                    <Share2 className="h-4 w-4 mr-2" />
                    Share
                  </Button>
                  <Button 
                    size="sm" 
                    variant="outline"
                    className="flex-1 rounded-lg border-2 border-cyan-600 bg-cyan-50 font-semibold text-cyan-900 hover:bg-cyan-100 sm:flex-auto"
                    onClick={() => {
                      const url = DOMAINS.getSubagentStoreUrl(store.store_name);
                      navigator.clipboard.writeText(url);
                      toast({
                        title: "Link copied!",
                        description: "Store link copied to clipboard",
                      });
                    }}
                  >
                    <Copy className="h-4 w-4 mr-2" />
                    Copy
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </>
      )}

<main className="w-full px-0 py-6 space-y-6 sm:px-4">
  <StorefrontSectionCards active={activeSection} onSelect={(id) => selectSection(id)} onBecomeAgent={() => changeSubSubagentForm(true)} />
  <div id="storefront-section-content" className="scroll-mt-6" />
  <ActiveTabMaintenance active={activeSection === "vouchers" ? "instant" : activeSection} label={activeSection === "data" ? "Cheap Data" : activeSection === "vouchers" ? "Airtime & Data" : activeSection} onReturn={() => selectSection("data")} />
  {activeSection === "social-boost" && <SocialBoostPurchasePanel walletBalance={0} ownerType="subagent" storeId={store?.id} checkoutMode="paystack" showHistory={false} purchaseSource="Storefront" />}
  {activeSection === "products" && <PublicProductsSection allowGuestListing storeId={store?.id} storeKind="subagent" />}
  {activeSection === "services" && <HubtelPurchasePanel mode="services" ownerType="subagent" ownerId={store?.id} purchaseSource="storefront" />}
  {activeSection === "vouchers" && <HubtelPurchasePanel mode="instant" ownerType="subagent" ownerId={store?.id} purchaseSource="storefront" />}
  {activeSection === "subscription" && <DigitalServicesCatalog storefrontKind="subagent" storefrontId={store?.id} onBuy={(service) => setSelectedService(service)} />}
  {selectedService && <ServicePurchaseDialog service={selectedService} ownerType="subagent" ownerId={store?.id} onOpenChange={(open) => !open && setSelectedService(null)} />}
  {activeSection === "data" && <>
  <TrackOrderDropdown source="subagent-storefront" storeId={store?.id} primaryColor={primaryColor} hasResults={searchPerformed} searching={searching} onCancel={clearSearch} onTrack={(value) => { void searchOrders(value); }} />
  <SpinToWinCard target="subagent" />
  {(searching || searchPerformed) && <div className="mt-6 space-y-4">
    {searching ? <div className="py-8 text-center"><div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" /><p className="text-muted-foreground">Searching for your order…</p></div> : orders.length > 0 ? <div><p className="mb-3 text-sm font-medium text-foreground">Found {orders.length} order(s):</p><div className="max-h-[500px] space-y-4 overflow-y-auto pr-2">{orders.map((order) => { const displayStatus = normalizeOrderStatus(order); return <div key={order.id} className="flex flex-col rounded-lg border border-border bg-background/50 p-4 transition-colors hover:bg-background"><div className="flex flex-col justify-between gap-2 border-b border-border/50 pb-3 sm:flex-row sm:items-center"><div className="space-y-1"><div className="flex flex-wrap items-center gap-2"><Badge variant="outline" className="font-mono text-xs">{order.id.slice(0, 8)}…</Badge><span className="text-sm font-medium text-foreground">{order.customer_number}</span></div><div className="flex items-center gap-3 text-sm"><span className="uppercase text-muted-foreground">{isSpecialNetwork(order.network) ? getNetworkLabel(order.network) : order.network}</span><span className="font-bold">{(order as any).size_gb_text || (isSpecialNetwork(order.network) ? "" : `${order.size_gb}GB`)}</span><span className="text-primary">GHC {Number(order.amount).toFixed(2)}</span></div><p className="text-xs text-muted-foreground">{new Date(order.created_at).toLocaleString()}</p></div><div className="flex items-center gap-2">{getStatusIcon(displayStatus)}<Badge className={displayStatus === "refunded" ? "border-amber-500/30 bg-amber-500/20 text-amber-400" : displayStatus === "processed" ? "border-indigo-600/30 bg-indigo-600/20 text-indigo-400" : displayStatus === "delivered" ? "border-green-600/30 bg-green-600/20 text-green-400" : displayStatus === "pending" || displayStatus === "in-queue" || displayStatus === "waiting" ? "border-yellow-600/30 bg-yellow-600/20 text-yellow-400" : "border-blue-600/30 bg-blue-600/20 text-blue-400"}>{displayStatus === "delivered" ? "Delivered" : orderStatusLabel(order)}</Badge>{checkingOrderIds.has(order.id) && <span className="whitespace-nowrap text-[11px] text-muted-foreground">checking latest status…</span>}</div></div><div className="pt-3"><SubagentOrderTrackingCard order={order} store={store} toast={toast} onReportClick={(o) => { setReportOrder(o); setReportDialogOpen(true); }} /></div></div>; })}</div></div> : <div className="rounded-lg border border-border bg-background/50 py-8 text-center"><Package className="mx-auto mb-2 h-10 w-10 text-muted-foreground" /><p className="text-muted-foreground">No orders found for &quot;{searchQuery}&quot;.</p><p className="mt-1 text-xs text-muted-foreground">Check the contact number, or check your order ID.</p></div>}
  </div>}
  <DeliveryProgressCard selectedNetwork={getNetworkFamily(networkFilter)} />
  </>}

        {activeSection === "data" && <>
        {/* Network Tabs */}
<div className="grid w-full grid-cols-2 gap-2 pb-2 sm:grid-cols-3 lg:grid-cols-5">
  {["mtn", "mtn_express", "mashup", "telecel", "airteltigo"].map((net) => {
    const isSelected = activeSection === "data" && getNetworkFamily(networkFilter) === net;
    return (
            <Button
              key={net}
              variant={isSelected ? "default" : "outline"}
              size="sm"
              onClick={() => { setNetworkFilter(net); selectSection("data"); }}
              style={isSelected ? { background: getNetworkColor(net), color: net === "mtn" || net === "mtn_express" ? "#000" : "#fff" } : {}}
className="h-8 min-w-0 flex-1 whitespace-nowrap border-foreground/40 bg-background px-1 text-foreground hover:bg-muted hover:text-foreground text-[10px] sm:flex-none sm:px-2 sm:text-xs"
            >
              <Wifi className="h-4 w-4 mr-1" />
              {formatNetworkName(net)}
            </Button>
    );
  })}

        </div>
        <NetworkSubTabs value={networkFilter} onChange={setNetworkFilter} packages={packages} className="pb-2" />

        </>}

        {activeSection === "sms" && <Card className="rounded-none border-x-0 sm:rounded-lg sm:border-x border-primary/30 bg-primary/5"><CardContent className="p-4 sm:p-6"><h2 className="mb-2 text-center font-display text-2xl font-bold">Bulk SMS</h2><p className="mb-6 text-center text-sm text-muted-foreground">Send SMS and pay securely with Paystack. Sign-in is not required.</p><SmsComposer ownerType="subagent" ownerId={store?.id} publicMode storeUrl={typeof window !== "undefined" ? window.location.href : undefined} /></CardContent></Card>}

        {/* AFA Bundles Section */}
        {activeSection === "afa" ? (
          <div className="w-full pb-8 space-y-8">
            {/* Track AFA registration status — shown at the very top */}
            <AFARegistrationTracker storeLabel={store?.store_name} />
            {/* Pass only subagentStoreId so the subagent's own set price is shown */}
            <AFAPackagesDisplay
              subagentStoreId={store?.id}
              onRegisterClick={(packageId, packageName, price) => {
                setSelectedAFAPackage({ id: packageId, name: packageName, price });
              }}
              themeColor={primaryColor}
            />
          </div>
        ) : null}

        {/* Bulk Orders Section */}
        {activeSection === "bulk" ? (
          <Card className="rounded-none border-x-0 sm:rounded-lg sm:border-x border-primary/30 bg-primary/5">
            <CardContent className="p-6 space-y-6">
              <div className="text-center mb-4">
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-full mb-4" style={{ backgroundColor: `${primaryColor}20` }}>
                  <Layers className="h-8 w-8" style={{ color: primaryColor }} />
                </div>
                <h2 className="text-2xl font-bold text-foreground">Bulk Orders</h2>
                <p className="text-muted-foreground">Send data to multiple recipients at once via Paystack</p>
              </div>

              {/* Step 1: Select Network */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className="flex items-center justify-center w-7 h-7 rounded-full text-sm font-bold" style={{ backgroundColor: primaryColor, color: primaryForeground }}>1</span>
                  <span className="font-semibold text-lg">SELECT NETWORK</span>
                </div>
                <div className="flex gap-3 flex-wrap justify-center">
                  <Button variant={bulkNetwork === "mtn" ? "default" : "outline"} className={`px-4 sm:px-6 py-2 sm:py-4 text-sm sm:text-base font-bold ${bulkNetwork === "mtn" ? "bg-yellow-500 hover:bg-yellow-600 text-black" : ""}`} onClick={() => setBulkNetwork("mtn")}>MTN</Button>
                  <Button variant={bulkNetwork === "telecel" ? "default" : "outline"} className={`px-4 sm:px-6 py-2 sm:py-4 text-sm sm:text-base font-bold ${bulkNetwork === "telecel" ? "bg-red-600 hover:bg-red-700" : ""}`} onClick={() => setBulkNetwork("telecel")}>Telecel</Button>
                  <Button variant={bulkNetwork === "airteltigo" ? "default" : "outline"} className={`px-4 sm:px-6 py-2 sm:py-4 text-sm sm:text-base font-bold ${bulkNetwork === "airteltigo" ? "bg-blue-600 hover:bg-blue-700" : ""}`} onClick={() => setBulkNetwork("airteltigo")}>AirtelTigo</Button>
                </div>
              </div>

              {/* Step 2: Recipients */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className="flex items-center justify-center w-7 h-7 rounded-full text-sm font-bold" style={{ backgroundColor: primaryColor, color: primaryForeground }}>2</span>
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
                  rows={6}
                  className="w-full font-mono text-sm bg-secondary/50 border border-border rounded-lg p-3 resize-none focus:outline-none focus:ring-2 focus:ring-primary"
                />

                {/* Format Guide */}
                <div className="rounded-lg p-4 space-y-2" style={{ backgroundColor: `${primaryColor}20`, borderColor: `${primaryColor}50`, borderWidth: 1 }}>
                  <p className="font-semibold" style={{ color: primaryColor }}>Format: 0241234567 2 (phone then GB size per line)</p>
                  <p className="text-sm text-muted-foreground">Or use the global package below if all numbers get the same bundle.</p>
                  <p className="text-xs text-muted-foreground">
                    Valid prefixes: {bulkNetwork === "mtn" ? "024, 025, 053, 054, 055, 059" : bulkNetwork === "telecel" ? "020, 050" : "026, 027, 056, 057"}
                  </p>
                </div>
              </div>

              {/* Step 3: Global Package (optional) */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className="flex items-center justify-center w-7 h-7 rounded-full text-sm font-bold" style={{ backgroundColor: primaryColor, color: primaryForeground }}>3</span>
                  <span className="font-semibold text-lg">GLOBAL PACKAGE (Optional)</span>
                </div>
                <p className="text-sm text-muted-foreground">If set, all recipients without a specified GB size will receive this package.</p>
                <select
                  value={bulkGlobalSize?.toString() || "none"}
                  onChange={(e) => setBulkGlobalSize(e.target.value === "none" ? null : Number(e.target.value))}
                  className="w-full md:w-64 bg-secondary/50 border border-border rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="none">None (use per-line sizes)</option>
                  {packages.filter(p => p.network.toLowerCase() === bulkNetwork).map(p => {
                    const price = subagentPrices[p.id] ?? p.price;
                    return <option key={p.id} value={p.size_gb.toString()}>{p.size_gb}GB - GH�� {price.toFixed(2)}</option>;
                  })}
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
                    const price = pkg ? (subagentPrices[pkg.id] ?? pkg.price) : 0;
                    return sum + price;
                  }, 0);
                  const paystackFee = Math.ceil(totalCost * 0.0198 * 100) / 100;
                  const grandTotal = totalCost + paystackFee;
                  
                  return (
                    <>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-4">
                        <div className="text-center p-2 sm:p-3 bg-secondary/50 rounded-lg">
                          <p className="text-xl sm:text-2xl font-bold">{parsed.length}</p>
                          <p className="text-xs text-muted-foreground">Valid Recipients</p>
                        </div>
                        <div className="text-center p-2 sm:p-3 bg-secondary/50 rounded-lg">
                          <p className="text-xl sm:text-2xl font-bold">{totalGb}GB</p>
                          <p className="text-xs text-muted-foreground">Total Data</p>
                        </div>
                        <div className="text-center p-2 sm:p-3 bg-secondary/50 rounded-lg">
                          <p className="text-xl sm:text-2xl font-bold" style={{ color: primaryColor }}>GHC {totalCost.toFixed(2)}</p>
                          <p className="text-xs text-muted-foreground">Data Cost</p>
                        </div>
                        <div className="text-center p-2 sm:p-3 bg-secondary/50 rounded-lg">
                          <p className="text-xl sm:text-2xl font-bold text-green-500">GHC {grandTotal.toFixed(2)}</p>
                          <p className="text-xs text-muted-foreground">Total (incl. fees)</p>
                        </div>
                      </div>
                      
                      {paystackFee > 0 && (
                        <p className="text-sm text-muted-foreground text-center">Paystack fee (1.98%): GH�� {paystackFee.toFixed(2)}</p>
                      )}
                      
                      <div className="flex gap-3 flex-wrap">
                        <Button
                          className="flex-1"
                          style={{ background: primaryColor, color: primaryForeground }}
                          disabled={bulkProcessing || parsed.length === 0}
                          onClick={async () => {
                            if (parsed.length === 0 || !store) return;
                            setBulkProcessing(true);
                            
                            try {
                              const recipients = parsed.map(r => {
                                const pkg = packages.find(p => p.network.toLowerCase() === bulkNetwork && p.size_gb === r.size);
                                const price = pkg ? (subagentPrices[pkg.id] ?? pkg.price) : 0;
                                return {
                                  phone: r.phone,
                                  size_gb: r.size,
                                  package_id: pkg?.id,
                                  price: price
                                };
                              });
                              
                              const callbackUrl = window.location.href.split("?")[0] + "?bulk_payment=true";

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
                                    recipient_count: parsed.length,
                                    subagent_store_id: store.id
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
        ) : activeSection === "data" ? (
          /* Packages Grid */
          <>
          {/* USSD Info Banner */}
          {SHOW_USSD && store?.show_ussd_on_storefront !== false && store?.topup_reference && (
            <div className="block mb-4 rounded-xl border border-[#064e5f] bg-[#071316] p-4 text-foreground shadow-sm">
              <div className="flex items-center justify-center gap-3 text-center">
                <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
                  <Phone className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Buy data via USSD - No internet needed!</p>
                  <p className="text-lg sm:text-xl font-bold font-mono text-primary">
                    <a href={ussdTelHref("tertiary", store.topup_reference)} className="hover:underline">{ussdDial("tertiary", store.topup_reference)}</a>
                  </p>
                  <p className="text-xs text-muted-foreground">Access Code: <span className="font-mono font-bold text-foreground">{store.topup_reference}</span></p>
                </div>
              </div>
            </div>
          )}
          <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, 300px), 1fr))` }}>
            {loading ? (
              <div className="col-span-full flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : filteredPackages.length === 0 ? (
              <div className="col-span-full text-center py-12">
                <Package className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <p className="text-muted-foreground">No packages available for this network</p>
              </div>
            ) : (
              filteredPackages.map((pkg) => {
                const price = getPrice(pkg);
                const isInactive = pkg.active === false;
                const isOffline = pkg.is_online === false;
      // COMMENTED OUT: mashup packages deactivated
      const isMTNMashup = pkg.network === "mtn_mashup" || pkg.network === "mashup";
      // Show Express badge only on specific mtn_mashup packages (matching flyer image)
      const showExpress = pkg.network === "mtn_mashup" && ["125mins + 0.36GB", "360mins + 0.87GB", "700mins + 1.6GB", "1.7GB", "3.4GB", "6.8GB", "8.5GB", "10.2GB", "20GB"].includes(pkg.size_gb_text || "");
                return (
                  <Card 
                    key={pkg.id} 
                    className={`relative border-0 shadow-lg transition-all w-full ${isInactive ? "opacity-50 grayscale cursor-not-allowed" : "hover:shadow-xl cursor-pointer"}`}
                    style={isMTNMashup ? { background: "linear-gradient(135deg,#FFA500 0%,#FF8C00 100%)" } : { background: cardBg, borderColor: "var(--border)" }}
                    onClick={() => { if (isInactive) return; setPaymentPkg(pkg); setPaymentOpen(true); }}
                  >
                    <CardContent className="p-6 text-center space-y-4">
                      {(isInactive || isOffline) && (
                        <PackageStatusIndicator status={isOffline ? "offline" : "not_available"} note={pkg.inactive_note} />
                      )}
                      {isMTNMashup ? (
                        <>
                          <div className="relative bg-white/20 rounded-lg p-3 mb-3">
                            {showExpress && <div className="absolute top-1 right-1 bg-yellow-400 text-black px-2 py-1 rounded text-xs font-bold">Express</div>}
                            <p className="font-semibold text-base text-white">Special MTN Mashup</p>
                            <p className="text-xs opacity-90 text-white">Data Bundle</p>
                          </div>
                          <p className="text-3xl sm:text-4xl md:text-5xl font-bold text-white">{pkg.size_gb_text}</p>
                          <p className="text-base font-medium text-white">GHC {Number(price).toFixed(2)} - Valid forever</p>
                          <div className="space-y-2 text-sm text-white">
                            <div className="flex items-center justify-center gap-2"><Check className="h-4 w-4" />No SMS is sent for data delivery. Check your balance before purchasing.</div>
                          </div>
                          <Button variant="secondary" size="lg" className="w-full font-semibold bg-orange-700 hover:bg-orange-800 text-white border-0">Buy Now</Button>
                        </>
                      ) : (
                        <>
                          <p className="font-display text-4xl font-extrabold leading-none text-white">{getPackageDisplayName(pkg)}</p>
                          <p className="text-sm font-bold uppercase" style={{ color: getNetworkColor(pkg.network) }}>{formatNetworkName(pkg.network)}</p>
                          <div className="space-y-1 leading-tight">{theme.show_agent_price && <p className="text-xs font-semibold text-white/60">Agent price: <span className="text-cyan-300">GHC {Number(pkg.price).toFixed(2)}</span></p>}{theme.show_subsubagent_price && <p className="text-xs font-semibold text-white/60">Subagent price: <span className="text-cyan-300">GHC {Number(price).toFixed(2)}</span></p>}<p className="text-xs font-semibold text-white/75">Your price:</p><p className="text-2xl font-extrabold text-white">GHC {Number(price).toFixed(2)}</p></div>
                          <Button size="lg" disabled={isInactive} className="mt-1 h-9 w-full rounded-full border border-white/30 bg-white/10 font-bold text-white hover:bg-white/20" onClick={(event) => { event.stopPropagation(); if (!isInactive) { setPaymentPkg(pkg); setPaymentOpen(true); } }}>{isInactive ? "Not Available" : "Buy Now"}</Button>
                        </>
                      )}
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>
          </>
        ) : null}

        {/* SUB-SUBAGENT REGISTRATION DIALOG */}
        <Dialog open={showSubSubagentForm} onOpenChange={changeSubSubagentForm}>
          <DialogContent className="max-w-md max-h-[95vh] flex flex-col">
            <div className="overflow-y-auto flex-1">
              <DialogHeader>
                <DialogTitle>Become Agent</DialogTitle>
                <DialogDescription>
                  Register your agent store under {store?.store_name}
                </DialogDescription>
              </DialogHeader>
              {store && (
                <div className="mt-4">
                  <SubSubagentRegistrationForm
                    subagentStoreId={store.id}
                    subagentStoreName={store.store_name}
                    primaryColor={primaryColor}
                    primaryForeground={primaryForeground}
                    onClose={() => changeSubSubagentForm(false)}
                  />
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>

        {/* Support */}
        <Card style={{ background: cardBg }} className="border-border">
          <CardContent className="p-4">
            <h3 className="font-semibold mb-3" style={{ color: primaryColor }}>Need Help?</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="flex items-center gap-3">
                <Phone className="h-5 w-5 flex-shrink-0" style={{ color: primaryColor }} />
                <div>
                  <p className="text-muted-foreground text-xs">Support</p>
                  <p className="font-mono cursor-pointer hover:underline" onClick={() => { navigator.clipboard.writeText(store.support_number || ""); toast({ title: "Copied!" }); }}>
                    {formatDisplayPhone(store.support_number || "")} <Copy className="h-3 w-3 inline" />
                  </p>
                </div>
              </div>

            </div>
          </CardContent>
        </Card>

        {/* Footer */}
        <footer className="text-center py-6 border-t border-border space-y-2">
          <p className="text-sm text-muted-foreground">
            Powered by <span className="font-bold">ZYTRIX <span style={{ color: primaryColor }}>TECH</span></span>
          </p>
          <p className="text-sm text-muted-foreground">
            agent login? <a href={DOMAINS.getSubSubagentLoginUrl()} className="font-semibold hover:underline" style={{ color: primaryColor }}>Login here</a>
          </p>
          <p className="text-sm text-muted-foreground">
            store owner login? <a href="https://agentsstore.shop/login" className="font-semibold hover:underline" style={{ color: primaryColor }}>Login here</a>
          </p>
        </footer>
      </main>

      {/* Payment Dialog */}
      {paymentPkg && (
        <PaymentDialog
          isOpen={paymentOpen}
          onOpenChange={setPaymentOpen}
          package={paymentPkg}
          packageId={paymentPkg.id}
          price={selectedPaymentPrice}
          storeId={store.agent_store_id}
          subagentStoreId={store.id}
          phoneNumber={customerPhone}
          onPhoneNumberChange={setCustomerPhone}
          storeName={store.store_name}
        />
      )}

      <PaymentVerifier storeId={store.id} isSubagent={true} />
      <AFARegistrationSuccess />

      {/* AFA Registration Dialog — uses AFA-registration edge function directly */}
      <Dialog open={!!selectedAFAPackage} onOpenChange={(v) => { if (!v) setSelectedAFAPackage(null); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>AFA Registration — {selectedAFAPackage?.name}</DialogTitle>
            <DialogDescription>
              Complete your details below to register for AFA. Registration fee: GHC{selectedAFAPackage?.price?.toFixed(2)}.
            </DialogDescription>
          </DialogHeader>
          {selectedAFAPackage && (
            <AFARegistrationFormStandalone
              key={selectedAFAPackage.id}
              registrationFee={selectedAFAPackage.price}
              agentStoreId={store.agent_store_id}
              subagentStoreId={store.id}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Report Complaint Dialog — lazy-loaded to break circular dep */}
      <Suspense fallback={null}>
        {reportOrder && (
          <ReportComplaintDialog
            open={reportDialogOpen}
            onOpenChange={setReportDialogOpen}
            order={reportOrder}
            complaintType="subagent"
            subagentStoreId={store.id}
          />
        )}
      </Suspense>

      {/* Floating WhatsApp Group Icon - Draggable */}
      {groupLink && (
        <DraggableFAB
          initialBottom={freeDataEnabled ? 88 : 24}
          initialRight={24}
          storageKey="whatsapp-group-subagent"
          href={groupLink}
          title="Join WhatsApp Group"
        >
          <div className="flex items-center justify-center w-12 h-12 rounded-full bg-[#25D366] hover:bg-[#20B859] text-white shadow-lg transition-all duration-300 hover:scale-110">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="white">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
            </svg>
          </div>
        </DraggableFAB>
      )}

      {/* Claim Free Data Dialog — lazy-loaded to break circular dep */}
      <Suspense fallback={null}>
        <ClaimFreeDataDialog
          open={claimFreeDataOpen}
          onOpenChange={setClaimFreeDataOpen}
          storeId={store.agent_store_id}
          subagentStoreId={store.id}
        />
      </Suspense>

      {/* Claim Free Data FAB - draggable */}
      {freeDataEnabled && (
        <DraggableFAB
          initialBottom={groupLink ? 88 : 24}
          initialRight={24}
          storageKey="claim-free-data-subagent"
          onClick={() => setClaimFreeDataOpen(true)}
          title="Promo Codes Available"
        >
<PromoCodeFreeDataIcon />
        </DraggableFAB>
      )}

      {/* Support ChatBot */}
      <ChatBot page="subagent-storefront" />
    </div>
  );
}

export default SubagentStorefront;
