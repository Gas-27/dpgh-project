import DashboardTutorial, { SUBSUBAGENT_TUTORIAL } from "@/components/DashboardTutorial";
import FlyerTabs from "@/components/FlyerExtras";
import MarketingHub from "@/components/MarketingHub";
import OverviewPill from "@/components/OverviewPill";
import { useState, useEffect, useRef } from "react";
  import { supabase } from "@/integrations/supabase/client";
import { useWalletSync } from "@/hooks/useWalletSync";
import { assertNumbersNotBlocked } from "@/lib/assertNumbersNotBlocked";
  import { getWithdrawalPauseMessage } from "@/lib/withdrawalControls";
import { debitOwnWallet, refundFailedOrder, creditUpline, newOrderId } from "@/lib/wallet";
   import PromoCodesPanel from "@/components/PromoCodesPanel";
import { refundStorefrontOrder } from "@/services/paystackRefund";
import { verifyHubtelMsisdn } from "@/services/hubtelService";
import { useAuth } from "@/hooks/useAuth";
import { OrderStatusBadge } from "@/components/OrderStatusBadge";
import { RefundStatusCell } from "@/components/RefundStatusCell";
import { useStorefrontRefunds } from "@/hooks/useStorefrontRefunds";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  Store, Settings, LogOut, BarChart3, ShoppingCart, ArrowDownToLine, Copy,
  ExternalLink, Wallet, Loader2, Edit2, Save, Phone, Menu, Image, Bell, Palette, Percent, AlertTriangle, ShieldAlert,
  ChevronUp, ChevronDown, BookOpen, Search, TrendingUp, Plus, Minus, LayoutGrid, RotateCcw, Zap,
  Users, DollarSign, Send, Trash2, Clock, UserCheck, RefreshCw, ClipboardList, Package, BriefcaseBusiness, Globe2, CreditCard, Sparkles, Gift, Share2
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import RoleServicesPanel from "@/components/RoleServicesPanel";
import DashboardPurchaseTabs from "@/components/DashboardPurchaseTabs";
import TrainingVideosSection from "@/components/TrainingVideosSection";
import AgentProductStorePanel from "@/components/AgentProductStorePanel";
import MarketplaceBanner from "@/components/MarketplaceBanner";
import PublicProductsSection from "@/components/PublicProductsSection";
import OrderNumberApprovalForm from "@/components/OrderNumberApprovalForm";
import CustomDomainPanel from "@/components/CustomDomainPanel";
import DomainDashboardPanel from "@/components/DomainDashboardPanel";
import { isValidStoreName, sanitizeStoreName, STORE_NAME_RULE } from "@/utils/storeUtils";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger, SheetClose } from "@/components/ui/sheet";
import NetworkIndicator from "@/components/NetworkIndicator";
import { detectNetwork, phoneMatchesNetwork, isValidPhoneLength } from "@/lib/phoneUtils";
import { isNumberSubmittedForApproval } from "@/lib/numberApprovalCheck";
import { Switch } from "@/components/ui/switch";
import FlyerGenerator from "@/components/FlyerGenerator";
import DynamicFlyer from "@/components/DynamicFlyer";
// COMMENTED OUT: mashup packages deactivated
// import MashupFlyerGenerator from "@/components/MashupFlyerGenerator";
import SubSubagentAFAPriceManager from "@/components/SubSubagentAFAPriceManager";
import AFARegistrationTracker from "@/components/AFARegistrationTracker";
import SubSubagentAFABundleRegistrations from "@/components/SubSubagentAFABundleRegistrations";
import WalletAFARegistration from "@/components/WalletAFARegistration";
import { DOMAINS } from "@/config/domains";
import { openGameHubIfAvailable } from "@/lib/tabControls";
import ChatBot from "@/components/ChatBot";
import ReportCenter from "@/components/ReportCenter";
import ReportComplaintDialog from "@/components/ReportComplaintDialog";
import AlreadyReportedButton from "@/components/AlreadyReportedButton";
import { useReportedOrders } from "@/hooks/useReportedOrders";
import ReportNotificationBadge from "@/components/ReportNotificationBadge";
import SmsComposer from "@/components/SmsComposer";
import ScheduleSms from "@/components/ScheduleSms";
import SmsHistory from "@/components/SmsHistory";
import DeliveryProgressCard from "@/components/DeliveryProgressCard";
import NetworkTabs from "@/components/NetworkTabs";
import ScheduleDataPurchase from "@/components/ScheduleDataPurchase";
import NotificationPopup from "@/components/NotificationPopup";
import { normalizeOrderStatus, orderStatusLabel } from "@/utils/orderStatus";
import { SHOW_USSD } from "@/lib/ussdVisibility";
import { USSD_CODES } from "@/lib/ussdCodes";

// Helper function to get current order stage
function getOrderStatusLabel(status: string): string {
  switch ((status || "").toLowerCase().trim()) {
    case "pending":    return "Waiting for Portal";
    case "processing": return "Processing";
    case "waiting":    return "Waiting";
    case "in-queue":   return "In Queue";
    case "delivered":  return "Delivered";
    case "failed":     return "Failed";
    case "refunded":   return "Refunded";
    default:           return status || "Pending";
  }
}

function getOrderStage(order: any): string {
  return orderStatusLabel(order);
}

interface SubagentStore {
  id: string;
  store_name: string;
  whatsapp_number?: string;
  support_number?: string;
  momo_number?: string;
  momo_name?: string;
  momo_network?: string;
  wallet_balance: number;
  approved: boolean;
  agent_store_id: string;
  created_at: string;
  theme_config?: any;
  store_headline?: string;
  whatsapp_group?: string;
  custom_domain?: string | null;
  custom_domain_status?: string;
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
  package_id?: string;
}

interface WithdrawalRequest {
  id: string;
  amount: number;
  status: string;
  created_at: string;
}

// Default theme
  const DEFAULT_THEME = { primary: "#38bdf8", primary_foreground: "#000000", background: "#0a0a0a", card_background: "#171717", gridColumns: 2, layout: ["header", "delivery", "categories", "tracking", "products"] as string[], sectionWidths: { header: 12, delivery: 12, categories: 12, tracking: 12, products: 12 } as Record<string, number> };

// Instruction manual sections
const MANUAL_SECTIONS = [
  { icon: "📊", title: "Overview", content: `Your dashboard home. See wallet balance, total revenue, pending orders, and store status at a glance.\n\n• Wallet Balance – funds available to withdraw\n• Total Revenue – sum of all completed orders\n• Pending Orders – orders awaiting fulfillment` },
  { icon: "🛒", title: "Buy Data", content: `Purchase data bundles at your agent's base price to resell in your store.\n\n• Select network (MTN, AirtelTigo, Telecel)\n• Choose package size\n• Enter customer number\n• Confirm purchase` },
  { icon: "💰", title: "Store Prices", content: `Set your selling prices for each data package.\n\n• Cost from Agent = what your agent charges you\n• Your Selling Price = what customers pay you\n• Profit = Your Selling Price - Cost from Agent\n\nUse markup to increase all prices by a percentage.` },
  { icon: "📦", title: "Orders", content: `View all customer orders.\n\n• Track order status (pending, completed, failed)\n• See customer details and amounts\n• Monitor your sales history` },
  { icon: "💸", title: "Withdraw", content: `Cash out your wallet balance to your MoMo account.\n\n• Minimum withdrawal: GHC 10.00\n• Only one pending withdrawal at a time\n• Processed within 24 hours` },
  { icon: "🎨", title: "Flyer Generator", content: `Create promotional flyers for your store.\n\n• Customize colors and design\n• Add your store name and contact\n• Download or share to WhatsApp` },
  { icon: "🎨", title: "Appearance", content: `Customize your store appearance.\n\n• Change primary color\n• Update store banner\n• Modify theme settings` },
  { icon: "⚙️", title: "Settings", content: `Manage your store information.\n\n• Store Name\n• WhatsApp Number\n• Support Number` },
];

