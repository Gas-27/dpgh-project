import DashboardTutorial, { SUBAGENT_TUTORIAL } from "@/components/DashboardTutorial";
import FlyerTabs from "@/components/FlyerExtras";
import MarketingHub from "@/components/MarketingHub";
import OverviewPill from "@/components/OverviewPill";
import TabIntroDialog from "@/components/TabIntroDialog";
import { useState, useEffect, useRef } from "react";
  import { supabase } from "@/integrations/supabase/client";
import { useWalletSync } from "@/hooks/useWalletSync";
import { assertNumbersNotBlocked } from "@/lib/assertNumbersNotBlocked";
  import { getWithdrawalPauseMessage } from "@/lib/withdrawalControls";
 import { debitOwnWallet, refundFailedOrder, transferToChild, creditUpline, newOrderId } from "@/lib/wallet";
  import PromoCodesPanel from "@/components/PromoCodesPanel";
import { cachedQuery } from "@/lib/cachedQuery";
import { startVisiblePolling } from "@/lib/visiblePolling";
import { refundStorefrontOrder } from "@/services/paystackRefund";
import { verifyHubtelMsisdn } from "@/services/hubtelService";
import { useAuth } from "@/hooks/useAuth";
import { OrderStatusBadge } from "@/components/OrderStatusBadge";
import { SourceInfoDialog, type SourceInfo } from "@/components/SourceInfoDialog";
import PackageStatusIndicator from "@/components/PackageStatusIndicator";
import { RefundStatusCell } from "@/components/RefundStatusCell";
import { StoreRefundInfoBox } from "@/components/StoreRefundInfoBox";
import { StoreRefundOrderDetails } from "@/components/StoreRefundOrderDetails";
import { StoreSocialBoostRefunds } from "@/components/StoreSocialBoostRefunds";
import { useStorefrontRefunds } from "@/hooks/useStorefrontRefunds";
import { Navigate, Link } from "react-router-dom";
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
  ChevronUp, ChevronDown, BookOpen, Search, TrendingUp, Plus, Minus, LayoutGrid, RotateCcw, Layers, FileSpreadsheet, Upload, Zap,
  Users, DollarSign, Send, Trash2, Clock, UserCheck, RefreshCw, ClipboardList, Package, Globe2, CreditCard, Gift, Share2
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import RoleServicesPanel from "@/components/RoleServicesPanel";
import DashboardPurchaseTabs from "@/components/DashboardPurchaseTabs";
import AgentProductStorePanel from "@/components/AgentProductStorePanel";
import MarketplaceBanner from "@/components/MarketplaceBanner";
import PublicProductsSection from "@/components/PublicProductsSection";
import OrderNumberApprovalForm from "@/components/OrderNumberApprovalForm";
import CustomDomainPanel from "@/components/CustomDomainPanel";
import DomainDashboardPanel from "@/components/DomainDashboardPanel";
import { isValidStoreName, sanitizeStoreName, STORE_NAME_RULE } from "@/utils/storeUtils";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger, SheetClose } from "@/components/ui/sheet";
import NetworkIndicator from "@/components/NetworkIndicator";
import { detectNetwork, phoneMatchesNetwork, isValidPhoneLength, isMtnNumber } from "@/lib/phoneUtils";
import { isNumberSubmittedForApproval } from "@/lib/numberApprovalCheck";
import { Switch } from "@/components/ui/switch";
import FlyerGenerator from "@/components/FlyerGenerator";
import DynamicFlyer from "@/components/DynamicFlyer";
// COMMENTED OUT: mashup packages deactivated
// import MashupFlyerGenerator from "@/components/MashupFlyerGenerator";
import SubagentYouTubeSection from "@/components/SubagentYouTubeSection";
import SubSubagentPricesManager from "@/components/SubSubagentPricesManager";
import SubSubagentsList from "@/components/SubSubagentsList";
import SubagentAFAPriceManager from "@/components/SubagentAFAPriceManager";
import AFARegistrationTracker from "@/components/AFARegistrationTracker";
import SubagentAFABundleRegistrations from "@/components/SubagentAFABundleRegistrations";
import WalletAFARegistration from "@/components/WalletAFARegistration";
import { DOMAINS } from "@/config/domains";
import { openGameHubIfAvailable } from "@/lib/tabControls";
import ChatBot from "@/components/ChatBot";
import SenderIdApprovedPopup from "@/components/SenderIdApprovedPopup";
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
import { getNetworkLabel, getPackageDisplayName, isSpecialNetwork, isMashupNetwork, filterVisiblePackages, MASHUP_MTN_ONLY_MESSAGE, getLockedDownstreamMarkups, getMashupDefaultStorePrice, getMashupMaxStorePrice, roundMoney, getLockedPriceMessage, getLockedProfitDescription, isLockedPricingNetwork, getLockedMaxProfit } from "@/lib/networkConfig";
import ScheduleDataPurchase from "@/components/ScheduleDataPurchase";
import NotificationPopup from "@/components/NotificationPopup";
import { normalizeOrderStatus, orderStatusLabel } from "@/utils/orderStatus";
import { SHOW_USSD } from "@/lib/ussdVisibility";
import { withStorePrivateDetail, withStorePrivateDetails, fetchWalletBalance, SUB_SUBAGENT_PUBLIC_COLUMNS } from "@/lib/storePrivateDetails";

// Helper function to get current order stage
function getOrderStatusLabel(status: string): string {
  switch ((status || "").toLowerCase().trim()) {
    case "pending":    return "Waiting for Portal";
    case "processing": return "Processing";
    case "waiting":    return "Waiting";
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
  { icon: "\u{1F4CA}", title: "Overview", content: `Your dashboard home. See wallet balance, total revenue, pending orders, and store status at a glance.\n\n\u2022 Wallet Balance \u2013 funds available to withdraw\n\u2022 Total Revenue \u2013 sum of all completed orders\n\u2022 Pending Orders \u2013 orders awaiting fulfillment` },
  { icon: "\u{1F6D2}", title: "Buy Data", content: `Purchase data bundles at your agent's base price to resell in your store.\n\n\u2022 Select network (MTN, AirtelTigo, Telecel)\n\u2022 Choose package size\n\u2022 Enter customer number\n\u2022 Confirm purchase` },
  { icon: "\u{1F4E6}", title: "Bulk Orders", content: `Send data to multiple recipients at once using your wallet.\n\nHow to use:\n1. SELECT NETWORK \u2013 Choose MTN, Telecel, or AirtelTigo.\n2. RECIPIENTS \u2013 Upload a CSV/Excel file OR type manually.\n   Format: phone number followed by GB size, one per line\n   Example: 0241234567 2 (sends 2GB to that number)\n3. GLOBAL PACKAGE (Optional) \u2013 Set a default GB size for all recipients.\n4. Review the summary showing total recipients, total GB, and total cost.\n5. Click "Pay with Wallet" to process all orders at once.\n\nTips:\n\u2022 CSV/Excel files should have phone in Column A, GB sizes in Column B.\n\u2022 Results table shows success/failure for each recipient.` },
  { icon: "\u{1F4B0}", title: "Store Prices", content: `Set your selling prices for each data package.\n\n\u2022 Cost from Agent = what your agent charges you\n\u2022 Your Selling Price = what customers pay you\n\u2022 Profit = Your Selling Price - Cost from Agent\n\nUse markup to increase all prices by a percentage.` },
  { icon: "\u{1F4E6}", title: "Orders", content: `View all customer orders.\n\n\u2022 Track order status (pending, completed, failed)\n\u2022 See customer details and amounts\n\u2022 Monitor your sales history` },
  { icon: "\u{1F4B8}", title: "Withdraw", content: `Cash out your wallet balance to your MoMo account.\n\n\u2022 Minimum withdrawal: GHC 20.00\n\u2022 Only one pending withdrawal at a time\n\u2022 Processed within 24 hours` },
  { icon: "\u{1F3A8}", title: "Flyer Generator", content: `Create promotional flyers for your store.\n\n\u2022 Customize colors and design\n\u2022 Add your store name and contact\n\u2022 Download or share to WhatsApp` },
  { icon: "\u{1F3A8}", title: "Appearance", content: `Customize your store appearance.\n\n\u2022 Change primary color\n\u2022 Update store banner\n\u2022 Modify theme settings` },
  { icon: "\u2699\uFE0F", title: "Settings", content: `Manage your store information.\n\n\u2022 Store Name\n\u2022 WhatsApp Number\n\u2022 Support Number` },
];

const SubagentDashboard = () => {
  const { signOut, user, isSubagent, isSubSubagent, isAdmin, loading: authLoading } = useAuth();
  const { toast } = useToast();

  const getImpersonationData = () => {
    if (typeof window === 'undefined') return { userId: null, storeId: null, storeName: null };
    
    // Check URL params first (for cross-domain admin impersonation)
    const urlParams = new URLSearchParams(window.location.search);
    const adminToken = urlParams.get("admin_token");
    if (adminToken) {
      try {
        // Decode URI component first, then parse JSON (to handle non-Latin1 characters)
        const decoded = JSON.parse(decodeURIComponent(atob(adminToken)));
        // Token is va base id for 1 hour
        if (decoded.timestamp && Date.now() - decoded.timestamp < 3600000) {
          // Store in localStorage for subsequent navigations and remove from URL
          localStorage.setItem("admin_impersonate_subagent", decoded.userId || "");
          localStorage.setItem("admin_impersonate_store_id", decoded.storeId || "");
          localStorage.setItem("admin_impersonate_store", decoded.storeName || "");
          // Clean URL
          window.history.replaceState({}, document.title, window.location.pathname);
          return { userId: decoded.userId, storeId: decoded.storeId, storeName: decoded.storeName };
        }
      } catch (e) {
        console.error("Invalid admin token");
      }
    }
    
    // Fall back to localStorage
    const userId = localStorage.getItem("admin_impersonate_subagent");
    const storeId = localStorage.getItem("admin_impersonate_store_id");
    const storeName = localStorage.getItem("admin_impersonate_store");
    return { userId, storeId, storeName };
  };
  
  const [impersonationData] = useState(getImpersonationData);
  const impersonatedUserId = impersonationData.userId;
  const impersonatedStoreId = impersonationData.storeId;
  const isImpersonating = !!impersonatedUserId || !!impersonatedStoreId;

  const [subagentStore, setSubagentStore] = useState<SubagentStore | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const { isReported } = useReportedOrders(orders);
  const [reportOrder, setReportOrder] = useState<any | null>(null);
  const [allRefundedOrders, setAllRefundedOrders] = useState<Order[]>([]);
  const [refundedOrdersTotal, setRefundedOrdersTotal] = useState(0);
  const [sourceDialogOpen, setSourceDialogOpen] = useState(false);
  const [sourceDialogInfo, setSourceDialogInfo] = useState<SourceInfo | null>(null);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [editingStore, setEditingStore] = useState(false);
  const [storeForm, setStoreForm] = useState<Partial<SubagentStore>>({});
  const [saving, setSaving] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [selectedRecipient, setSelectedRecipient] = useState<string>("");
  const [transferRecipients, setTransferRecipients] = useState<any[]>([]);
  const [withdrawLoading, setWithdrawLoading] = useState(false);
  const [createNewRecipient, setCreateNewRecipient] = useState(false);
  const [editingRecipient, setEditingRecipient] = useState<any>(null);
  const [recipientType, setRecipientType] = useState<"bank" | "mobile_money">("bank");
  const [recipientName, setRecipientName] = useState("");
  const [bankName, setBankName] = useState("");
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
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
  const [packages, setPackages] = useState<any[]>([]);
  const [basePrices, setBasePrices] = useState<Record<string, number>>({});
  const [subagentPrices, setSubagentPrices] = useState<Record<string, number>>({});
  const [editedPrices, setEditedPrices] = useState<Record<string, number | string>>({});
  const [markupPercent, setMarkupPercent] = useState("");
  const [networkFilter, setNetworkFilter] = useState("mtn");

  const [savingPrices, setSavingPrices] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [openManualSection, setOpenManualSection] = useState<number | null>(null);
  const [withdrawalCooldownEndTime, setWithdrawalCooldownEndTime] = useState<number | null>(null);
  const [cooldownTimeRemaining, setCooldownTimeRemaining] = useState<string | null>(null);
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
  const [subSubagentEditedPrices, setSubSubagentEditedPrices] = useState<Record<string, number | string>>({});
  const [subSubagentMarkupPercent, setSubSubagentMarkupPercent] = useState("");
  const [subSubagentNetworkFilter, setSubSubagentNetworkFilter] = useState("mtn");
  const [savingSubSubagentPrices, setSavingSubSubagentPrices] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [newNotificationMsg, setNewNotificationMsg] = useState("");
  const [newNotificationExpiry, setNewNotificationExpiry] = useState("");
  const [sendingNotification, setSendingNotification] = useState(false);
  const [loadingNotifications, setLoadingNotifications] = useState(false);
  const [themeColors, setThemeColors] = useState(DEFAULT_THEME);
  const [savingTheme, setSavingTheme] = useState(false);
  const [showAgentPrice, setShowAgentPrice] = useState(false);
  const [showSubSubagentPrice, setShowSubSubagentPrice] = useState(false);
  const [storeHeadline, setStoreHeadline] = useState("");
  const [savingHeadline, setSavingHeadline] = useState(false);
  const [paystackTopupAmount, setPaystackTopupAmount] = useState("");
  const [topupLoading, setTopupLoading] = useState(false);
  const [topupHistory, setTopupHistory] = useState<{ id: string; amount: number; paystack_reference: string | null; created_at: string }[]>([]);
  const [agentInfo, setAgentInfo] = useState<{ whatsapp_number?: string; support_number?: string; store_name?: string } | null>(null);
  
  // Refunds
  const [selectedSubSubagentRefundIds, setSelectedSubSubagentRefundIds] = useState<Set<string>>(new Set());
  const [refundingSubSubagentOrders, setRefundingSubSubagentOrders] = useState<Set<string>>(new Set());
  const [refundingOwnOrderId, setRefundingOwnOrderId] = useState<string | null>(null);
  const [initiatedOwnRefundIds, setInitiatedOwnRefundIds] = useState<Set<string>>(new Set());
  const { refundsByOrderId, setOptimisticRefund, clearRefund } = useStorefrontRefunds(subagentStore?.id);

  // Sub-Subagents
  const [subSubagents, setSubSubagents] = useState<any[]>([]);
  const [subSubagentFormOpen, setSubSubagentFormOpen] = useState(false);
  const [loadingSubSubagents, setLoadingSubSubagents] = useState(false);
  const [subSubagentPrices, setSubSubagentPrices] = useState<Record<string, number>>({});
  const [subSubagentEditedSubSubPrices, setSubSubagentEditedSubSubPrices] = useState<Record<string, number | string>>({});
  const [subSubagentMarkupPercentForSubsub, setSubSubagentMarkupPercentForSubsub] = useState("");
  const [subSubagentNetworkFilterForSubsub, setSubSubagentNetworkFilterForSubsub] = useState("mtn");
  const [savingSubSubSubagentPrices, setSavingSubSubSubagentPrices] = useState(false);
  const [totalOrderCount, setTotalOrderCount] = useState(0);

  // Load the GLOBAL template prices this subagent has set for their sub-subagents
  // (stored in sub_subagent_package_prices with sub_subagent_store_id = NULL).
  // This mirrors how the Agent loads the base prices it set for subagents.
  useEffect(() => {
    const loadSubSubagentTemplate = async () => {
      if (!subagentStore?.id) return;
      const { data, error } = await supabase
        .from("sub_subagent_package_prices")
        .select("package_id, base_price")
        .eq("subagent_store_id", subagentStore.id)
        .is("sub_subagent_store_id", null);
      if (!error && data) {
        const map: Record<string, number> = {};
        data.forEach((p: any) => {
          if (p.base_price !== null && p.base_price !== undefined) {
            map[p.package_id] = Number(p.base_price);
          }
        });
        setSubSubagentPrices(map);
      }
    };
    loadSubSubagentTemplate();
  }, [subagentStore?.id]);

  const [subSubagentProfitForSubagent, setSubSubagentProfitForSubagent] = useState<number>(0);
  const [subSubagentOrdersCount, setSubSubagentOrdersCount] = useState<number>(0);
  const [subSubagentNotifications, setSubSubagentNotifications] = useState<any[]>([]);
  const [subSubagentNotificationMsg, setSubSubagentNotificationMsg] = useState("");
  const [sendingSubSubagentNotification, setSendingSubSubagentNotification] = useState(false);
  
  // Bulk Orders
  // COMMENTED OUT: mashup packages deactivated
  const [bulkNetwork, setBulkNetwork] = useState<"mtn" | "mtn_express" | "telecel" | "airteltigo">("mtn");
  const [bulkRecipients, setBulkRecipients] = useState("");
  const [bulkGlobalSize, setBulkGlobalSize] = useState<number | null>(null);
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [bulkResults, setBulkResults] = useState<{ phone: string; size: number; status: string; error?: string }[]>([]);
  const bulkFileInputRef = useRef<HTMLInputElement>(null);

  // Handle bulk payment callback - show success message after returning from Paystack
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("bulk_payment") === "true" && urlParams.get("reference")) {
      toast({
        title: "Bulk Order Placed Successfully!",
        description: "Your orders have been placed. Check the Orders tab to track them.",
        duration: 8000,
      });
      // Clear URL params without reload
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [toast]);
  
  // Pagination for orders
  const [currentPage, setCurrentPage] = useState(1);
  const ordersPerPage = 50; // Changed from 100 to 50 for "Load More" functionality
  
  // Date filtering for orders/revenue/profit
  const [dateFilter, setDateFilter] = useState<"all" | "today" | "yesterday" | "week" | "month" | "custom">("all");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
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
    supabase.rpc("get_store_financial_totals", { p_store_id: subagentStore.id, p_store_level: "subagent", p_start: start, p_end: end })
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled || error) return;
        setDatabaseFinancialTotals({ totalOrders: Number(data?.total_orders ?? 0), totalRevenue: Number(data?.total_revenue ?? 0), totalProfit: Number(data?.total_profit ?? 0) });
      });
    return () => { cancelled = true; };
  }, [subagentStore?.id, dateFilter, customStartDate, customEndDate]);
  
  // Agent notification popup state
  const [showAgentNotificationPopup, setShowAgentNotificationPopup] = useState(true);

  // Helper function to get available wallet balance
  // Uses the actual wallet_balance from database, minus any in-flight withdrawals
  const getAvailableBalance = () => {
    const dbBalance = subagentStore?.wallet_balance || 0;
    // Deduct both pending AND processing withdrawals — the edge function deducts
    // on create (sets status "processing"), so DB balance already reflects this,
    // but we guard against double-counting by using the DB value directly.
    return dbBalance;
  };

  // Function to exit impersonation
  const exitImpersonation = () => {
    localStorage.removeItem("admin_impersonate_subagent");
    localStorage.removeItem("admin_impersonate_store_id");
    localStorage.removeItem("admin_impersonate_store");
    localStorage.removeItem("admin_impersonate_return");
    // Redirect back to admin dashboard on main domain
    window.location.href = "https://datastores.shop/admin";
  };

  useEffect(() => {
    // Use impersonated user ID/store ID if available, otherwise use logged in user
    const effectiveUserId = impersonatedUserId || user?.id;
    if (!effectiveUserId && !impersonatedStoreId) {
      return;
    }
    // Load data for any logged-in user, impersonated user, or impersonated store
    if (impersonatedStoreId) {
      fetchData(undefined, impersonatedStoreId);
    } else {
      fetchData(effectiveUserId);
    }
  }, [user?.id, isImpersonating, impersonatedUserId, impersonatedStoreId]);

  useWalletSync(async () => {
    if (!subagentStore?.id) return;
    const fetchedBalance = await fetchWalletBalance("subagent", subagentStore.id);
    const balance = Number(fetchedBalance);
    if (fetchedBalance !== null && Number.isFinite(balance)) {
      setSubagentStore((prev) => (prev && Number(prev.wallet_balance) !== balance ? { ...prev, wallet_balance: balance } : prev));
    }
  }, !!subagentStore?.id);

  // Real-time sync: subagent_stores row (wallet_balance, last_withdrawal_at, approved, etc.)
  // The DB is the single source of truth. The frontend NEVER writes wallet_balance —
  // only the edge functions (create-payout-request, order processing) do.
  useEffect(() => {
    if (!subagentStore?.id) return;

    // Mirror every UPDATE on this store row directly into local state
    const storeChannel = supabase
      .channel(`subagent-store-row-${subagentStore.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "subagent_stores",
          filter: `id=eq.${subagentStore.id}`,
        },
        (payload: any) => {
          if (payload.new) {
            setSubagentStore((prev) => prev ? { ...prev, ...payload.new } : prev);
          }
        }
      )
      .subscribe();

    // New orders or order status changes → re-fetch for accurate stats & wallet
    const ordersChannel = supabase
      .channel(`subagent-orders-${subagentStore.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "orders",
          filter: `subagent_store_id=eq.${subagentStore.id}`,
        },
        () => { fetchData(); }
      )
      .subscribe();

    // payout_requests changes (withdrawal created, status updated) → re-fetch
    const payoutsChannel = supabase
      .channel(`subagent-payouts-${subagentStore.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "payout_requests",
          filter: `requester_id=eq.${subagentStore.id}`,
        },
        () => { fetchData(); }
      )
      .subscribe();

    // New sub-subagent registrations → re-fetch to show in list
    const subSubagentChannel = supabase
      .channel(`subagent-sub-subagents-${subagentStore.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "sub_subagent_stores",
          filter: `subagent_store_id=eq.${subagentStore.id}`,
        },
        () => { fetchData(); }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(storeChannel);
      supabase.removeChannel(ordersChannel);
      supabase.removeChannel(payoutsChannel);
      supabase.removeChannel(subSubagentChannel);
    };
  }, [subagentStore?.id]);

  // Poll data_packages every 5 minutes instead of subscribing to the entire table.
  // An unfiltered subscription on data_packages broadcasts every admin price change
  // to every subagent dashboard simultaneously — this was a large source of message volume.
  useEffect(() => {
    const pollPackages = async () => {
      const { data } = await cachedQuery("data_packages:subagent_dashboard", () => supabase
        .from("data_packages")
        .select("*")
        .order("size_gb", { ascending: true }));
      if (data) setPackages(filterVisiblePackages(data));
    };
    return startVisiblePolling(pollPackages, 5 * 60 * 1000);
  }, []);

  // subagent_package_prices changes (agent updates prices for this subagent) → re-fetch prices
  useEffect(() => {
    if (!subagentStore?.agent_store_id) return;

    const pricesChannel = supabase
      .channel(`subagent-prices-${subagentStore.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "subagent_package_prices",
          filter: `agent_store_id=eq.${subagentStore.agent_store_id}`,
        },
        () => { fetchData(); }
      )
      .subscribe();

    return () => { supabase.removeChannel(pricesChannel); };
  }, [subagentStore?.agent_store_id]);

  // Withdrawal cooldown: drive from the most recent completed payout_request
  // instead of last_withdrawal_at (column does not exist in subagent_stores).
  useEffect(() => {
    const lastCompleted = withdrawals
      .filter(w => w.status === "success" || w.status === "completed")
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];

    if (!lastCompleted) {
      setWithdrawalCooldownEndTime(null);
      setCooldownTimeRemaining(null);
      return;
    }

    const lastWithdrawalTime = new Date(lastCompleted.created_at).getTime();
    const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;
    const cooldownEndTime = lastWithdrawalTime + TWENTY_FOUR_HOURS;

    if (Date.now() >= cooldownEndTime) {
      setWithdrawalCooldownEndTime(null);
      setCooldownTimeRemaining(null);
      return;
    }

    setWithdrawalCooldownEndTime(cooldownEndTime);

    const interval = setInterval(() => {
      const remaining = cooldownEndTime - Date.now();
      if (remaining <= 0) {
        setCooldownTimeRemaining(null);
        setWithdrawalCooldownEndTime(null);
        clearInterval(interval);
      } else {
        const hours = Math.floor(remaining / (60 * 60 * 1000));
        const minutes = Math.floor((remaining % (60 * 60 * 1000)) / (60 * 1000));
        const seconds = Math.floor((remaining % (60 * 1000)) / 1000);
        setCooldownTimeRemaining(`${hours}h ${minutes}m ${seconds}s`);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [withdrawals]);

  // Auto-refresh DISABLED - Users can manually refresh with browser refresh button
  // Previously this would auto-refresh wallet balance and orders every 1 second
  // This was disabled because it was causing unnecessary page updates and was annoying when users were editing data
  // Users can still manually refresh the page with Cmd+R / Ctrl+R or use the browser's refresh button
  useEffect(() => {
    // Placeholder - auto-refresh disabled
  }, [subagentStore?.id]);

  const fetchData = async (userId?: string, storeId?: string) => {
    try {
      setLoading(true);
      setLoadError(null);
      
      // If admin is impersonating and passed storeId, use that directly
      if (storeId) {
        console.log("[v0] SubagentDashboard - Admin impersonation with storeId:", storeId);
        const { data: storeData, error: storeErr } = await supabase
          .from("subagent_stores")
  .select("id, user_id, store_name, whatsapp_number, support_number, approved, agent_store_id, created_at, theme_config, store_headline, whatsapp_group, topup_reference, allow_sub_subagent_registration, custom_domain, custom_domain_status")
  .eq("id", storeId)
          .single();

        if (storeErr || !storeData) {
          console.error("[v0] Error fetching subagent store by ID:", storeErr);
          setLoadError("Failed to load your store. Please refresh the page or try again.");
          setLoading(false);
          return;
        }

        const store: any = await withStorePrivateDetail("subagent", storeData as any);
        console.log("[v0] Loaded store:", store.store_name, "with id:", store.id);
        // Always use the database value for allow_sub_subagent_registration
  setSubagentStore({
  ...store,
  allow_sub_subagent_registration: store.allow_sub_subagent_registration || false
  });
  setShowAgentPrice(Boolean(store.theme_config?.show_agent_price));
  setShowSubSubagentPrice(Boolean(store.theme_config?.show_subsubagent_price));
  setStoreForm(store);
        setLoadError(null);
        
        // Set theme colors and headline from store (with null checks)
        if (store?.theme_config && typeof store.theme_config === 'object') {
          setThemeColors({ ...DEFAULT_THEME, ...store.theme_config });
        }
        if (store?.store_headline) {
          setStoreHeadline(store.store_headline);
        }

        // Run all other queries in parallel for faster loading
        const [
          ordersResult,
          payoutReqResult,
          packagesResult,
          agentSubagentPricesResult,
          adminCustomPricesResult,
          subagentPricesResult,
          topupsResult,
          agentInfoResult,
          subSubagentsResult,
          recipientsResult
        ] = await Promise.all([
          supabase.from("orders").select("*", { count: "exact" }).eq("subagent_store_id", store.id).order("created_at", { ascending: false }).range(0, 999),
          supabase.from("payout_requests").select("*, transfer_recipients(account_holder_name, mobile_money_network, mobile_money_number, account_number, bank_name, provider_type)").eq("requester_id", store.id).eq("requester_type", "subagent").order("created_at", { ascending: false }),
          supabase.from("data_packages").select("*, view_count").order("size_gb"),
          supabase.from("subagent_package_prices").select("package_id, base_price").eq("agent_store_id", store.agent_store_id).is("subagent_store_id", null).order("created_at", { ascending: false }),
          supabase.from("agent_custom_base_prices").select("package_id, custom_base_price").eq("agent_store_id", store.agent_store_id),
          supabase.from("subagent_package_prices").select("package_id, sell_price").eq("subagent_store_id", store.id).order("created_at", { ascending: false }),
          supabase.from("subagent_wallet_topups").select("id, amount, paystack_reference, created_at").eq("subagent_store_id", store.id).order("created_at", { ascending: false }).limit(50),
          supabase.from("agent_stores").select("whatsapp_number, support_number, store_name").eq("id", store.agent_store_id).single(),
          supabase.from("sub_subagent_stores").select(SUB_SUBAGENT_PUBLIC_COLUMNS).eq("subagent_store_id", store.id).order("created_at", { ascending: false }),
  store.user_id
    ? supabase.from("transfer_recipients").select("*").eq("user_id", store.user_id).eq("status", "active").order("created_at", { ascending: false })
    : Promise.resolve({ data: [] as any[], error: null }),
  ]);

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
        const payoutData = (payoutReqResult?.data ?? []).map((p: any) => {
          const recipientDetails = p.transfer_recipients || {};
          return {
            ...p,
            account_holder_name: recipientDetails.account_holder_name || "Unknown",
            provider_type: recipientDetails.provider_type,
            mobile_money_network: recipientDetails.mobile_money_network,
            mobile_money_number: recipientDetails.mobile_money_number,
            account_number: recipientDetails.account_number,
            bank_name: recipientDetails.bank_name,
          };
        });
        setWithdrawals(payoutData);
        setTransferRecipients(recipientsResult.data || []);
        setPackages(filterVisiblePackages(packagesResult.data || []));
        setTopupHistory(topupsResult.data || []);
        if (agentInfoResult.data) setAgentInfo(agentInfoResult.data);
        
        // Fetch sub-subagent orders and calculate profits
        const subSubagentsData: any[] = await withStorePrivateDetails("sub_subagent", (subSubagentsResult.data || []) as any[]);
        setSubSubagents(subSubagentsData);
        
        if (subSubagentsData.length > 0) {
          const subSubagentIds = subSubagentsData.map(s => s.id);
          const { data: subSubagentOrders } = await supabase
            .from("orders")
            .select("*")
.in("sub_subagent_store_id", subSubagentIds)
    .neq("source", "api")
    .range(0, 999);
          
          const subSubagentOrdersList = subSubagentOrders || [];
          setSubSubagentOrdersCount(subSubagentOrdersList.length);
          
          // Merge sub-subagent orders into the main list
          if (subSubagentOrdersList.length > 0) {
            const ownOrders = ordersResult.data || [];
            const merged = [...ownOrders, ...subSubagentOrdersList]
              .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
            setOrders(merged);
            setTotalOrderCount(merged.length);
          }

          // Calculate profit: what subagent earns from sub-subagent orders
          let totalProfit = 0;
          subSubagentOrdersList.forEach(order => {
            const profit = (Number(order.profit) || 0);
            if (profit > 0) totalProfit += profit;
          });
          
          setSubSubagentProfitForSubagent(totalProfit);
        }
        
        // Build admin custom price map (admin's price to agents - NOT for subagents)
        const adminPriceMap: Record<string, number> = {};
        (adminCustomPricesResult.data || []).forEach((p: any) => {
          if (p.custom_base_price) adminPriceMap[p.package_id] = p.custom_base_price;
        });
        
        // Build agent's subagent base prices map (what agent charges subagent - THIS IS THE CORRECT ONE)
        const agentSubagentPriceMap: Record<string, number> = {};
        // Query is ordered newest-first; if stale duplicate rows exist for the same
        // package (e.g. from a previous delete+insert race), keep only the first
        // (newest) value seen instead of letting later, older rows overwrite it.
        (agentSubagentPricesResult.data || []).forEach((p: any) => {
          if (p.base_price !== null && p.base_price !== undefined && agentSubagentPriceMap[p.package_id] === undefined) {
            agentSubagentPriceMap[p.package_id] = Number(p.base_price);
          }
        });
        
        // Final price map: Agent's subagent price is the ONLY correct base price for subagents
        // Only fall back to admin price if agent hasn't set any prices yet
        const priceMap: Record<string, number> = {};
        const hasAgentPrices = Object.keys(agentSubagentPriceMap).length > 0;
        
        (packagesResult.data || []).forEach((p: any) => {
          if (hasAgentPrices && agentSubagentPriceMap[p.id] !== undefined) {
            // Use agent's price for subagent
            priceMap[p.id] = agentSubagentPriceMap[p.id];
          } else if (adminPriceMap[p.id] !== undefined) {
            // Fallback to admin price only if agent hasn't set prices
            priceMap[p.id] = adminPriceMap[p.id];
          } else {
            // Final fallback to package default
            priceMap[p.id] = p.price;
          }
        });
        setBasePrices(priceMap);
        
        if (subagentPricesResult.data) {
          const subagentPriceMap: Record<string, number> = {};
          // Same newest-first-wins guard as above, in case of stale duplicate rows.
          subagentPricesResult.data.forEach((p: any) => {
            if (subagentPriceMap[p.package_id] === undefined) {
              subagentPriceMap[p.package_id] = p.sell_price;
            }
          });
          setSubagentPrices(subagentPriceMap);
        }
        return;
      } else {
        // Normal flow - filter by user_id
        const effectiveUserId = userId || user?.id;
        console.log("[v0] SubagentDashboard - fetchData called with effectiveUserId:", effectiveUserId);
        if (!effectiveUserId) {
          setLoadError("Authentication error. Please log in again.");
          setLoading(false);
          return;
        }

        // Fetch subagent store first (needed for other queries)
        // Filter by user_id to ensure each subagent only sees their own store
        console.log("[v0] Querying subagent_stores with user_id:", effectiveUserId);
        const { data: storeData, error: storeErr } = await supabase
          .from("subagent_stores")
  .select("id, user_id, store_name, whatsapp_number, support_number, approved, agent_store_id, created_at, theme_config, store_headline, whatsapp_group, topup_reference, allow_sub_subagent_registration, custom_domain, custom_domain_status")
  .eq("user_id", effectiveUserId);

        console.log("[v0] Store query result - error:", storeErr, "count:", storeData?.length);
        if (storeErr) {
          console.error("[v0] Error fetching subagent store:", storeErr);
          setLoadError("Failed to load your store. Please refresh the page or try again.");
          setLoading(false);
          return;
        }

        if (!storeData || storeData.length === 0) {
          console.warn("[v0] No subagent store found for user_id:", effectiveUserId);
          setLoadError("Store not found. Please contact your agent to complete registration.");
          setLoading(false);
          return;
        }

        const store: any = await withStorePrivateDetail("subagent", storeData[0] as any);
        console.log("[v0] Loaded store:", store.store_name, "with id:", store.id);
  setSubagentStore(store);
  setShowAgentPrice(Boolean(store.theme_config?.show_agent_price));
  setShowSubSubagentPrice(Boolean(store.theme_config?.show_subsubagent_price));
  setStoreForm(store);
  setLoadError(null);
        
        // Set theme colors and headline from store (with null checks)
        if (store?.theme_config && typeof store.theme_config === 'object') {
          setThemeColors({ ...DEFAULT_THEME, ...store.theme_config });
        }
        if (store?.store_headline) {
          setStoreHeadline(store.store_headline);
        }

        // Run all other queries in parallel for faster loading
        const [
          ordersResult,
          payoutReqResult2,
          packagesResult,
          agentSubagentPricesResult,
          adminCustomPricesResult,
          subagentPricesResult,
          topupsResult,
          agentInfoResult,
          subSubagentsResult,
          recipientsResult
        ] = await Promise.all([
          supabase.from("orders").select("*", { count: "exact" }).eq("subagent_store_id", store.id).order("created_at", { ascending: false }).range(0, 999),
          supabase.from("payout_requests").select("*, transfer_recipients(account_holder_name, mobile_money_network, mobile_money_number, account_number, bank_name, provider_type)").eq("requester_id", store.id).eq("requester_type", "subagent").order("created_at", { ascending: false }),
          supabase.from("data_packages").select("*, view_count").order("size_gb"),
          supabase.from("subagent_package_prices").select("package_id, base_price").eq("agent_store_id", store.agent_store_id).is("subagent_store_id", null).order("created_at", { ascending: false }),
          supabase.from("agent_custom_base_prices").select("package_id, custom_base_price").eq("agent_store_id", store.agent_store_id),
          supabase.from("subagent_package_prices").select("package_id, sell_price").eq("subagent_store_id", store.id).order("created_at", { ascending: false }),
          supabase.from("subagent_wallet_topups").select("id, amount, paystack_reference, created_at").eq("subagent_store_id", store.id).order("created_at", { ascending: false }).limit(50),
          supabase.from("agent_stores").select("whatsapp_number, support_number, store_name").eq("id", store.agent_store_id).single(),
          supabase.from("sub_subagent_stores").select(SUB_SUBAGENT_PUBLIC_COLUMNS).eq("subagent_store_id", store.id).order("created_at", { ascending: false }),
          supabase.from("transfer_recipients").select("*").eq("user_id", effectiveUserId).eq("status", "active").order("created_at", { ascending: false })
        ]);

        // Enrich mtn_mashup and mashup orders with size_gb_text and data_package_id
        const enrichedOrders2 = await Promise.all((ordersResult.data || []).map(async (order: any) => {
          if ((order.network === "mtn_mashup" || order.network === "mashup") && order.package_id) {
            const { data: pkg } = await supabase.from("data_packages").select("size_gb_text, bundle_id").eq("id", order.package_id).maybeSingle();
            return { ...order, size_gb_text: pkg?.size_gb_text, bundle_id: pkg?.bundle_id };
          }
          return order;
        }));

        setOrders(enrichedOrders2);
        const payoutData2 = (payoutReqResult2?.data ?? []).map((p: any) => {
          const recipientDetails = p.transfer_recipients || {};
          return {
            ...p,
            account_holder_name: recipientDetails.account_holder_name || p.account_holder_name || "Unknown",
            provider_type: recipientDetails.provider_type || p.provider_type,
            mobile_money_network: recipientDetails.mobile_money_network || p.mobile_money_network,
            mobile_money_number: recipientDetails.mobile_money_number || p.mobile_money_number,
            account_number: recipientDetails.account_number || p.account_number,
            bank_name: recipientDetails.bank_name || p.bank_name,
          };
        });
        setWithdrawals(payoutData2);
        setTransferRecipients(recipientsResult.data || []);
        setPackages(filterVisiblePackages(packagesResult.data || []));
        setTopupHistory(topupsResult.data || []);
        if (agentInfoResult.data) setAgentInfo(agentInfoResult.data);
        
        // Set sub-subagents
        const subSubagentsData: any[] = await withStorePrivateDetails("sub_subagent", (subSubagentsResult.data || []) as any[]);
        setSubSubagents(subSubagentsData);
        
        // Calculate sub-subagent stats and merge their orders into the main orders list
        if (subSubagentsData.length > 0) {
          const subSubagentIds = subSubagentsData.map(s => s.id);
          const { data: subSubagentOrders } = await supabase
            .from("orders")
            .select("*")
.in("sub_subagent_store_id", subSubagentIds)
    .neq("source", "api")
    .range(0, 999);
          
          const subSubagentOrdersList = subSubagentOrders || [];
          setSubSubagentOrdersCount(subSubagentOrdersList.length);
          
          let totalProfit = 0;
          subSubagentOrdersList.forEach(order => {
            const profit = (Number(order.profit) || 0);
            if (profit > 0) totalProfit += profit;
          });
          setSubSubagentProfitForSubagent(totalProfit);

          // Merge sub-subagent orders into the main orders list so they appear in the Orders table
          if (subSubagentOrdersList.length > 0) {
            const merged = [...enrichedOrders2, ...subSubagentOrdersList]
              .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
            setOrders(merged);
            // Update total order count to include sub-subagent orders
            setTotalOrderCount(merged.length);
            // Re-derive refunded orders from the merged set
            const mergedRefAll = merged.filter((o: any) =>
              o.fulfillment_status === "refunded" ||
              (o.order_status || "").toLowerCase() === "refunded" ||
              (o.status || "").toLowerCase() === "refunded"
            );
            setAllRefundedOrders(mergedRefAll);
            setRefundedOrdersTotal(mergedRefAll.reduce((s: number, o: any) => s + (Number(o.refunded_amount ?? o.base_price ?? o.amount) || 0), 0));
          }
        }
        
        // Build admin custom price map (admin's price to agents - NOT for subagents)
        const adminPriceMap: Record<string, number> = {};
        (adminCustomPricesResult.data || []).forEach((p: any) => {
          if (p.custom_base_price) adminPriceMap[p.package_id] = p.custom_base_price;
        });
        
        // Build agent's subagent base prices map (what agent charges subagent - THIS IS THE CORRECT ONE)
        const agentSubagentPriceMap: Record<string, number> = {};
        // Query is ordered newest-first; if stale duplicate rows exist for the same
        // package (e.g. from a previous delete+insert race), keep only the first
        // (newest) value seen instead of letting later, older rows overwrite it.
        (agentSubagentPricesResult.data || []).forEach((p: any) => {
          if (p.base_price !== null && p.base_price !== undefined && agentSubagentPriceMap[p.package_id] === undefined) {
            agentSubagentPriceMap[p.package_id] = Number(p.base_price);
          }
        });
        
        // Final price map: Agent's subagent price is the ONLY correct base price for subagents
        // Only fall back to admin price if agent hasn't set any prices yet
        const priceMap: Record<string, number> = {};
        const hasAgentPrices = Object.keys(agentSubagentPriceMap).length > 0;
        
        (packagesResult.data || []).forEach((p: any) => {
          if (hasAgentPrices && agentSubagentPriceMap[p.id] !== undefined) {
            // Use agent's price for subagent
            priceMap[p.id] = agentSubagentPriceMap[p.id];
          } else if (adminPriceMap[p.id] !== undefined) {
            // Fallback to admin price only if agent hasn't set prices
            priceMap[p.id] = adminPriceMap[p.id];
          } else {
            // Final fallback to package default
            priceMap[p.id] = p.price;
          }
        });
        setBasePrices(priceMap);
        
        if (subagentPricesResult.data) {
          const subagentPriceMap: Record<string, number> = {};
          // Same newest-first-wins guard as above, in case of stale duplicate rows.
          subagentPricesResult.data.forEach((p: any) => {
            if (subagentPriceMap[p.package_id] === undefined) {
              subagentPriceMap[p.package_id] = p.sell_price;
            }
          });
          setSubagentPrices(subagentPriceMap);
        }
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
        .from("subagent_notifications")
        .select("*")
        .eq("subagent_store_id", subagentStore.id)
        .order("created_at", { ascending: false });
      if (!error && data) setNotifications(data);
      if (error) console.warn("[v0] Error fetching notifications:", error);
    } catch (e) {
      console.warn("[v0] Exception fetching notifications:", e);
    }
    setLoadingNotifications(false);
  };

  // Fetch notifications from agent
  const [agentNotifications, setAgentNotifications] = useState<any[]>([]);
  const fetchAgentNotifications = async () => {
    if (!subagentStore?.agent_store_id) return;
    const { data, error } = await supabase
      .from("agent_to_subagent_notifications")
      .select("*")
      .eq("agent_store_id", subagentStore.agent_store_id)
      .eq("is_active", true)
      .order("created_at", { ascending: false });
    if (!error && data) setAgentNotifications(data);
  };

  useEffect(() => {
    if (subagentStore?.id) {
      fetchNotifications();
      fetchAgentNotifications();
    }
  }, [subagentStore?.id]);

  // Check for pending wallet topup from URL params
  useEffect(() => {
    if (!subagentStore?.id) return;
    
    const urlParams = new URLSearchParams(window.location.search);
    const urlRef = urlParams.get("reference") || urlParams.get("trxref");
    const sessionRef = sessionStorage.getItem("pending_subagent_wallet_topup");
    const ref = urlRef || sessionRef;
    
    if (!ref) return;
    
    if (urlRef) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
    
    supabase.functions.invoke("verify-payment", { body: { reference: ref } })
      .then(({ data }) => {
        if (data?.success && !data?.already_processed) {
          toast({ title: "Wallet topped up!", description: data.message });
          fetchData();
        } else if (data?.already_processed) {
          fetchData();
        }
        sessionStorage.removeItem("pending_subagent_wallet_topup");
      })
      .catch(() => {
        sessionStorage.removeItem("pending_subagent_wallet_topup");
      });
  }, [subagentStore?.id]);





  const createNotification = async () => {
    if (!subagentStore || !newNotificationMsg.trim()) {
      toast({ title: "Error", description: "Please enter a message", variant: "destructive" });
      return;
    }
    setSendingNotification(true);
    const expires_at = newNotificationExpiry ? new Date(newNotificationExpiry).toISOString() : null;
    const { error: legacyError } = await supabase.from("subagent_notifications").insert({
      subagent_store_id: subagentStore.id,
      message: newNotificationMsg.trim(),
      is_active: true,
      expires_at
    });
    const { error: sharedError } = legacyError ? { error: legacyError } : await supabase.from("notifications").insert({
      title: "Message from your subagent",
      message: newNotificationMsg.trim(),
      target_role: "sub_subagent",
      target_surfaces: ["subsubagent-dashboard", "subsubagent-storefront"],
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
    const { error } = await supabase.from("subagent_notifications").update({ is_active: !cur }).eq("id", id);
    if (error) toast({ title: "Error", description: error.message, variant: "destructive" });
    else fetchNotifications();
  };

  const deleteNotification = async (id: string) => {
    const { error } = await supabase.from("subagent_notifications").delete().eq("id", id);
    if (error) toast({ title: "Error", description: error.message, variant: "destructive" });
    else fetchNotifications();
  };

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
    reason: "Direct subagent storefront customer refund",
    created_at: new Date().toISOString(),
    processed_at: null,
  });
  try {
  const result = await refundStorefrontOrder({ orderId: order.id, actorRole: "subagent", storefrontId: subagentStore!.id, amount, paystackReference, phone: order.customer_number, reason: "Direct subagent storefront customer refund" });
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

  // Refund sub-subagent orders: credit the sub-subagent wallet at the base price this
  // subagent gave the sub-subagent (sub_subagent_package_prices.sell_price), NOT the
  // customer-facing price or the agent-to-subagent price.
  const processSubSubagentRefunds = async () => {
    if (selectedSubSubagentRefundIds.size === 0) {
      toast({ title: "Error", description: "No orders selected", variant: "destructive" });
      return;
    }
    setRefundingSubSubagentOrders(selectedSubSubagentRefundIds);
    let successCount = 0;
    let errorCount = 0;

    // Helper: resolve the price this subagent charged the sub-subagent for a package
    const resolveSubSubagentBasePrice = async (order: any) => {
      if (order.package_id && order.sub_subagent_store_id) {
        const { data } = await supabase
          .from("sub_subagent_package_prices")
          .select("sell_price")
          .eq("sub_subagent_store_id", order.sub_subagent_store_id)
          .eq("package_id", order.package_id)
          .maybeSingle();
        if (data?.sell_price != null) return Number(data.sell_price);
      }
      // Fallback: subagent_package_prices row for this package (what subagent pays agent)
      if (order.package_id && subagentStore?.id) {
        const { data } = await supabase
          .from("subagent_package_prices")
          .select("base_price")
          .eq("subagent_store_id", subagentStore.id)
          .eq("package_id", order.package_id)
          .maybeSingle();
        if (data?.base_price != null) return Number(data.base_price);
      }
      return Number(order.base_price ?? order.agent_price ?? order.amount) || 0;
    };

    // Fetch sub-subagent orders that are refunded and selected
    for (const orderId of selectedSubSubagentRefundIds) {
      try {
        const { data: order } = await supabase
          .from("orders")
          .select("*")
          .eq("id", orderId)
          .maybeSingle();
        if (!order) { errorCount++; continue; }

        const isRefunded = order.fulfillment_status === "refunded" || order.status === "refunded" || (order.order_status || "").toLowerCase() === "refunded";
        if (!isRefunded) { errorCount++; continue; }
        if (!order.sub_subagent_store_id) { errorCount++; continue; }

        const refundAmount = await resolveSubSubagentBasePrice(order);

        const { data: ssa } = await supabase
          .from("sub_subagent_stores")
          .select("id")
          .eq("id", order.sub_subagent_store_id)
          .maybeSingle();

        if (!ssa) { errorCount++; continue; }

        // Deduct refund amount from this subagent's own wallet first
        const myStore = subagentStore?.id ? { id: subagentStore.id as string } : null;
        const myWalletBalance = myStore ? await fetchWalletBalance("subagent", myStore.id) : null;

        const myBalance = Number(myWalletBalance || 0);
        if (myBalance < refundAmount) {
          toast({
            title: "Insufficient Wallet Balance",
            description: `Your wallet balance (GHC ${myBalance.toFixed(2)}) is not enough to refund GHC ${refundAmount.toFixed(2)}. Please top up your wallet first.`,
            variant: "destructive",
          });
          errorCount++;
          continue;
        }

        // The server moves the money in one step and refuses anyone outside this subagent's downline.
        try {
          await transferToChild({
            fromType: "subagent",
            fromId: myStore!.id,
            toType: "subsubagent",
            toId: ssa.id,
            amount: refundAmount,
            reference: `subagent-refund:${orderId}`,
            note: "Subagent refund of sub-subagent order",
          });
        } catch {
          errorCount++;
          continue;
        }

        // Mark order as subagent-refunded to prevent double-refund
        await supabase
          .from("orders")
          .update({ subagent_refunded_sub_subagent: true })
          .eq("id", orderId);
        successCount++;
      } catch (err) {
        errorCount++;
      }
    }

    setRefundingSubSubagentOrders(new Set());
    setSelectedSubSubagentRefundIds(new Set());
    toast({
      title: "Refund Complete",
      description: `${successCount} refunded, ${errorCount} failed`,
      variant: errorCount > 0 ? "destructive" : "default"
    });
  };

  // Sub-Subagent Notification handlers
  const sendSubSubagentNotification = async () => {
    if (!subSubagentNotificationMsg.trim() || !subagentStore?.id) return;
    try {
      setSendingSubSubagentNotification(true);
      // Get all sub-subagents under this subagent
      const { data: subSubagents, error: fetchError } = await supabase
        .from("sub_subagent_stores")
        .select("id")
        .eq("subagent_store_id", subagentStore.id);
      
      if (fetchError) throw fetchError;
      if (!subSubagents || subSubagents.length === 0) {
        toast({ title: "Info", description: "No subagents to send notifications to" });
        setSendingSubSubagentNotification(false);
        return;
      }

      // Create a notification for each sub-subagent
      const notifications = subSubagents.map((ssa: any) => ({
        subagent_store_id: subagentStore.id,
        sub_subagent_store_id: ssa.id,
        message: subSubagentNotificationMsg.trim(),
        is_active: true,
        created_at: new Date().toISOString(),
      }));

      const { error } = await supabase.from("sub_subagent_notifications").insert(notifications);
      if (error) throw error;
      setSubSubagentNotificationMsg("");
      toast({ title: "Success", description: `Notification sent to ${subSubagents.length} subagent(s)` });
      fetchSubSubagentNotifications();
    } catch (error: any) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } finally {
      setSendingSubSubagentNotification(false);
    }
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
      const { data } = await supabase
        .from("sub_subagent_notifications")
        .select("*")
        .eq("subagent_store_id", subagentStore.id)
        .order("created_at", { ascending: false });
      if (data) setSubSubagentNotifications(data);
    } catch (error) {
      console.error("Error fetching sub-subagent notifications:", error);
    }
  };
  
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
          callback_url: `${window.location.origin}/dashboard`,
          metadata: {
            type: "subagent_wallet_topup",
            subagent_store_id: subagentStore.id,
            amount
          }
        }
      });
      
      if (res.error) throw new Error(res.error.message);
      if (!res.data?.authorization_url) throw new Error("No authorization URL");
      
      sessionStorage.setItem("pending_subagent_wallet_topup", res.data.reference);
      window.location.href = res.data.authorization_url;
    } catch (e: any) {
      toast({ title: "Payment error", description: e.message, variant: "destructive" });
    } finally {
      setTopupLoading(false);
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
          .from("subagent_stores")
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
        .from("subagent_stores")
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

  // Subagents use withdrawal requests system, not recipient creation
  // Handle saving a new recipient (Step 1 of withdrawal) - Creates in Paystack first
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
      // Get fresh session
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        throw new Error("You must be logged in to add a recipient");
      }

      console.log("[v0] Calling create-transfer-recipient...");

      // Call Supabase Edge Function - pass explicit user_id for proper association
      const { data, error } = await supabase.functions.invoke('create-transfer-recipient', {
        body: {
          user_id: user.id,  // Explicitly pass the user_id to ensure recipients are saved with correct owner
          account_holder_name: recipientName,
          provider_type: "mobile_money",
          mobile_money_network: mobileNetwork,
          mobile_money_number: mobileNumber,
        }
      });

      console.log("[v0] Function response:", { data, error });

      if (error) {
        throw new Error(error.message || "Failed to create recipient");
      }

      if (!data?.success) {
        throw new Error(data?.error || "Failed to create recipient");
      }
      
      // Refresh recipients list - must use same user_id that we just saved with
      console.log("[v0] Refreshing recipients with user_id:", user.id);
      const { data: updated } = await supabase
        .from("transfer_recipients")
        .select("*")
        .eq("user_id", user.id)
        .eq("status", "active")
        .order("created_at", { ascending: false });
      
      console.log("[v0] Updated recipients:", updated);
      setTransferRecipients(updated ?? []);
      setCreateNewRecipient(false);
      setRecipientName("");
      setMobileNetwork("mtn");
      setMobileNumber("");
      toast({ title: "Recipient saved successfully!", description: "Recipient verified with Paystack." });
    } catch (error: any) {
      console.error("[v0] Recipient creation error:", error);
      toast({ title: "Failed to save recipient", description: error.message, variant: "destructive" });
    } finally {
      setWithdrawLoading(false);
    }
  };

  const handleDeleteRecipient = async (recipientCode: string) => {
    if (!window.confirm("Are you sure you want to delete this recipient? This action cannot be undone.")) {
      return;
    }
    try {
      const { error } = await supabase
        .from("transfer_recipients")
        .delete()
        .eq("recipient_code", recipientCode);
      
      if (error) throw error;
      
      toast({ title: "Recipient deleted successfully" });
      setTransferRecipients(transferRecipients.filter(r => r.recipient_code !== recipientCode));
      if (selectedRecipient === recipientCode) {
        setSelectedRecipient("");
      }
    } catch (error: any) {
      toast({ title: "Failed to delete recipient", description: error.message, variant: "destructive" });
    }
  };

  const handleEditRecipient = (recipient: any) => {
    setEditingRecipient(recipient);
    setRecipientName(recipient.account_holder_name);
    setMobileNetwork(recipient.mobile_money_network || "mtn");
    setMobileNumber(recipient.mobile_money_number);
    setCreateNewRecipient(true);
  };

  const handleSaveEditedRecipient = async () => {
    if (!recipientName.trim() || !mobileNumber.trim()) {
      toast({ title: "Please fill all fields", variant: "destructive" });
      return;
    }
    try {
      const { error } = await supabase
        .from("transfer_recipients")
        .update({
          account_holder_name: recipientName,
          mobile_money_network: mobileNetwork,
          mobile_money_number: mobileNumber,
        })
        .eq("recipient_code", editingRecipient.recipient_code);
      
      if (error) throw error;
      
      toast({ title: "Recipient updated successfully" });
      setTransferRecipients(transferRecipients.map(r => 
        r.recipient_code === editingRecipient.recipient_code 
          ? { ...r, account_holder_name: recipientName, mobile_money_network: mobileNetwork, mobile_money_number: mobileNumber }
          : r
      ));
      setEditingRecipient(null);
      setRecipientName("");
      setMobileNetwork("mtn");
      setMobileNumber("");
      setCreateNewRecipient(false);
    } catch (error: any) {
      toast({ title: "Failed to update recipient", description: error.message, variant: "destructive" });
    }
  };

  const handleRequestWithdrawal = async () => {
    if (!withdrawAmount || !subagentStore) return;
    if (!isImpersonating) {
      const pauseMessage = await getWithdrawalPauseMessage("subagent");
      if (pauseMessage) { toast({ title: "Withdrawals paused", description: pauseMessage, variant: "destructive" }); return; }
    }
    
    const amount = parseFloat(withdrawAmount);
    
    // Validate minimum withdrawal
    if (amount < 20) {
      toast({ title: "Error", description: "Minimum withdrawal is GHC 20.00", variant: "destructive" });
      return;
    }
    
    // Block if any withdrawal is already in flight (pending or processing)
    const hasPending = withdrawals.some(w => w.status === "pending" || w.status === "processing");
    if (hasPending) {
      toast({ title: "Error", description: "You already have a withdrawal in progress. Please wait until it completes.", variant: "destructive" });
      return;
    }
    
    if (amount > getAvailableBalance()) {
      toast({ title: "Error", description: "Insufficient wallet balance", variant: "destructive" });
      return;
    }

    // Validate recipient selection or new recipient creation
    if (!createNewRecipient && !selectedRecipient) { 
      toast({ title: "Select a recipient", variant: "destructive" }); 
      return; 
    }
    
    // Validate new recipient form if creating new
    if (createNewRecipient) {
      if (transferRecipients.length >= 2) { 
        toast({ title: "Maximum 2 recipients allowed", variant: "destructive" }); 
        return; 
      }
      if (!recipientName.trim()) { toast({ title: "Enter recipient name", variant: "destructive" }); return; }
      if (!mobileNumber.trim()) { toast({ title: "Enter mobile number", variant: "destructive" }); return; }
    }

    try {
      setWithdrawLoading(true);
      
      // Tiered fee: below GHC 100 = 5%, GHC 100+ = 1.5%
      const feePercentage = amount < 100 ? 0.05 : 0.015;
      const amountAfterFee = amount * (1 - feePercentage);
      
      const payload: any = {
        requester_type: "subagent",
        requester_id: subagentStore.id,
        amount: amount, // Server calculates the fee and sends only the net amount
        original_amount: amount, // Track original amount for records
        fee_percentage: feePercentage * 100, // Store fee percentage for records
        withdrawal_source: "wallet_balance",
      };

      // If creating new recipient, include recipient details (only mobile money)
      if (createNewRecipient) {
        payload.recipient_details = {
          account_holder_name: recipientName,
          provider_type: "mobile_money",
          mobile_money_network: mobileNetwork,
          mobile_money_number: mobileNumber,
        };
      } else {
        // Use existing recipient
        payload.recipient_id = selectedRecipient;
      }

      // Get valid Supabase session token
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !session?.access_token) {
        throw new Error("Authentication failed. Please log in again.");
      }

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

      toast({ title: "Transfer Sent!", description: `GHC ${amountAfterFee.toFixed(2)} sent (after ${(feePercentage * 100).toFixed(1)}% fee). Wallet updated.` });
      setWithdrawAmount("");
      setSelectedRecipient("");
      setCreateNewRecipient(false);
      setRecipientName("");
      setMobileNumber("");
      // Immediately reflect the deducted balance from the edge function response
      if (data.balance_after !== undefined) {
        setSubagentStore(prev => prev ? { ...prev, wallet_balance: data.balance_after } : prev);
      }
      // Also re-fetch to get the new payout_request row for the history table
      setTimeout(() => fetchData(), 1500);
    } catch (error: any) {
      console.error("[v0] Withdrawal error:", error);
      toast({ title: "Error", description: error.message, variant: "destructive" });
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
        .from("subagent_stores")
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
        .from("subagent_stores")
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
    if (networkFilter === "airteltigo") {
      return p.network === "airteltigo" || p.network === "atbigtime" || p.network === "atbigshare";
    }
    const packageNetwork = String(p.network || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const selectedNetwork = networkFilter.replace(/[^a-z0-9]/g, "");
    return packageNetwork === selectedNetwork;
  });

  const filteredSubSubagentPackages = packages.filter(p => {
    if (subSubagentNetworkFilter === "airteltigo") {
      return p.network === "airteltigo" || p.network === "atbigtime" || p.network === "atbigshare";
    }
    return p.network === subSubagentNetworkFilter;
  });

  const mashupMarkups = getLockedDownstreamMarkups(packages);
  const isMashupPackageId = (packageId: string) => mashupMarkups[packageId] !== undefined;
  const getMashupCost = (packageId: string) => Number(basePrices[packageId] || packages.find(p => p.id === packageId)?.price || 0);
  const getLockedNetwork = (packageId: string) => packages.find(p => p.id === packageId)?.network;
  const getLockedMax = (packageId: string) => getMashupMaxStorePrice(getMashupCost(packageId), getLockedNetwork(packageId));

  const handlePriceChange = (packageId: string, value: string) => {
    if (isMashupPackageId(packageId) && value !== "") {
      const maxPrice = getLockedMax(packageId);
      if (parseFloat(value) > maxPrice) {
        toast({ title: "Maximum price reached", description: `The most you can charge for this ${getNetworkLabel(getLockedNetwork(packageId))} bundle is GHC ${maxPrice.toFixed(2)} (GHC ${getLockedMaxProfit(getLockedNetwork(packageId)).toFixed(2)} profit).`, variant: "destructive" });
        setEditedPrices(prev => ({ ...prev, [packageId]: maxPrice }));
        return;
      }
    }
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
    const networkName = getNetworkLabel(networkFilter);
    
    filteredPackages.forEach(pkg => {
      const basePrice = basePrices[pkg.id] || pkg.price || 0;
      let newPrice = basePrice * (1 + markup);
      if (isMashupPackageId(pkg.id)) newPrice = Math.min(newPrice, getMashupMaxStorePrice(basePrice, pkg.network));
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
        if (isMashupPackageId(packageId) && price > getLockedMax(packageId) + 0.001) {
          toast({
            title: "Invalid Price",
            description: `${getNetworkLabel(getLockedNetwork(packageId))} price cannot exceed GHC ${getLockedMax(packageId).toFixed(2)} (GHC ${getLockedMaxProfit(getLockedNetwork(packageId)).toFixed(2)} maximum profit)`,
            variant: "destructive"
          });
          setSavingPrices(false);
          return;
        }
      }
      
      // Save each price. NOTE: this table has no DELETE policy for subagents, so a
      // delete-then-insert here silently fails to delete and leaves the old row behind
      // (the price then appears to "revert" on refresh because a stale row wins the
      // lookup). Instead, update the existing row if one exists, otherwise insert.
      for (const [packageId, priceVal] of Object.entries(editedPrices)) {
        const price = typeof priceVal === "string" ? parseFloat(priceVal) : priceVal;

        const { data: existingRows, error: fetchExistingError } = await supabase
          .from("subagent_package_prices")
          .select("id")
          .eq("subagent_store_id", subagentStore.id)
          .eq("package_id", packageId)
          .order("created_at", { ascending: false });

        if (fetchExistingError) {
          console.error("Error checking existing price:", fetchExistingError);
          throw fetchExistingError;
        }

        if (existingRows && existingRows.length > 0) {
          // Update the most recent row (if duplicates exist from before this fix,
          // they'll be cleaned up separately; updating the newest keeps reads correct).
          const { error } = await supabase
            .from("subagent_package_prices")
            .update({ sell_price: price })
            .eq("id", existingRows[0].id);

          if (error) {
            console.error("Error saving price:", error);
            throw error;
          }
        } else {
          const { error } = await supabase
            .from("subagent_package_prices")
            .insert({
              subagent_store_id: subagentStore.id,
              package_id: packageId,
              sell_price: price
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

  const savePriceVisibility = async (key: "show_agent_price" | "show_subsubagent_price", value: boolean) => {
    if (!subagentStore?.id) return;
    const nextTheme = { ...(subagentStore.theme_config || DEFAULT_THEME), [key]: value };
    const { error } = await supabase.from("subagent_stores").update({ theme_config: nextTheme }).eq("id", subagentStore.id);
    if (error) {
      toast({ title: "Error", description: "Could not update price visibility", variant: "destructive" });
      return;
    }
    setThemeColors(prev => ({ ...prev, [key]: value } as typeof prev));
    setSubagentStore(prev => prev ? { ...prev, theme_config: nextTheme } : prev);
  };

  // Sub-Subagent pricing handlers - for setting prices we charge sub-subagents
  const getMashupSubSubBase = (packageId: string): number | undefined => {
    const markup = mashupMarkups[packageId];
    return markup === undefined ? undefined : roundMoney(getMashupCost(packageId) + markup);
  };

  const handleSubSubagentPriceChange = (packageId: string, value: string) => {
    if (isMashupPackageId(packageId)) {
      toast({ title: "Price locked", description: getLockedPriceMessage(getLockedNetwork(packageId)) });
      return;
    }
    setSubSubagentEditedSubSubPrices(prev => ({
      ...prev,
      [packageId]: value === "" ? "" : (parseFloat(value) || value)
    }));
  };

  const applySubSubagentMarkupForSubsub = () => {
    if (!subSubagentMarkupPercentForSubsub) {
      toast({ title: "Error", description: "Enter a markup percentage", variant: "destructive" });
      return;
    }

    const markup = parseFloat(subSubagentMarkupPercentForSubsub) / 100;
    const networkName = getNetworkLabel(subSubagentNetworkFilterForSubsub);
    
    const filteredPkgs = packages.filter(pkg => pkg.network === subSubagentNetworkFilterForSubsub);
    filteredPkgs.forEach(pkg => {
      if (isMashupPackageId(pkg.id)) return;
      // Use your selling price as base for markup (what you charge customers)
      const basePrice = subagentPrices[pkg.id] || basePrices[pkg.id] || pkg.price || 0;
      const newPrice = basePrice * (1 + markup);
      setSubSubagentEditedSubSubPrices(prev => ({
        ...prev,
        [pkg.id]: parseFloat(newPrice.toFixed(2))
      }));
    });

    toast({
      title: `Markup applied to ${networkName} packages`,
      description: `All prices increased by ${subSubagentMarkupPercentForSubsub}%`
    });
  };

  const saveSubSubagentPrices = async () => {
    if (!subagentStore?.id) {
      toast({ title: "Error", description: "Store not found", variant: "destructive" });
      return;
    }
    
    try {
      setSavingSubSubSubagentPrices(true);

      // Validate prices
      for (const [packageId, priceVal] of Object.entries(subSubagentEditedSubSubPrices)) {
        const price = typeof priceVal === "string" ? parseFloat(priceVal) : priceVal;
        if (isNaN(price) || price <= 0) {
          toast({
            title: "Invalid Price",
            description: "Please enter a valid price",
            variant: "destructive"
          });
          setSavingSubSubSubagentPrices(false);
          return;
        }
      }
      
      // Save prices to sub_subagent_package_prices table as TEMPLATE prices
      // Template marker: sub_subagent_store_id = NULL indicates these are parent's template prices
      // When a new sub-subagent registers, they query this table with NULL and inherit these as base prices
      for (const [packageId, priceVal] of Object.entries(subSubagentEditedSubSubPrices)) {
        const price = typeof priceVal === "string" ? parseFloat(priceVal) : priceVal;
        
        // Delete existing template price (where sub_subagent_store_id is NULL)
        await supabase
          .from("sub_subagent_package_prices")
          .delete()
          .eq("subagent_store_id", subagentStore.id)
          .eq("package_id", packageId)
          .is("sub_subagent_store_id", null);
        
        // Insert new template price - this is what NEW SUB-SUBAGENTS will inherit as their base price
        const { error } = await supabase
          .from("sub_subagent_package_prices")
          .insert({
            subagent_store_id: subagentStore.id,
            package_id: packageId,
            base_price: price,
            subagent_minimum_price: price,
            sell_price: price,
            sub_subagent_store_id: null
          });

        if (error) {
          console.error("[v0] Error saving sub-subagent template price:", error);
          throw error;
        }
      }

      // Update local state so the saved template prices show immediately
      const numericPrices: Record<string, number> = {};
      Object.entries(subSubagentEditedSubSubPrices).forEach(([k, v]) => {
        numericPrices[k] = typeof v === "string" ? parseFloat(v) : v;
      });
      setSubSubagentPrices(prev => ({ ...prev, ...numericPrices }));
      setSubSubagentEditedSubSubPrices({});
      setSubSubagentMarkupPercentForSubsub("");
      toast({ 
        title: "Success", 
        description: "Prices saved! Your subagents will see these as their base prices." 
      });
      fetchData(); // Refresh data
    } catch (error) {
      console.error("[v0] Error saving sub-subagent prices:", error);
      toast({ title: "Error", description: "Failed to save prices", variant: "destructive" });
    } finally {
      setSavingSubSubSubagentPrices(false);
    }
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

  const handleBuyContinue = () => {
    if (!buyingPkg || !isValidPhoneLength(buyCustomerNumber)) {
      toast({ title: "Phone number must be exactly 10 digits", variant: "destructive" });
      return;
    }
    if (isMashupNetwork(buyingPkg.network) && !isMtnNumber(buyCustomerNumber)) {
      toast({ title: "Network mismatch", description: MASHUP_MTN_ONLY_MESSAGE, variant: "destructive" });
      return;
    }
    const detected = detectNetwork(buyCustomerNumber);
    const validMashup = (buyingPkg.network === "mtn_mashup" || buyingPkg.network === "mashup") && detected === "mtn";
    if (!validMashup && !phoneMatchesNetwork(buyCustomerNumber, buyingPkg.network)) {
      toast({ title: "Network mismatch", description: `This phone number appears to be ${detected.toUpperCase()}, but you selected ${getNetworkLabel(buyingPkg.network).toUpperCase()} package`, variant: "destructive" });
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
    
    if (isMashupNetwork(buyingPkg.network) && !isMtnNumber(buyCustomerNumber)) {
      toast({ title: "Network mismatch", description: MASHUP_MTN_ONLY_MESSAGE, variant: "destructive" });
      return;
    }

    // Validate phone matches selected network (allow mtn to buy mtn_mashup and mashup)
    const isValidForMTNMashup = (buyingPkg.network === "mtn_mashup" || buyingPkg.network === "mashup") && detectNetwork(buyCustomerNumber) === "mtn";
    if (!isValidForMTNMashup && !phoneMatchesNetwork(buyCustomerNumber, buyingPkg.network)) {
      const detected = detectNetwork(buyCustomerNumber);
      toast({ title: "Network mismatch", description: `This phone number appears to be ${detected.toUpperCase()}, but you selected ${getNetworkLabel(buyingPkg.network).toUpperCase()} package`, variant: "destructive" });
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
      const freshBalance = await fetchWalletBalance("subagent", subagentStore.id);
      
      if (freshBalance === null) {
        throw new Error("Failed to fetch wallet balance");
      }
      
      const currentBalance = freshBalance || 0;
      
      if (price > currentBalance) {
        toast({ title: "Error", description: "Insufficient wallet balance", variant: "destructive" });
        setBuyLoading(false);
        return;
      }
      
      const walletOrderId = newOrderId();
      const debit = await debitOwnWallet({
        ownerType: "subagent",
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
      let dataPackageId: number | undefined = undefined;
      
    // COMMENTED OUT: mashup packages deactivated
    // For mashup packages, get datahubnet ID from the hardcoded mapping
    // This is because mashup uses a separate backend (datahubnet)
    if (false && (buyingPkg.network === "mashup" || buyingPkg.network === "mtn_mashup") && buyingPkg.size_gb_text) {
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
        subagent_store_id: subagentStore.id,
        agent_store_id: subagentStore.agent_store_id, // Include parent agent for storefront display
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
      
      // ADD AGENT PROFIT for wallet purchases
      // Agent profit = subagent_price (what they charge subagent) - admin_agent_price (what admin charges agent)
      if (subagentStore.agent_store_id) {
        try {
          // Get admin base price (agent_price field in packages)
          const adminBasePrice = buyingPkg.agent_price ? Number(buyingPkg.agent_price) : 0;
          const agentProfit = price - adminBasePrice;
          
          console.log(`[v0] Wallet purchase - Subagent price: ${price}, Admin agent price: ${adminBasePrice}, Agent profit: ${agentProfit}`);
          
          if (agentProfit > 0) {
            await creditUpline({
              debitLedgerId: debit.ledgerId,
              targetType: "agent_commission",
              targetId: subagentStore.agent_store_id,
              amount: agentProfit,
            });
          }
        } catch (profitErr) {
          console.error("[v0] Error adding agent profit:", profitErr);
          // Don't throw - order already created successfully, just log the error
        }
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
      
      toast({ title: "Success", description: `${isSpecialNetwork(buyingPkg.network) ? getPackageDisplayName(buyingPkg) : `${buyingPkg.size_gb}GB`} data purchased for ${buyCustomerNumber}` });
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

  // Wait for auth to fully resolve before checking roles — roles are empty
  // during the initial session load and would cause a premature redirect.
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Only allow pure subagents (not sub-subagents) to access this dashboard.
  // Admin impersonation loads a store directly and must bypass the role check.
  if (!isImpersonating && (!isSubagent || isSubSubagent)) {
    return <Navigate to="/" />;
  }

  // MashUp prices charged to sub-subagents are fixed (cost + 0.30 / 0.60); persist them as template rows.
  useEffect(() => {
    if (loading || !subagentStore?.id) return;
    const pending = packages
      .map(pkg => ({ id: pkg.id as string, price: getMashupSubSubBase(pkg.id) }))
      .filter((item): item is { id: string; price: number } =>
        item.price !== undefined && basePrices[item.id] !== undefined && Math.abs((subSubagentPrices[item.id] ?? -1) - item.price) > 0.001);
    if (pending.length === 0) return;

    let cancelled = false;
    (async () => {
      const synced: Record<string, number> = {};
      for (const { id, price } of pending) {
        const { data: existingRows, error: fetchError } = await supabase
          .from("sub_subagent_package_prices")
          .select("id")
          .eq("subagent_store_id", subagentStore.id)
          .eq("package_id", id)
          .is("sub_subagent_store_id", null)
          .order("created_at", { ascending: false });
        if (fetchError) continue;
        const values = { base_price: price, subagent_minimum_price: price, sell_price: price };
        const { error } = existingRows && existingRows.length > 0
          ? await supabase.from("sub_subagent_package_prices").update(values).eq("id", existingRows[0].id)
          : await supabase.from("sub_subagent_package_prices").insert({ subagent_store_id: subagentStore.id, package_id: id, sub_subagent_store_id: null, ...values });
        if (!error) synced[id] = price;
      }
      if (!cancelled && Object.keys(synced).length > 0) {
        setSubSubagentPrices(prev => ({ ...prev, ...synced }));
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, subagentStore?.id, packages, basePrices, subSubagentPrices]);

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
    { id: "bulk", label: "Bulk Orders", icon: Layers },
  { id: "promo", label: "Promo Codes", icon: Gift },
    { id: "store", label: "Store Prices", icon: Store },
    { id: "products", label: "Products", icon: Package },
    { id: "orders", label: "Orders", icon: ShoppingCart },
    { id: "refunds", label: "Refunds", icon: RotateCcw },
    { id: "withdraw", label: "Withdraw", icon: ArrowDownToLine },
  { id: "topup", label: "Top Up", icon: Wallet },
  { id: "sms", label: "Send SMS", icon: Send },
  { id: "sub-subagents", label: "Subagents", icon: Users },
    { id: "sub-subagent-pricing", label: "Subagent Pricing", icon: DollarSign },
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

  // Helper: compute subagent-perspective figures for any order
  const getSubagentOrderFigures = (order: any) => {
    const isSubSubagentOrder = !!order.sub_subagent_store_id;
    const agentCost = order.package_id ? (basePrices[order.package_id] || 0) : 0;
    if (isSubSubagentOrder) {
      // Sell = what sub-subagent paid subagent (= stored base_price = subsubCost from webhook)
      // Cost = what subagent pays agent
      const sell = Number(order.base_price) || 0;
      const cost = agentCost;
      return { sell, cost, profit: cost > 0 ? sell - cost : 0 };
    }
    const storedSell = order.selling_price ?? null;
    const storedCost = order.base_price ?? null;
    const storedProfit = order.profit ?? null;
    const sell = (storedSell && storedSell > 0) ? Number(storedSell) : Number(order.amount || 0);
    const cost = (storedCost && storedCost > 0) ? Number(storedCost) : agentCost;
    const storedCostValue = storedCost && storedCost > 0 ? Number(storedCost) : 0;
    const profit = (storedProfit !== null && storedProfit !== 0) ? Number(storedProfit) : (storedCostValue > 0 ? sell - storedCostValue : 0);
    return { sell, cost, profit };
  };

  // Only count customer orders (not wallet purchases by subagent) for revenue
  const customerOrders = dateFilteredOrders.filter(o => o.payment_method !== "wallet");
  const totalRevenue = databaseFinancialTotals.totalRevenue;
  const totalProfit = databaseFinancialTotals.totalProfit;
  
  const pendingOrders = dateFilteredOrders.filter(o => o.status !== "completed").length;
  // Use totalOrderCount when viewing all dates (which is the true total from database), otherwise use filtered length
  const totalOrders = databaseFinancialTotals.totalOrders;
  const hasPendingWithdrawal = withdrawals.some(w => w.status === "pending" || w.status === "processing");
  const pendingWithdrawalAmount = withdrawals.filter(w => w.status === "pending" || w.status === "processing").reduce((s, w) => s + Number(w.amount), 0);
  const completedWithdrawals = withdrawals.filter(w => w.status === "completed").reduce((s, w) => s + Number(w.amount), 0);
  const totalWithdrawals = withdrawals.reduce((s, w) => s + Number(w.amount), 0);
  // Calculate total topups
  const totalTopups = topupHistory.reduce((s, t) => s + Number(t.amount || 0), 0);
  
  // Wallet purchases from buy data and bulk order sections
  const walletPurchases = orders.filter(o => o.payment_method === "wallet" && (o.status === "completed" || o.status === "paid")).reduce((s, o) => s + Number(o.amount || 0), 0);
  
  // Wallet balance = Profit + Topups - Completed Withdrawals - Wallet Purchases
  const calculatedWalletBalance = totalProfit + totalTopups - completedWithdrawals - walletPurchases;
  
  // Calculate profit breakdown by source
  const profitBreakdown = (() => {
    let storefrontProfit = 0;
    let subSubagentProfit = 0;
    
  // Storefront profit from own orders (not sub-subagent)
  // Use the dashboard's loaded orders collection.
  const completedOrders = orders.filter((order: any) =>
  (order.status === "completed" || order.status === "paid" || order.fulfillment_status === "delivered") &&
  order.status !== "refunded"
  );
    for (const order of completedOrders) {
      if (!order.sub_subagent_store_id) {
        storefrontProfit += getSubagentOrderFigures(order).profit;
      } else {
        subSubagentProfit += getSubagentOrderFigures(order).profit;
      }
    }
    
    return { storefrontProfit, subSubagentProfit, totalProfit: storefrontProfit + subSubagentProfit };
  })();
  // Prefer database value as it's synced correctly
  const availableWalletBalance = subagentStore?.wallet_balance !== undefined && subagentStore?.wallet_balance !== null 
    ? Number(subagentStore.wallet_balance) 
    : calculatedWalletBalance;
  
  // Available for use = actual wallet balance - pending withdrawals
  const availableForUse = availableWalletBalance - pendingWithdrawalAmount;
  
  // Use store_name, fallback to checking what's actually in the store object
  const storeName = subagentStore?.store_name || subagentStore?.storeName || "";
  const defaultStoreUrl = storeName ? DOMAINS.getSubagentStoreUrl(storeName) : "";
  const storeUrl = subagentStore?.custom_domain ? `https://${subagentStore.custom_domain}` : defaultStoreUrl;
  
  // Filter orders by search and apply date filter
  const filteredOrders = getDateFilteredOrders(orders).filter(o => 
    o.customer_number?.toLowerCase().includes(orderSearch.toLowerCase()) ||
    o.id?.toLowerCase().includes(orderSearch.toLowerCase())
  );
  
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

return (
  <div className="min-h-screen bg-background">
  <NotificationPopup surface="subagent-dashboard" />
  <ReportNotificationBadge onViewReport={() => setActiveTab("reports")} />
      {/* Agent Notification Popup Dialog */}
      {agentNotifications.length > 0 && showAgentNotificationPopup && (
        <Dialog open={showAgentNotificationPopup} onOpenChange={setShowAgentNotificationPopup}>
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
              {agentNotifications.map((n) => (
                <div key={n.id} className="p-4 bg-orange-500/10 border border-orange-500/30 rounded-lg">
                  <p className="text-foreground">{n.message}</p>
                  <p className="text-xs text-muted-foreground mt-2">{new Date(n.created_at).toLocaleString()}</p>
                </div>
              ))}
            </div>
            <div className="flex justify-end">
              <Button onClick={() => setShowAgentNotificationPopup(false)}>
                Got it
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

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

        <DashboardTutorial storageKey="subagent" userId={user?.id} steps={SUBAGENT_TUTORIAL} onNavigate={setActiveTab} />
        <TabIntroDialog activeTab={activeTab} storageKey="tab-intros-seen-subagent" />
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="hidden" />
          <div className="grid grid-cols-3 gap-2 sm:gap-3">{[{ id: "gamehub", label: "GameHub" }, { id: "buy", label: "Buy Data" }, { id: "promo", label: "Promo Codes" }, { id: "domains", label: "Domains" }, { id: "instant-data", label: "Instant Data" }, { id: "subscription", label: "Subscription" }, { id: "subscription-price", label: "Subscription (Price Set)" }, { id: "topup", label: "Top Up" }, { id: "store", label: "Store Prices" }, { id: "notifications", label: "Notifications" }, { id: "afa-registrations", label: "AFA Registration" }, { id: "sub-subagents", label: "Subagents" }, { id: "appearance", label: "Appearance" }, { id: "sms", label: "Bulk SMS" }, { id: "products", label: "Products" }, { id: "services", label: "Utilities" }, { id: "social-boost", label: "Social Boost" }, { id: "sub-subagent-pricing", label: "Subagent Pricing" }, { id: "flyer", label: "Flyer Generator" }, { id: "marketing", label: "Marketing" }].map((item) => { const selected = activeTab === item.id; return <OverviewPill key={item.id} label={item.label} text={selected ? "Overview" : item.label} onClick={() => item.id === "gamehub" ? void openGameHubIfAvailable() : setActiveTab(selected ? "overview" : item.id)} />; })}</div>
          <TabsContent value="domains" className="mt-0"><DomainDashboardPanel walletBalance={Number(subagentStore?.wallet_balance ?? 0)} walletLabel="Wallet" agentStoreId={subagentStore?.id ?? null} storeKind="subagent" /></TabsContent>
          <TabsContent value="products" className="mt-0"><AgentProductStorePanel storeId={subagentStore?.id} storeKind="subagent" walletBalance={Number(subagentStore?.wallet_balance ?? 0)} onWalletBalanceChange={(wallet_balance) => setSubagentStore((current) => current ? { ...current, wallet_balance } : current)} /></TabsContent>
          <TabsContent value="instant-data" className="-mx-8 sm:mx-0 mt-0"><DashboardPurchaseTabs walletBalance={Number(subagentStore?.wallet_balance ?? 0)} ownerType="subagent" ownerId={subagentStore?.id} canSetPrices initialTab="instant" onMaintenanceReturn={() => setActiveTab("overview")} /></TabsContent>
  <TabsContent value="subscription" className="-mx-8 sm:mx-0 mt-0"><DashboardPurchaseTabs walletBalance={Number(subagentStore?.wallet_balance ?? 0)} ownerType="subagent" ownerId={subagentStore?.id} canSetPrices initialTab="subscription" /></TabsContent>
  <TabsContent value="subscription-price" className="-mx-8 sm:mx-0 mt-0"><DashboardPurchaseTabs walletBalance={Number(subagentStore?.wallet_balance ?? 0)} ownerType="subagent" ownerId={subagentStore?.id} canSetPrices initialTab="subscription-price" /></TabsContent>
  <TabsContent value="services" className="-mx-8 sm:mx-0 mt-0"><DashboardPurchaseTabs walletBalance={Number(subagentStore?.wallet_balance ?? 0)} ownerType="subagent" ownerId={subagentStore?.id} initialTab="services" onMaintenanceReturn={() => setActiveTab("overview")} /></TabsContent>
  <TabsContent value="promo" className="mt-0"><PromoCodesPanel walletBalance={Number(subagentStore?.wallet_balance ?? 0)} ownerType="subagent" ownerId={subagentStore?.id} /></TabsContent>
  <TabsContent value="social-boost" className="-mx-8 sm:mx-0 mt-0"><DashboardPurchaseTabs walletBalance={Number(subagentStore?.wallet_balance ?? 0)} ownerType="subagent" ownerId={subagentStore?.id} canSetPrices initialTab="social-boost" onMaintenanceReturn={() => setActiveTab("overview")} /></TabsContent>
          <TabsContent value="store" className="mt-0">{/* Store Prices */}</TabsContent>

          <TabsContent value="sms" className="-mx-8 sm:mx-0 mt-0 space-y-6">
            <Tabs defaultValue="send" className="space-y-4"><TabsList className="grid w-full grid-cols-3"><TabsTrigger value="send">Send SMS</TabsTrigger><TabsTrigger value="schedule">Schedule</TabsTrigger><TabsTrigger value="history">History</TabsTrigger></TabsList><TabsContent value="schedule"><ScheduleSms ownerType="subagent" ownerId={subagentStore?.id} /></TabsContent><TabsContent value="send"><SmsComposer ownerType="subagent" ownerId={subagentStore?.id} storeUrl={storeUrl} hideSenderPhone /></TabsContent><TabsContent value="history"><SmsHistory ownerType="subagent" ownerId={subagentStore?.id} /></TabsContent></Tabs>
          </TabsContent>

          {/* OVERVIEW */}
          <TabsContent value="approvals" className="mt-0 space-y-6"><Card><CardHeader><CardTitle>Submit a number for approval</CardTitle></CardHeader><CardContent><OrderNumberApprovalForm source="subagent-dashboard" storeId={subagentStore?.id} /></CardContent></Card></TabsContent>
<TabsContent value="marketplace" className="mt-0"><PublicProductsSection siteWide allProductsOnly onCancel={() => setActiveTab("overview")} /></TabsContent>
          <TabsContent value="overview" className="mt-0 space-y-6">
            <MarketplaceBanner onPost={() => setActiveTab("products")} onBrowse={() => setActiveTab("marketplace")} />
  <Button type="button" size="sm" className="rounded-full border-primary bg-primary px-4 py-2 text-sm font-medium text-primary-foreground" onClick={() => setActiveTab("withdraw")}>Withdraw</Button>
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

            {/* TRAINING VIDEOS */}
            <SubagentYouTubeSection />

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
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">

              {/* Refunds Received Card — total from DB */}
              {allRefundedOrders.length > 0 && (
                <Card className="border-amber-500/30 bg-amber-500/5 cursor-pointer hover:border-amber-400/50 transition-all" onClick={() => setActiveTab("refunds")}>
                  <CardContent className="p-6 text-center">
                    <p className="text-muted-foreground text-sm">Total Refunds Received</p>
                    <p className="font-display text-2xl font-bold mt-1 text-amber-400">{allRefundedOrders.length}</p>
                    <p className="text-xs text-muted-foreground mt-1">GHC {refundedOrdersTotal.toFixed(2)}</p>
                  </CardContent>
                </Card>
              )}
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
                  <p className="font-display text-2xl font-bold mt-1 text-green-400">GHC {totalRevenue.toFixed(2)}</p>
                </CardContent>
              </Card>
              <Card className="border-green-500/30 bg-green-500/5">
                <CardContent className="p-6 text-center">
                  <p className="text-muted-foreground text-sm">{dateFilter !== "all" ? "Profit (Filtered)" : "Total Profit"}</p>
                  <p className="font-display text-2xl font-bold mt-1 text-green-400">GHC {totalProfit.toFixed(2)}</p>
                </CardContent>
              </Card>
            </div>

            {/* My Wallet Card */}
            <Card className="border-yellow-500/30 bg-yellow-500/5">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <p className="text-sm text-muted-foreground">My Wallet</p>
                    <p className="font-display text-2xl font-bold text-yellow-400 mt-1">GHC {availableWalletBalance.toFixed(2)}</p>
                    {hasPendingWithdrawal && <p className="text-xs text-orange-400 mt-1">GHC {pendingWithdrawalAmount.toFixed(2)} pending withdrawal</p>}
                    <details className="mt-3 cursor-pointer group">
                      <summary className="text-xs text-yellow-300 font-semibold hover:text-yellow-200 transition-colors flex items-center gap-2 p-2 rounded hover:bg-yellow-500/10">
                        <span>How is my wallet calculated?</span>
                        <ChevronDown className="h-4 w-4 group-open:rotate-180 transition-transform" />
                      </summary>
                      <div className="mt-2 p-3 bg-yellow-500/10 border border-yellow-500/30 rounded text-xs space-y-2">
                        <p className="text-yellow-300 font-semibold mb-3">Your wallet balance is calculated from:</p>
                        <div className="space-y-1 text-muted-foreground leading-relaxed">
                          <p>+ Profits from store sales</p>
                          {profitBreakdown.subSubagentProfit > 0 && (
                            <p>+ Profit from subagent registration (only if you have set it up)</p>
                          )}
                          <p>+ Wallet top-ups</p>
                          <p className="text-xs text-muted-foreground mt-1">- Data purchases made using your wallet (Buy Data)</p>
                          <p className="text-xs text-muted-foreground">- Total withdrawals</p>
                          <p className="text-yellow-300 font-semibold mt-2">The remaining amount is your current wallet balance.</p>
                        </div>
                      </div>
                    </details>
                  </div>
                  <ArrowDownToLine className="h-8 w-8 text-yellow-400 opacity-50" />
                </div>
                {SHOW_USSD && subagentStore?.topup_reference && (
                  <div className="mt-4 pt-4 border-t border-yellow-500/20">
                    <div className="text-center space-y-3">
                      <p className="text-xs text-muted-foreground">Your customers can buy data via USSD</p>
                      <div className="p-4 bg-primary/10 rounded-lg border border-primary/30">
                        <p className="text-2xl font-bold font-mono text-primary">*365*778#</p>
                        <p className="text-sm text-muted-foreground mt-2">Access Code:</p>
                        <p className="text-3xl font-bold font-mono text-foreground">{subagentStore.topup_reference}</p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        onClick={() => {
                          navigator.clipboard.writeText("*365*778#");
                          toast({ title: "Copied!", description: "USSD code copied to clipboard" });
                        }}
                      >
                        <Copy className="h-4 w-4 mr-2" /> Copy USSD Code
                      </Button>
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
                  <div className="relative w-full sm:w-64">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input placeholder="Search by number..." value={orderSearch} onChange={e => { setOrderSearch(e.target.value); setCurrentPage(1); }} className="pl-9" />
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
                            <TableHead>Source</TableHead>
                            <TableHead>Order Status</TableHead>
                            <TableHead>Payment Status</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {paginatedOrders.map(order => {
                            const isSubSubagentOrder = !!order.sub_subagent_store_id;
const fallbackBaseCost = Number(order.agent_base_price ?? order.base_cost ?? (order.package_id ? basePrices[order.package_id] : 0)) || 0;

                            let sellPrice: number;
                            let baseCost: number;
                            let profit: number;
                            const isFreeDataClaim = String(order.payment_method || "").toLowerCase() === "free_data_claim";

                            if (isFreeDataClaim) {
                              sellPrice = 0;
                              baseCost = 0;
                              profit = 0;
                            } else if (isSubSubagentOrder) {
                              // SUBAGENT's perspective for sub-subagent orders:
                              // Sell = what sub-subagent paid subagent = stored base_price (the "Cost from Agent")
                              // Cost = what subagent pays agent = basePrices (subagent_package_prices.base_price)
                              // Profit = subagent commission = sell - cost
                              const subSubagentPaidSubagent = Number(order.base_price) || 0;
                              const subagentPaysAgent = fallbackBaseCost;
                              sellPrice = subSubagentPaidSubagent;
                              baseCost = subagentPaysAgent;
                              profit = baseCost > 0 ? sellPrice - baseCost : 0;
                            } else {
                              const storedSellPrice = order.selling_price ?? null;
                              const storedBaseCost = order.base_price ?? null;
                              const storedProfit = order.profit ?? null;
                              sellPrice = (storedSellPrice && storedSellPrice > 0) ? storedSellPrice : order.amount;
                              baseCost = (storedBaseCost && storedBaseCost > 0) ? storedBaseCost : fallbackBaseCost;
                              profit = (storedProfit !== null && storedProfit !== 0) ? storedProfit : (baseCost > 0 ? sellPrice - baseCost : 0);
                            }

                            // Determine the order source: a sub-subagent store, or the subagent's own store (Direct)
                            const subSubagentRow = isSubSubagentOrder
                              ? subSubagents.find(s => s.id === order.sub_subagent_store_id)
                              : null;
                            const subSubagentName = subSubagentRow?.store_name || "Subagent";

                            const handleSourceClick = () => {
                              if (!isSubSubagentOrder) return;
                              setSourceDialogInfo({
                                type: "subsubagent",
                                storeName: subSubagentName,
                                storeUrl: subSubagentRow?.store_url || undefined,
                                storePhone: subSubagentRow?.support_number || subSubagentRow?.whatsapp_number || undefined,
                                parentSubagentName: subagentStore?.store_name || undefined,
                                parentSubagentUrl: subagentStore?.store_url || undefined,
                              });
                              setSourceDialogOpen(true);
                            };

                            return (
                              <TableRow key={order.id}>
                                <TableCell className="text-sm whitespace-nowrap">{order.created_at ? new Date(order.created_at).toLocaleString() : "—"}</TableCell>
                                <TableCell className="font-mono text-sm">{order.customer_number || "—"}</TableCell>
                                <TableCell className={isSpecialNetwork(order.network) ? "text-sm" : "uppercase text-sm"}>{isSpecialNetwork(order.network) ? getNetworkLabel(order.network) : order.network}</TableCell>
                                <TableCell className="font-display font-bold">{(order as any).size_gb_text || (order.size_gb != null ? order.size_gb + "GB" : "—")}</TableCell>
                                <TableCell className="font-semibold">GHC {Number(sellPrice).toFixed(2)}</TableCell>
                                <TableCell className="text-muted-foreground">GHC {Number(baseCost).toFixed(2)}</TableCell>
                                <TableCell className={profit > 0 ? "font-semibold text-green-400" : "text-muted-foreground"}>
                                  GHC {Number(profit).toFixed(2)}
                                </TableCell>
                                <TableCell className="capitalize text-sm">{order.payment_method === "wallet" ? "Wallet" : order.payment_method === "paystack" ? "Paystack" : order.payment_method || "Paystack"}</TableCell>
                                <TableCell>
                                  {isSubSubagentOrder ? (
                                    <button onClick={handleSourceClick} className="cursor-pointer">
                                      <Badge variant="outline" className="text-xs bg-purple-500/10 text-purple-400 border-purple-500/30 hover:bg-purple-500/20 cursor-pointer">{subSubagentName}</Badge>
                                    </button>
                                  ) : (
                                    <Badge variant="outline" className="text-xs bg-blue-500/10 text-blue-400 border-blue-500/30">Direct</Badge>
                                  )}
                                </TableCell>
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
  <NetworkTabs value={networkFilter as any} onChange={setNetworkFilter} />
  <ScheduleDataPurchase ownerType="subagent" ownerId={subagentStore?.id} variant="bar" />
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {filteredPackages.map(pkg => {
                const basePrice = basePrices[pkg.id] || pkg.price || 0;
                const isInactive = pkg.active === false;
                return (
                  <Card key={pkg.id} className={`relative border-slate-700/50 bg-slate-900/5 transition-all ${isInactive ? "" : "hover:border-slate-600/50"}`}>
                    <CardContent>
                      {isInactive && <PackageStatusIndicator status="not_available" note={pkg.inactive_note} />}
                      <div className={isInactive ? "opacity-50 grayscale" : ""}>
                        <p className="font-display text-lg font-bold text-foreground">{pkg.size_gb_text || pkg.size_gb + "GB"}</p>
                        <p className="text-lg font-bold text-cyan-400">GHC {Number(basePrice).toFixed(2)}</p>
                        <p className="text-xs text-muted-foreground">Agent Price</p>
                      </div>
                      <Button variant="hero" size="sm" className="w-full bg-cyan-600 hover:bg-cyan-700 disabled:opacity-100 disabled:cursor-not-allowed" onClick={() => { if (!isInactive) { acknowledgedNewNumber.current = false; setShowNewNumberWarning(false); setBuyStep("phone"); setBuyCustomerNumber(""); setBuyingPkg(pkg); } }} disabled={isInactive}>{isInactive ? "Not Available" : "Buy Now"}</Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            {buyingPkg && (
              <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                <Card className="w-full max-w-md border-border">
                  <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle className="font-display">Buy {isSpecialNetwork(buyingPkg.network) ? `${getPackageDisplayName(buyingPkg)} ${getNetworkLabel(buyingPkg.network)}` : `${buyingPkg.size_gb}GB ${buyingPkg.network.toUpperCase()}`}</CardTitle>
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
                        <div className="flex justify-between text-sm"><span className="text-muted-foreground">Package</span><span className="font-semibold">{isSpecialNetwork(buyingPkg.network) ? `${getPackageDisplayName(buyingPkg)} ${getNetworkLabel(buyingPkg.network)}` : `${buyingPkg.size_gb}GB ${buyingPkg.network.toUpperCase()}`}</span></div>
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
                        <span className="text-yellow-400 text-xs block mt-1">
                          (GHC {pendingWithdrawalAmount.toFixed(2)} pending withdrawal)
                        </span>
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
                          const storedSellPrice = order.selling_price ?? null;
                          const storedBaseCost = order.base_price ?? null;
                          const storedProfit = order.profit ?? null;
                          const fallbackBaseCost = order.package_id ? (basePrices[order.package_id] || 0) : 0;
                          const sellPrice = (storedSellPrice && storedSellPrice > 0) ? storedSellPrice : order.amount;
                          const baseCost = (storedBaseCost && storedBaseCost > 0) ? storedBaseCost : fallbackBaseCost;
                          const profit = (storedProfit !== null && storedProfit !== 0) ? storedProfit : (baseCost > 0 ? sellPrice - baseCost : 0);
                          return (
                            <TableRow key={order.id}>
                              <TableCell className="font-mono text-sm">{order.customer_number || "—"}</TableCell>
                              <TableCell>{order.network ? (isSpecialNetwork(order.network) ? getNetworkLabel(order.network) : order.network.toUpperCase()) : "—"}</TableCell>
                              <TableCell>{(order as any).size_gb_text || (order.size_gb != null ? order.size_gb + "GB" : "—")}</TableCell>
                              <TableCell className="capitalize text-sm">{order.payment_method === "wallet" ? "Wallet" : order.payment_method === "paystack" ? "Paystack" : order.payment_method || "Paystack"}</TableCell>
                              <TableCell className="font-semibold">GHC {Number(sellPrice).toFixed(2)}</TableCell>
                              <TableCell className="text-muted-foreground">GHC {Number(baseCost).toFixed(2)}</TableCell>
                              <TableCell className={profit > 0 ? "font-semibold text-green-400" : "text-muted-foreground"}>
                                GHC {Number(profit).toFixed(2)}
                              </TableCell>
                              <TableCell>
                                <Badge variant={normalizeOrderStatus(order) === "delivered" ? "default" : "secondary"}>
                                  {getOrderStage(order)}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-sm text-muted-foreground">
                                {new Date(order.created_at).toLocaleString()}
                              </TableCell>
                              <TableCell>
                                {normalizeOrderStatus(order) === "delivered" ? (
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
                    subagentStoreId={subagentStore?.id}
                  />
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* REFUNDS TAB */}
          <TabsContent value="refunds" className="mt-0 space-y-6">
            <StoreRefundInfoBox />
            <Card className="border-blue-500/30 bg-blue-500/5">
              <CardContent className="p-4 space-y-1">
                <p className="text-sm text-blue-400">
                  <strong>Refunds:</strong> Orders from your store appear as read-only. Orders that came from your subagents can be selected to forward the refund to their wallet at the base price you gave them.
                </p>
              </CardContent>
            </Card>

            {(() => {
              const isRefunded = (o: any) =>
                o.fulfillment_status === "refunded" ||
                o.status === "refunded" ||
                (o.order_status || "").toLowerCase() === "refunded";

              // Own-store orders (no sub-subagent) + sub-subagent orders that are refunded
              const allRefunded = orders.filter(isRefunded);
              const ownStoreRefunded = allRefunded.filter(o => !(o as any).sub_subagent_store_id);
              const subSubagentRefunded = allRefunded.filter(o => !!(o as any).sub_subagent_store_id);

              // Count already-forwarded to sub-subagent wallet
              const forwardable = subSubagentRefunded.filter((o: any) => !o.subagent_refunded_sub_subagent);

              return (
                <>
                  {/* Summary card */}
                  <Card className="border-amber-500/30 bg-amber-500/5">
                    <CardContent className="p-6">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-xs text-muted-foreground">Admin-Refunded Orders</p>
                          <p className="font-display text-2xl font-bold text-amber-400 mt-1">{allRefunded.length}</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Forwardable to Subagents</p>
                          <p className="font-display text-2xl font-bold text-cyan-400 mt-1">{forwardable.length}</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {selectedSubSubagentRefundIds.size > 0 && (
                    <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg flex items-center justify-between">
                      <p className="text-sm font-medium text-amber-400">{selectedSubSubagentRefundIds.size} order{selectedSubSubagentRefundIds.size !== 1 ? "s" : ""} selected</p>
                      <button
                        onClick={processSubSubagentRefunds}
                        disabled={refundingSubSubagentOrders.size > 0}
                        className="px-4 py-2 rounded bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-sm font-medium transition-all"
                      >
                        {refundingSubSubagentOrders.size > 0 ? "Processing..." : "Refund to Subagent Wallets"}
                      </button>
                    </div>
                  )}

                  {allRefunded.length === 0 ? (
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
                            <TableHead style={{ width: "40px" }}>
                              <input
                                type="checkbox"
                                checked={selectedSubSubagentRefundIds.size === forwardable.length && forwardable.length > 0}
                                onChange={(e) => {
                                  if (e.target.checked) setSelectedSubSubagentRefundIds(new Set(forwardable.map((o: any) => o.id)));
                                  else setSelectedSubSubagentRefundIds(new Set());
                                }}
                                className="rounded border-border"
                                title="Select all forwardable sub-subagent orders"
                              />
                            </TableHead>
                            <TableHead>Date</TableHead>
                            <TableHead>Phone</TableHead>
                            <TableHead>Network</TableHead>
                            <TableHead>Size</TableHead>
                            <TableHead>Amount</TableHead>
                            <TableHead>Source</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Refund</TableHead>
                            <TableHead>Details</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {allRefunded.map((order: any) => {
                            const isSubSub = !!order.sub_subagent_store_id;
                            const alreadyForwarded = !!order.subagent_refunded_sub_subagent;
                            const sourceLabel = isSubSub
                              ? (order.sub_subagent_store_name || "Subagent")
                              : "Own Store";
                            const sourceBadgeClass = isSubSub
                              ? "bg-cyan-500/10 text-cyan-400 border-cyan-500/30"
                              : "bg-blue-500/10 text-blue-400 border-blue-500/30";
                            return (
                              <TableRow key={order.id} className={selectedSubSubagentRefundIds.has(order.id) ? "bg-amber-500/10" : ""}>
                                <TableCell style={{ width: "40px" }} className="text-center">
                                  {alreadyForwarded ? (
                                    <span
                                      title="Already forwarded to sub-subagent — cannot refund again"
                                      className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-green-500/20 text-green-400 text-xs font-bold"
                                    >
                                      ���
                                    </span>
                                  ) : isSubSub ? (
                                    <input
                                      type="checkbox"
                                      checked={selectedSubSubagentRefundIds.has(order.id)}
                                      onChange={(e) => {
                                        if (e.target.checked) setSelectedSubSubagentRefundIds(new Set([...selectedSubSubagentRefundIds, order.id]));
                                        else { const s = new Set(selectedSubSubagentRefundIds); s.delete(order.id); setSelectedSubSubagentRefundIds(s); }
                                      }}
                                      className="rounded border-border"
                                    />
                                  ) : (
                                    <span className="text-muted-foreground/40 text-xs" title="Own-store order">—</span>
                                  )}
                                </TableCell>
                                <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                                  {order.created_at ? new Date(order.created_at).toLocaleDateString() : "—"}
                                </TableCell>
                                <TableCell className="font-medium">{order.customer_number}</TableCell>
                                <TableCell className={isSpecialNetwork(order.network) ? "text-sm" : "uppercase text-sm"}>{isSpecialNetwork(order.network) ? getNetworkLabel(order.network) : order.network}</TableCell>
                                <TableCell>{(order as any).size_gb_text || `${order.size_gb}GB`}</TableCell>
                                <TableCell className="text-sm">GHC {Number(order.amount || 0).toFixed(2)}</TableCell>
                                <TableCell>
                                  <Badge variant="outline" className={`text-xs ${sourceBadgeClass}`}>{sourceLabel}</Badge>
                                </TableCell>
                                <TableCell>
                                  {alreadyForwarded ? (
                                    <Badge className="bg-green-600/20 text-green-400 border-green-600/30 text-xs whitespace-nowrap">Refunded to Sub-Subagent</Badge>
                                  ) : (
                                    <Badge className="bg-amber-500/20 text-amber-400 border-amber-500/30 text-xs">Pending Refund</Badge>
                                  )}
                                </TableCell>
                                <TableCell>
                                  {refundsByOrderId[order.id] ? (
                                    <RefundStatusCell refund={refundsByOrderId[order.id]} />
                                  ) : !isSubSub && !alreadyForwarded && ["waiting", "number verifying", "number_verifying"].includes(String(order.status ?? order.fulfillment_status ?? order.order_status ?? "").toLowerCase()) && !(order as any).paystack_refund_id && !(order as any).refund_id ? (
                                    <Button size="sm" variant="outline" disabled={refundingOwnOrderId === order.id || initiatedOwnRefundIds.has(order.id)} onClick={() => processOwnStorefrontRefund(order)}>
                                      {refundingOwnOrderId === order.id ? "Processing..." : initiatedOwnRefundIds.has(order.id) ? "Refund initiated" : "Cancel & refund"}
                                    </Button>
                                  ) : !isSubSub ? <span className="text-xs text-green-400">Refund submitted</span> : <span className="text-xs text-muted-foreground">Forward to sub-subagent</span>}
                                </TableCell>
                                <TableCell>
                                  <StoreRefundOrderDetails order={order} ownStoreOrder={!isSubSub} />
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </Card>
                  )}
                </>
              );
            })()}
            <StoreSocialBoostRefunds storeId={subagentStore?.id} />
          </TabsContent>

          {/* WITHDRAW TAB */}
          <TabsContent value="withdraw" className="mt-0 space-y-4">
          {/* Withdrawal Request Card */}
          {!agentNotifications.length || !showAgentNotificationPopup ? (
        <Card className="border-border">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ArrowDownToLine className="h-5 w-5" />
              Request Paystack Transfer
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Wallet Balance Display */}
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
                  <p className="text-xs text-orange-400">WARNING: GHC {pendingWithdrawalAmount.toFixed(2)} reserved for pending withdrawal. Effective spendable: <strong>GHC {(availableWalletBalance - pendingWithdrawalAmount).toFixed(2)}</strong></p>
                )}
              </CardContent>
            </Card>

                {hasPendingWithdrawal && (
                  <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-3">
                    <p className="text-sm text-yellow-400 font-medium">WARNING: You have a pending withdrawal of GHC {pendingWithdrawalAmount.toFixed(2)}. Please wait until it completes.</p>
                  </div>
                )}

                {transferRecipients.length > 0 && (
                  <div className="space-y-2 mb-4">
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
                  <div key={r.recipient_code} className="bg-slate-900/50 border border-slate-700 rounded-lg p-3 flex items-center justify-between">
                    <div>
                      <p className="font-medium text-foreground">{r.account_holder_name}</p>
                      <p className="text-xs text-muted-foreground">{r.mobile_money_number} • {r.mobile_money_network?.toUpperCase()}</p>
                    </div>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleEditRecipient(r)}
                        title="Edit recipient"
                      >
                        <Edit2 className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteRecipient(r.recipient_code)}
                        title="Delete recipient"
                      >
                        <Trash2 className="h-4 w-4 text-red-400" />
                      </Button>
                    </div>
                  </div>
                ))}

                {transferRecipients.length > 0 && transferRecipients.length < 2 && (
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => {
                      setCreateNewRecipient(true);
                      setRecipientName("");
                      setMobileNetwork("mtn");
                      setMobileNumber("");
                      setEditingRecipient(null);
                    }}
                  >
                    + Add New Recipient ({transferRecipients.length}/2)
                  </Button>
                )}
              </div>
            )}

            {!transferRecipients.length || createNewRecipient ? (
              <Button
                variant="outline"
                className="w-full"
                onClick={() => setCreateNewRecipient(!createNewRecipient)}
              >
                {createNewRecipient ? "Back to Recipients" : "Add Recipient"}
              </Button>
            ) : null}

            {createNewRecipient && (
              <>
<div className="flex flex-col space-y-3">
  <div className="order-2 space-y-1">
  <Label>Full Name</Label>
<Input
  placeholder="Enter mobile number first"
  value={recipientName}
  readOnly
  disabled={recipientLookupLoading}
  />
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
                    <Button
                      variant="outline"
                      onClick={() => {
                        setCreateNewRecipient(false);
                        setEditingRecipient(null);
                        setRecipientName("");
                        setMobileNumber("");
                        setMobileNetwork("mtn");
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      variant="hero"
                      onClick={() => editingRecipient ? handleSaveEditedRecipient() : handleAddRecipient()}
                      disabled={withdrawLoading || !recipientName || !mobileNumber || recipientVerifiedNumber !== mobileNumber || recipientLookupLoading}
                    >
                      {withdrawLoading ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin mr-2" />
                          Saving...
                        </>
                      ) : (
                        <>
                          <Save className="h-4 w-4 mr-2" />
                          {editingRecipient ? "Update" : "Save"} Recipient
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </>
            )}

            {!createNewRecipient && transferRecipients.length > 0 && selectedRecipient && (
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label htmlFor="amount">Amount (GHC)</Label>
                  <Input
                    id="amount"
                    type="number"
                    step="0.01"
                    placeholder="e.g. 20.00"
                    value={withdrawAmount}
                    onChange={e => setWithdrawAmount(e.target.value)}
                    disabled={hasPendingWithdrawal || !!cooldownTimeRemaining}
                  />
                </div>

                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setWithdrawAmount("");
                      setSelectedRecipient("");
                    }}
                    disabled={withdrawLoading}
                  >
                    Clear
                  </Button>
                  <Button
                    variant="hero"
                    onClick={handleRequestWithdrawal}
                    disabled={withdrawLoading || hasPendingWithdrawal || !selectedRecipient || !!cooldownTimeRemaining}
                    className="flex-1"
                  >
                    {withdrawLoading ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <ArrowDownToLine className="h-4 w-4 mr-1" />}
                    {cooldownTimeRemaining ? `Cooldown: ${cooldownTimeRemaining}` : "Transfer"}
                  </Button>
                </div>

                {cooldownTimeRemaining && (
                  <div className="bg-amber-500/10 border border-amber-500/30 rounded p-3 flex items-start gap-2">
                    <Clock className="h-5 w-5 text-amber-400 mt-0.5 flex-shrink-0" />
                    <div className="text-sm">
                      <p className="font-semibold text-amber-400">Withdrawal Cooldown Active</p>
                      <p className="text-amber-300 text-xs mt-1">You can make your next withdrawal in <strong>{cooldownTimeRemaining}</strong></p>
                    </div>
                  </div>
                )}

                {withdrawAmount && parseFloat(withdrawAmount) > 0 && (
                  <div className="bg-slate-900/50 border border-slate-700 rounded p-3 space-y-2">
                    {(() => {
                      const amt = parseFloat(withdrawAmount);
                      const feePercentage = amt < 100 ? 0.05 : 0.015;
                      const feeAmount = amt * feePercentage;
                      const recipientAmount = amt - feeAmount;
                      return (
                        <>
                          <div className="flex justify-between text-sm">
                            <span className="text-muted-foreground">Amount to Deduct:</span>
                            <span>GHC {amt.toFixed(2)}</span>
                          </div>
                          <div className="flex justify-between text-sm">
                            <span className="text-muted-foreground">Fee ({(feePercentage * 100).toFixed(1)}%):</span>
                            <span className="text-red-400">GHC {feeAmount.toFixed(2)}</span>
                          </div>
                          <div className="border-t border-slate-700 pt-2 flex justify-between text-sm font-semibold">
                            <span>Recipient Receives:</span>
                            <span className="text-green-400">GHC {recipientAmount.toFixed(2)}</span>
                          </div>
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
                        <p className="text-xs text-red-400 font-semibold mb-1">{"\u26A0\uFE0F"} IMPORTANT WARNING</p>
                  <p className="text-xs text-red-300">
                    Once a withdrawal is sent, it CANNOT be reversed. Please double-check the recipient details before confirming. You are responsible for any funds sent to the wrong account.
                  </p>
                </div>

                <p className="text-xs text-muted-foreground text-center">Minimum: GHC 20.00 | Processed Instantly</p>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

          <Card className="border-border">
            <CardHeader>
              <CardTitle>Payout History</CardTitle>
            </CardHeader>
            <CardContent>
              {withdrawals.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">No transfers yet</p>
              ) : (
                <div className="space-y-2">
                  {withdrawals.map(w => (
                    <div key={w.id} className="flex items-center justify-between p-3 bg-card rounded-lg border border-border">
                      <div className="flex-1">
                        <p className="font-medium">GHC {w.amount.toFixed(2)}</p>
                        <p className="text-xs text-muted-foreground">{new Date(w.created_at).toLocaleDateString()}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {w.provider_type === "mobile_money"
                            ? `${w.account_holder_name} • ${w.mobile_money_network?.toUpperCase()}: ${w.mobile_money_number}`
                            : `${w.account_holder_name} ��� Bank: ${w.account_number}`
                          }
                        </p>
                      </div>
                      <Badge variant={w.status === "completed" ? "default" : w.status === "pending" ? "secondary" : "destructive"}>
                        {w.status}
                      </Badge>
                    </div>
                  ))}
                </div>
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
                <p className="text-sm text-muted-foreground">Top up instantly with card or mobile money</p>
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
                            <TableCell className="font-mono text-xs">{agentInfo?.store_name || ""} - {t.paystack_reference || "Manual"}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
        </TabsContent>

          {/* BULK ORDERS */}
        <TabsContent value="bulk" className="-mx-8 sm:mx-0 space-y-6 mt-0">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Layers className="h-5 w-5" /> Bulk Orders</CardTitle>
                <p className="text-sm text-muted-foreground">Send data to multiple recipients at once. Uses your wallet balance.</p>
              </CardHeader>
              <CardContent className="space-y-6">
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
                    <input ref={bulkFileInputRef} type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={(e) => {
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
                    <p className="font-semibold">Upload CSV / Excel file</p>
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
                      Valid prefixes: {bulkNetwork === "mtn" ? "024, 025, 053, 054, 055, 059" : bulkNetwork === "telecel" ? "020, 050" : bulkNetwork === "airteltigo" ? "026, 027, 056, 057" : "024, 025, 053, 054, 055, 059"}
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
                  <Select value={bulkGlobalSize?.toString() || "none"} onValueChange={(v) => setBulkGlobalSize(v === "none" ? null : Number(v))}>
                    <SelectTrigger className="w-full md:w-64">
                      <SelectValue placeholder="Select GB size for all" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None (use per-line sizes)</SelectItem>
                      {packages.filter(p => p.network.toLowerCase() === bulkNetwork && p.active).map(p => {
                        const price = basePrices[p.id] ?? p.price;
                        return <SelectItem key={p.id} value={p.size_gb.toString()}>{p.size_gb}GB - GHC {price.toFixed(2)}</SelectItem>;
                      })}
                    </SelectContent>
                  </Select>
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
                      const price = pkg ? (basePrices[pkg.id] ?? pkg.price) : 0;
                      return sum + price;
                    }, 0);
                    const walletBalance = subagentStore?.wallet_balance || 0;
                    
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
                            <p className="text-xs text-muted-foreground">Total Cost</p>
                          </div>
                          <div className="text-center p-3 bg-secondary/50 rounded-lg">
                            <p className={`text-2xl font-bold ${walletBalance >= totalCost ? "text-green-500" : "text-red-500"}`}>GHC {walletBalance.toFixed(2)}</p>
                            <p className="text-xs text-muted-foreground">Wallet Balance</p>
                          </div>
                        </div>
                        
                        {walletBalance < totalCost && parsed.length > 0 && (
                          <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-red-500 text-sm">
                            Insufficient wallet balance. You need GHC {(totalCost - walletBalance).toFixed(2)} more.
                          </div>
                        )}
                        
                        <div className="flex gap-3 flex-wrap">
                          <Button
                            variant="hero"
                            className="flex-1"
                            disabled={bulkProcessing || parsed.length === 0 || walletBalance < totalCost}
                            onClick={async () => {
                              if (!subagentStore) return;
                              setBulkProcessing(true);
                              setBulkResults([]);

                              try {
                                await assertNumbersNotBlocked(parsed.map(r => r.phone));
                              } catch (blockedErr: any) {
                                toast({ title: "Number blocked", description: blockedErr.message, variant: "destructive" });
                                setBulkProcessing(false);
                                return;
                              }
                              
                              const results: typeof bulkResults = [];
                              let latestBalance: number | null = null;
                              
                              // Get fresh wallet balance from database
                              const freshBulkBalance = await fetchWalletBalance("subagent", subagentStore.id);
                              
                              const currentBalance = freshBulkBalance || 0;
                              
                              // Check if we have enough balance
                              if (currentBalance < totalCost) {
                                toast({ title: "Error", description: "Insufficient wallet balance", variant: "destructive" });
                                setBulkProcessing(false);
                                return;
                              }
                              
                              for (const recipient of parsed) {
                                const pkg = packages.find(p => p.network.toLowerCase() === bulkNetwork && p.size_gb === recipient.size);
                                if (!pkg) {
                                  results.push({ phone: recipient.phone, size: recipient.size || 0, status: "failed", error: "Package not found" });
                                  continue;
                                }
                                
                                const price = basePrices[pkg.id] ?? pkg.price;
                                
                                const bulkOrderId = newOrderId();
                                try {
                                  const debit = await debitOwnWallet({ ownerType: "subagent", ownerId: subagentStore.id, amount: Number(price), kind: "bulk_data_purchase", reference: bulkOrderId, note: `${bulkNetwork} bulk for ${recipient.phone}` });
                                  latestBalance = debit.balanceAfter;
                                  const { data: orderData, error: orderError } = await supabase.from("orders").insert({
                                    id: bulkOrderId,
                                    package_id: pkg.id,
                                    subagent_store_id: subagentStore.id,
                                    agent_store_id: subagentStore.agent_store_id,
                                    customer_number: recipient.phone,
                                    network: bulkNetwork,
                                    size_gb: recipient.size,
                                    amount: price,
                                    base_price: price,
                                    selling_price: price,
                                    profit: 0,
                                    payment_method: "wallet",
                                    status: "paid",
                                    fulfillment_status: "pending"
                                  }).select("id").single();
                                  
                                  if (orderError) { await refundFailedOrder(bulkOrderId); throw orderError; }
                                  
                                  // Trigger fulfillment for each order
                                  if (orderData?.id) {
                                    try {
                                      await supabase.functions.invoke("fulfill-order", {
                                        body: { order_id: orderData.id }
                                      });
                                    } catch (fulfillErr) {
                                      console.error("Fulfillment trigger error:", fulfillErr);
                                    }
                                  }
                                  
                                  results.push({ phone: recipient.phone, size: recipient.size || 0, status: "success" });
                                } catch (err: any) {
                                  results.push({ phone: recipient.phone, size: recipient.size || 0, status: "failed", error: err.message });
                                }
                              }
                              
                              if (latestBalance !== null) {
                                const finalBalance = latestBalance;
                                setSubagentStore(prev => prev ? { ...prev, wallet_balance: finalBalance } : prev);
                              }
                              
                              setBulkResults(results);
                              setBulkProcessing(false);
                              toast({ title: "Bulk Order Complete", description: `${results.filter(r => r.status === "success").length}/${results.length} orders created successfully.` });
                              fetchData();
                            }}
                          >
                            {bulkProcessing ? <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Processing...</> : <><Wallet className="h-4 w-4 mr-2" /> Pay with Wallet (GHC {totalCost.toFixed(2)})</>}
                          </Button>
                          <Button variant="outline" onClick={() => { setBulkRecipients(""); setBulkResults([]); setBulkGlobalSize(null); }}>
                            <RotateCcw className="h-4 w-4 mr-2" /> Clear
                          </Button>
                        </div>
                      </>
                    );
                  })()}
                </div>

                {/* Results */}
                {bulkResults.length > 0 && (
                  <div className="border-t pt-4">
                    <h4 className="font-semibold mb-3">Results</h4>
                    <div className="max-h-64 overflow-auto border rounded-lg">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Phone</TableHead>
                            <TableHead>Size</TableHead>
                            <TableHead>Status</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {bulkResults.map((r, i) => (
                            <TableRow key={i}>
                              <TableCell className="font-mono">{r.phone}</TableCell>
                              <TableCell>{r.size}GB</TableCell>
                              <TableCell>
                                <Badge variant={r.status === "success" ? "default" : "destructive"}>
                                  {r.status === "success" ? "Sent" : r.error || "Failed"}
                                </Badge>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                    <p className="text-sm text-muted-foreground mt-2">
                      Success: {bulkResults.filter(r => r.status === "success").length} | Failed: {bulkResults.filter(r => r.status === "failed").length}
                    </p>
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
                <div className="rounded-lg border border-primary/20 bg-primary/5 p-3">
                  <p className="mb-2 text-sm font-semibold">Storefront price visibility</p>
                  <div className="flex flex-wrap gap-4">
                    <label className="flex items-center gap-2 text-sm"><Switch checked={showAgentPrice} onCheckedChange={(value) => { setShowAgentPrice(value); void savePriceVisibility("show_agent_price", value); }} />Show Agent price</label>
                    <label className="flex items-center gap-2 text-sm"><Switch checked={showSubSubagentPrice} onCheckedChange={(value) => { setShowSubSubagentPrice(value); void savePriceVisibility("show_subsubagent_price", value); }} />Show Subagent price</label>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex gap-2 flex-wrap">
                    {[
                      { key: "mtn", label: "MTN" },
                      { key: "mtn_express", label: "MTN Express" },
                      { key: "airteltigo", label: "AirtelTigo" },
                      { key: "telecel", label: "Telecel" },
                      { key: "mtn_special", label: "MTN Special" },
                      { key: "telecel_special", label: "Telecel Special" },
                      { key: "mashup", label: "MTN MashUp" },
                    ].filter(({ key }) => !isSpecialNetwork(key) || packages.some(p => p.network === key)).map(({ key, label }) => (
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
                  <p className="font-semibold">USE Markup if you feel lazy and do not want to edit each GB price one by one {"\u{1F680}"} Markup Explanation (Remember to click save after applying markup)</p>
                  <p className="text-xs text-muted-foreground mt-2">Markup changes all your selling price for the selected network based on the percentage you want all the prices to be increase by. Markup is applied to the <strong>Base Price</strong> (agent&apos;s base price). For example, if Base Price = GHC 4.10, +10% gives GHC 4.51. After applying, you must click <strong>"Save Prices"</strong> to keep the changes. The markup affects only the currently selected network (<strong>{getNetworkLabel(networkFilter)}</strong>).</p>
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
                            const isMashupRow = isMashupPackageId(pkg.id);
                            const mashupMax = isMashupRow ? getMashupMaxStorePrice(costFromAgent, pkg.network) : undefined;
                            const savedPrice = subagentPrices[pkg.id];
                            const cur = editedPrices[pkg.id] ?? savedPrice ?? (isMashupRow ? getMashupDefaultStorePrice(costFromAgent, pkg.network) : costFromAgent);
                            const profit = Number(cur) - costFromAgent;
                            const isInvalid = editedPrices[pkg.id] !== undefined && editedPrices[pkg.id] < costFromAgent;
                            const hasSavedPrice = savedPrice !== undefined;
                            const isInactive = pkg.active === false;
                            return (
                              <TableRow key={pkg.id} className={isInactive ? "opacity-50" : ""}>
                                <TableCell className="font-display font-bold">{isSpecialNetwork(pkg.network) ? getPackageDisplayName(pkg) : `${pkg.size_gb}GB`}{isInactive && <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Not available</span>}</TableCell>
                                <TableCell className="text-muted-foreground">
                                  GHC {Number(costFromAgent).toFixed(2)}
                                </TableCell>
                                <TableCell>
                                  <div className="space-y-1">
                                    <Input 
                                      type="number" 
                                      step="0.01" 
                                      min={costFromAgent}
                                      max={mashupMax}
                                      value={cur} 
                                      onChange={e => handlePriceChange(pkg.id, e.target.value)} 
                                      className={`w-24 h-8 ${isInvalid ? "border-red-500" : hasSavedPrice && !editedPrices[pkg.id] ? "border-green-500" : ""}`}
                                    />
                                    {isInvalid && (
                                      <p className="text-xs text-red-500">Min: GHC {costFromAgent.toFixed(2)}</p>
                                    )}
                                    {mashupMax !== undefined && (
                                      <p className="text-xs text-muted-foreground">Max: GHC {mashupMax.toFixed(2)}</p>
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
                              No packages for {getNetworkLabel(networkFilter)}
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

          {/* SUB-SUBAGENTS */}
        <TabsContent value="sub-subagents" className="mt-0 space-y-6">
            {/* Send Notification to Sub-Subagents - AT THE TOP */}
            <Card className="border-orange-500/30 bg-orange-500/5">
              <CardHeader>
                <CardTitle className="font-display flex items-center gap-2">
                  <Bell className="h-5 w-5 text-orange-400" /> Send Notification to All Subagents
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground">Send a popup notification that all your subagents will see when they open their dashboard.</p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <Input
                    placeholder="Type your notification message..."
                    value={subSubagentNotificationMsg}
                    onChange={(e) => setSubSubagentNotificationMsg(e.target.value)}
                    className="flex-1"
                  />
                  <Button 
                    variant="hero" 
                    onClick={sendSubSubagentNotification} 
                    disabled={sendingSubSubagentNotification || !subSubagentNotificationMsg.trim()}
                  >
                    {sendingSubSubagentNotification ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Send className="h-4 w-4 mr-2" />}
                    Send
                  </Button>
                </div>
                {subSubagentNotifications.length > 0 && (
                  <div className="mt-4 space-y-2">
                    <p className="text-sm font-semibold">Recent Notifications Sent</p>
                    {subSubagentNotifications.slice(0, 3).map((n) => (
                      <div key={n.id} className="flex items-start justify-between p-3 bg-secondary/30 rounded-lg">
                        <div>
                          <p className="text-sm">{n.message}</p>
                          <p className="text-xs text-muted-foreground mt-1">{new Date(n.created_at).toLocaleString()}</p>
                        </div>
                        <Button variant="ghost" size="sm" onClick={() => deleteSubSubagentNotification(n.id)}>
                          <Trash2 className="h-4 w-4 text-red-400" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>


  <div id="subagent-orders" className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card className="border-border">
                <CardContent className="pt-6">
                  <p className="text-sm text-muted-foreground mb-2">Total Subagents</p>
                  <p className="text-3xl font-bold">{subSubagents.length}</p>
                </CardContent>
              </Card>
              <Card className="border-border">
                <CardContent className="pt-6">
                  <p className="text-sm text-muted-foreground mb-2">Profit from Subagents</p>
                  <p className="text-3xl font-bold text-green-400">GHC {subSubagentProfitForSubagent?.toFixed(2) || "0.00"}</p>
                </CardContent>
              </Card>
              <Card className="border-border">
                <CardContent className="pt-6">
                  <p className="text-sm text-muted-foreground mb-2">Total Orders from Subagents</p>
                  <p className="text-3xl font-bold text-blue-400">{subSubagentOrdersCount || 0}</p>
                </CardContent>
              </Card>
            </div>

            <Card className="border-border">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="font-display flex items-center gap-2">
                  <Users className="h-5 w-5" /> Your Subagents
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-4 mb-6">
                  <div className="flex items-start gap-3">
                    <div className="flex-1">
                      <p className="font-semibold text-blue-400 mb-2">Allow Subagent Registration</p>
                      <p className="text-sm text-muted-foreground mb-4">When enabled, a "Become a Subagent" button will appear on your storefront.</p>
                    </div>
                    <Switch 
                      checked={subagentStore?.allow_sub_subagent_registration || false}
                      onCheckedChange={async (checked) => {
                        try {
                          setSubagentStore(prev => prev ? { ...prev, allow_sub_subagent_registration: checked } : null);
                          const { error } = await supabase
                            .from('subagent_stores')
                            .update({ allow_sub_subagent_registration: checked })
                            .eq('id', subagentStore?.id);
                          if (error) throw error;
                          toast({ title: checked ? "Registration enabled" : "Registration disabled" });
                        } catch (error) {
                          console.error('Error updating sub-subagent setting:', error);
                          setSubagentStore(prev => prev ? { ...prev, allow_sub_subagent_registration: !checked } : null);
                          toast({ title: "Error", description: "Failed to update setting", variant: "destructive" });
                        }
                      }}
                    />
                  </div>
                </div>

                <SubSubagentsList
                  subagentStoreId={subagentStore?.id || ""}
                  subagentStoreName={subagentStore?.store_name || ""}
                  subSubagents={subSubagents}
                  onRefresh={async () => {
                    const { data } = await supabase
                      .from("sub_subagent_stores")
  .select(SUB_SUBAGENT_PUBLIC_COLUMNS)
  .eq("subagent_store_id", subagentStore?.id);
  if (data) setSubSubagents(await withStorePrivateDetails("sub_subagent", data as any[]));
                  }}
                />
              </CardContent>
            </Card>
        </TabsContent>

          {/* SUB-SUBAGENT PRICING */}
          {/* SUB-SUBAGENT PRICING */}
        <TabsContent value="sub-subagent-pricing" className="space-y-4 mt-0">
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
                      { key: "mtn_special", label: "MTN Special" },
                      { key: "telecel_special", label: "Telecel Special" },
                      { key: "mashup", label: "MTN MashUp" },
                    ].filter(({ key }) => !isSpecialNetwork(key) || packages.some(p => p.network === key)).map(({ key, label }) => (
                      <Button 
                        key={key} 
                        variant={subSubagentNetworkFilterForSubsub === key ? "hero" : "outline"} 
                        size="sm" 
                        onClick={() => setSubSubagentNetworkFilterForSubsub(key)}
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
                      value={subSubagentMarkupPercentForSubsub} 
                      onChange={e => setSubSubagentMarkupPercentForSubsub(e.target.value)} 
                      className="w-20 h-8 text-sm" 
                    />
                    <Button variant="outline" size="sm" onClick={applySubSubagentMarkupForSubsub}>
                      <Percent className="h-3 w-3 mr-1" /> Apply
                    </Button>
                  </div>
                  {Object.keys(subSubagentEditedSubSubPrices).length > 0 && (
                    <Button variant="hero" size="sm" onClick={saveSubSubagentPrices} disabled={savingSubSubSubagentPrices}>
                      <Save className="h-4 w-4 mr-1" />
                      {savingSubSubSubagentPrices ? "Saving..." : "Save Prices"}
                    </Button>
                  )}
                </div>
                <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-3 text-sm">
                  <p className="font-semibold">USE Markup if you feel lazy and do not want to edit each GB price one by one {"\u{1F680}"} Markup Explanation (Remember to click save after applying markup)</p>
                  <p className="text-xs text-muted-foreground mt-2">Markup changes all your prices to subagents for the selected network based on the percentage you want all the prices to be increase by. Markup is applied to the <strong>Base Price</strong> (your cost price). For example, if Base Price = GHC 4.10, +10% gives GHC 4.51. After applying, you must click <strong>"Save Prices"</strong> to keep the changes. The markup affects only the currently selected network (<strong>{getNetworkLabel(subSubagentNetworkFilterForSubsub)}</strong>).</p>
                </div>
                <p className="text-sm text-muted-foreground">Your profit = Your Subagent Price - Cost from Agent. Use markup to increase all prices by a % (based on cost).</p>
                {isLockedPricingNetwork(subSubagentNetworkFilterForSubsub) && (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
                    {getLockedPriceMessage(subSubagentNetworkFilterForSubsub)} {getLockedProfitDescription(subSubagentNetworkFilterForSubsub)}
                  </div>
                )}
                <Card className="border-border">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Size</TableHead>
                          <TableHead>Cost from Agent</TableHead>
                          <TableHead>Subagent Price</TableHead>
                          <TableHead>Profit</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {packages.filter(pkg => pkg.network === subSubagentNetworkFilterForSubsub).length > 0 ? (
                          packages.filter(pkg => pkg.network === subSubagentNetworkFilterForSubsub).map(pkg => {
                            const costFromAgent = basePrices[pkg.id] || pkg.price || 0;
                            const lockedMashupPrice = getMashupSubSubBase(pkg.id);
                            const isLocked = lockedMashupPrice !== undefined;
                            const savedPrice = isLocked ? lockedMashupPrice : subSubagentPrices[pkg.id];
                            const cur = isLocked ? lockedMashupPrice : (subSubagentEditedSubSubPrices[pkg.id] ?? savedPrice ?? costFromAgent);
                            const profit = cur - costFromAgent;
                            const isInvalid = subSubagentEditedSubSubPrices[pkg.id] !== undefined && subSubagentEditedSubSubPrices[pkg.id] < costFromAgent;
                            const hasSavedPrice = savedPrice !== undefined;
                            const isInactive = pkg.active === false;
                            return (
                              <TableRow key={pkg.id} className={isInactive ? "opacity-50" : ""}>
                                <TableCell className="font-display font-bold">{isSpecialNetwork(pkg.network) ? getPackageDisplayName(pkg) : `${pkg.size_gb}GB`}{isInactive && <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Not available</span>}</TableCell>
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
                                      readOnly={isLocked}
                                      aria-readonly={isLocked}
                                      title={isLocked ? getLockedPriceMessage(pkg.network) : undefined}
                                      onFocus={isLocked ? () => toast({ title: "Price locked", description: getLockedPriceMessage(pkg.network) }) : undefined}
                                      onChange={e => handleSubSubagentPriceChange(pkg.id, e.target.value)} 
                                      className={`w-24 h-8 ${isLocked ? "cursor-not-allowed bg-muted" : isInvalid ? "border-red-500" : hasSavedPrice && !subSubagentEditedSubSubPrices[pkg.id] ? "border-green-500" : ""}`}
                                    />
                                    {isLocked && (
                                      <p className="text-xs text-muted-foreground">Fixed price</p>
                                    )}
                                    {isInvalid && (
                                      <p className="text-xs text-red-500">Min: GHC {costFromAgent.toFixed(2)}</p>
                                    )}
                                    {hasSavedPrice && !subSubagentEditedSubSubPrices[pkg.id] && (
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
                              No packages for {getNetworkLabel(subSubagentNetworkFilterForSubsub)}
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

          {/* SETTINGS */}
        <TabsContent value="reports" className="mt-0 space-y-6">
  <ReportCenter reporterRole="subagent" />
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
                        {storeForm.show_ussd_on_storefront !== false ? "The USSD code (*365*778#) and your access code will be displayed on your storefront." : "USSD information will be hidden from your storefront."}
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

          {/* ─────────── AFA REGISTRATION PRICING ─────────── */}
          <TabsContent value="afa-pricing" className="mt-0 space-y-6">
            <SubagentAFAPriceManager />
          </TabsContent>

          {/* ───���─────── AFA REGISTRATIONS (all via this subagent) ────────��── */}
          <TabsContent value="afa-registrations" className="mt-0 space-y-6">
            <div>
              <h2 className="text-xl font-bold font-display flex items-center gap-2">
                <ClipboardList className="h-5 w-5 text-primary" />
                AFA Bundle Registrations
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                All AFA registrations made through your storefront and your subagents.
              </p>
            </div>
            {subagentStore && (
              <WalletAFARegistration
                kind="subagent"
                storeId={subagentStore.id}
                walletBalance={Number(subagentStore.wallet_balance ?? 0)}
              />
            )}
            {subagentStore && (
              <SubagentAFABundleRegistrations
                subagentStoreId={subagentStore.id}
                primaryColor={themeColors?.primaryColor || "#000000"}
              />
            )}
          </TabsContent>

          {/* ─────────── AFA REGISTRATION STATUS ────���────── */}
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

      <SourceInfoDialog
        open={sourceDialogOpen}
        onClose={() => setSourceDialogOpen(false)}
        info={sourceDialogInfo}
      />
      <SenderIdApprovedPopup />
      <ChatBot page="subagent-dashboard" />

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

export default SubagentDashboard;