const SubSubagentDashboard = () => {
  const { signOut, user, isAdmin } = useAuth();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();

  // Check if admin is impersonating (via token or localStorage)
  const getImpersonationData = () => {
    if (typeof window === 'undefined') return { storeId: null, storeName: null };
    
    // Check URL params first (for cross-domain admin impersonation)
    const adminToken = searchParams.get("admin_token");
    if (adminToken) {
      try {
        const decoded = JSON.parse(decodeURIComponent(atob(adminToken)));
        if (decoded.timestamp && Date.now() - decoded.timestamp < 3600000) {
          // Store in localStorage for subsequent navigations and remove from URL
          localStorage.setItem("admin_impersonate_subsubagent", decoded.userId || "");
          localStorage.setItem("admin_impersonate_subsubagent_store", decoded.storeId || "");
          // Clean URL
          window.history.replaceState({}, document.title, window.location.pathname);
          return { storeId: decoded.storeId, storeName: decoded.storeName };
        }
      } catch (e) {
        console.error("Invalid admin token");
      }
    }
    
    // Fall back to localStorage
    const storeId = localStorage.getItem("admin_impersonate_subsubagent_store");
    return storeId ? { storeId, storeName: null } : { storeId: null, storeName: null };
  };

  const impersonationData = getImpersonationData();
  const [isImpersonating] = useState(() => !!impersonationData.storeId);
  
  const exitImpersonation = () => {
    localStorage.removeItem("admin_impersonate_subsubagent");
    localStorage.removeItem("admin_impersonate_subsubagent_store");
    window.location.href = "/admin";
  };

  // For sub-subagents, we support store_id from URL (for registration redirect)
  const storeIdFromUrl = searchParams.get("store_id");

  const [subagentStore, setSubagentStore] = useState<SubagentStore | null>(null);
  const [parentSubagentStoreName, setParentSubagentStoreName] = useState<string>("");
  const [orders, setOrders] = useState<Order[]>([]);
  const { isReported } = useReportedOrders(orders);
  const [reportOrder, setReportOrder] = useState<any | null>(null);
  const [allRefundedOrders, setAllRefundedOrders] = useState<Order[]>([]);
  const [refundedOrdersTotal, setRefundedOrdersTotal] = useState(0);
  const [refundingOwnOrderId, setRefundingOwnOrderId] = useState<string | null>(null);
  const [initiatedOwnRefundIds, setInitiatedOwnRefundIds] = useState<Set<string>>(new Set());
  const { refundsByOrderId, setOptimisticRefund, clearRefund } = useStorefrontRefunds(subagentStore?.id);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [totalOrderCount, setTotalOrderCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [editingStore, setEditingStore] = useState(false);
  const [storeForm, setStoreForm] = useState<Partial<SubagentStore>>({});
  const [saving, setSaving] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawLoading, setWithdrawLoading] = useState(false);
  // Payout / transfer recipient state (mirrors SubagentDashboard)
  const [transferRecipients, setTransferRecipients] = useState<any[]>([]);
  const [selectedRecipient, setSelectedRecipient] = useState("");
  const [createNewRecipient, setCreateNewRecipient] = useState(false);
  const [recipientName, setRecipientName] = useState("");
  const [mobileNetwork, setMobileNetwork] = useState("mtn");
  const [mobileNumber, setMobileNumber] = useState("");
  const [recipientLookupLoading, setRecipientLookupLoading] = useState(false);
  const [recipientVerifiedNumber, setRecipientVerifiedNumber] = useState("");
  const lookupRecipientName = async (number: string) => {
    const localNumber = number.replace(/\D/g, "");
    if (localNumber.length !== 10 || recipientLookupLoading) return;
    const normalized = `233${localNumber.slice(1)}`;
    setRecipientLookupLoading(true);
    try { const response = await fetch("https://api.dataplug.store/functions/v1/hubtel-msisdn-lookup", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token || ""}` }, body: JSON.stringify({ msisdn: normalized, mobile_number: normalized, destination: normalized }) }); const result = await response.json().catch(() => ({})); const name = result.name || result.data?.name || result.data?.account_name || result.account_name || result.customer_name; if (!response.ok || !name) throw new Error(result.error || result.message || "This number could not be verified"); setRecipientName(String(name)); setRecipientVerifiedNumber(localNumber); } catch (error) { toast({ title: "Recipient lookup failed", description: error instanceof Error ? error.message : "This number could not be verified", variant: "destructive" }); } finally { setRecipientLookupLoading(false); }
  };

  const detectNetwork = (number: string): string => {
    const prefix = number.replace(/\D/g, "").substring(0, 3);
    const mtn = ["024","025","053","054","055","059"];
    const telecel = ["020","050"];
    const airteltigo = ["026","027","056","057"];
    if (mtn.includes(prefix)) return "mtn";
    if (telecel.includes(prefix)) return "telecel";
    if (airteltigo.includes(prefix)) return "airteltigo";
    return mobileNetwork;
  };

  const handleMobileNumberChange = (value: string) => {
    setMobileNumber(value);
    if (value.replace(/\D/g, "").length >= 3) {
      setMobileNetwork(detectNetwork(value));
    }
  };
  const [editingRecipient, setEditingRecipient] = useState<any>(null);
  const [withdrawalCooldownEndTime, setWithdrawalCooldownEndTime] = useState<number | null>(null);
  const [cooldownTimeRemaining, setCooldownTimeRemaining] = useState<string | null>(null);
  const [packages, setPackages] = useState<any[]>([]);
  const [basePrices, setBasePrices] = useState<Record<string, number>>({});
  // What the parent SUBAGENT pays their AGENT per package (the agent->subagent price).
  // Kept separate from basePrices so wallet purchases can split profit across all 3 tiers.
  const [agentToSubagentCost, setAgentToSubagentCost] = useState<Record<string, number>>({});
  const [subagentPrices, setSubagentPrices] = useState<Record<string, number>>({});
  const [editedPrices, setEditedPrices] = useState<Record<string, number | string>>({});
  const [markupPercent, setMarkupPercent] = useState("");
  const [networkFilter, setNetworkFilter] = useState("mtn");
 const [telecelPackageType, setTelecelPackageType] = useState<"cheap" | "special">("cheap");
  const [savingPrices, setSavingPrices] = useState(false);
  // Wallet top-up (Paystack) state
  const [paystackTopupAmount, setPaystackTopupAmount] = useState("");
  const [topupLoading, setTopupLoading] = useState(false);
  const [topupHistory, setTopupHistory] = useState<{ id: string; amount: number; paystack_reference: string | null; created_at: string }[]>([]);
  const [manualOpen, setManualOpen] = useState(false);
  const [openManualSection, setOpenManualSection] = useState<number | null>(null);
  const [orderSearch, setOrderSearch] = useState("");
  const [buyingPkg, setBuyingPkg] = useState<any>(null);
  const [buyCustomerNumber, setBuyCustomerNumber] = useState("");
  const [buyLoading, setBuyLoading] = useState(false);
  const [buyStep, setBuyStep] = useState<"phone" | "confirm">("phone");
  const [buySimName, setBuySimName] = useState<string | null>(null);
  const [buySimLookupLoading, setBuySimLookupLoading] = useState(false);
  const [buySimLookupError, setBuySimLookupError] = useState(false);
  const [showNewNumberWarning, setShowNewNumberWarning] = useState(false);
  const acknowledgedNewNumber = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setBuySimName(null);
    setBuySimLookupError(false);
    if (!/^0\d{9}$/.test(buyCustomerNumber)) return;
    setBuySimLookupLoading(true);
    verifyHubtelMsisdn(buyCustomerNumber).then((result) => {
      if (!cancelled) setBuySimName(result.data?.name?.trim() || null);
    }).catch(() => { if (!cancelled) setBuySimLookupError(true); }).finally(() => {
      if (!cancelled) setBuySimLookupLoading(false);
    });
    return () => { cancelled = true; };
  }, [buyCustomerNumber]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [newNotificationMsg, setNewNotificationMsg] = useState("");
  const [newNotificationExpiry, setNewNotificationExpiry] = useState("");
  const [sendingNotification, setSendingNotification] = useState(false);
  const [loadingNotifications, setLoadingNotifications] = useState(false);
  const [themeColors, setThemeColors] = useState(DEFAULT_THEME);
  const [savingTheme, setSavingTheme] = useState(false);
  const [storeHeadline, setStoreHeadline] = useState("");
  const [savingHeadline, setSavingHeadline] = useState(false);

  
  // Pagination for orders
  const [currentPage, setCurrentPage] = useState(1);
  const ordersPerPage = 50; // Changed from 100 to 50 for "Load More" functionality
  
  // Date filtering for orders/revenue/profit
  const [dateFilter, setDateFilter] = useState<"all" | "today" | "yesterday" | "week" | "month" | "custom">("all");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [showRefundedOnly, setShowRefundedOnly] = useState(false);
  const [databaseFinancialTotals, setDatabaseFinancialTotals] = useState({ totalOrders: 0, totalRevenue: 0, totalProfit: 0 });

  useEffect(() => {
    if (!subagentStore?.id) return;
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let start: string | null = null;
    let end: string | null = null;
    if (dateFilter === "today") start = startOfToday.toISOString();
    if (dateFilter === "yesterday") {
      const yesterday = new Date(startOfToday); yesterday.setDate(yesterday.getDate() - 1);
      start = yesterday.toISOString(); end = startOfToday.toISOString();
    }
    if (dateFilter === "week") { const week = new Date(startOfToday); week.setDate(week.getDate() - 7); start = week.toISOString(); }
    if (dateFilter === "month") { const month = new Date(startOfToday); month.setMonth(month.getMonth() - 1); start = month.toISOString(); }
    if (dateFilter === "custom") {
      start = customStartDate ? new Date(`${customStartDate}T00:00:00`).toISOString() : null;
      end = customEndDate ? new Date(`${customEndDate}T23:59:59.999`).toISOString() : null;
    }
    let cancelled = false;
    supabase.rpc("get_store_financial_totals", { p_store_id: subagentStore.id, p_store_level: "subsubagent", p_start: start, p_end: end })
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled || error) return;
        setDatabaseFinancialTotals({ totalOrders: Number(data?.total_orders ?? 0), totalRevenue: Number(data?.total_revenue ?? 0), totalProfit: Number(data?.total_profit ?? 0) });
      });
    return () => { cancelled = true; };
  }, [subagentStore?.id, dateFilter, customStartDate, customEndDate]);
  
  // Notification popup state
  const [showSubagentNotificationPopup, setShowSubagentNotificationPopup] = useState(true);
  const [subSubagentNotifications, setSubSubagentNotifications] = useState<any[]>([]);

  // Payout-aware balance helpers (mirrors SubagentDashboard)
  const hasPendingWithdrawal = withdrawals.some(w => w.status === "pending" || w.status === "processing");
  const pendingWithdrawalAmount = withdrawals.filter(w => w.status === "pending" || w.status === "processing").reduce((s, w) => s + Number(w.amount), 0);
  const availableWalletBalance = Math.max(0, (subagentStore?.wallet_balance ?? 0) - pendingWithdrawalAmount);

  const getAvailableBalance = () => availableWalletBalance;

  const processOwnStorefrontRefund = async (order: any) => {
    const paystackReference = String(order.paystack_reference || order.reference || "").trim();
    const amount = Number(order.amount || order.selling_price || 0);
    if (!paystackReference || amount <= 0) {
      toast({ title: "Refund unavailable", description: "This order is missing its Paystack reference or amount.", variant: "destructive" });
      return;
    }
  const confirmed = window.confirm("What you need to do: Nothing — no need to re-order or re-pay. Just wait; it delivers once it’s cleared. If you’d rather have a refund, contact support. ⚠️ Note: taking the refund removes this number from the batch we re-submit, so it won’t be delivered later.\n\nContinue with cancel and refund?");
  if (!confirmed) return;
  setRefundingOwnOrderId(order.id);
  setInitiatedOwnRefundIds((current) => new Set(current).add(order.id));
  setOptimisticRefund(order.id, {
    status: "pending",
    amount,
    paystack_reference: paystackReference,
    reason: "Direct sub-subagent storefront customer refund",
    created_at: new Date().toISOString(),
    processed_at: null,
  });
  try {
  const result = await refundStorefrontOrder({ orderId: order.id, actorRole: "sub_subagent", storefrontId: subagentStore!.id, amount, paystackReference, phone: order.customer_number, reason: "Direct sub-subagent storefront customer refund" });
  toast({ title: "Refund through Paystack submitted", description: result.message });
  } catch (error: any) {
  setInitiatedOwnRefundIds((current) => {
  const next = new Set(current);
  next.delete(order.id);
  return next;
  });
  clearRefund(order.id);
  toast({ title: "Refund failed", description: error?.message || "Unable to submit refund.", variant: "destructive" });
  } finally {
  setRefundingOwnOrderId(null);
  }
  };

  useEffect(() => {
    // For sub-subagents: use store_id from URL (after registration) or user's stored data
    // Or use impersonation data if admin is impersonating
    if (impersonationData?.storeId) {
      fetchData(undefined, impersonationData.storeId);
    } else if (storeIdFromUrl) {
      fetchData(undefined, storeIdFromUrl);
    } else if (user?.id) {
      fetchData(user.id);
    }
  }, [user?.id, storeIdFromUrl, impersonationData?.storeId]);

  // Remember the store id we successfully loaded so that argument-less fetchData() calls
  // always reload by store id (not user-id) to avoid "Store not found" errors.
  const loadedStoreIdRef = useRef<string | null>(null);
  // NOTE: We intentionally do NOT recalculate and sync wallet_balance from the frontend.
  // The wallet is maintained exclusively by server-side functions (paystack-webhook and
  // verify-payment) to prevent the frontend from overwriting valid server-set balances
  // (e.g. topups would be wiped if orders have profit=0 due to a pricing issue).

  useWalletSync(async () => {
    if (!subagentStore?.id) return;
    const { data } = await supabase
      .from("sub_subagent_stores")
      .select("wallet_balance")
      .eq("id", subagentStore.id)
      .maybeSingle();
    const balance = Number(data?.wallet_balance);
    if (Number.isFinite(balance)) {
      setSubagentStore((prev) => (prev && Number(prev.wallet_balance) !== balance ? { ...prev, wallet_balance: balance } : prev));
    }
  }, !!subagentStore?.id);

  // Real-time wallet balance updates
  useEffect(() => {
    if (!subagentStore?.id) return;

    // Subscribe to wallet balance updates in real-time
    const walletChannel = supabase
      .channel(`sub-subagent-wallet-${subagentStore.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "sub_subagent_stores",
          filter: `id=eq.${subagentStore.id}`,
        },
        (payload: any) => {
          const newData = payload.new as any;
          if (newData && newData.wallet_balance !== undefined) {
            setSubagentStore((prev) =>
              prev
                ? { ...prev, wallet_balance: newData.wallet_balance }
                : prev
            );
          }
        }
      )
      .subscribe();

    // Also subscribe to order changes to update wallet in real-time
    const ordersChannel = supabase
      .channel(`sub-subagent-orders-wallet-${subagentStore.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "orders",
          filter: `sub_subagent_store_id=eq.${subagentStore.id}`,
        },
        () => {
          // Re-fetch orders to update wallet calculation
          fetchData();
        }
      )
      .subscribe();

    // Subscribe to withdrawal changes
    const withdrawalsChannel = supabase
      .channel(`sub-subagent-withdrawals-wallet-${subagentStore.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "withdrawals",
          filter: `sub_subagent_store_id=eq.${subagentStore.id}`,
        },
        () => {
          // Re-fetch data to update wallet
          fetchData();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(walletChannel);
      supabase.removeChannel(ordersChannel);
      supabase.removeChannel(withdrawalsChannel);
    };
  }, [subagentStore?.id]);

  // Auto-refresh DISABLED - Users can manually refresh with browser refresh button
  // Previously this would auto-refresh wallet balance and orders every 1 second
  // This was disabled because it was causing unnecessary page updates and was annoying when users were editing data
  // Users can still manually refresh the page with Cmd+R / Ctrl+R or use the browser's refresh button

  // Fetch wallet top-up history
  const fetchTopupHistory = async () => {
    if (!subagentStore?.id) return;
    const { data } = await supabase
      .from("sub_subagent_wallet_topups")
      .select("id, amount, paystack_reference, created_at")
      .eq("sub_subagent_store_id", subagentStore.id)
      .order("created_at", { ascending: false })
      .limit(50);
    setTopupHistory(data || []);
  };

  useEffect(() => {
    if (subagentStore?.id) fetchTopupHistory();
  }, [subagentStore?.id]);

  // Paystack wallet top up
  const handlePaystackTopup = async () => {
    const amount = Number(paystackTopupAmount);
    if (!amount || amount < 1) {
      toast({ title: "Invalid amount", description: "Enter a valid amount", variant: "destructive" });
      return;
    }
    if (!user?.email || !subagentStore?.id) {
      toast({ title: "Error", description: "Please log in to top up", variant: "destructive" });
      return;
    }
    setTopupLoading(true);
    try {
      await assertNumbersNotBlocked([subagentStore.support_number, subagentStore.whatsapp_number]);
      const res = await supabase.functions.invoke("initialize-payment", {
        body: {
          amount,
          email: user.email,
          phone: subagentStore.support_number || subagentStore.whatsapp_number || "0000000000",
          // Include store_id in callback so page can load store by ID directly
          // after Paystack redirects back, avoiding the user_id lookup that fails
          // when user_id is not set on the sub_subagent_stores record.
          callback_url: `https://${DOMAINS.SUBAGENT_STORE}/sub-subagent-dashboard?store_id=${subagentStore.id}`,
          metadata: {
            type: "subsubagent_wallet_topup",
            subsubagent_store_id: subagentStore.id,
            amount,
          },
        },
      });
      if (res.error) throw new Error(res.error.message);
      if (!res.data?.authorization_url) throw new Error("No authorization URL");
      // Also stash the store ID so the post-redirect effect can find it
      sessionStorage.setItem("pending_subsubagent_wallet_topup", res.data.reference);
      sessionStorage.setItem("pending_subsubagent_topup_store_id", subagentStore.id);
      window.location.href = res.data.authorization_url;
    } catch (e: any) {
      toast({ title: "Payment error", description: e.message, variant: "destructive" });
    } finally {
      setTopupLoading(false);
    }
  };

  // Check for pending wallet topup from URL params (Paystack callback).
  // Persist the reference in sessionStorage so it survives even if the effect
  // fires before the store finishes loading; the dependency on subagentStore?.id
  // guarantees we retry once the store is available.
  useEffect(() => {
    // Capture URL reference immediately and stash it (before store is ready)
    const urlParams = new URLSearchParams(window.location.search);
    const urlRef = urlParams.get("reference") || urlParams.get("trxref");
    if (urlRef) {
      sessionStorage.setItem("pending_subsubagent_wallet_topup", urlRef);
      // Clean the URL so a page refresh doesn't re-trigger
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  useEffect(() => {
    if (!subagentStore?.id) return;
    const ref = sessionStorage.getItem("pending_subsubagent_wallet_topup");
    if (!ref) return;
    // Clear both items to prevent double-processing on re-renders
    sessionStorage.removeItem("pending_subsubagent_wallet_topup");
    sessionStorage.removeItem("pending_subsubagent_topup_store_id");
    supabase.functions.invoke("verify-payment", { body: { reference: ref } })
      .then(({ data }) => {
        if (data?.success && !data?.already_processed) {
          toast({ title: "Wallet topped up!", description: data.message || "Your wallet has been credited." });
        } else if (data?.already_processed) {
          toast({ title: "Wallet topped up!", description: "Your wallet has been credited." });
        }
        // Refresh wallet balance and history from DB
        fetchData();
        fetchTopupHistory();
      })
      .catch(() => {
        // Even on error, refresh in case webhook already handled it
        fetchData();
        fetchTopupHistory();
      });
  }, [subagentStore?.id]);

  const fetchData = async (userId?: string, storeId?: string) => {
    try {
      setLoading(true);
      setLoadError(null);

      // Resolve the store id to load. When fetchData() is called with no args
      // (realtime handlers, post-save refresh), fall back to the impersonation id,
      // the URL id, or the last successfully-loaded store id so we never drop into
      // the user-id branch and wrongly show "Store not found".
      const resolvedStoreId =
        storeId ||
        (!userId
          ? (impersonationData?.storeId || storeIdFromUrl || loadedStoreIdRef.current || undefined)
          : undefined);

      // If we have a resolved store id, load directly by id
      if (resolvedStoreId) {
        console.log("[v0] SubagentDashboard - Loading by storeId:", resolvedStoreId);
        const { data: storeRowsById, error: storeErr } = await (supabase as any)
          .rpc("get_sub_subagent_stores_private", { p_ids: [resolvedStoreId] });
        const storeData = storeRowsById?.[0];

        if (storeErr || !storeData) {
          console.error("[v0] Error fetching subagent store by ID:", storeErr);
          setLoadError("Failed to load your store. Please refresh the page or try again.");
          setLoading(false);
          return;
        }

        const store = storeData;
        console.log("[v0] Loaded store:", store.store_name, "with id:", store.id);
        loadedStoreIdRef.current = store.id;
        setSubagentStore(store);
        setStoreForm(store);
        setLoadError(null);

        // Run all other queries in parallel for faster loading
        console.log("[v0] Starting parallel data queries for store:", store.id);
        const [
          ordersResult,
          withdrawResult,
          recipientsResult,
          packagesResult,
          subagentPricesResult,
          parentSubagentResult,
          parentTemplatePricesResult,
          parentSubagentCostResult
        ] = await Promise.all([
          supabase.from("orders").select("*", { count: "exact" }).eq("sub_subagent_store_id", store.id).order("created_at", { ascending: false }).range(0, 999),
          supabase.from("payout_requests").select("*, transfer_recipients(account_holder_name, mobile_money_network, mobile_money_number, account_number, bank_name, provider_type)").eq("requester_id", store.id).eq("requester_type", "sub_subagent").order("created_at", { ascending: false }),
          user?.id
    ? supabase.from("transfer_recipients").select("*").eq("user_id", user.id).eq("status", "active").order("created_at", { ascending: false })
    : Promise.resolve({ data: [] as any[], error: null }),
          supabase.from("data_packages").select("*, view_count").order("size_gb"),
          // This sub-subagent's OWN customer-facing selling price (set on their own dashboard).
          supabase.from("sub_subagent_package_prices").select("package_id, customer_sell_price").eq("sub_subagent_store_id", store.id),
          store.subagent_store_id ? supabase.from("subagent_stores").select("store_name").eq("id", store.subagent_store_id).single() : Promise.resolve({ data: null, error: null }),
          store.subagent_store_id ? supabase.from("sub_subagent_package_prices").select("package_id, base_price, sell_price").eq("subagent_store_id", store.subagent_store_id).is("sub_subagent_store_id", null) : Promise.resolve({ data: null, error: null }),
          store.agent_store_id ? supabase.from("subagent_package_prices").select("package_id, base_price").eq("agent_store_id", store.agent_store_id) : Promise.resolve({ data: null, error: null })
        ]);
        console.log("[v0] Parallel queries completed");

        const payoutData = (withdrawResult.data ?? []).map((p: any) => {
          const rd = p.transfer_recipients || {};
          return { ...p, provider_type: rd.provider_type, account_holder_name: rd.account_holder_name, mobile_money_network: rd.mobile_money_network, mobile_money_number: rd.mobile_money_number };
        });
        setOrders(ordersResult.data || []);
        setTotalOrderCount(ordersResult.count ?? (ordersResult.data?.length || 0));
        // Derive refunded orders from already-fetched orders — avoids fragile .or() DB query
        const refAll = (ordersResult.data || []).filter((o: any) =>
          o.fulfillment_status === "refunded" ||
          (o.order_status || "").toLowerCase() === "refunded" ||
          (o.status || "").toLowerCase() === "refunded"
        );
        setAllRefundedOrders(refAll);
        setRefundedOrdersTotal(refAll.reduce((s: number, o: any) => s + (Number(o.refunded_amount ?? o.base_price ?? o.amount) || 0), 0));
        setWithdrawals(payoutData);
        setTransferRecipients(recipientsResult.data ?? []);
        setPackages(packagesResult.data || []);
        
        // Set parent subagent store name if available
        if (parentSubagentResult.data?.store_name) {
          setParentSubagentStoreName(parentSubagentResult.data.store_name);
        }
        
        // Build base prices = "Cost from Agent" for this sub-subagent.
        // Priority (lowest → highest):
        //   1. admin/default package price (ultimate fallback)
        //   2. parent subagent's OWN base cost (what the subagent pays their agent) —
        //      this is what should show when the subagent has NOT set a sub-subagent price
        //   3. parent subagent's sub-subagent template price (sub_subagent_store_id IS NULL)
        const basePriceMap: Record<string, number> = {};
        // 1. Ultimate fallback: admin/default package price
        (packagesResult.data || []).forEach((p: any) => {
          basePriceMap[p.id] = Number(p.agent_price ?? p.price);
        });
        // 2. Fall back to the parent subagent's own cost from their agent.
        //    Also record it separately (agent->subagent price) for 3-tier profit split.
        const agentToSubMap: Record<string, number> = {};
        (parentSubagentCostResult.data || []).forEach((p: any) => {
          const pkg = (packagesResult.data || []).find((item: any) => item.id === p.package_id);
          const normalizedNetwork = String(pkg?.network || "").toLowerCase().trim().replace(/[\s-]+/g, "_");
          if (normalizedNetwork !== "telecel_special" && p.base_price !== null && p.base_price !== undefined) {
            basePriceMap[p.package_id] = Number(p.base_price);
            agentToSubMap[p.package_id] = Number(p.base_price);
          }
        });
        setAgentToSubagentCost(agentToSubMap);
        // 3. Override with the parent subagent's sub-subagent template price (highest priority)
        (parentTemplatePricesResult.data || []).forEach((p: any) => {
          const pkg = (packagesResult.data || []).find((item: any) => item.id === p.package_id);
          const normalizedNetwork = String(pkg?.network || "").toLowerCase().trim().replace(/[\s-]+/g, "_");
          if (normalizedNetwork !== "telecel_special" && p.base_price !== null && p.base_price !== undefined) {
            basePriceMap[p.package_id] = Number(p.base_price);
          }
        });
        setBasePrices(basePriceMap);
        
        // Build subagent prices — this is the sub-subagent's OWN customer-facing price,
        // stored in customer_sell_price (kept separate from sell_price, which the parent
        // subagent owns for their cost pricing to this sub-subagent).
        const subagentPriceMap: Record<string, number> = {};
        (subagentPricesResult.data || []).forEach((p: any) => {
          if (p.customer_sell_price !== null && p.customer_sell_price !== undefined) {
            subagentPriceMap[p.package_id] = Number(p.customer_sell_price);
          }
        });
  setSubagentPrices(subagentPriceMap);
        setLoading(false);

      } else {
        // Normal flow - filter by user_id
        const effectiveUserId = userId || user?.id;
        console.log("[v0] SubagentDashboard - fetchData called with effectiveUserId:", effectiveUserId);
        if (!effectiveUserId) {
          setLoadError("Authentication error. Please log in again.");
          setLoading(false);
          return;
        }

        // Fetch subsubagent store first (needed for other queries)
        // Filter by user_id to ensure each subsubagent only sees their own store
        console.log("[v0] Querying sub_subagent_stores with user_id:", effectiveUserId);
        const { data: storeData, error: storeErr } = await (supabase as any)
          .rpc("get_sub_subagent_stores_private", { p_user_ids: [effectiveUserId] })
          .order("created_at", { ascending: false });

        console.log("[v0] Store query result - error:", storeErr, "count:", storeData?.length);
        if (storeErr) {
          console.error("[v0] Error fetching sub_subagent store:", storeErr);
          setLoadError("Failed to load your store. Please refresh the page or try again.");
          setLoading(false);
          return;
        }

        if (!storeData || storeData.length === 0) {
          console.warn("[v0] No sub_subagent store found for user_id:", effectiveUserId);
          setLoadError("Store not found. Your registration may still be pending. Please contact your parent agent to complete the registration process.");
          setLoading(false);
          return;
        }

        const store = storeData[0];
        console.log("[v0] Loaded store:", store.store_name, "with id:", store.id);
        loadedStoreIdRef.current = store.id;
        setSubagentStore(store);
        setStoreForm(store);
        setLoadError(null);

        // Run all other queries in parallel for faster loading
        const [
          ordersResult,
          withdrawResult,
          recipientsResult2,
          packagesResult,
          subagentPricesResult,
          parentSubagentResult,
          parentPricesResult,
          parentTemplatePricesResult,
          parentSubagentCostResult
        ] = await Promise.all([
          supabase.from("orders").select("*", { count: "exact" }).eq("sub_subagent_store_id", store.id).order("created_at", { ascending: false }).range(0, 999),
          supabase.from("payout_requests").select("*, transfer_recipients(account_holder_name, mobile_money_network, mobile_money_number, account_number, bank_name, provider_type)").eq("requester_id", store.id).eq("requester_type", "sub_subagent").order("created_at", { ascending: false }),
          supabase.from("transfer_recipients").select("*").eq("user_id", effectiveUserId).eq("status", "active").order("created_at", { ascending: false }),
          supabase.from("data_packages").select("*, view_count").order("size_gb"),
          // This sub-subagent's OWN customer-facing selling price (set on their own dashboard).
          supabase.from("sub_subagent_package_prices").select("package_id, customer_sell_price").eq("sub_subagent_store_id", store.id),
          store.subagent_store_id ? supabase.from("subagent_stores").select("store_name").eq("id", store.subagent_store_id).single() : Promise.resolve({ data: null, error: null }),
          store.subagent_store_id ? supabase.from("sub_subagent_package_prices").select("package_id, base_price").eq("subagent_store_id", store.subagent_store_id).eq("sub_subagent_store_id", store.id) : Promise.resolve({ data: null, error: null }),
          store.subagent_store_id ? supabase.from("sub_subagent_package_prices").select("package_id, base_price, sell_price").eq("subagent_store_id", store.subagent_store_id).is("sub_subagent_store_id", null) : Promise.resolve({ data: null, error: null }),
          // Parent subagent's OWN cost = the AGENT's base price to subagents.
          // base_price in subagent_package_prices is keyed by agent_store_id (rows keyed by
          // subagent_store_id only hold sell_price). This is the subagent's cost from their
          // agent, used as the fallback when the subagent has not set a sub-subagent price.
          store.agent_store_id ? supabase.from("subagent_package_prices").select("package_id, base_price").eq("agent_store_id", store.agent_store_id) : Promise.resolve({ data: null, error: null })
        ]);

        const payoutData2 = (withdrawResult.data ?? []).map((p: any) => {
          const rd = p.transfer_recipients || {};
          return { ...p, provider_type: rd.provider_type, account_holder_name: rd.account_holder_name, mobile_money_network: rd.mobile_money_network, mobile_money_number: rd.mobile_money_number };
        });
        setOrders(ordersResult.data || []);
        setTotalOrderCount(ordersResult.count ?? (ordersResult.data?.length || 0));
        setWithdrawals(payoutData2);
        setTransferRecipients(recipientsResult2.data ?? []);
        setPackages(packagesResult.data || []);
        
        // Set parent subagent store name if available
        if (parentSubagentResult.data?.store_name) {
          setParentSubagentStoreName(parentSubagentResult.data.store_name);
        }
        
        // Build base prices = "Cost from Agent" for this sub-subagent.
        const basePriceMap: Record<string, number> = {};
        (packagesResult.data || []).forEach((p: any) => {
          basePriceMap[p.id] = Number(p.agent_price ?? p.price);
        });
        const agentToSubMap: Record<string, number> = {};
        (parentSubagentCostResult.data || []).forEach((p: any) => {
          const pkg = (packagesResult.data || []).find((item: any) => item.id === p.package_id);
          const normalizedNetwork = String(pkg?.network || "").toLowerCase().trim().replace(/[\s-]+/g, "_");
          if (normalizedNetwork !== "telecel_special" && p.base_price !== null && p.base_price !== undefined) {
            basePriceMap[p.package_id] = Number(p.base_price);
            agentToSubMap[p.package_id] = Number(p.base_price);
          }
        });
        setAgentToSubagentCost(agentToSubMap);
        (parentTemplatePricesResult.data || []).forEach((p: any) => {
          const pkg = (packagesResult.data || []).find((item: any) => item.id === p.package_id);
          const normalizedNetwork = String(pkg?.network || "").toLowerCase().trim().replace(/[\s-]+/g, "_");
          if (normalizedNetwork !== "telecel_special" && p.base_price !== null && p.base_price !== undefined) {
            basePriceMap[p.package_id] = Number(p.base_price);
          }
        });
  setBasePrices(basePriceMap);
  
  // This sub-subagent's OWN customer-facing price, stored in customer_sell_price.
  const subagentPriceMap: Record<string, number> = {};
  (subagentPricesResult.data || []).forEach((p: any) => {
  if (p.customer_sell_price !== null && p.customer_sell_price !== undefined) {
  subagentPriceMap[p.package_id] = Number(p.customer_sell_price);
  }
  });
  setSubagentPrices(subagentPriceMap);
  }
    } catch (error) {
      console.error("Error fetching data:", error);
      toast({ title: "Error", description: "Failed to load dashboard", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  // Notification functions
  const fetchNotifications = async () => {
    if (!subagentStore?.id) return;
    setLoadingNotifications(true);
    try {
      const { data, error } = await supabase
        .from("sub_subagent_storefront_notifications")
        .select("*")
        .eq("sub_subagent_store_id", subagentStore.id)
        .order("created_at", { ascending: false });
      if (!error && data) setNotifications(data);
      if (error) console.warn("[v0] Error fetching notifications:", error);
    } catch (e) {
      console.warn("[v0] Exception fetching notifications:", e);
    }
    setLoadingNotifications(false);
  };

  // NOTE: agent_to_subagent_notifications are intentionally NOT fetched here.
  // Those are broadcasts from the agent to their DIRECT subagents and must only
  // appear in the SubagentDashboard, not leak into the sub-subagent view.

  useEffect(() => {
    if (subagentStore?.id) {
      fetchNotifications();
      fetchSubSubagentNotifications();
    }
  }, [subagentStore?.id]);



  // Realtime subscriptions DISABLED - No longer auto-refresh on changes
  // Previously this would trigger fetchData() on any database updates (orders, prices, etc.)
  // This was causing constant page refreshes that interfered with user edits and was very annoying
  // Users can now manually refresh with Cmd+R / Ctrl+R or the browser refresh button
  useEffect(() => {
    if (!subagentStore?.id) return;
    
    // Realtime subscriptions disabled - users should manually refresh
    
    return () => {
      // Cleanup would go here if subscriptions were active
    };
  }, [subagentStore?.id]);

  // ── Real-time order status updates ──
  useEffect(() => {
    if (!subagentStore?.id) return;
    
    const ordersChannel = supabase
      .channel(`orders-${subagentStore.id}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "orders", filter: `sub_subagent_store_id=eq.${subagentStore.id}` },
        (payload) => {
          const updatedOrder = payload.new as Order;
          setOrders(prevOrders =>
            prevOrders.map(order =>
              order.id === updatedOrder.id
                ? { ...order, ...updatedOrder }
                : order
            )
          );
        }
      )
      .subscribe();
    
    return () => { supabase.removeChannel(ordersChannel); };
  }, [subagentStore?.id]);

  const createNotification = async () => {
    if (!subagentStore || !newNotificationMsg.trim()) {
      toast({ title: "Error", description: "Please enter a message", variant: "destructive" });
      return;
    }
    setSendingNotification(true);
    const expires_at = newNotificationExpiry ? new Date(newNotificationExpiry).toISOString() : null;
    const { error: legacyError } = await supabase.from("sub_subagent_storefront_notifications").insert({
      sub_subagent_store_id: subagentStore.id,
      message: newNotificationMsg.trim(),
      is_active: true,
      expires_at
    });
    const { error: sharedError } = legacyError ? { error: legacyError } : await supabase.from("notifications").insert({
      title: "Message from your sub-subagent",
      message: newNotificationMsg.trim(),
      target_role: "sub_subagent",
      target_surfaces: ["subsubagent-storefront"],
      display_limit: 1,
      is_active: true,
      expires_at,
    });
    const error = sharedError || legacyError;
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Notification sent!" });
      setNewNotificationMsg("");
      setNewNotificationExpiry("");
      fetchNotifications();
    }
    setSendingNotification(false);
  };

  const toggleNotificationActive = async (id: string, cur: boolean) => {
    const { error } = await supabase.from("sub_subagent_storefront_notifications").update({ is_active: !cur }).eq("id", id);
    if (error) toast({ title: "Error", description: error.message, variant: "destructive" });
    else fetchNotifications();
  };

  const deleteNotification = async (id: string) => {
    const { error } = await supabase.from("sub_subagent_storefront_notifications").delete().eq("id", id);
    if (error) toast({ title: "Error", description: error.message, variant: "destructive" });
    else fetchNotifications();
  };



  const deleteSubSubagentNotification = async (id: string) => {
    try {
      const { error } = await supabase.from("sub_subagent_notifications").delete().eq("id", id);
      if (error) throw error;
      fetchSubSubagentNotifications();
    } catch (error: any) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    }
  };

  const fetchSubSubagentNotifications = async () => {
    try {
      if (!subagentStore?.id) return;
      // Fetch notifications sent BY parent subagent TO this sub-subagent
      const { data } = await supabase
        .from("sub_subagent_notifications")
        .select("*")
        .eq("sub_subagent_store_id", subagentStore.id)
        .eq("is_active", true)
        .order("created_at", { ascending: false });
      if (data) {
        setSubSubagentNotifications(data);
      }
    } catch (error) {
      console.error("Error fetching sub-subagent notifications:", error);
    }
  };






const handleSaveStore = async () => {
  const normalizedStoreName = sanitizeStoreName(storeForm.store_name || "");
  setStoreForm((current) => ({ ...current, store_name: normalizedStoreName }));
  if (!isValidStoreName(normalizedStoreName)) { toast({ title: "Invalid store name", description: STORE_NAME_RULE, variant: "destructive" }); return; }
  try {
      setSaving(true);
      
      let finalStoreName = storeForm.store_name;
      
      // If store name has changed, check for uniqueness
      if (storeForm.store_name !== subagentStore?.store_name) {
        const { data: existingStores } = await supabase
          .from("sub_subagent_stores")
          .select("store_name")
          .eq("approved", true)
          .neq("id", subagentStore?.id);  // Exclude this store from comparison
        
        if (existingStores && existingStores.length > 0) {
          const slugifiedName = DOMAINS.sanitizeStoreName(storeForm.store_name);
          
          // Count how many OTHER stores have the same slug
          const duplicates = existingStores.filter((s: any) => {
            const existingSlug = DOMAINS.sanitizeStoreName(s.store_name);
            return existingSlug === slugifiedName;
          });
          
          // If duplicates exist, append a number
          if (duplicates.length > 0) {
            finalStoreName = `${storeForm.store_name} ${duplicates.length + 1}`;
            toast({
              title: "Store name adjusted",
              description: `Store name changed to "${finalStoreName}" to ensure unique URL`,
            });
          }
        }
      }
      
      const { error } = await supabase
        .from("sub_subagent_stores")
        .update({
          store_name: finalStoreName,
          whatsapp_number: storeForm.whatsapp_number,
          support_number: storeForm.support_number,
          whatsapp_group: storeForm.whatsapp_group || null,
          show_whatsapp_group_icon: storeForm.show_whatsapp_group_icon ?? true,
          momo_name: storeForm.momo_name,
          momo_number: storeForm.momo_number,
          momo_network: storeForm.momo_network,
        })
        .eq("id", subagentStore?.id);

      if (error) throw error;
      setSubagentStore(prev => prev ? { ...prev, ...storeForm, store_name: finalStoreName } : null);
      setEditingStore(false);
      toast({ title: "Store updated successfully" });
    } catch (error) {
      console.error("Error saving store:", error);
      toast({ title: "Error", description: "Failed to save changes", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  // 24-hour cooldown driven by most recent completed payout
  useEffect(() => {
    const lastCompleted = withdrawals
      .filter(w => w.status === "success" || w.status === "completed")
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];

    if (!lastCompleted) { setWithdrawalCooldownEndTime(null); setCooldownTimeRemaining(null); return; }

    const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;
    const cooldownEnd = new Date(lastCompleted.created_at).getTime() + TWENTY_FOUR_HOURS;

    if (Date.now() >= cooldownEnd) { setWithdrawalCooldownEndTime(null); setCooldownTimeRemaining(null); return; }

    setWithdrawalCooldownEndTime(cooldownEnd);
    const interval = setInterval(() => {
      const remaining = cooldownEnd - Date.now();
      if (remaining <= 0) { setCooldownTimeRemaining(null); setWithdrawalCooldownEndTime(null); clearInterval(interval); }
      else {
        const h = Math.floor(remaining / (60 * 60 * 1000));
        const m = Math.floor((remaining % (60 * 60 * 1000)) / (60 * 1000));
        setCooldownTimeRemaining(`${h}h ${m}m`);
      }
    }, 30000);
    const r = cooldownEnd - Date.now();
    const h = Math.floor(r / (60 * 60 * 1000));
    const m = Math.floor((r % (60 * 60 * 1000)) / (60 * 1000));
    setCooldownTimeRemaining(`${h}h ${m}m`);
    return () => clearInterval(interval);
  }, [withdrawals]);

  const handleAddRecipient = async () => {
    if (!user?.id) {
      toast({ title: "Not authenticated", variant: "destructive" });
      return;
    }
    if (transferRecipients.length >= 2) {
      toast({ title: "Maximum 2 recipients allowed", variant: "destructive" });
      return;
    }
    if (!recipientName.trim()) {
      toast({ title: "Enter recipient name", variant: "destructive" });
      return;
    }
    if (!mobileNumber.trim()) {
      toast({ title: "Enter mobile number", variant: "destructive" });
      return;
    }

    setWithdrawLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        throw new Error("You must be logged in to add a recipient");
      }

      const { data, error } = await supabase.functions.invoke('create-transfer-recipient', {
        body: {
          user_id: user.id,
          account_holder_name: recipientName,
          provider_type: "mobile_money",
          mobile_money_network: mobileNetwork,
          mobile_money_number: mobileNumber,
        }
      });

      if (error) {
        throw new Error(error.message || "Failed to create recipient");
      }
      if (!data?.success) {
        throw new Error(data?.error || "Failed to create recipient");
      }

      // Refresh recipients list using the same user_id we saved with
      const { data: updated } = await supabase
        .from("transfer_recipients")
        .select("*")
        .eq("user_id", user.id)
        .eq("status", "active")
        .order("created_at", { ascending: false });

      setTransferRecipients(updated ?? []);
      setCreateNewRecipient(false);
      setRecipientName("");
      setMobileNetwork("mtn");
      setMobileNumber("");
      toast({ title: "Recipient saved successfully!", description: "Recipient verified with Paystack." });
    } catch (err: any) {
      toast({ title: "Failed to save recipient", description: err.message, variant: "destructive" });
    } finally {
      setWithdrawLoading(false);
    }
  };

  const handleDeleteRecipient = async (recipientCode: string) => {
    if (!window.confirm("Delete this recipient? This cannot be undone.")) return;
    try {
      const { error } = await supabase.from("transfer_recipients").delete().eq("recipient_code", recipientCode);
      if (error) throw error;
      toast({ title: "Recipient deleted" });
      setTransferRecipients(transferRecipients.filter(r => r.recipient_code !== recipientCode));
      if (selectedRecipient === recipientCode) setSelectedRecipient("");
    } catch (err: any) { toast({ title: "Failed to delete recipient", description: err.message, variant: "destructive" }); }
  };

  const handleEditRecipient = (recipient: any) => {
    setEditingRecipient(recipient);
    setRecipientName(recipient.account_holder_name);
    setMobileNetwork(recipient.mobile_money_network || "mtn");
    setMobileNumber(recipient.mobile_money_number);
    setCreateNewRecipient(true);
  };

  const handleSaveEditedRecipient = async () => {
    if (!recipientName.trim() || !mobileNumber.trim()) { toast({ title: "Please fill all fields", variant: "destructive" }); return; }
    try {
      const { error } = await supabase.from("transfer_recipients").update({ account_holder_name: recipientName, mobile_money_network: mobileNetwork, mobile_money_number: mobileNumber }).eq("recipient_code", editingRecipient.recipient_code);
      if (error) throw error;
      toast({ title: "Recipient updated" });
      setTransferRecipients(transferRecipients.map(r => r.recipient_code === editingRecipient.recipient_code ? { ...r, account_holder_name: recipientName, mobile_money_network: mobileNetwork, mobile_money_number: mobileNumber } : r));
      setEditingRecipient(null); setRecipientName(""); setMobileNetwork("mtn"); setMobileNumber(""); setCreateNewRecipient(false);
    } catch (err: any) { toast({ title: "Failed to update recipient", description: err.message, variant: "destructive" }); }
  };

  const handleRequestWithdrawal = async () => {
    if (!withdrawAmount || !subagentStore) return;
    {
      const pauseMessage = await getWithdrawalPauseMessage("sub_subagent");
      if (pauseMessage) { toast({ title: "Withdrawals paused", description: pauseMessage, variant: "destructive" }); return; }
    }
    const amount = parseFloat(withdrawAmount);

    if (amount < 10) { toast({ title: "Error", description: "Minimum withdrawal is GHC 10.00", variant: "destructive" }); return; }
    if (hasPendingWithdrawal) { toast({ title: "Error", description: "You have a withdrawal in progress. Wait until it completes.", variant: "destructive" }); return; }
    if (amount > availableWalletBalance) { toast({ title: "Error", description: "Insufficient wallet balance", variant: "destructive" }); return; }
    if (!createNewRecipient && !selectedRecipient) { toast({ title: "Select a recipient", variant: "destructive" }); return; }
    if (createNewRecipient) {
      if (transferRecipients.length >= 2) { toast({ title: "Maximum 2 recipients allowed", variant: "destructive" }); return; }
      if (!recipientName.trim()) { toast({ title: "Enter recipient name", variant: "destructive" }); return; }
      if (!mobileNumber.trim()) { toast({ title: "Enter mobile number", variant: "destructive" }); return; }
    }

    try {
      setWithdrawLoading(true);
      const feePercentage = amount < 100 ? 0.05 : 0.015;
      const amountAfterFee = amount * (1 - feePercentage);

      const payload: any = {
        requester_type: "sub_subagent",
        requester_id: subagentStore.id,
        amount: amount,
        original_amount: amount,
        fee_percentage: feePercentage * 100,
        withdrawal_source: "wallet_balance",
      };
      if (createNewRecipient) {
        payload.recipient_details = { account_holder_name: recipientName, provider_type: "mobile_money", mobile_money_network: mobileNetwork, mobile_money_number: mobileNumber };
      } else {
        payload.recipient_id = selectedRecipient;
      }

      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !session?.access_token) throw new Error("Authentication failed. Please log in again.");

      const response = await fetch("https://api.dataplug.store/functions/v1/create-payout-request", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (data?.paused === true) {
        toast({ title: "Withdrawals paused", description: data.error || "Withdrawals are temporarily unavailable.", variant: "destructive" });
        return;
      }
      if (!response.ok || data.success === false) {
        throw new Error(data?.error || data?.message || `Withdrawal failed (${response.status})`);
      }

      toast({ title: "Transfer Sent!", description: `GHC ${amountAfterFee.toFixed(2)} sent (after ${(feePercentage * 100).toFixed(1)}% fee).` });
      setWithdrawAmount(""); setSelectedRecipient(""); setCreateNewRecipient(false);
      fetchData();
    } catch (error: any) {
      toast({ title: "Withdrawal Failed", description: error.message, variant: "destructive" });
    } finally {
      setWithdrawLoading(false);
    }
  };

  // Save theme colors
  const saveThemeColors = async () => {
    if (!subagentStore?.id) return;
    try {
      setSavingTheme(true);
      const { error } = await supabase
        .from("sub_subagent_stores")
        .update({ theme_config: themeColors })
        .eq("id", subagentStore.id);
      if (error) throw error;
      toast({ title: "Theme saved!" });
    } catch (error) {
      console.error("Error saving theme:", error);
      toast({ title: "Error", description: "Failed to save theme", variant: "destructive" });
    } finally {
      setSavingTheme(false);
    }
  };

  // Save store headline
  const saveStoreHeadline = async () => {
    if (!subagentStore?.id) return;
    try {
      setSavingHeadline(true);
      const { error } = await supabase
        .from("sub_subagent_stores")
        .update({ store_headline: storeHeadline })
        .eq("id", subagentStore.id);
      if (error) throw error;
      toast({ title: "Headline saved!" });
    } catch (error) {
      console.error("Error saving headline:", error);
      toast({ title: "Error", description: "Failed to save headline", variant: "destructive" });
    } finally {
      setSavingHeadline(false);
    }
  };

  // Change grid columns
  const changeColumns = (delta: number) => {
    const newVal = Math.max(1, Math.min(6, themeColors.gridColumns + delta));
    setThemeColors({ ...themeColors, gridColumns: newVal });
  };

  const filteredPackages = packages.filter(p => {
    // COMMENTED OUT: mashup packages deactivated
    if (networkFilter === "mtn_mashup") {
      return p.network === "mtn_mashup" || p.network === "mashup";
    }
    if (networkFilter === "airteltigo") {
      return p.network === "airteltigo" || p.network === "atbigtime" || p.network === "atbigshare";
    }
    const packageNetwork = String(p.network || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const selectedNetwork = networkFilter === "telecel" && telecelPackageType === "special" ? "telecelspecial" : networkFilter.replace(/[^a-z0-9]/g, "");
    return packageNetwork === selectedNetwork;
  });



  const handlePriceChange = (packageId: string, value: string) => {
    // Allow empty string for clearing the box - store as string for display
    setEditedPrices(prev => ({
      ...prev,
      [packageId]: value === "" ? "" : (parseFloat(value) || value)
    }));
  };

  const applyMarkup = () => {
    if (!markupPercent) {
      toast({ title: "Error", description: "Enter a markup percentage", variant: "destructive" });
      return;
    }

    const markup = parseFloat(markupPercent) / 100;
    const networkName = networkFilter === "mtn" ? "MTN" : networkFilter === "mtn_express" ? "MTN Express" : networkFilter === "airteltigo" ? "AirtelTigo" : networkFilter === "telecel" && telecelPackageType === "special" ? "Telecel Special" : "Telecel";
    
    filteredPackages.forEach(pkg => {
      const basePrice = basePrices[pkg.id] || pkg.price || 0;
      const newPrice = basePrice * (1 + markup);
      setEditedPrices(prev => ({
        ...prev,
        [pkg.id]: parseFloat(newPrice.toFixed(2))
      }));
    });

    toast({
      title: `Markup applied to ${networkName} packages`,
      description: `All prices increased by ${markupPercent}%`
    });
  };

  const savePrices = async () => {
    if (!subagentStore?.id) {
      toast({ title: "Error", description: "Store not found", variant: "destructive" });
      return;
    }
    
    try {
      setSavingPrices(true);

      // Validate that no price is below agent's base price
      for (const [packageId, priceVal] of Object.entries(editedPrices)) {
        const price = typeof priceVal === "string" ? parseFloat(priceVal) : priceVal;
        const basePrice = basePrices[packageId] || 0;
        if (isNaN(price) || price <= 0) {
          toast({
            title: "Invalid Price",
            description: "Please enter a valid price",
            variant: "destructive"
          });
          setSavingPrices(false);
          return;
        }
        if (price < basePrice) {
          toast({
            title: "Invalid Price",
            description: `Your price cannot be below agent's base price (GHC ${basePrice.toFixed(2)})`,
            variant: "destructive"
          });
          setSavingPrices(false);
          return;
        }
      }
      
      // Save each price. NOTE: there is no DELETE RLS policy allowing a sub-subagent
      // to delete their OWN price row (only the parent subagent can delete rows here),
      // so a delete-then-insert here silently fails to delete and leaves the old row
      // behind — the price then appears to "revert" on refresh because the stale row
      // is read back. Instead, update the existing row if one exists, otherwise insert.
      //
      // IMPORTANT: this writes to `customer_sell_price`, NOT `sell_price`. The `sell_price`
      // column on this table means "the price the parent SUBAGENT charges THIS sub-subagent"
      // (their cost) and is written by the subagent's own price manager — see
      // SubSubagentPricesManager.tsx and SubagentDashboard.tsx's refund logic. Writing the
      // sub-subagent's own customer-facing price into that same column used to let a
      // subagent-side price edit silently wipe out the sub-subagent's storefront price
      // (and vice versa), which is why the two are now kept in separate columns.
      const costFromAgentBase = (packageId: string, price: number) => basePrices[packageId] ?? price;
      for (const [packageId, priceVal] of Object.entries(editedPrices)) {
        const price = typeof priceVal === "string" ? parseFloat(priceVal) : priceVal;
        const costFromAgent = costFromAgentBase(packageId, price);

        const { data: existingRows, error: fetchExistingError } = await supabase
          .from("sub_subagent_package_prices")
          .select("id")
          .eq("sub_subagent_store_id", subagentStore.id)
          .eq("package_id", packageId)
          .order("created_at", { ascending: false });

        if (fetchExistingError) {
          console.error("Error checking existing price:", fetchExistingError);
          throw fetchExistingError;
        }

        if (existingRows && existingRows.length > 0) {
          // Update the most recent row (if duplicates exist from before this fix,
          // they'll be cleaned up separately; updating the newest keeps reads correct).
          // Only touch customer_sell_price here — leave base_price/subagent_minimum_price/
          // sell_price alone since those belong to the subagent's cost-side price manager.
          const { error } = await supabase
            .from("sub_subagent_package_prices")
            .update({
              customer_sell_price: price
            })
            .eq("id", existingRows[0].id);

          if (error) {
            console.error("Error saving price:", error);
            throw error;
          }
        } else {
          // Insert customer_sell_price (what this sub-subagent charges customers).
          // base_price and subagent_minimum_price = their cost from the parent subagent,
          // recorded for reference only (sell_price is left unset here on purpose — it is
          // owned by the subagent's price manager).
          const { error } = await supabase
            .from("sub_subagent_package_prices")
            .insert({
              sub_subagent_store_id: subagentStore.id,
              subagent_store_id: subagentStore.subagent_store_id,
              package_id: packageId,
              base_price: costFromAgent,
              subagent_minimum_price: costFromAgent,
              sell_price: costFromAgent,
              customer_sell_price: price
            });

          if (error) {
            console.error("Error saving price:", error);
            throw error;
          }
        }
      }

  // Update local state
      setSubagentPrices(prev => ({ ...prev, ...editedPrices }));
      setEditedPrices({});
      setMarkupPercent("");
      toast({ title: "Success", description: "Prices saved successfully" });
      fetchData(); // Refresh data
    } catch (error) {
      console.error("Error saving prices:", error);
      toast({ title: "Error", description: "Failed to save prices", variant: "destructive" });
    } finally {
      setSavingPrices(false);
    }
  };

  const handleSubSubagentPriceChange = (packageId: string, value: string) => {
    setSubSubagentEditedPrices(prev => ({
      ...prev,
      [packageId]: value === "" ? "" : (parseFloat(value) || value)
    }));
  };

  const applySubSubagentMarkup = () => {
    if (!subSubagentMarkupPercent) {
      toast({ title: "Error", description: "Enter a markup percentage", variant: "destructive" });
      return;
    }

    const markupVal = parseFloat(subSubagentMarkupPercent);
    if (isNaN(markupVal)) {
      toast({ title: "Error", description: "Invalid markup percentage", variant: "destructive" });
      return;
    }

    filteredSubSubagentPackages.forEach(pkg => {
      const yourPrice = subagentPrices[pkg.id] || basePrices[pkg.id] || pkg.price || 0;
      const newPrice = yourPrice * (1 + markupVal / 100);
      setSubSubagentEditedPrices(prev => ({
        ...prev,
        [pkg.id]: parseFloat(newPrice.toFixed(2))
      }));
    });
  };

  const saveSubSubagentPrices = async () => {
    if (!subagentStore?.id) {
      toast({ title: "Error", description: "Store not found", variant: "destructive" });
      return;
    }

    try {
      setSavingSubSubagentPrices(true);

      for (const [packageId, priceVal] of Object.entries(subSubagentEditedPrices)) {
        const price = typeof priceVal === "string" ? parseFloat(priceVal) : priceVal;
        const yourPrice = subagentPrices[packageId] || basePrices[packageId] || 0;

        if (isNaN(price) || price <= 0) {
          toast({
            title: "Invalid Price",
            description: "Please enter a valid price",
            variant: "destructive"
          });
          setSavingSubSubagentPrices(false);
          return;
        }

        if (price < yourPrice) {
          toast({
            title: "Invalid Price",
            description: `Sub-subagent price cannot be below your selling price (GHC ${yourPrice.toFixed(2)})`,
            variant: "destructive"
          });
          setSavingSubSubagentPrices(false);
          return;
        }
      }

      for (const [packageId, priceVal] of Object.entries(subSubagentEditedPrices)) {
        const price = typeof priceVal === "string" ? parseFloat(priceVal) : priceVal;
        
        // Validate all required fields
        if (!subagentStore.id || !subagentStore.subagent_store_id || !packageId) {
          console.error("[v0] Missing required fields for price insert:", { 
            storeId: subagentStore.id, 
            parentStoreId: subagentStore.subagent_store_id, 
            packageId 
          });
          throw new Error("Missing required store or package information");
        }
        
        // NOTE: there is no DELETE RLS policy allowing a sub-subagent to delete their
        // OWN price row (only the parent subagent can delete rows here), so a
        // delete-then-insert here silently fails to delete and leaves the old row
        // behind — the price then appears to "revert" on refresh because the stale
        // row is read back. Instead, update the existing row if one exists, otherwise
        // insert. Only sell_price is touched — base_price is the cost FROM the
        // subagent, set by the subagent's template row, and must NOT be overwritten
        // by the sub-subagent's save.
        const { data: existingRows, error: fetchExistingError } = await supabase
          .from("sub_subagent_package_prices")
          .select("id")
          .eq("sub_subagent_store_id", subagentStore.id)
          .eq("package_id", packageId)
          .order("created_at", { ascending: false });

        if (fetchExistingError) {
          console.error("[v0] Error checking existing price:", fetchExistingError);
          throw fetchExistingError;
        }

        if (existingRows && existingRows.length > 0) {
          // Update the most recent row (if duplicates exist from before this fix,
          // they'll be cleaned up separately; updating the newest keeps reads correct).
          const { error } = await supabase
            .from("sub_subagent_package_prices")
            .update({ sell_price: price })
            .eq("id", existingRows[0].id);

          if (error) {
            console.error("[v0] Error updating price:", error);
            throw error;
          }
        } else {
          const { error } = await supabase
            .from("sub_subagent_package_prices")
            .insert({
              sub_subagent_store_id: subagentStore.id,
              subagent_store_id: subagentStore.subagent_store_id,
              package_id: packageId,
              sell_price: price
            });

          if (error) {
            console.error("[v0] Error inserting price:", error);
            throw error;
          }
        }
      }

      setSubSubagentEditedPrices({});
      setSubSubagentMarkupPercent("");
      toast({ title: "Success", description: "Sub-subagent prices saved successfully" });
      fetchData();
    } catch (error) {
      console.error("Error saving sub-subagent prices:", error);
      toast({ title: "Error", description: "Failed to save prices", variant: "destructive" });
    } finally {
      setSavingSubSubagentPrices(false);
    }
  };

  const handleBuyContinue = () => {
    if (!buyingPkg || !isValidPhoneLength(buyCustomerNumber)) {
      toast({ title: "Phone number must be exactly 10 digits", variant: "destructive" });
      return;
    }
    const detected = detectNetwork(buyCustomerNumber);
    const validMashup = (buyingPkg.network === "mtn_mashup" || buyingPkg.network === "mashup") && detected === "mtn";
    if (!validMashup && !phoneMatchesNetwork(buyCustomerNumber, buyingPkg.network)) {
      toast({ title: "Network mismatch", description: `This phone number appears to be ${detected.toUpperCase()}, but you selected ${buyingPkg.network.toUpperCase()} package`, variant: "destructive" });
      return;
    }
    setBuyStep("confirm");
  };

  const handleBuyData = async () => {
    if (!buyingPkg || !buyCustomerNumber || !subagentStore) return;
    
    // Validate phone number is exactly 10 digits
    if (!isValidPhoneLength(buyCustomerNumber)) {
      toast({ title: "Error", description: "Phone number must be exactly 10 digits", variant: "destructive" });
      return;
    }
    
    // Validate phone matches selected network (allow mtn to buy mtn_mashup and mashup)
    const isValidForMTNMashup = (buyingPkg.network === "mtn_mashup" || buyingPkg.network === "mashup") && detectNetwork(buyCustomerNumber) === "mtn";
    if (!isValidForMTNMashup && !phoneMatchesNetwork(buyCustomerNumber, buyingPkg.network)) {
      const detected = detectNetwork(buyCustomerNumber);
      toast({ title: "Network mismatch", description: `This phone number appears to be ${detected.toUpperCase()}, but you selected ${buyingPkg.network.toUpperCase()} package`, variant: "destructive" });
      return;
    }

    // New MTN beneficiary check — only for mtn and mtn_express packages
    const isMTNPackage = buyingPkg.network === "mtn" || buyingPkg.network === "mtn_express";
    if (isMTNPackage && !acknowledgedNewNumber.current) {
      const { count } = await supabase.from("orders").select("id", { count: "exact", head: true }).eq("customer_number", buyCustomerNumber.trim());
      if ((count ?? 0) === 0 && !(await isNumberSubmittedForApproval(buyCustomerNumber))) {
        setShowNewNumberWarning(true);
        return;
      }
    }
  const price = basePrices[buyingPkg.id] || buyingPkg.price || 0;
    
    if (price > getAvailableBalance()) {
      toast({ title: "Error", description: "Insufficient wallet balance", variant: "destructive" });
      return;
    }

    try {
      await assertNumbersNotBlocked([buyCustomerNumber]);
    } catch (blockedErr: any) {
      toast({ title: "Number blocked", description: blockedErr.message, variant: "destructive" });
      return;
    }
    
    try {
      setBuyLoading(true);
      
      // First, get the current wallet balance to ensure we have fresh data
      const { data: freshStore, error: fetchError } = await supabase
        .from("sub_subagent_stores")
        .select("wallet_balance")
        .eq("id", subagentStore.id)
        .single();
      
      if (fetchError || !freshStore) {
        throw new Error("Failed to fetch wallet balance");
      }
      
      const currentBalance = freshStore.wallet_balance || 0;
      
      if (price > currentBalance) {
        toast({ title: "Error", description: "Insufficient wallet balance", variant: "destructive" });
        setBuyLoading(false);
        return;
      }
      
      const walletOrderId = newOrderId();
      const debit = await debitOwnWallet({
        ownerType: "subsubagent",
        ownerId: subagentStore.id,
        amount: price,
        kind: "data_purchase",
        reference: walletOrderId,
        note: `${buyingPkg.network} for ${buyCustomerNumber}`,
      });
      const newBalance = debit.balanceAfter;
      
      // Create order with wallet payment method
      // Include agent_store_id so it shows on storefront and for proper tracking
      // Extract size_gb the same way verify-payment does: match first numeric value
      const packageName = buyingPkg.size_gb_text || buyingPkg.size_gb?.toString() || "";
      const sizeMatch = packageName.toString().match(/(\d+(?:\.\d+)?)/);
      const extractedSize = sizeMatch ? parseFloat(sizeMatch[1]) : buyingPkg.size_gb;
      
    // COMMENTED OUT: mashup packages deactivated
    // For mashup packages, get datahubnet ID from the hardcoded mapping
    // This is because mashup uses a separate backend (datahubnet)
    if ((buyingPkg.network === "mashup" || buyingPkg.network === "mtn_mashup") && buyingPkg.size_gb_text) {
      // Datahubnet mapping for mashup packages
      const mashupMapping: Record<string, number> = {
          "1.7GB": 14,
          "5.1GB": 3,
          "2.6 GB + 1,077 mins": 16,
          "8.2GB": 17,
          "11.9GB": 18,
          "3.61GB + 1485Mins": 20,
          "15.3GB": 19,
        };
        dataPackageId = mashupMapping[buyingPkg.size_gb_text];
      }
      
      const { data: orderData, error: orderError } = await supabase.from("orders").insert({
        id: walletOrderId,
        package_id: buyingPkg.id,
        sub_subagent_store_id: subagentStore.id,
        customer_number: buyCustomerNumber,
        network: buyingPkg.network,
        size_gb: extractedSize,
        amount: price,
        base_price: price,
        selling_price: price,
        profit: 0, // Subagent buying at cost, no profit
        payment_method: "wallet",
        status: "paid",
        fulfillment_status: "pending"
      }).select("id").single();
      
      if (orderError) {
        await refundFailedOrder(walletOrderId);
        throw orderError;
      }
      
      // 3-TIER PROFIT SPLIT for a sub-subagent wallet purchase.
      // The sub-subagent buys at THEIR cost (`price`), so they earn no margin here,
      // but the upstream subagent and agent still earn their fixed margins:
      //   agentToSub   = what the subagent pays the agent           (e.g. 4.20)
      //   price        = what the sub-subagent pays the subagent     (e.g. 4.70)
      //   adminBase    = what the agent pays admin                   (e.g. 3.85)
      //   subagentCommission = price - agentToSub                    (e.g. 0.50)
      //   agentCommission    = agentToSub - adminBase                (e.g. 0.35)
      try {
        const adminBasePrice = buyingPkg.agent_price ? Number(buyingPkg.agent_price) : 0;
        const agentToSub = agentToSubagentCost[buyingPkg.id] ?? adminBasePrice;

        // --- Parent SUBAGENT commission -> their wallet_balance ---
        if (subagentStore.subagent_store_id) {
          const subagentCommission = price - agentToSub;
          if (subagentCommission > 0) {
            await creditUpline({
              debitLedgerId: debit.ledgerId,
              targetType: "subagent",
              targetId: subagentStore.subagent_store_id,
              amount: subagentCommission,
            });
          }
        }

        // --- AGENT commission -> their subagent_commission_balance ---
        if (subagentStore.agent_store_id) {
          const agentCommission = agentToSub - adminBasePrice;
          if (agentCommission > 0) {
            await creditUpline({
              debitLedgerId: debit.ledgerId,
              targetType: "agent_commission",
              targetId: subagentStore.agent_store_id,
              amount: agentCommission,
            });
          }
        }
      } catch (profitErr) {
        console.error("[v0] Error distributing profit:", profitErr);
        // Don't throw - order already created successfully, just log the error
      }
      
      // Trigger fulfillment for the order
      if (orderData?.id) {
        try {
          await supabase.functions.invoke("fulfill-order", {
            body: { order_id: orderData.id, data_package_id: dataPackageId }
          });
        } catch (fulfillErr) {
          console.error("Fulfillment trigger error:", fulfillErr);
        }
      }
      
      // Update local state immediately
      setSubagentStore(prev => prev ? { ...prev, wallet_balance: newBalance } : prev);
      
      toast({ title: "Success", description: `${buyingPkg.size_gb}GB data purchased for ${buyCustomerNumber}` });
      setBuyingPkg(null);
      setBuyCustomerNumber("");
      fetchData();
    } catch (error) {
      console.error("Error buying data:", error);
      toast({ title: "Error", description: "Failed to purchase data", variant: "destructive" });
    } finally {
      setBuyLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!subagentStore || loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Card className="border-border w-96">
          <CardContent className="pt-6 text-center space-y-4">
            {loadError ? (
              <>
                <ShieldAlert className="h-12 w-12 mx-auto text-red-500" />
                <p className="text-foreground font-semibold">{loadError}</p>
                <Button variant="hero" onClick={() => window.location.reload()}>
                  Refresh Page
                </Button>
                <Button variant="outline" asChild>
                  <Link to="/">Go Home</Link>
                </Button>
              </>
            ) : (
              <>
                <p className="text-muted-foreground">No subagent store found. Please complete your registration.</p>
                <Button variant="hero" asChild>
                  <Link to="/">Go Home</Link>
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  const menuItems = [
  { id: "marketplace", label: "Marketplace", icon: Store },
    { id: "overview", label: "Overview", icon: BarChart3 },
    { id: "gamehub", label: "GameHub", icon: Store },
 { id: "approvals", label: "Submit for Approval", icon: Send },
    { id: "buy", label: "Buy Data", icon: ShoppingCart },
  { id: "subscription", label: "Subscription", icon: CreditCard },
  { id: "subscription-price", label: "Subscription (Price Set)", icon: Save },
    { id: "domains", label: "Custom Branding (Domain)", icon: Globe2 },
    { id: "store", label: "Store Prices", icon: Store },
  { id: "products", label: "Products", icon: Package },
  { id: "services", label: "Services", icon: BriefcaseBusiness },
  { id: "social-boost", label: "Social Boost", icon: Sparkles },
  { id: "promo", label: "Promo Codes", icon: Gift },
  { id: "orders", label: "Orders", icon: ShoppingCart },
  { id: "refunds", label: "Refunds", icon: RotateCcw },
  { id: "topup", label: "Top Up", icon: Wallet },
  { id: "sms", label: "Send SMS", icon: Send },
  { id: "withdraw", label: "Withdraw", icon: ArrowDownToLine },
    { id: "afa-pricing", label: "AFA Pricing", icon: Zap },
    { id: "afa-registrations", label: "AFA Registrations", icon: ClipboardList },
    { id: "afa-reg-status", label: "Registration Status", icon: Search },
  { id: "flyer", label: "Flyer Generator", icon: Image },
  { id: "marketing", label: "Marketing", icon: Share2 },
  // COMMENTED OUT: mashup packages deactivated
  // { id: "mashup-flyer", label: "MTN Mashup Flyer", icon: Zap },
    { id: "appearance", label: "Appearance", icon: Palette },
    { id: "notifications", label: "Notifications", icon: Bell },
  { id: "reports", label: "Report an Issue", icon: AlertTriangle },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  // Date filter helper function
  const getDateFilteredOrders = (orderList: Order[]) => {
    if (dateFilter === "all") return orderList;
    
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const weekAgo = new Date(today);
    weekAgo.setDate(weekAgo.getDate() - 7);
    const monthAgo = new Date(today);
    monthAgo.setMonth(monthAgo.getMonth() - 1);
    
    return orderList.filter(order => {
      const orderDate = new Date(order.created_at);
      switch (dateFilter) {
        case "today":
          return orderDate >= today;
        case "yesterday":
          return orderDate >= yesterday && orderDate < today;
        case "week":
          return orderDate >= weekAgo;
        case "month":
          return orderDate >= monthAgo;
        case "custom":
          const start = customStartDate ? new Date(customStartDate) : new Date(0);
          const end = customEndDate ? new Date(customEndDate + "T23:59:59") : new Date();
          return orderDate >= start && orderDate <= end;
        default:
          return true;
      }
    });
  };

  // Apply date filter to orders for stats
  const dateFilteredOrders = getDateFilteredOrders(orders);

  // Only count customer orders (not wallet purchases by subagent) for revenue
  const customerOrders = dateFilteredOrders.filter(o => o.payment_method !== "wallet");
  const totalRevenue = databaseFinancialTotals.totalRevenue;
  const totalProfit = databaseFinancialTotals.totalProfit;
  
  const pendingOrders = dateFilteredOrders.filter(o => o.status !== "completed").length;
  // Use totalOrderCount when viewing all dates (which is the true total from database), otherwise use filtered length
  const totalOrders = databaseFinancialTotals.totalOrders;
  const completedWithdrawals = withdrawals.filter(w => w.status === "completed" || w.status === "success").reduce((s, w) => s + Number(w.amount), 0);
  const totalWithdrawals = withdrawals.reduce((s, w) => s + Number(w.amount), 0);
  // Calculate wallet purchases from orders
  const walletPurchases = orders
    .filter((o) => o.payment_method === "wallet")
    .reduce((s, o) => s + Number(o.amount || 0), 0);
  // Total Paystack top-ups
  const totalTopups = topupHistory.reduce((s, t) => s + Number(t.amount || 0), 0);
  // Wallet balance = Profit + Topups - Completed Withdrawals - Wallet Purchases
  const calculatedWalletBalance = totalProfit + totalTopups - completedWithdrawals - walletPurchases;

  // Available for use = actual wallet balance - pending withdrawals (availableWalletBalance already declared at top)
  const availableForUse = availableWalletBalance - pendingWithdrawalAmount;
  
  // Use store_name, fallback to checking what's actually in the store object
  const storeName = subagentStore?.store_name || subagentStore?.storeName || "";
  // For sub-subagents, use the sub-subagent URL which includes parent subagent store name
  const defaultStoreUrl = (storeName && parentSubagentStoreName) ? DOMAINS.getSubSubagentStoreUrl(parentSubagentStoreName, storeName) : "";
  const storeUrl = subagentStore?.custom_domain ? `https://${subagentStore.custom_domain}` : defaultStoreUrl;
  
  // Filter orders by search, date, and optional refunded-only toggle
  const filteredOrders = getDateFilteredOrders(orders).filter(o => {
    const matchesSearch = o.customer_number?.toLowerCase().includes(orderSearch.toLowerCase()) ||
      o.id?.toLowerCase().includes(orderSearch.toLowerCase());
    if (!matchesSearch) return false;
    if (showRefundedOnly) {
      return o.status === "refunded" || o.fulfillment_status === "refunded" || (o.order_status || "").toLowerCase() === "refunded";
    }
    return true;
  });
  
  // Pagination calculations
  const totalPages = Math.ceil(filteredOrders.length / ordersPerPage);
  const paginatedOrders = filteredOrders.slice(
    (currentPage - 1) * ordersPerPage,
    currentPage * ordersPerPage
  );

  const copyStoreLink = async () => {
    if (!storeUrl) {
      toast({ title: "Error", description: "Store URL not available", variant: "destructive" });
      return;
    }
    await navigator.clipboard.writeText(storeUrl);
    toast({ title: "Store link copied!" });
  };

  // Handle redirects and permission checks
  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    );
  }

  if (!isAdmin && (!subagentStore || !subagentStore.approved)) {
    const missing = !subagentStore;
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-4">
        <Card className="border-border w-full max-w-md">
          <CardContent className="pt-6 text-center space-y-4">
            <p className="text-foreground font-semibold">
              {missing ? (loadError || "We could not find your store.") : "Your store is awaiting approval."}
            </p>
            <p className="text-sm text-muted-foreground">
              {missing
                ? "Please refresh, or contact your agent if this keeps happening."
                : "You will get access to your dashboard as soon as it is approved."}
            </p>
            <Button variant="hero" onClick={() => window.location.reload()}>Refresh</Button>
            <Button variant="outline" onClick={signOut}>Sign Out</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

return (
  <div className="min-h-screen bg-background">
  <NotificationPopup surface="subsubagent-dashboard" />
  <ReportNotificationBadge onViewReport={() => setActiveTab("reports")} />
      {/* Notification from parent subagent (shown to sub-subagent as "Admin") */}
      {subSubagentNotifications.length > 0 && showSubagentNotificationPopup && (
        <Dialog open={showSubagentNotificationPopup} onOpenChange={setShowSubagentNotificationPopup}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-orange-400">
                <Bell className="h-5 w-5" /> Message from Your Admin
              </DialogTitle>
              <DialogDescription>
                Important notification from your admin
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              {subSubagentNotifications.map((n) => (
                <div key={n.id} className="p-4 bg-orange-500/10 border border-orange-500/30 rounded-lg">
                  <p className="text-foreground">{n.message}</p>
                  <p className="text-xs text-muted-foreground mt-2">{new Date(n.created_at).toLocaleString()}</p>
                </div>
              ))}
            </div>
            <div className="flex justify-end">
              <Button onClick={() => setShowSubagentNotificationPopup(false)}>
                Got it
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Suspension Banner */}
      {subagentStore?.suspended && (
        <div className="bg-red-500/10 border-b border-red-500/30 px-4 py-3">
          <div className="container flex flex-col items-center justify-center gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-red-500" />
              <p className="text-red-500 font-semibold">Your store has been suspended.</p>
            </div>
            <p className="text-red-400 text-sm">
              Contact your admin {agentInfo?.whatsapp_number ? `(${agentInfo.whatsapp_number})` : ""} for more information.
            </p>
          </div>
        </div>
      )}
      {/* NAV */}
      <nav className="border-b border-border bg-background/80 backdrop-blur-xl sticky top-0 z-50">
        <div className="container flex h-16 items-center justify-between">
          <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger asChild>
              <div className="flex items-center gap-2 cursor-pointer">
                <Menu className="h-5 w-5 text-primary" />
                <span className="font-display text-lg font-bold text-primary">MENU</span>
              </div>
            </SheetTrigger>
            <SheetContent side="left" className="w-64 p-4 bg-card border-r border-border flex flex-col">
              <SheetHeader className="mb-4">
                <SheetTitle className="flex items-center gap-2">
                  <Store className="h-5 w-5 text-primary" /> Menu
                </SheetTitle>
              </SheetHeader>
              <div className="flex-1 overflow-y-auto">
                <div className="flex flex-col gap-2 pb-4">
                  {menuItems.map(item => (
                    <SheetClose asChild key={item.id}>
                      <button
                        onClick={() => item.id === "gamehub" ? void openGameHubIfAvailable() : setActiveTab(item.id)}
                        className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-secondary transition-colors text-left w-full"
                      >
                        <item.icon className="h-5 w-5 text-primary" />
                        <span className="font-medium">{item.label}</span>
                      </button>
                    </SheetClose>
                  ))}
                </div>
              </div>
            </SheetContent>
          </Sheet>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/">Home</Link>
            </Button>
            {isImpersonating && (
              <Button variant="ghost" size="sm" onClick={exitImpersonation} className="text-yellow-400 hover:text-yellow-300">
                Exit Impersonation
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={signOut}>
              <LogOut className="h-4 w-4 mr-1" /> Sign Out
            </Button>
          </div>
        </div>
      </nav>

      <div className="container py-8 space-y-6">
        {/* Store Link Card */}
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="p-4 flex items-center justify-between flex-wrap gap-3">
            <div>
              <p className="text-sm font-semibold text-foreground">Your Store Link</p>
              <p className="text-xs text-muted-foreground">{storeUrl || "Store URL not available"}</p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={copyStoreLink} disabled={!storeUrl}>
                <Copy className="h-4 w-4 mr-1" /> Copy Link
              </Button>
              <Button 
                variant="hero" 
                size="sm" 
                onClick={() => {
                  if (storeUrl) {
                    window.open(storeUrl, "_blank");
                  } else {
                    toast({ title: "Error", description: "Store URL not available", variant: "destructive" });
                  }
                }}
                disabled={!storeUrl}
              >
                <ExternalLink className="h-4 w-4 mr-1" /> Visit Store
              </Button>
            </div>
          </CardContent>
        </Card>

        <DashboardTutorial storageKey="sub-subagent" userId={user?.id} steps={SUBSUBAGENT_TUTORIAL} onNavigate={setActiveTab} />
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
  <TabsList className="hidden" />
  <div className="grid grid-cols-3 gap-2 sm:gap-3">{[{ id: "gamehub", label: "GameHub" }, { id: "buy", label: "Buy Data" }, { id: "promo", label: "Promo Codes" }, { id: "domains", label: "Domains" }, { id: "instant-data", label: "Instant Data" }, { id: "subscription", label: "Subscription" }, { id: "subscription-price", label: "Subscription (Price Set)" }, { id: "topup", label: "Top Up" }, { id: "store", label: "Store Prices" }, { id: "notifications", label: "Notifications" }, { id: "afa-registrations", label: "AFA Registration" }, { id: "appearance", label: "Appearance" }, { id: "sms", label: "Bulk SMS" }, { id: "products", label: "Products" }, { id: "services", label: "Utilities" }, { id: "social-boost", label: "Social Boost" }, { id: "flyer", label: "Flyer Generator" }, { id: "marketing", label: "Marketing" }].map((item) => { const selected = activeTab === item.id; return <OverviewPill key={item.id} label={item.label} text={selected ? "Overview" : item.label} onClick={() => item.id === "gamehub" ? void openGameHubIfAvailable() : setActiveTab(selected ? "overview" : item.id)} />; })}</div>
  <TabsContent value="domains" className="mt-0"><DomainDashboardPanel walletBalance={Number(subagentStore?.wallet_balance ?? 0)} walletLabel="Wallet" agentStoreId={subagentStore?.id ?? null} storeKind="subsubagent" /></TabsContent>
  <TabsContent value="products" className="mt-0"><AgentProductStorePanel storeId={subagentStore?.id} storeKind="subsubagent" walletBalance={Number(subagentStore?.wallet_balance ?? 0)} onWalletBalanceChange={(wallet_balance) => setSubagentStore((current) => current ? { ...current, wallet_balance } : current)} /></TabsContent>
  <TabsContent value="instant-data" className="-mx-8 sm:mx-0 mt-0"><DashboardPurchaseTabs walletBalance={Number(subagentStore?.wallet_balance ?? 0)} ownerType="subsubagent" ownerId={subagentStore?.id} canSetPrices initialTab="instant" onMaintenanceReturn={() => setActiveTab("overview")} /></TabsContent>
  <TabsContent value="subscription" className="-mx-8 sm:mx-0 mt-0"><DashboardPurchaseTabs walletBalance={Number(subagentStore?.wallet_balance ?? 0)} ownerType="subsubagent" ownerId={subagentStore?.id} canSetPrices initialTab="subscription" /></TabsContent>
  <TabsContent value="subscription-price" className="-mx-8 sm:mx-0 mt-0"><DashboardPurchaseTabs walletBalance={Number(subagentStore?.wallet_balance ?? 0)} ownerType="subsubagent" ownerId={subagentStore?.id} canSetPrices initialTab="subscription-price" /></TabsContent>
  <TabsContent value="services" className="-mx-8 sm:mx-0 mt-0"><DashboardPurchaseTabs walletBalance={Number(subagentStore?.wallet_balance ?? 0)} ownerType="subsubagent" ownerId={subagentStore?.id} initialTab="services" onMaintenanceReturn={() => setActiveTab("overview")} /></TabsContent>
  <TabsContent value="promo" className="mt-0"><PromoCodesPanel walletBalance={Number(subagentStore?.wallet_balance ?? 0)} ownerType="subsubagent" ownerId={subagentStore?.id} /></TabsContent>
  <TabsContent value="social-boost" className="-mx-8 sm:mx-0 mt-0"><DashboardPurchaseTabs walletBalance={Number(subagentStore?.wallet_balance ?? 0)} ownerType="sub_subagent" ownerId={subagentStore?.id} canSetPrices initialTab="social-boost" onMaintenanceReturn={() => setActiveTab("overview")} /></TabsContent>
  <TabsContent value="store" className="mt-0">{/* Store Prices */}</TabsContent>

  <TabsContent value="sms" className="-mx-8 sm:mx-0 mt-0 space-y-6">
    <Tabs defaultValue="send" className="space-y-4"><TabsList className="grid w-full grid-cols-3"><TabsTrigger value="send">Send SMS</TabsTrigger><TabsTrigger value="schedule">Schedule</TabsTrigger><TabsTrigger value="history">History</TabsTrigger></TabsList><TabsContent value="schedule"><ScheduleSms ownerType="subsubagent" ownerId={subagentStore?.id} /></TabsContent><TabsContent value="send"><SmsComposer ownerType="subsubagent" ownerId={subagentStore?.id} storeUrl={storeUrl} hideSenderPhone /></TabsContent><TabsContent value="history"><SmsHistory ownerType="subsubagent" ownerId={subagentStore?.id} /></TabsContent></Tabs>
  </TabsContent>
  
  {/* OVERVIEW */}
          <TabsContent value="approvals" className="mt-0 space-y-6"><Card><CardHeader><CardTitle>Submit a number for approval</CardTitle></CardHeader><CardContent><OrderNumberApprovalForm source="subsubagent-dashboard" storeId={subagentStore?.id} /></CardContent></Card></TabsContent>
<TabsContent value="marketplace" className="mt-0"><PublicProductsSection siteWide allProductsOnly onCancel={() => setActiveTab("overview")} /></TabsContent>
          <TabsContent value="overview" className="mt-0 space-y-6">
            <MarketplaceBanner onPost={() => setActiveTab("products")} onBrowse={() => setActiveTab("marketplace")} />
  <Button type="button" size="sm" className="rounded-full border-primary bg-primary px-4 py-2 text-sm font-medium text-primary-foreground" onClick={() => setActiveTab("withdraw")}>Withdraw</Button>
  {/* TRAINING VIDEOS */}
  <TrainingVideosSection role="subsubagent" />
  {/* Instruction Manual Dropdown */}
  <Card className="hidden border-primary/30 bg-primary/5">
              <button onClick={() => setManualOpen(v => !v)} className="w-full flex items-center justify-between p-4 text-left">
                <div className="flex items-center gap-3">
                  <BookOpen className="h-5 w-5 text-primary" />
                  <div>
                    <p className="font-display font-bold text-foreground">Dashboard Instruction Manual</p>
                    <p className="text-xs text-muted-foreground">Tap to {manualOpen ? "hide" : "view"} a full guide on how every section works</p>
                  </div>
                </div>
                {manualOpen ? <ChevronUp className="h-5 w-5 text-primary" /> : <ChevronDown className="h-5 w-5 text-primary" />}
              </button>
              {manualOpen && (
                <div className="px-4 pb-4 space-y-3">
                  <p className="text-sm text-muted-foreground">Tap any section to expand its guide. Tap on the MENU above to see these sections.</p>
                  {MANUAL_SECTIONS.map((sec, i) => (
                    <div key={i} className="border border-border rounded-lg overflow-hidden">
                      <button onClick={() => setOpenManualSection(openManualSection === i ? null : i)} className="w-full flex items-center justify-between p-3 text-left bg-card hover:bg-secondary/50 transition-colors">
                        <span className="font-semibold text-foreground flex items-center gap-2"><span>{sec.icon}</span> {sec.title}</span>
                        {openManualSection === i ? <ChevronUp className="h-4 w-4 text-muted-foreground flex-shrink-0" /> : <ChevronDown className="h-4 w-4 text-muted-foreground flex-shrink-0" />}
                      </button>
                      {openManualSection === i && (
                        <div className="p-3 bg-background border-t border-border">
                          <p className="text-sm text-muted-foreground whitespace-pre-line leading-relaxed">{sec.content}</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>


            {/* Date Filter for Stats */}
            <div className="flex flex-wrap items-center gap-2 bg-card p-3 rounded-lg border border-border">
              <span className="text-sm font-medium">Filter Stats & Orders:</span>
              {(["all", "today", "yesterday", "week", "month", "custom"] as const).map(filter => (
                <Button
                  key={filter}
                  variant={dateFilter === filter ? "default" : "outline"}
                  size="sm"
                  onClick={() => { setDateFilter(filter); setCurrentPage(1); }}
                  className="text-xs"
                >
                  {filter === "all" ? "All Time" : filter === "week" ? "This Week" : filter === "month" ? "This Month" : filter.charAt(0).toUpperCase() + filter.slice(1)}
                </Button>
              ))}
              {dateFilter === "custom" && (
                <>
                  <Input type="date" value={customStartDate} onChange={e => setCustomStartDate(e.target.value)} className="w-36 h-8" />
                  <span className="text-muted-foreground">to</span>
                  <Input type="date" value={customEndDate} onChange={e => setCustomEndDate(e.target.value)} className="w-36 h-8" />
                </>
              )}
            </div>

            {/* Stats Cards */}

  <div id="subsubagent-orders" className="grid grid-cols-2 md:grid-cols-4 gap-4">

              <Card className="border-border">
                <CardContent className="p-6 text-center">
                  <p className="text-muted-foreground text-sm">
                    {dateFilter !== "all" ? `Orders (${dateFilter === "custom" ? "Custom" : dateFilter === "week" ? "This Week" : dateFilter === "month" ? "This Month" : dateFilter.charAt(0).toUpperCase() + dateFilter.slice(1)})` : "Total Orders"}
                  </p>
                  <p className="font-display text-2xl font-bold mt-1 text-foreground">{totalOrders}</p>
                </CardContent>
              </Card>
  <Card className="border-border">
  <CardContent className="p-6 text-center">
  <p className="text-muted-foreground text-sm">
  {dateFilter !== "all" ? `Revenue (${dateFilter === "custom" ? "Custom" : dateFilter === "week" ? "This Week" : dateFilter === "month" ? "This Month" : dateFilter.charAt(0).toUpperCase() + dateFilter.slice(1)})` : "Total Revenue"}
  </p>
  <p className="font-display text-2xl font-bold mt-1 text-green-400">GHC{totalRevenue.toFixed(2)}</p>
  </CardContent>
  </Card>
  <Card className="border-green-500/30 bg-green-500/5">
  <CardContent className="p-6 text-center">
  <p className="text-muted-foreground text-sm">{dateFilter !== "all" ? "Profit (Filtered)" : "Total Profit"}</p>
  <p className="font-display text-2xl font-bold mt-1 text-green-400">GHC{totalProfit.toFixed(2)}</p>
  </CardContent>
  </Card>
  </div>

            {/* My Wallet Card */}
            <Card className="border-yellow-500/30 bg-yellow-500/5">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">My Wallet</p>
                    <p className="font-display text-2xl font-bold text-yellow-400 mt-1">GHC {availableWalletBalance.toFixed(2)}</p>
                    {hasPendingWithdrawal && <p className="text-xs text-orange-400 mt-1">GHC {pendingWithdrawalAmount.toFixed(2)} pending withdrawal</p>}
                  </div>
                  <ArrowDownToLine className="h-8 w-8 text-yellow-400 opacity-50" />
                </div>
                {/* USSD Code with Access Code */}
                {SHOW_USSD && subagentStore?.topup_reference && (
                  <div className="mt-4 pt-4 border-t border-yellow-500/20">
                    <div className="text-center space-y-3">
                      <p className="text-xs text-muted-foreground">Your customers can buy data via USSD</p>
                      <div className="p-4 bg-primary/10 rounded-lg border border-primary/30">
                        <p className="text-2xl font-bold font-mono text-primary mt-1">{USSD_CODES.secondary}</p>
                        <p className="text-sm text-muted-foreground mt-2">Access Code:</p>
                        <p className="text-3xl font-bold font-mono text-foreground">{subagentStore.topup_reference}</p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <Button 
                          variant="outline" 
                          size="sm"
                          onClick={() => {
                            navigator.clipboard.writeText(USSD_CODES.secondary);
                            toast({ title: "Copied!", description: `${USSD_CODES.secondary} copied to clipboard` });
                          }}
                        >
                          <Copy className="h-4 w-4 mr-2" /> Copy {USSD_CODES.secondary}
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Orders Table */}
            <Card className="border-border">
              <CardHeader className="flex flex-col gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <CardTitle className="font-display text-lg">Orders ({filteredOrders.length})</CardTitle>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Button
                      variant={showRefundedOnly ? "default" : "outline"}
                      size="sm"
                      onClick={() => { setShowRefundedOnly(v => !v); setCurrentPage(1); }}
                      className={showRefundedOnly ? "bg-orange-500 hover:bg-orange-600 text-white border-0" : "border-orange-500/50 text-orange-400 hover:bg-orange-500/10"}
                    >
                      Refunded Only
                    </Button>
                    <div className="relative w-full sm:w-64">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input placeholder="Search by number..." value={orderSearch} onChange={e => { setOrderSearch(e.target.value); setCurrentPage(1); }} className="pl-9" />
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {filteredOrders.length === 0 ? (
                  <p className="text-muted-foreground text-center py-4">No orders found.</p>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Date & Time</TableHead>
                            <TableHead>Number</TableHead>
                            <TableHead>Network</TableHead>
                            <TableHead>Size</TableHead>
                            <TableHead>Selling Price</TableHead>
                            <TableHead>Base Cost</TableHead>
                            <TableHead>Profit</TableHead>
                            <TableHead>Payment Method</TableHead>
                            <TableHead>Order Status</TableHead>
                            <TableHead>Payment Status</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {paginatedOrders.map(order => {
                            // Sell price = what the sub-subagent charged the customer
                            const storedSellPrice = order.selling_price ?? null;
                            const storedProfit = order.profit ?? null;

                            // Base Cost = what the subagent charges the sub-subagent (the sub-subagent's cost from agent).
                            // basePrices holds the subagent's template cost for this sub-subagent (from sub_subagent_package_prices).
                            // order.base_price stores the same value set at purchase time — use it as the authoritative source
                            // if basePrices isn't loaded yet, but prefer basePrices because it reflects the current cost.
                            const currentCostFromAgent = order.package_id ? (basePrices[order.package_id] || 0) : 0;
                            const storedCostFromAgent = order.base_price ?? null;
                            // Use current cost from basePrices; fall back to what was stored at purchase time
                            const isFreeDataClaim = String(order.payment_method || "").toLowerCase() === "free_data_claim";
                            const baseCost = isFreeDataClaim ? 0 : (currentCostFromAgent > 0 ? currentCostFromAgent : (storedCostFromAgent && storedCostFromAgent > 0 ? storedCostFromAgent : 0));

                            const sellPrice = isFreeDataClaim ? 0 : ((storedSellPrice && storedSellPrice > 0) ? storedSellPrice : order.amount);
                            const profit = isFreeDataClaim ? 0 : ((storedProfit !== null && storedProfit !== 0) ? storedProfit : (sellPrice - baseCost));
                            
                            return (
                              <TableRow key={order.id}>
                                <TableCell className="text-sm whitespace-nowrap">{order.created_at ? new Date(order.created_at).toLocaleString() : "—"}</TableCell>
                                <TableCell className="font-mono text-sm">{order.customer_number || "—"}</TableCell>
                                <TableCell className="uppercase text-sm">{order.network}</TableCell>
                                <TableCell className="font-display font-bold">{(order as any).size_gb_text || (order.size_gb != null ? order.size_gb + "GB" : "��")}</TableCell>
                                <TableCell className="font-semibold">GHC{Number(sellPrice).toFixed(2)}</TableCell>
                                <TableCell className="text-muted-foreground">GHC{Number(baseCost).toFixed(2)}</TableCell>
                                <TableCell className={profit > 0 ? "font-semibold text-green-400" : "text-muted-foreground"}>
                                  GHC{Number(profit).toFixed(2)}
                                </TableCell>
                                <TableCell className="capitalize text-sm">{order.payment_method === "wallet" ? "Wallet" : order.payment_method === "paystack" ? "Paystack" : order.payment_method || "Paystack"}</TableCell>
                                <TableCell>
                                  <OrderStatusBadge status={normalizeOrderStatus(order)} network={order.network} />
                                </TableCell>
                                <TableCell>
                                  {(order.status === "refunded" || order.fulfillment_status === "refunded")
                                    ? <Badge className="text-xs bg-orange-500/20 text-orange-400 border border-orange-500/30">Refunded</Badge>
                                    : <Badge className="text-xs bg-green-600/20 text-green-400 border border-green-600/30">completed</Badge>}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                    {filteredOrders.length > ordersPerPage && (() => {
                      const totalPages = Math.ceil(filteredOrders.length / ordersPerPage);
                      return (
                        <div className="flex items-center justify-center gap-1 mt-6 flex-wrap">
                          <Button variant="outline" size="sm" disabled={currentPage === 1} onClick={() => setCurrentPage(1)}>First</Button>
                          <Button variant="outline" size="sm" disabled={currentPage === 1} onClick={() => setCurrentPage(p => p - 1)}>Previous</Button>
                          {Array.from({ length: totalPages }, (_, i) => i + 1).filter(p => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 2).map((p, idx, arr) => (
                            <span key={p}>
                              {idx > 0 && arr[idx - 1] !== p - 1 && <span className="px-1 text-muted-foreground">…</span>}
                              <Button variant={currentPage === p ? "hero" : "outline"} size="sm" onClick={() => setCurrentPage(p)}>{p}</Button>
                            </span>
                          ))}
                          <Button variant="outline" size="sm" disabled={currentPage === totalPages} onClick={() => setCurrentPage(p => p + 1)}>Next</Button>
                          <Button variant="outline" size="sm" disabled={currentPage === totalPages} onClick={() => setCurrentPage(totalPages)}>Last</Button>
                          <span className="text-xs text-muted-foreground ml-2">Page {currentPage} of {totalPages} ({filteredOrders.length} orders)</span>
                        </div>
                      );
                    })()}
                  </>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* BUY DATA */}
<TabsContent value="buy" className="space-y-4 mt-0">
  <Card className={`border-border ${hasPendingWithdrawal ? "border-orange-500/30 bg-orange-500/5" : "bg-secondary/30"}`}>
  <CardContent className="p-4 space-y-1">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Wallet className="h-5 w-5 text-primary" />
                    <span className="font-medium">Wallet Balance:</span>
                  </div>
                  <span className="font-display text-xl font-bold text-primary">GHC {availableWalletBalance.toFixed(2)}</span>
                </div>
                {hasPendingWithdrawal && <p className="text-xs text-orange-400">GHC {pendingWithdrawalAmount.toFixed(2)} reserved for pending withdrawal.</p>}
              </CardContent>
            </Card>
            <DeliveryProgressCard selectedNetwork={networkFilter} />
  <NetworkTabs value={networkFilter as any} onChange={(value) => { setNetworkFilter(value); if (value !== "telecel") setTelecelPackageType("cheap"); }} telecelPackageType={telecelPackageType} onTelecelPackageTypeChange={setTelecelPackageType} />
  <ScheduleDataPurchase ownerType="subsubagent" ownerId={subagentStore?.id} variant="bar" />
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {filteredPackages.map(pkg => {
                const basePrice = basePrices[pkg.id] || pkg.price || 0;
                const isInactive = pkg.active === false;
                return (
                  <Card key={pkg.id} className={`relative border-slate-700/50 bg-slate-900/5 transition-all ${isInactive ? "opacity-50 grayscale" : "hover:border-slate-600/50"}`}>
                    {isInactive && (
                      <div className="absolute top-2 left-1/2 -translate-x-1/2 z-10 whitespace-nowrap rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground shadow">
                        Not available
                      </div>
                    )}
                    <CardContent>
                      <p className="font-display text-lg font-bold text-foreground">{pkg.size_gb_text || pkg.size_gb + "GB"}</p>
                      <p className="text-lg font-bold text-cyan-400">GHC {Number(basePrice).toFixed(2)}</p>
                      <p className="text-xs text-muted-foreground">Agent Price</p>
                      <Button variant="hero" size="sm" className="w-full bg-cyan-600 hover:bg-cyan-700 disabled:opacity-100 disabled:cursor-not-allowed" onClick={() => { if (!isInactive) { acknowledgedNewNumber.current = false; setShowNewNumberWarning(false); setBuyStep("phone"); setBuyCustomerNumber(""); setBuyingPkg(pkg); } }} disabled={isInactive}>{isInactive ? "Not Available" : "Buy Now"}</Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            {/* Buy Data Modal */}
            {buyingPkg && (
              <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                <Card className="w-full max-w-md border-border">
                  <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle className="font-display">Buy {buyingPkg.size_gb}GB {buyingPkg.network.toUpperCase()}</CardTitle>
                    <button onClick={() => { setBuyingPkg(null); setBuyCustomerNumber(""); }} className="text-muted-foreground hover:text-foreground text-2xl">x</button>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {buyStep === "phone" ? <>
                    <div className="bg-primary/10 border border-primary/30 rounded-lg p-4 text-center">
                      <p className="text-sm text-muted-foreground">Price</p>
                      <p className="font-display text-2xl font-bold text-primary">GHC {Number(basePrices[buyingPkg.id] || buyingPkg.price || 0).toFixed(2)}</p>
                    </div>
                    <div className="space-y-2">
                      <Label>Customer Phone Number (exactly 10 digits)</Label>
                      <Input
                        placeholder="e.g. 0551234567"
                        maxLength={10}
                        value={buyCustomerNumber}
                        onChange={e => setBuyCustomerNumber(e.target.value.replace(/\D/g, "").slice(0, 10))}
                        className={buyCustomerNumber.length > 0 && buyCustomerNumber.length < 10 ? "border-red-500 focus-visible:ring-red-500" : ""}
                      />
                      {buyCustomerNumber.length > 0 && buyCustomerNumber.length < 10 && (
                        <p className="text-xs text-red-500">{10 - buyCustomerNumber.length} digit{10 - buyCustomerNumber.length !== 1 ? "s" : ""} remaining</p>
                      )}
  <NetworkIndicator phone={buyCustomerNumber} />
  {buySimLookupLoading && <p className="text-xs text-muted-foreground">Checking who this SIM is registered to…</p>}
  {buySimName && <p className="rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-xs">SIM registered to <span className="font-semibold">{buySimName}</span></p>}
  {buySimLookupError && <p className="text-xs text-muted-foreground">SIM registration lookup unavailable. You can still continue.</p>}
  </div>
                    <div className="grid grid-cols-1 gap-3">
                      <Button 
                        variant="outline" 
                        className="w-full border-green-500 text-green-500 hover:bg-green-500/10" 
onClick={handleBuyContinue}
                        disabled={buyLoading || !isValidPhoneLength(buyCustomerNumber)}
                      >
                        {buyLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Wallet className="h-4 w-4 mr-2" />}
                        Continue
                      </Button>
                    </div>
                    </> : <>
                      <div className="rounded-xl border border-border bg-secondary/50 p-4 space-y-3">
                        <div className="flex justify-between text-sm"><span className="text-muted-foreground">Package</span><span className="font-semibold">{buyingPkg.size_gb}GB {buyingPkg.network.toUpperCase()}</span></div>
                        <div className="flex justify-between text-sm"><span className="text-muted-foreground">Phone</span><span className="font-semibold underline">{buyCustomerNumber}</span></div>
                        {buySimName && <div className="flex justify-between gap-4 text-sm"><span className="text-muted-foreground">SIM registered to</span><span className="text-right font-semibold">{buySimName}</span></div>}
                        <div className="border-t border-border pt-3 flex justify-between text-base font-bold"><span>Agent Price</span><span className="text-cyan-400">GHC {Number(basePrices[buyingPkg.id] || buyingPkg.price || 0).toFixed(2)}</span></div>
                      </div>
                      <div className="rounded-lg border border-red-500/50 bg-red-500/10 p-4 text-sm text-red-400 leading-relaxed"><span className="font-semibold block mb-1">Important Notice</span>Make sure the recipient number has no outstanding airtime, MoMo, or bundle debt. Network providers will not deliver data to numbers with unpaid balances.</div>
                      <div className="flex gap-3"><Button variant="outline" className="flex-1" onClick={() => setBuyStep("phone")} disabled={buyLoading}>Back</Button><Button variant="hero" className="flex-1" onClick={handleBuyData} disabled={buyLoading || (basePrices[buyingPkg.id] || buyingPkg.price || 0) > availableWalletBalance}>{buyLoading ? <><Loader2 className="h-4 w-4 animate-spin mr-1" />Processing...</> : "Confirm Purchase"}</Button></div>
                    </>}
                    <p className="text-xs text-muted-foreground text-center">
                      <span>Wallet Balance: GHC {availableWalletBalance.toFixed(2)}</span>
                      <Button
                        type="button"
                        variant="link"
                        className="h-auto p-0 ml-2 text-primary"
                        onClick={() => { setBuyingPkg(null); setBuyCustomerNumber(""); setActiveTab("topup"); }}
                      >
                        Add Fund
                      </Button>
                      {pendingWithdrawalAmount > 0 && (
                        <div className="text-yellow-400 text-xs mt-1">
                          (GH�� {pendingWithdrawalAmount.toFixed(2)} pending withdrawal)
                        </div>
                      )}
                    </p>
                  </CardContent>
                </Card>
              </div>
            )}
          </TabsContent>

          {/* ORDERS */}
          <TabsContent value="orders" className="mt-0 space-y-6">
            <Card className="border-border">
              <CardHeader>
                <CardTitle>Recent Orders</CardTitle>
              </CardHeader>
              <CardContent>
                {orders.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">No orders yet</p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Customer</TableHead>
                          <TableHead>Network</TableHead>
                          <TableHead>Data</TableHead>
                          <TableHead>Payment Method</TableHead>
                          <TableHead>Selling Price</TableHead>
                          <TableHead>Base Cost</TableHead>
                          <TableHead>Profit</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Date</TableHead>
                          <TableHead>Report</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {orders.slice(0, 10).map(order => {
                          // Use stored values from order if available, otherwise fall back to current prices
                          const storedSellPrice = order.selling_price ?? null;
                          const storedBaseCost = order.base_price ?? null;
                          const storedProfit = order.profit ?? null;
                          
                          // Fallback calculation for old orders
                          const fallbackBaseCost = Number(order.agent_base_price ?? order.base_cost ?? (order.package_id ? basePrices[order.package_id] : 0)) || 0;
                          const fallbackProfit = order.amount - fallbackBaseCost;
                          
                          // Use stored values if they exist and are non-zero
                          const sellPrice = (storedSellPrice && storedSellPrice > 0) ? storedSellPrice : order.amount;
                          const baseCost = (storedBaseCost && storedBaseCost > 0) ? storedBaseCost : fallbackBaseCost;
                          const profit = (storedProfit !== null && storedProfit !== 0) ? storedProfit : fallbackProfit;
                          
                          return (
                            <TableRow key={order.id}>
                              <TableCell className="font-mono text-sm">{order.customer_number || "—"}</TableCell>
                              <TableCell>{order.network ? order.network.toUpperCase() : "—"}</TableCell>
                              <TableCell>{(order as any).size_gb_text || (order.size_gb != null ? order.size_gb + "GB" : "—")}</TableCell>
                              <TableCell className="capitalize text-sm">{order.payment_method === "wallet" ? "Wallet" : order.payment_method === "paystack" ? "Paystack" : order.payment_method || "Paystack"}</TableCell>
                              <TableCell className="font-semibold">GHC{Number(sellPrice).toFixed(2)}</TableCell>
                              <TableCell className="text-muted-foreground">GHC{Number(baseCost).toFixed(2)}</TableCell>
                              <TableCell className={profit > 0 ? "font-semibold text-green-400" : "text-muted-foreground"}>
                                GHC{Number(profit).toFixed(2)}
                              </TableCell>
                              <TableCell>
                                <Badge variant={order.fulfillment_status === "delivered" ? "default" : "secondary"}>
                                  {getOrderStage(order)}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-sm text-muted-foreground">
                                {new Date(order.created_at).toLocaleString()}
                              </TableCell>
                              <TableCell>
                                {(order.fulfillment_status === "delivered" || order.status === "delivered") ? (
                                  (isReported(order.id) ? <AlreadyReportedButton /> : <Button size="sm" variant="outline" onClick={() => setReportOrder(order)}>Report not received</Button>)
                                ) : <span className="text-xs text-muted-foreground">—</span>}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
                {reportOrder && (
                  <ReportComplaintDialog
                    open={Boolean(reportOrder)}
                    onOpenChange={(open) => { if (!open) setReportOrder(null); }}
                    order={{ id: reportOrder.id, customer_number: reportOrder.customer_number, network: reportOrder.network, size_gb: Number(reportOrder.size_gb || 0), amount: Number(reportOrder.selling_price || reportOrder.amount || 0), created_at: reportOrder.created_at, fulfillment_status: reportOrder.fulfillment_status || "delivered", status: reportOrder.status || "delivered" }}
                    complaintType="api_order"
                    subSubagentStoreId={subagentStore?.id}
                  />
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* TOP UP */}
          <TabsContent value="topup" className="mt-0 space-y-6">
            <Card className="border-green-500/30 bg-green-500/5">
              <CardHeader>
                <CardTitle className="font-display flex items-center gap-2 text-green-400">
                  <Wallet className="h-5 w-5" /> Top Up via Paystack
                </CardTitle>
                <p className="text-sm text-muted-foreground">Fund your wallet instantly with card or mobile money</p>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex gap-3">
                  <div className="flex-1">
                    <Label className="text-sm mb-1 block">Amount (GHC)</Label>
                    <Input
                      type="number"
                      placeholder="Enter amount"
                      min="1"
                      value={paystackTopupAmount}
                      onChange={(e) => setPaystackTopupAmount(e.target.value)}
                      className="text-lg"
                    />
                  </div>
                  <Button
                    variant="hero"
                    className="self-end bg-green-600 hover:bg-green-700"
                    disabled={!paystackTopupAmount || Number(paystackTopupAmount) < 1 || topupLoading}
                    onClick={handlePaystackTopup}
                  >
                    {topupLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Wallet className="h-4 w-4 mr-2" />}
                    Pay Now
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">A small Paystack fee (1.98%) will be added to your payment.</p>
              </CardContent>
            </Card>

            {/* Top Up History */}
            <Card className="border-border">
              <CardHeader>
                <CardTitle className="font-display flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-primary" /> Top Up History
                </CardTitle>
              </CardHeader>
              <CardContent>
                {topupHistory.length === 0 ? (
                  <p className="text-muted-foreground text-sm text-center py-4">No top-up history yet</p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Date</TableHead>
                          <TableHead>Amount</TableHead>
                          <TableHead>Reference</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {topupHistory.map((t) => (
                          <TableRow key={t.id}>
                            <TableCell className="text-sm">{new Date(t.created_at).toLocaleDateString()} {new Date(t.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</TableCell>
                            <TableCell className="font-semibold text-green-400">GHC {Number(t.amount).toFixed(2)}</TableCell>
                            <TableCell className="font-mono text-xs">{t.paystack_reference || "Manual"}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* WITHDRAW */}
          <TabsContent value="withdraw" className="mt-0 space-y-4">
            <Card className="border-border">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ArrowDownToLine className="h-5 w-5" />
                  Request Paystack Transfer
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Wallet Balance */}
                <Card className={`border-border ${hasPendingWithdrawal ? "border-orange-500/30 bg-orange-500/5" : "bg-secondary/30"}`}>
                  <CardContent className="p-4 space-y-1">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Wallet className="h-5 w-5 text-primary" />
                        <span className="font-medium">Wallet Balance:</span>
                      </div>
                      <span className="font-display text-xl font-bold text-primary">GHC {availableWalletBalance.toFixed(2)}</span>
                    </div>
                    {hasPendingWithdrawal && (
                      <p className="text-xs text-orange-400">GHC {pendingWithdrawalAmount.toFixed(2)} reserved for pending withdrawal.</p>
                    )}
                  </CardContent>
                </Card>

                {hasPendingWithdrawal && (
                  <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-3">
                    <p className="text-sm text-yellow-400 font-medium">WARNING: You have a pending withdrawal of GHC {pendingWithdrawalAmount.toFixed(2)}. Please wait until it completes.</p>
                  </div>
                )}

                {/* Existing recipients */}
                {transferRecipients.length > 0 && (
                  <div className="space-y-2">
                    <div className="space-y-1">
                      <Label>Select Recipient</Label>
                      <p className="text-xs text-muted-foreground">Tap on the dropdown to select a recipient</p>
                    </div>
                    <Select value={selectedRecipient} onValueChange={setSelectedRecipient}>
                      <SelectTrigger>
                        <SelectValue placeholder="Choose a recipient..." />
                      </SelectTrigger>
                      <SelectContent>
                        {transferRecipients.map((r) => (
                          <SelectItem key={r.id} value={r.id}>
                            {r.account_holder_name} • {r.mobile_money_network?.toUpperCase()}: {r.mobile_money_number}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {transferRecipients.map((r) => (
                      <div key={r.recipient_code} className="bg-card border border-border rounded-lg p-3 flex items-center justify-between">
                        <div>
                          <p className="font-medium">{r.account_holder_name}</p>
                          <p className="text-xs text-muted-foreground">{r.mobile_money_number} • {r.mobile_money_network?.toUpperCase()}</p>
                        </div>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="sm" onClick={() => handleEditRecipient(r)} title="Edit"><Edit2 className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="sm" onClick={() => handleDeleteRecipient(r.recipient_code)} title="Delete"><Trash2 className="h-4 w-4 text-red-400" /></Button>
                        </div>
                      </div>
                    ))}
                    {transferRecipients.length < 2 && (
                      <Button variant="outline" className="w-full" onClick={() => { setCreateNewRecipient(true); setRecipientName(""); setMobileNetwork("mtn"); setMobileNumber(""); setEditingRecipient(null); }}>
                        + Add New Recipient ({transferRecipients.length}/2)
                      </Button>
                    )}
                  </div>
                )}

                {/* Add recipient toggle */}
                {(!transferRecipients.length || createNewRecipient) ? (
                  <Button variant="outline" className="w-full" onClick={() => setCreateNewRecipient(!createNewRecipient)}>
                    {createNewRecipient ? "Back to Recipients" : "Add Recipient"}
                  </Button>
                ) : null}

                {/* New recipient form */}
                {createNewRecipient && (
<div className="flex flex-col space-y-3">
  <div className="order-2 space-y-1">
  <Label>Full Name</Label>
                      <Input placeholder="Enter mobile number first" value={recipientName} readOnly disabled={recipientLookupLoading} />
                    </div>
  <div className="order-1 space-y-1">
  <Label>Mobile Number</Label>
                      <Input
                        placeholder="e.g. 0241234567"
                        value={mobileNumber}
                        onChange={e => {
                          const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
handleMobileNumberChange(digits);
    setRecipientName(""); setRecipientVerifiedNumber("");
    if (digits.length === 10) void lookupRecipientName(digits);
  }}
  maxLength={10}
                        disabled={!!editingRecipient}
                      />
                      <p className="text-xs text-muted-foreground">Enter 10-digit Ghana number. Example: 0241234567</p>
                      {mobileNumber.replace(/\D/g, "").length >= 3 && (
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-xs text-muted-foreground">Detected network:</span>
                          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                            mobileNetwork === "mtn" ? "bg-yellow-100 text-yellow-800" :
                            mobileNetwork === "telecel" ? "bg-red-100 text-red-800" :
                            "bg-blue-100 text-blue-800"
                          }`}>
                            {mobileNetwork === "mtn" ? "MTN" : mobileNetwork === "telecel" ? "Telecel" : "AirtelTigo"}
                          </span>
                        </div>
                      )}
                      {editingRecipient && <p className="text-xs text-muted-foreground mt-1">Cannot change number when editing</p>}
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" onClick={() => { setCreateNewRecipient(false); setEditingRecipient(null); setRecipientName(""); setMobileNumber(""); setMobileNetwork("mtn"); }}>Cancel</Button>
                      <Button variant="hero" onClick={() => editingRecipient ? handleSaveEditedRecipient() : handleAddRecipient()} disabled={withdrawLoading || !recipientName || !mobileNumber || recipientVerifiedNumber !== mobileNumber || recipientLookupLoading}>
                        {withdrawLoading ? <><Loader2 className="h-4 w-4 animate-spin mr-2" />Saving...</> : <><Save className="h-4 w-4 mr-2" />{editingRecipient ? "Update" : "Save"} Recipient</>}
                      </Button>
                    </div>
                  </div>
                )}

                {/* Amount + Transfer button */}
                {!createNewRecipient && transferRecipients.length > 0 && selectedRecipient && (
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <Label>Amount (GHC)</Label>
                      <Input type="number" step="0.01" placeholder="e.g. 20.00" value={withdrawAmount} onChange={e => setWithdrawAmount(e.target.value)} disabled={hasPendingWithdrawal || !!cooldownTimeRemaining} />
                    </div>

                    <div className="flex gap-2">
                      <Button variant="outline" onClick={() => { setWithdrawAmount(""); setSelectedRecipient(""); }} disabled={withdrawLoading}>Clear</Button>
                      <Button variant="hero" onClick={handleRequestWithdrawal} disabled={withdrawLoading || hasPendingWithdrawal || !selectedRecipient || !!cooldownTimeRemaining} className="flex-1">
                        {withdrawLoading ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <ArrowDownToLine className="h-4 w-4 mr-1" />}
                        {cooldownTimeRemaining ? `Cooldown: ${cooldownTimeRemaining}` : "Transfer"}
                      </Button>
                    </div>

                    {cooldownTimeRemaining && (
                      <div className="bg-amber-500/10 border border-amber-500/30 rounded p-3 flex items-start gap-2">
                        <div className="text-sm">
                          <p className="font-semibold text-amber-400">Withdrawal Cooldown Active</p>
                          <p className="text-amber-300 text-xs mt-1">Next withdrawal in <strong>{cooldownTimeRemaining}</strong></p>
                        </div>
                      </div>
                    )}

                    {withdrawAmount && parseFloat(withdrawAmount) > 0 && (
                      <div className="bg-card border border-border rounded p-3 space-y-2">
                        {(() => {
                          const amt = parseFloat(withdrawAmount);
                          const fee = amt < 100 ? 0.05 : 0.015;
                          const feeAmt = amt * fee;
                          const receives = amt - feeAmt;
                          return (
                            <>
                              <div className="flex justify-between text-sm"><span className="text-muted-foreground">Amount to Deduct:</span><span>GHC {amt.toFixed(2)}</span></div>
                              <div className="flex justify-between text-sm"><span className="text-muted-foreground">Fee ({(fee * 100).toFixed(1)}%):</span><span className="text-red-400">GHC {feeAmt.toFixed(2)}</span></div>
                              <div className="border-t border-border pt-2 flex justify-between text-sm font-semibold"><span>Recipient Receives:</span><span className="text-green-400">GHC {receives.toFixed(2)}</span></div>
                            </>
                          );
                        })()}
                      </div>
                    )}

                    <details className="cursor-pointer group">
                      <summary className="text-xs text-blue-400 font-semibold p-2 rounded hover:bg-blue-500/10 flex items-center gap-2">
                        <span>Withdrawal Fees</span>
                        <ChevronDown className="h-3 w-3 group-open:rotate-180 transition-transform" />
                      </summary>
                      <div className="bg-blue-500/10 border border-blue-500/30 rounded p-3 mt-1 space-y-2 text-xs">
                        <p className="text-blue-300">A small fee applies based on your withdrawal amount:</p>
                        <div className="space-y-1 pl-2">
                          <p className="text-muted-foreground">• Less than GHC 100: 5% fee</p>
                          <p className="text-muted-foreground">• GHC 100 or more: 1.5% fee</p>
                        </div>
                      </div>
                    </details>

                    <div className="bg-red-500/10 border border-red-500/50 rounded p-3">
                      <p className="text-xs text-red-400 font-semibold mb-1">IMPORTANT WARNING</p>
                      <p className="text-xs text-red-300">Once a withdrawal is sent, it CANNOT be reversed. Please double-check the recipient details before confirming.</p>
                    </div>
                    <p className="text-xs text-muted-foreground text-center">Minimum: GHC 10.00 | Processed Instantly</p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Payout History */}
            <Card className="border-border">
              <CardHeader><CardTitle>Payout History</CardTitle></CardHeader>
              <CardContent>
                {withdrawals.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">No transfers yet</p>
                ) : (
                  <div className="space-y-2">
                    {withdrawals.map(w => (
                      <div key={w.id} className="flex items-center justify-between p-3 bg-card rounded-lg border border-border">
                        <div className="flex-1">
                          <p className="font-medium">GHC {Number(w.amount).toFixed(2)}</p>
                          <p className="text-xs text-muted-foreground">{new Date(w.created_at).toLocaleDateString()}</p>
                          {w.account_holder_name && (
                            <p className="text-xs text-muted-foreground mt-1">
                              {w.mobile_money_network?.toUpperCase()} • {w.mobile_money_number} ({w.account_holder_name})
                            </p>
                          )}
                        </div>
                        <Badge variant={w.status === "success" || w.status === "completed" ? "default" : w.status === "failed" ? "destructive" : "secondary"}>
                          {w.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* STORE PRICES */}
          <TabsContent value="store" className="space-y-4 mt-0">
            {packages.length === 0 ? (
              <Card className="border-border">
                <CardContent className="py-12 text-center">
                  <p className="text-muted-foreground">Loading packages...</p>
                </CardContent>
              </Card>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex gap-2 flex-wrap">
                    {[
                      { key: "mtn", label: "MTN" },
                      { key: "mtn_express", label: "MTN Express" },
                      { key: "airteltigo", label: "AirtelTigo" },
                      { key: "telecel", label: "Telecel" },
                      { key: "telecel_special", label: "Telecel Special" },
                    ].map(({ key, label }) => (
                      <Button 
                        key={key} 
                        variant={networkFilter === key ? "hero" : "outline"} 
                        size="sm" 
                        onClick={() => setNetworkFilter(key)}
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">Markup:</span>
                    <Input 
                      type="number" 
                      placeholder="+10" 
                      value={markupPercent} 
                      onChange={e => setMarkupPercent(e.target.value)} 
                      className="w-20 h-8 text-sm" 
                    />
                    <Button variant="outline" size="sm" onClick={applyMarkup}>
                      <Percent className="h-3 w-3 mr-1" /> Apply
                    </Button>
                  </div>
                  {Object.keys(editedPrices).length > 0 && (
                    <Button variant="hero" size="sm" onClick={savePrices} disabled={savingPrices}>
                      <Save className="h-4 w-4 mr-1" />
                      {savingPrices ? "Saving..." : "Save Prices"}
                    </Button>
                  )}
                </div>
                <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-3 text-sm">
                  <p className="font-semibold">USE Markup if you feel lazy and do not want to edit each GB price one by one <br />���������� Markup Explanation (Remember to click save after applying markup)</p>
                  <p className="text-xs text-muted-foreground mt-2">Markup changes all your selling price for the selected network based on the percentage you want all the prices to be increase by. Markup is applied to the <strong>Base Price</strong> (agent&apos;s base price). For example, if Base Price = GHC 4.10, +10% gives GHC 4.51. After applying, you must click <strong>"Save Prices"</strong> to keep the changes. The markup affects only the currently selected network (<strong>{networkFilter === "mtn" ? "MTN" : networkFilter === "mtn_express" ? "MTN Express" : networkFilter === "airteltigo" ? "AirtelTigo" : "Telecel"}</strong>).</p>
                </div>
                <p className="text-sm text-muted-foreground">Your profit = Your Selling Price - Cost from Agent. Use markup to increase all prices by a % (based on cost).</p>
                <Card className="border-border">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Size</TableHead>
                          <TableHead>Cost from Agent</TableHead>
  <TableHead>Your Selling Price</TableHead>
  <TableHead>Profit</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredPackages.length > 0 ? (
                          filteredPackages.map(pkg => {
                            const costFromAgent = basePrices[pkg.id] || pkg.price || 0;
                            const savedPrice = subagentPrices[pkg.id];
                            const cur = editedPrices[pkg.id] ?? savedPrice ?? costFromAgent;
                            const profit = cur - costFromAgent;
                            const isInvalid = editedPrices[pkg.id] !== undefined && editedPrices[pkg.id] < costFromAgent;
                            const hasSavedPrice = savedPrice !== undefined;
                            const isInactive = pkg.active === false;
                            return (
                              <TableRow key={pkg.id} className={isInactive ? "opacity-50" : ""}>
                                <TableCell className="font-display font-bold">{pkg.size_gb}GB{isInactive && <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Not available</span>}</TableCell>
                                <TableCell className="text-muted-foreground">
                                  GHC {Number(costFromAgent).toFixed(2)}
                                </TableCell>
                                <TableCell>
                                  <div className="space-y-1">
                                    <Input 
                                      type="number" 
                                      step="0.01" 
                                      min={costFromAgent}
                                      value={cur} 
                                      onChange={e => handlePriceChange(pkg.id, e.target.value)} 
                                      className={`w-24 h-8 ${isInvalid ? "border-red-500" : hasSavedPrice && !editedPrices[pkg.id] ? "border-green-500" : ""}`}
                                    />
                                    {isInvalid && (
                                      <p className="text-xs text-red-500">Min: GHC {costFromAgent.toFixed(2)}</p>
                                    )}
                                    {hasSavedPrice && !editedPrices[pkg.id] && (
                                      <p className="text-xs text-green-500">Saved</p>
                                    )}
                                  </div>
                                </TableCell>
  <TableCell className={`font-semibold ${profit >= 0 ? "text-green-400" : "text-destructive"}`}>
                                  GHC {profit.toFixed(2)}
                                </TableCell>
                              </TableRow>
                            );
                          })
                        ) : (
                          <TableRow>
                            <TableCell colSpan={4} className="text-center text-muted-foreground py-4">
                              No packages for {networkFilter === "mtn" ? "MTN" : networkFilter === "mtn_express" ? "MTN Express" : networkFilter === "airteltigo" ? "AirtelTigo" : "Telecel"}
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </Card>
              </>
            )}
          </TabsContent>

  {/* APPEARANCE */}
  <TabsContent value="appearance" className="mt-0">
  <Card className="border-border mb-6"><CardHeader><CardTitle className="font-display">Design your storefront</CardTitle><p className="text-sm text-muted-foreground">Arrange and resize the same storefront blocks your customers will see.</p></CardHeader><CardContent><div className="rounded-xl border-2 border-dashed border-primary/40 p-4" style={{ backgroundColor: themeColors.background }}><div className="space-y-3">{(themeColors.layout || DEFAULT_THEME.layout).map((blockId, index, blocks) => <div key={blockId} className="relative rounded-xl border-2 border-primary/50 p-4" style={{ backgroundColor: themeColors.card_background, width: `${(((themeColors.sectionWidths as any)?.[blockId] || 12) / 12) * 100}%` }}><div className="flex items-center justify-between"><span className="text-sm font-semibold">{{ header: "Store header + navigation", delivery: "Delivery progress", categories: "Category navigation", tracking: "Track order", products: "Product cards" }[blockId]}</span><span className="text-xs text-muted-foreground">{(themeColors.sectionWidths as any)?.[blockId] || 12}/12</span></div><div className="absolute right-2 top-2 flex gap-1"><Button size="sm" variant="outline" onClick={() => { if (index > 0) { const layout = [...(themeColors.layout || DEFAULT_THEME.layout)]; [layout[index - 1], layout[index]] = [layout[index], layout[index - 1]]; setThemeColors({ ...themeColors, layout }); } }}>↑</Button><Button size="sm" variant="outline" onClick={() => { if (index < blocks.length - 1) { const layout = [...(themeColors.layout || DEFAULT_THEME.layout)]; [layout[index], layout[index + 1]] = [layout[index + 1], layout[index]]; setThemeColors({ ...themeColors, layout }); } }}>↓</Button></div></div>)}</div></div><div className="mt-4 flex items-center gap-3"><Label>Resize blocks</Label><input type="range" min="4" max="12" value={((themeColors.sectionWidths as any)?.header || 12)} onChange={event => setThemeColors({ ...themeColors, sectionWidths: { ...themeColors.sectionWidths, header: Number(event.target.value) } })} /><Button variant="hero" onClick={saveThemeColors} disabled={savingTheme}>{savingTheme ? "Saving..." : "Save design"}</Button></div></CardContent></Card>
  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="border-border">
                <CardHeader>
                  <CardTitle className="font-display">Customise Your Storefront</CardTitle>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="space-y-2">
                    <Label>Store Headline</Label>
                    <textarea
                      className="w-full rounded-md border border-border bg-background p-3 text-sm min-h-[60px] resize-y focus:outline-none focus:ring-2 focus:ring-primary"
                      value={storeHeadline}
                      onChange={e => setStoreHeadline(e.target.value)}
                      placeholder="Get the best data deals from ..."
                    />
                    <Button variant="outline" size="sm" onClick={saveStoreHeadline} disabled={savingHeadline}>
                      {savingHeadline ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Save className="h-4 w-4 mr-1" />}
                      Save Headline
                    </Button>
                  </div>

                  <div className="border-t border-border pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {[
                      { label: "Primary Colour", key: "primary" },
                      { label: "Text on Primary", key: "primary_foreground" },
                      { label: "Page Background", key: "background" },
                      { label: "Card Background", key: "card_background" }
                    ].map(({ label, key }) => (
                      <div key={key} className="space-y-1">
                        <Label className="text-sm">{label}</Label>
                        <div className="flex gap-2 items-center">
                          <Input
                            type="color"
                            value={(themeColors as any)[key]}
                            onChange={e => setThemeColors({ ...themeColors, [key]: e.target.value })}
                            className="w-12 h-9 p-1 cursor-pointer"
                          />
                          <Input
                            type="text"
                            value={(themeColors as any)[key]}
                            onChange={e => setThemeColors({ ...themeColors, [key]: e.target.value })}
                            className="flex-1 font-mono text-sm"
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="border-t border-border pt-4">
                    <Label className="mb-2 block font-semibold flex items-center gap-2">
                      <LayoutGrid className="h-4 w-4 text-primary" /> Grid Layout
                    </Label>
                    <div className="flex items-center gap-2 max-w-xs">
                      <span className="text-sm font-semibold">1 column per row (Fixed)</span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">Display is locked to single column for optimal mobile experience.</p>
                  </div>

                  <div className="flex gap-3 pt-4 border-t border-border">
                    <Button variant="hero" onClick={saveThemeColors} disabled={savingTheme}>
                      {savingTheme ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Save className="h-4 w-4 mr-1" />}
                      Save Theme
                    </Button>
                    <Button variant="ghost" onClick={() => setThemeColors(DEFAULT_THEME)}>
                      <RotateCcw className="h-4 w-4 mr-1" /> Reset
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-border">
                <CardHeader>
                  <CardTitle className="font-display text-base">Live Preview</CardTitle>
                  <p className="text-xs text-muted-foreground">This is exactly how your public store will look.</p>
                </CardHeader>
                <CardContent>
                  <div
                    className="rounded-xl overflow-hidden border border-border"
                    style={{ backgroundColor: themeColors.background, minHeight: 320 }}
                  >
                    <div className="p-4" style={{ backgroundColor: themeColors.background }}>
                      <div className="text-center mb-3">
                        <p className="font-bold text-sm" style={{ color: themeColors.primary }}>
                          {subagentStore?.store_name || "Your Store Name"}
                        </p>
                        <p className="text-xs mt-1" style={{ color: `${themeColors.primary}99` }}>
                          {storeHeadline || "Your store headline"}
                        </p>
                      </div>
                      <div
                        className="grid gap-2 mt-3"
                        style={{ gridTemplateColumns: `repeat(1, minmax(0, 1fr))` }}
                      >
                        {Array.from({ length: 2 }).map((_, i) => (
                          <div
                            key={i}
                            className="rounded-lg p-2 text-center text-xs"
                            style={{ backgroundColor: themeColors.card_background, border: `1px solid ${themeColors.primary}30` }}
                          >
                            <div className="font-bold text-white text-sm">{[1, 2, 3, 4, 5, 6, 8, 10][i] || i + 1}GB</div>
                            <div className="text-xs mt-1" style={{ color: `${themeColors.primary}cc` }}>MTN</div>
                            <div className="text-xs" style={{ color: "#ccc" }}>GHC {(4 + i * 3).toFixed(2)}</div>
                            <div
                              className="mt-1 rounded text-xs py-0.5 font-bold"
                              style={{ backgroundColor: themeColors.primary, color: themeColors.primary_foreground }}
                            >
                              Buy
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2 text-center">
                    1 column per row - Changes apply live after saving
                  </p>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* NOTIFICATIONS */}
          <TabsContent value="notifications" className="mt-0 space-y-6">
            <Card className="border-border">
              <CardHeader>
                <CardTitle className="font-display text-lg">Send Notification</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  Send pop-up announcements that appear on your store page. Use this to announce promos, downtime, or new offers.
                </p>
                <div className="space-y-3">
                  <div className="space-y-1">
                    <Label>Message</Label>
                    <textarea
                      className="w-full rounded-md border border-border bg-background p-3 text-sm min-h-[100px] resize-y focus:outline-none focus:ring-2 focus:ring-primary"
                      placeholder="Enter your announcement message..."
                      value={newNotificationMsg}
                      onChange={(e) => setNewNotificationMsg(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Expiry Date (Optional)</Label>
                    <Input
                      type="datetime-local"
                      value={newNotificationExpiry}
                      onChange={(e) => setNewNotificationExpiry(e.target.value)}
                      className="bg-background border-border"
                    />
                    <p className="text-xs text-muted-foreground">Leave empty for no expiry</p>
                  </div>
                  <Button variant="hero" onClick={createNotification} disabled={sendingNotification || !newNotificationMsg.trim()}>
                    {sendingNotification ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Bell className="h-4 w-4 mr-2" />}
                    Send Notification
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card className="border-border">
              <CardHeader>
                <CardTitle className="font-display text-lg">Active Notifications</CardTitle>
              </CardHeader>
              <CardContent>
                {loadingNotifications ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                  </div>
                ) : notifications.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">No notifications yet</p>
                ) : (
                  <div className="space-y-3">
                    {notifications.map((n) => (
                      <div key={n.id} className="p-4 rounded-lg border border-border bg-secondary/30">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1">
                            <p className="text-sm whitespace-pre-wrap">{n.message}</p>
                            <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                              <span>{new Date(n.created_at).toLocaleDateString()}</span>
                              {n.expires_at && <span>Expires: {new Date(n.expires_at).toLocaleDateString()}</span>}
                              <Badge variant={n.is_active ? "default" : "secondary"}>
                                {n.is_active ? "Active" : "Inactive"}
                              </Badge>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => toggleNotificationActive(n.id, n.is_active)}
                            >
                              {n.is_active ? "Deactivate" : "Activate"}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-red-500 hover:text-red-400"
                              onClick={() => deleteNotification(n.id)}
                            >
                              Delete
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* FLYER GENERATOR */}
          <TabsContent value="flyer" className="mt-0 space-y-6">
            {subagentStore && (
<FlyerTabs storeName={subagentStore.store_name} storeUrl={storeUrl} supportNumber={subagentStore.support_number || subagentStore.phone_number || subagentStore.whatsapp_number || ""} storeId={subagentStore.id} accessCode={subagentStore.access_code || subagentStore.topup_reference || ""} afaPrice={(subagentStore as any).afa_bundle_price}><DynamicFlyer
  storeName={subagentStore.store_name}
  accessCode={subagentStore.access_code || subagentStore.topup_reference || ""}
  storeUrl={storeUrl}
  contactNumber={subagentStore.support_number || subagentStore.phone_number || subagentStore.whatsapp_number || ""}
  packages={{
    mtn: packages.filter((p: any) => p.network === "mtn" && p.active !== false).map((p: any) => ({ size_gb: Number(p.size_gb), price: Number(subagentPrices[p.id] ?? p.agent_price ?? p.price) })),
    telecel: packages.filter((p: any) => p.network === "telecel" && p.active !== false).map((p: any) => ({ size_gb: Number(p.size_gb), price: Number(subagentPrices[p.id] ?? p.agent_price ?? p.price) })),
    airteltigo: packages.filter((p: any) => ["airteltigo", "atbigtime", "atbigshare"].includes(p.network) && p.active !== false).map((p: any) => ({ size_gb: Number(p.size_gb), price: Number(subagentPrices[p.id] ?? p.agent_price ?? p.price) })),
  }}
  /></FlyerTabs>
            )}
          </TabsContent>
<TabsContent value="marketing" className="mt-0 space-y-6">
            {subagentStore && (
<MarketingHub storeName={subagentStore.store_name} storeUrl={storeUrl} supportNumber="" storeId={subagentStore.id}>
  <FlyerTabs storeName={subagentStore.store_name} storeUrl={storeUrl} supportNumber={subagentStore.support_number || subagentStore.phone_number || subagentStore.whatsapp_number || ""} storeId={subagentStore.id} accessCode={subagentStore.access_code || subagentStore.topup_reference || ""} afaPrice={(subagentStore as any).afa_bundle_price}><DynamicFlyer
    storeName={subagentStore.store_name}
    accessCode={subagentStore.access_code || subagentStore.topup_reference || ""}
    storeUrl={storeUrl}
    contactNumber={subagentStore.support_number || subagentStore.phone_number || subagentStore.whatsapp_number || ""}
    packages={{
      mtn: packages.filter((p: any) => p.network === "mtn" && p.active !== false).map((p: any) => ({ size_gb: Number(p.size_gb), price: Number(subagentPrices[p.id] ?? p.agent_price ?? p.price) })),
      telecel: packages.filter((p: any) => p.network === "telecel" && p.active !== false).map((p: any) => ({ size_gb: Number(p.size_gb), price: Number(subagentPrices[p.id] ?? p.agent_price ?? p.price) })),
      airteltigo: packages.filter((p: any) => ["airteltigo", "atbigtime", "atbigshare"].includes(p.network) && p.active !== false).map((p: any) => ({ size_gb: Number(p.size_gb), price: Number(subagentPrices[p.id] ?? p.agent_price ?? p.price) })),
    }}
  /></FlyerTabs>
</MarketingHub>
            )}
          </TabsContent>

          {/* COMMENTED OUT: mashup packages deactivated
          MTN MASHUP FLYER
          <TabsContent value="mashup-flyer" className="mt-0 space-y-6">
            {subagentStore && (
              <MashupFlyerGenerator
                storeName={subagentStore.store_name}
                storeUrl={storeUrl}
                whatsappNumber={subagentStore.whatsapp_number || ""}
                supportNumber={subagentStore.support_number || ""}
                packages={packages}
                agentPrices={subagentPrices}
                topupReference={subagentStore.topup_reference || ""}
                isSubagent={true}
              />
            )}
          </TabsContent>
          */}

          {/* SETTINGS */}
          <TabsContent value="reports" className="mt-0 space-y-6">
  <ReportCenter reporterRole="subsubagent" />
  </TabsContent>

  <TabsContent value="settings" className="mt-0 space-y-6">
  <CustomDomainPanel />
            <Card className="border-border">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Store Information</CardTitle>
                {!editingStore && (
                  <Button variant="outline" size="sm" onClick={() => { 
                    setStoreForm({ 
                      store_name: subagentStore.store_name,
                      whatsapp_number: subagentStore.whatsapp_number,
                      support_number: subagentStore.support_number,
                      whatsapp_group: subagentStore.whatsapp_group,
                      show_whatsapp_group_icon: subagentStore.show_whatsapp_group_icon,
                      show_ussd_on_storefront: subagentStore.show_ussd_on_storefront ?? true,
                      momo_name: subagentStore.momo_name,
                      momo_number: subagentStore.momo_number,
                      momo_network: subagentStore.momo_network,
                    });
                    setEditingStore(true); 
                  }}>
                    <Edit2 className="h-4 w-4 mr-1" /> Edit
                  </Button>
                )}
              </CardHeader>
              <CardContent className="space-y-4">
                {editingStore ? (
                  <>
                    <div className="space-y-2">
<Label>Store Name</Label>
  <p className="text-xs text-muted-foreground">{STORE_NAME_RULE}</p>
  <Input
  value={storeForm.store_name || ""}
  onChange={e => setStoreForm({ ...storeForm, store_name: sanitizeStoreName(e.target.value) })}
  pattern="[A-Za-z0-9 ]+"
  className="font-sans"
  title={STORE_NAME_RULE}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>WhatsApp Number</Label>
                      <Input
                        value={storeForm.whatsapp_number || ""}
                        onChange={e => setStoreForm({ ...storeForm, whatsapp_number: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Support Number</Label>
                      <Input
                        value={storeForm.support_number || ""}
                        onChange={e => setStoreForm({ ...storeForm, support_number: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-4 flex-wrap">
                        <Label>WhatsApp Group / Channel Link</Label>
                        <div className="flex items-center gap-2">
                          <Label htmlFor="show-group-icon" className="text-sm text-muted-foreground cursor-pointer">Show join icon on storefront</Label>
                          <Switch 
                            id="show-group-icon" 
                            checked={storeForm.show_whatsapp_group_icon ?? true} 
                            onCheckedChange={c => setStoreForm({ ...storeForm, show_whatsapp_group_icon: c })} 
                          />
                        </div>
                      </div>
                      <Input 
                        value={storeForm.whatsapp_group || ""} 
                        onChange={e => setStoreForm({ ...storeForm, whatsapp_group: e.target.value })} 
                        placeholder="Paste the WhatsApp link here" 
                      />
                      <p className="text-xs text-muted-foreground">
                        {storeForm.show_whatsapp_group_icon !== false ? "A WhatsApp join icon will appear on your storefront." : "The join icon will be hidden."}
                      </p>
                    </div>
                    <div className={SHOW_USSD ? "space-y-2" : "hidden"}>
                      <div className="flex items-center justify-between gap-4 flex-wrap">
                        <Label>USSD Access Code</Label>
                        <div className="flex items-center gap-2">
                          <Label htmlFor="show-ussd" className="text-sm text-muted-foreground cursor-pointer">Show USSD on storefront</Label>
                          <Switch 
                            id="show-ussd" 
                            checked={storeForm.show_ussd_on_storefront ?? true} 
                            onCheckedChange={c => setStoreForm({ ...storeForm, show_ussd_on_storefront: c })} 
                          />
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {storeForm.show_ussd_on_storefront !== false ? `The USSD codes (${USSD_CODES.secondary}) and your access code will be displayed on your storefront.` : "USSD information will be hidden from your storefront."}
                      </p>
                    </div>
                    <div className="border-t border-border pt-4 mt-4">
                      <p className="text-sm font-semibold mb-3">MoMo Payment Details</p>
                      <div className="grid gap-4 sm:grid-cols-3">
                        <div className="space-y-2">
                          <Label>MoMo Name</Label>
                          <Input
                            value={storeForm.momo_name || ""}
                            onChange={e => setStoreForm({ ...storeForm, momo_name: e.target.value })}
                            placeholder="Account holder name"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>MoMo Number</Label>
                          <Input
                            value={storeForm.momo_number || ""}
                            onChange={e => setStoreForm({ ...storeForm, momo_number: e.target.value })}
                            placeholder="e.g. 0551234567"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Network</Label>
                          <Select value={storeForm.momo_network || ""} onValueChange={v => setStoreForm({ ...storeForm, momo_network: v })}>
                            <SelectTrigger>
                              <SelectValue placeholder="Select network" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="mtn">MTN</SelectItem>
                              <SelectItem value="vodafone">Vodafone</SelectItem>
                              <SelectItem value="airteltigo">AirtelTigo</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" onClick={() => setEditingStore(false)}>Cancel</Button>
                      <Button variant="hero" onClick={handleSaveStore} disabled={saving || !isValidStoreName(storeForm.store_name || "")}>
                        {saving ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Save className="h-4 w-4 mr-1" />}
                        Save Changes
                      </Button>
                    </div>
                  </>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <p className="text-sm text-muted-foreground">Store Name</p>
                      <p className="font-medium">{subagentStore.store_name}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">WhatsApp Number</p>
                      <p className="font-medium flex items-center gap-2">{subagentStore.whatsapp_number} <Phone className="h-4 w-4" /></p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Support Number</p>
                      <p className="font-medium">{subagentStore.support_number}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">WhatsApp Group</p>
                      <p className="font-medium">{subagentStore.whatsapp_group || "Not set"}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Show Group Icon</p>
                      <p className="font-medium">{subagentStore.show_whatsapp_group_icon !== false ? "Yes" : "No"}</p>
                    </div>
                    <div className="border-t border-border pt-3 mt-3">
                      <p className="text-sm font-semibold mb-2">MoMo Payment Details</p>
                      <div className="grid gap-3 sm:grid-cols-3">
                        <div>
                          <p className="text-sm text-muted-foreground">MoMo Name</p>
                          <p className="font-medium">{subagentStore.momo_name || "Not set"}</p>
                        </div>
                        <div>
                          <p className="text-sm text-muted-foreground">MoMo Number</p>
                          <p className="font-medium">{subagentStore.momo_number || "Not set"}</p>
                        </div>
                        <div>
                          <p className="text-sm text-muted-foreground">Network</p>
                          <p className="font-medium">{subagentStore.momo_network?.toUpperCase() || "Not set"}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* =================== REFUNDS TAB =================== */}
          <TabsContent value="refunds" className="mt-0 space-y-6">
            <Card className="border-orange-500/30 bg-orange-500/5">
              <CardContent className="p-4">
                <p className="text-sm text-orange-400">
                  <strong>Refunds:</strong> These are your orders that have been marked as refunded by admin. Contact your subagent or admin if you need a refund credited back to your wallet.
                </p>
              </CardContent>
            </Card>

            {(() => {
              const isRefunded = (o: Order) =>
                o.fulfillment_status === "refunded" ||
                o.status === "refunded" ||
                (o.order_status || "").toLowerCase() === "refunded";

              const refundedOrders = allRefundedOrders;

              return (
                <>
                  <Card className="border-orange-500/30 bg-orange-500/5">
                    <CardContent className="p-6">
                      <div>
                        <p className="text-xs text-muted-foreground">Total Refunded Orders</p>
                        <p className="font-display text-3xl font-bold text-orange-400 mt-1">{refundedOrders.length}</p>
                        <p className="text-xs text-muted-foreground mt-1">GHC {refundedOrdersTotal.toFixed(2)}</p>
                      </div>
                    </CardContent>
                  </Card>

                  {refundedOrders.length === 0 ? (
                    <Card>
                      <CardContent className="p-12 text-center">
                        <RotateCcw className="h-10 w-10 mx-auto text-muted-foreground/30 mb-3" />
                        <p className="text-muted-foreground">No refunded orders yet</p>
                      </CardContent>
                    </Card>
                  ) : (
                    <Card>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Date</TableHead>
                            <TableHead>Phone</TableHead>
                            <TableHead>Network</TableHead>
                            <TableHead>Size</TableHead>
                            <TableHead>Amount</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Customer Refund</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {refundedOrders.map((order: any) => (
                            <TableRow key={order.id}>
                              <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                                {order.created_at ? new Date(order.created_at).toLocaleDateString() : "—"}
                              </TableCell>
                              <TableCell className="font-medium">{order.customer_number}</TableCell>
                              <TableCell className="uppercase text-sm">{order.network}</TableCell>
                              <TableCell>{order.size_gb}GB</TableCell>
                              <TableCell className="font-medium">GHS {Number(order.selling_price || order.amount || 0).toFixed(2)}</TableCell>
                              <TableCell>
                                <Badge className="text-xs bg-orange-500/20 text-orange-400 border border-orange-500/30">
                                  Refunded
                                </Badge>
                              </TableCell>
                              <TableCell>
                                {refundsByOrderId[order.id] ? (
                                  <RefundStatusCell refund={refundsByOrderId[order.id]} />
                                ) : ["waiting", "number verifying", "number_verifying"].includes(String(order.status ?? order.fulfillment_status ?? order.order_status ?? "").toLowerCase()) && !(order as any).paystack_refund_id && !(order as any).refund_id ? (
                                  <Button size="sm" variant="outline" disabled={refundingOwnOrderId === order.id || initiatedOwnRefundIds.has(order.id)} onClick={() => processOwnStorefrontRefund(order)}>
                                    {refundingOwnOrderId === order.id ? "Processing..." : initiatedOwnRefundIds.has(order.id) ? "Refund initiated" : "Cancel & refund"}
                                  </Button>
                                ) : <span className="text-xs text-green-400">Refund submitted</span>}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </Card>
                  )}
                </>
              );
            })()}
          </TabsContent>

          {/* ─────────── AFA REGISTRATION PRICING ─────────── */}
          <TabsContent value="afa-pricing" className="mt-0 space-y-6">
            <SubSubagentAFAPriceManager />
          </TabsContent>

          {/* ─���───────── AFA REGISTRATIONS (all via this sub-subagent) ─────────── */}
          <TabsContent value="afa-registrations" className="mt-0 space-y-6">
            <div>
              <h2 className="text-xl font-bold font-display flex items-center gap-2">
                <ClipboardList className="h-5 w-5 text-primary" />
                AFA Bundle Registrations
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                All AFA registrations made through your storefront.
              </p>
            </div>
            {subagentStore && (
              <WalletAFARegistration
                kind="subsubagent"
                storeId={subagentStore.id}
                walletBalance={Number(subagentStore.wallet_balance ?? 0)}
              />
            )}
            {subagentStore && (
              <SubSubagentAFABundleRegistrations
                subsubagentStoreId={subagentStore.id}
                primaryColor={themeColors?.primaryColor || "#000000"}
              />
            )}
          </TabsContent>

          {/* ─────────��─ AFA REGISTRATION STATUS ─────────── */}
          <TabsContent value="afa-reg-status" className="mt-0 space-y-6">
            <Card className="border-border">
              <CardHeader>
                <CardTitle className="font-display flex items-center gap-2">
                  <Search className="h-5 w-5 text-primary" />
                  Registration Status Tracker
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  Track the processing stage of any AFA bundle registration from your storefront.
                </p>
              </CardHeader>
              <CardContent>
                <AFARegistrationTracker storeLabel={subagentStore?.store_name} />
              </CardContent>
            </Card>
          </TabsContent>

        </Tabs>
      </div>
      <ChatBot page="subsubagent-dashboard" />

      {/* New MTN beneficiary number warning */}
      <Dialog open={showNewNumberWarning} onOpenChange={(v) => { if (!v) setShowNewNumberWarning(false); }}>
        <DialogContent className="sm:max-w-md border-border bg-card p-0 overflow-hidden max-h-[90vh] flex flex-col" style={{ zIndex: 100000 }}>
  <div className="min-h-0 overflow-y-auto">
          <div className="bg-amber-500/10 border-b border-amber-500/20 px-6 py-4 flex items-center gap-3">
            <div className="flex-shrink-0 rounded-full bg-amber-500/20 p-2"><AlertTriangle className="h-5 w-5 text-amber-500" /></div>
            <div>
              <DialogTitle className="text-base font-bold text-amber-700 dark:text-amber-400">New Number Detected</DialogTitle>
              <DialogDescription className="text-xs text-amber-600/80 dark:text-amber-500/80 mt-0.5">{buyCustomerNumber} is new to our beneficiary list</DialogDescription>
            </div>
          </div>
          <div className="px-6 py-5 space-y-4">
            <p className="text-sm text-foreground leading-relaxed">This number has not made a purchase on this site before. Because of this, your order may take <span className="font-semibold">longer than usual to be delivered</span>.</p>
            <div className="rounded-lg border border-border bg-secondary/40 divide-y divide-border">
              <div className="flex items-start gap-3 p-3"><div className="flex-shrink-0 mt-0.5 rounded-full bg-primary/10 p-1.5"><UserCheck className="h-4 w-4 text-primary" /></div><div><p className="text-xs font-semibold text-foreground">MTN Beneficiary Verification Required</p><p className="text-xs text-muted-foreground mt-0.5">MTN now requires that new numbers new to our portal must be verified by them first on each sender&apos;s portal before data can be delivered. These are MTN&apos;s new rules for every data site.</p></div></div>
              <div className="flex items-start gap-3 p-3"><div className="flex-shrink-0 mt-0.5 rounded-full bg-amber-500/10 p-1.5"><Clock className="h-4 w-4 text-amber-500" /></div><div><p className="text-xs font-semibold text-foreground">Order Stays Waiting/Number Verifying During Verification</p><p className="text-xs text-muted-foreground mt-0.5">Your order will remain in <span className="font-medium text-amber-600">Pending</span> status while MTN verifies the number and approves it on our portal. Once verified, data is delivered automatically.</p></div></div>
              <div className="flex items-start gap-3 p-3"><div className="flex-shrink-0 mt-0.5 rounded-full bg-green-500/10 p-1.5"><RefreshCw className="h-4 w-4 text-green-500" /></div><div><p className="text-xs font-semibold text-foreground">Future Orders Will Be Instant</p><p className="text-xs text-muted-foreground mt-0.5">Once verified, all future purchases to this number will be delivered immediately.</p></div></div>
            </div>
            <div className="rounded-lg bg-primary/5 border border-primary/20 px-4 py-3"><p className="text-xs font-semibold text-primary mb-1">Recommended for new numbers</p><p className="text-xs text-muted-foreground leading-relaxed">Because this is a new number, it is best to start with a 1GB purchase while MTN approves the number on our beneficiary list.</p></div>
            <div className="rounded-lg bg-red-500/5 border border-red-500/20 px-4 py-3"><p className="text-xs font-semibold text-red-600 dark:text-red-400 mb-1">If the order fails</p><p className="text-xs text-muted-foreground leading-relaxed">Your payment will be <span className="font-medium text-foreground">fully refunded</span>. Because this is your first order, it is best to start with a <span className="font-semibold text-foreground">1GB purchase</span>. Once your number has been verified and approved, you can make a purchase of any amount you want.</p></div>
<div className="flex gap-3 pt-1">
  <Button variant="outline" className="flex-1" onClick={() => setShowNewNumberWarning(false)}>Cancel</Button>
  <Button variant="hero" className="flex-1" onClick={() => { acknowledgedNewNumber.current = true; setShowNewNumberWarning(false); setBuyStep("confirm"); }}>I Understand, Continue</Button>
  </div>
  </div>
  </div>
  </DialogContent>
      </Dialog>
    </div>
  );
};

export default SubSubagentDashboard;
