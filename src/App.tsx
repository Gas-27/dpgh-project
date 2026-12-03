import { lazy, Suspense, useState } from "react";
import { useParams, BrowserRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import GameHubDialog from "@/components/GameHubDialog";
import TournamentStartNotifier from "@/components/TournamentStartNotifier";
import { TooltipProvider } from "@/components/ui/tooltip";
import AuthGuard from "@/components/AuthGuard";
import { AuthProvider } from "@/hooks/useAuth";
import { DOMAINS } from "@/config/domains";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { PWAInstallPrompt } from "@/components/PWAInstallPrompt";
import { PWAIdentity } from "@/components/PWAIdentity";
import NotificationPrompt from "@/components/NotificationPrompt";
import ChatBot from "@/components/ChatBot";
import RouteSeoGuard from "@/components/RouteSeoGuard";
import SeoPageContent from "@/components/seo/SeoPageContent";
import SeoFooter from "@/components/seo/SeoFooter";
import RouteErrorBoundary from "@/components/RouteErrorBoundary";
import { ThemeProvider, ThemeToggle } from "@/components/ThemeProvider";
import SocialBoost from "./pages/SocialBoost";
import PaymentVerifier from "@/components/PaymentVerifier";
import ImpersonationBanner from "@/components/ImpersonationBanner";
import { isChunkLoadError, recoverFromStaleBundle } from "@/lib/chunkRecovery";
import {
  readCustomDomainSlug,
  STOREFRONT_SECTION_PATHS,
  SUBAGENT_SECTION_PATHS,
} from "@/lib/storefrontSectionRoutes";

// Wraps React.lazy so that a stale-deploy chunk failure (old bundle requesting
// chunk filenames that no longer exist -> server returns index.html with a
// text/html MIME type -> "Failed to fetch dynamically imported module") triggers
// a single automatic page reload instead of showing a blank screen. This removes
// the need for the user to manually refresh after a new deployment.
const lazyWithReload = (importer: () => Promise<{ default: React.ComponentType<any> }>) =>
  lazy(async () => {
    try {
      return await importer();
    } catch (error) {
      // Only reload once per window to avoid infinite reload loops
      if (isChunkLoadError(error) && (await recoverFromStaleBundle())) {
        // Never-resolving placeholder while the reload happens
        return await new Promise<{ default: React.ComponentType<any> }>(() => {});
      }
      throw error;
    }
  });

const ResetPassword = lazyWithReload(() => import("./pages/ResetPassword"));
const AuthCallback = lazyWithReload(() => import("./pages/AuthCallback"));
const Index = lazyWithReload(() => import("./pages/Index"));
const NotFound = lazyWithReload(() => import("./pages/NotFound"));
const Login = lazyWithReload(() => import("./pages/Login"));
const AdminLogin = lazyWithReload(() => import("./pages/AdminLogin"));
const Signup = lazyWithReload(() => import("./pages/Signup"));
const Packages = lazyWithReload(() => import("./pages/Packages"));
const AgentOnboarding = lazyWithReload(() => import("./pages/AgentOnboarding"));
const PendingApproval = lazyWithReload(() => import("./pages/PendingApproval"));
const AdminDashboard = lazyWithReload(() => import("./pages/AdminDashboard"));
const AgentDashboard = lazyWithReload(() => import("./pages/AgentDashboard"));
const AgentStorefront = lazyWithReload(() => import("./pages/AgentStorefront"));
const ProductDetail = lazyWithReload(() => import("./pages/ProductDetail"));
const PrivateSubscriptionCheckout = lazyWithReload(() => import("./pages/PrivateSubscriptionCheckout"));
const PublicServiceAccess = lazyWithReload(() => import("./pages/PublicServiceAccess"));
const BecomeAgent = lazyWithReload(() => import("./pages/BecomeAgent"));
const AgentRegistrationCallback = lazyWithReload(() => import("./pages/AgentRegistrationCallback"));
const SubagentDashboard = lazyWithReload(() => import("./pages/SubagentDashboard"));
const SubagentLogin = lazyWithReload(() => import("./pages/SubagentLogin"));
const SubSubagentLogin = lazyWithReload(() => import("./pages/SubSubagentLogin"));
const Impersonate = lazyWithReload(() => import("./pages/Impersonate"));
const SubagentStorefront = lazyWithReload(() => import("./pages/SubagentStorefront"));
const SubSubagentStorefront = lazyWithReload(() => import("./pages/SubSubagentStorefront"));
const SubagentRegistration = lazyWithReload(() => import("./pages/SubagentRegistration"));
const SubagentPaymentComplete = lazyWithReload(() => import("./pages/SubagentPaymentComplete"));
const SubagentApprovalPayment = lazyWithReload(() => import("./pages/SubagentApprovalPayment"));
const VerifySubagentPayment = lazyWithReload(() => import("./pages/VerifySubagentPayment"));
const SubSubagentDashboard = lazyWithReload(() => import("./pages/SubSubagentDashboard"));
const UserDashboard = lazyWithReload(() => import("./pages/UserDashboard"));
const SubAdminDashboard = lazyWithReload(() => import("./pages/SubAdminDashboard"));
const SubAdminLogin = lazyWithReload(() => import("./pages/SubAdminLogin"));

// SEO landing pages
const MtnDataBundles = lazyWithReload(() => import("./pages/seo/MtnDataBundles"));
const TelecelDataBundles = lazyWithReload(() => import("./pages/seo/TelecelDataBundles"));
const AirtelTigoDataBundles = lazyWithReload(() => import("./pages/seo/AirtelTigoDataBundles"));
const CheapDataBundlesGhana = lazyWithReload(() => import("./pages/seo/CheapDataBundlesGhana"));
const DataResellerAgent = lazyWithReload(() => import("./pages/seo/DataResellerAgent"));
const DataApiGhana = lazyWithReload(() => import("./pages/seo/DataApiGhana"));
const StreamingDataBundles = lazyWithReload(() => import("./pages/seo/StreamingDataBundles"));
const StudentDataBundles = lazyWithReload(() => import("./pages/seo/StudentDataBundles"));
const AirtimeTopUpGhana = lazyWithReload(() => import("./pages/seo/AirtimeTopUpGhana"));
 const PremiumSubscriptionPage = lazyWithReload(() => import("./pages/seo/PremiumSubscription"));
const GamesGhanaPage = lazyWithReload(() => import("./pages/seo/GamesGhana"));
const DataAgentBusiness = lazyWithReload(() => import("./pages/seo/DataAgentBusiness"));
const UssdDataServices = lazyWithReload(() => import("./pages/seo/UssdDataServices"));
const BeceResultsChecker = lazyWithReload(() => import("./pages/seo/BeceResultsChecker"));
const WassceResultsChecker = lazyWithReload(() => import("./pages/seo/WassceResultsChecker"));
const Guides = lazyWithReload(() => import("./pages/Guides"));
const GuidePage = lazyWithReload(() => import("./pages/GuidePage"));
const Blog = lazyWithReload(() => import("./pages/Blog"));
const BlogCheapestData2026 = lazyWithReload(() => import("./pages/blog/CheapestDataBundlesGhana2026"));
const BlogHowToBuyCheapData = lazyWithReload(() => import("./pages/blog/HowToBuyCheapDataBundlesGhana"));
const BlogDataResellerBusiness = lazyWithReload(() => import("./pages/blog/HowToStartDataResellerBusiness"));
const BlogStudentData = lazyWithReload(() => import("./pages/blog/BestDataBundlesStudentsGhana"));
const BlogStreamingData = lazyWithReload(() => import("./pages/blog/HowMuchDataStreamingUses"));
const EditorialArticle = lazyWithReload(() => import("./pages/EditorialArticle"));
// SEO landing pages — Phase 3
const BuyDataOnlineGhana = lazyWithReload(() => import("./pages/seo/BuyDataOnlineGhana"));
const WholesaleDataBundlesGhana = lazyWithReload(() => import("./pages/seo/WholesaleDataBundlesGhana"));
const InternetBundlesGhana = lazyWithReload(() => import("./pages/seo/InternetBundlesGhana"));
const BecomeSubAgent = lazyWithReload(() => import("./pages/seo/BecomeSubAgent"));
const AfaBundleGhana = lazyWithReload(() => import("./pages/seo/AfaBundleGhana"));
const DataBundlePricesGhana = lazyWithReload(() => import("./pages/seo/DataBundlePricesGhana"));
// Trust & legal pages
const About = lazyWithReload(() => import("./pages/About"));
const Contact = lazyWithReload(() => import("./pages/Contact"));
const PrivacyPolicy = lazyWithReload(() => import("./pages/PrivacyPolicy"));
const TermsOfService = lazyWithReload(() => import("./pages/TermsOfService"));
const RefundPolicy = lazyWithReload(() => import("./pages/RefundPolicy"));
const CookiePolicy = lazyWithReload(() => import("./pages/CookiePolicy"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 2, // Data is fresh for 2 minutes
      gcTime: 1000 * 60 * 10, // Cache for 10 minutes
      refetchOnWindowFocus: false, // Don't refetch on window focus
      retry: 1, // Only retry once on failure
    },
  },
});

const RouteLoader = () => (
  <div className="min-h-screen bg-background flex items-center justify-center">
    <div className="flex flex-col items-center gap-3">
      <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      <p className="text-muted-foreground text-sm">Loading...</p>
    </div>
  </div>
);

// Password-reset emails always link to the Supabase project's configured
// Site URL, which may not match the exact domain/path (e.g. "www" vs bare
// domain, or missing "/reset-password") the user actually requested the
// reset from. When that happens Supabase lands the recovery tokens on
// whatever page the Site URL points to instead of "/reset-password", so the
// reset form never mounts. This catcher runs on every page and forwards a
// recovery session to "/reset-password" regardless of where it landed.
const PasswordRecoveryRedirect = () => {
  const navigate = useNavigate();

  useEffect(() => {
    if (window.location.pathname !== "/reset-password" && window.location.hash.includes("type=recovery")) {
      navigate(`/reset-password${window.location.hash}`, { replace: true });
      return;
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" && window.location.pathname !== "/reset-password") {
        navigate("/reset-password", { replace: true });
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  return null;
};

// Quick redirect from old /store/:storeName to the subdomain
const RedirectToStoreSubdomain = () => {
  const { storeName } = useParams<{ storeName: string }>();
  useEffect(() => {
    if (storeName) {
      window.location.href = DOMAINS.getAgentStoreUrl(storeName);
    }
  }, [storeName]);
  return <RouteLoader />;
};

// Quick redirect from old /agent/:storeName to the subdomain
const RedirectToAgentSubdomain = () => {
  const { storeName } = useParams<{ storeName: string }>();
  useEffect(() => {
    if (storeName) {
      window.location.href = DOMAINS.getAgentStoreUrl(storeName);
    }
  }, [storeName]);
  return <RouteLoader />;
};

const CustomDomainResolver = () => {
  const navigate = useNavigate();
  const [status, setStatus] = useState<"loading" | "missing">("loading");

  useEffect(() => {
    let cancelled = false;
    const hostname = window.location.hostname.toLowerCase();
    const resolve = async () => {
      const { data, error } = await supabase.rpc("resolve_store_domain", { p_hostname: hostname });
      if (cancelled) return;
      if (error) {
        console.error("[v0] Custom domain resolution failed", { hostname, error });
        setStatus("missing");
        return;
      }
      let resolved = data as { store_kind?: string; store_name?: string; parent_store_name?: string } | null;
      if (!resolved?.store_name && hostname.startsWith("www.")) {
        const fallback = await supabase.rpc("resolve_store_domain", { p_hostname: hostname.slice(4) });
        resolved = fallback.data as { store_kind?: string; store_name?: string; parent_store_name?: string } | null;
      }
      if (!resolved?.store_name) {
        // Pending domain purchases still belong to a storefront and should remain usable
        // while DNS/provider verification is being completed.
        const { data: pendingDomain } = await supabase
          .from("domain_purchases")
          .select("store_kind, store_id, agent_store_id")
          .ilike("domain", hostname)
          .in("status", ["pending", "active", "verified"])
          .maybeSingle();
        const storeId = pendingDomain?.store_id || pendingDomain?.agent_store_id;
        const kind = pendingDomain?.store_kind || "agent";
        if (storeId && kind === "subsubagent") {
          const { data: store } = await (supabase as any)
            .from("public_sub_subagent_stores")
            .select("store_name, subagent_store_id")
            .eq("id", storeId)
            .maybeSingle();
          const { data: parentStore } = store?.subagent_store_id
            ? await supabase.from("subagent_stores").select("store_name").eq("id", store.subagent_store_id).maybeSingle()
            : { data: null };
          const parent = parentStore?.store_name;
          if (store?.store_name && parent) {
            resolved = { store_kind: "subsubagent", store_name: store.store_name, parent_store_name: parent };
          }
        } else if (storeId) {
          const { data: store } = await supabase
            .from(kind === "subagent" ? "subagent_stores" : "agent_stores")
            .select("store_name")
            .eq("id", storeId)
            .maybeSingle();
          if (store?.store_name) {
            resolved = { store_kind: kind, store_name: store.store_name };
          }
        }
      }
      if (!resolved?.store_name) {
        setStatus("missing");
        return;
      }
      const sectionSlug = readCustomDomainSlug();
      const sectionSuffix = sectionSlug ? `/${sectionSlug}` : "";
      if (resolved.store_kind === "subsubagent" && resolved.parent_store_name) {
        navigate(`/__custom/subsubagent/${encodeURIComponent(resolved.parent_store_name)}/${encodeURIComponent(resolved.store_name)}${sectionSuffix}`, { replace: true });
        return;
      }
      navigate(`/__custom/${resolved.store_kind === "subagent" ? "subagent" : "agent"}/${encodeURIComponent(resolved.store_name)}${sectionSuffix}`, { replace: true });
    };
    void resolve();
    return () => { cancelled = true; };
  }, [navigate]);

  if (status === "missing") return <NotFound />;
  return <RouteLoader />;
};

const ExternalRedirect = ({ baseUrl }: { baseUrl: string }) => {
  useEffect(() => {
    window.location.replace(`${baseUrl}${window.location.pathname}${window.location.search}${window.location.hash}`);
  }, [baseUrl]);
  return <RouteLoader />;
};

const App = () => {
  const hostname = window.location.hostname.toLowerCase();

  useEffect(() => {
    document.title = "Buy MTN, Telecel & AirtelTigo Data Bundles Instantly";
  }, [hostname]);

  // Determine if we are on a subdomain of datastores.shop or agentsstore.shop
  const isAgentSubdomain = hostname.endsWith(`.${DOMAINS.AGENT_STORE}`) && hostname !== DOMAINS.AGENT_STORE;
  const isSubagentDomain = hostname === DOMAINS.SUBAGENT_STORE || 
                           hostname === `www.${DOMAINS.SUBAGENT_STORE}` ||
                           hostname.endsWith(`.${DOMAINS.SUBAGENT_STORE}`);
  const isKnownAppHost = hostname === "dataplug.store" || hostname === "www.dataplug.store" || hostname === "justbuygh.com" || hostname === "www.justbuygh.com" || hostname === DOMAINS.AGENT_STORE || hostname === `www.${DOMAINS.AGENT_STORE}` || hostname === DOMAINS.SUBAGENT_STORE || hostname === `www.${DOMAINS.SUBAGENT_STORE}` || hostname === "localhost" || hostname === "127.0.0.1" || hostname.endsWith(".vercel.app") || hostname.endsWith(".vercel.sh") || hostname.endsWith(".vercel.run") || hostname.endsWith(".vusercontent.net") || hostname.endsWith(".lite.vusercontent.net");
  const isCustomDomain = !isKnownAppHost && !isAgentSubdomain && !isSubagentDomain;

return (
  <ThemeProvider>
  <ThemeToggle />
  <QueryClientProvider client={queryClient}>
      <TooltipProvider>
          <Toaster />
        <Sonner />
        <NotificationPrompt />
        <GameHubDialog />
        <TournamentStartNotifier />
        <BrowserRouter>
          <PWAInstallPrompt />
          <PWAIdentity />
          <RouteSeoGuard />
          <PaymentVerifier />
          <AuthProvider>
            <PasswordRecoveryRedirect />
            <ImpersonationBanner />
            <RouteErrorBoundary>
            <Suspense fallback={<RouteLoader />}>
              {isCustomDomain ? (
                <Routes>
                  <Route path="/" element={<CustomDomainResolver />} />
                  <Route path="/become-agent" element={<BecomeAgent />} />
                  <Route path="/gamehub" element={<CustomDomainResolver />} />
                  <Route path="/gamehub/:gameId" element={<CustomDomainResolver />} />
                  <Route path="/subagent-payment-complete" element={<SubagentPaymentComplete />} />
                  <Route
                    path="/subagent-dashboard"
                    element={
                      <AuthGuard requiredRole="subagent">
                        <SubagentDashboard />
                      </AuthGuard>
                    }
                  />
                  <Route path="/__custom/agent/:storeName" element={<AgentStorefront />} />
                  <Route path="/__custom/agent/:storeName/gamehub" element={<AgentStorefront />} />
                  <Route path="/__custom/agent/:storeName/gamehub/:gameId" element={<AgentStorefront />} />
                  {STOREFRONT_SECTION_PATHS.map((section) => (
                    <Route key={`custom-agent-${section}`} path={`/__custom/agent/:storeName/${section}`} element={<AgentStorefront />} />
                  ))}
                  {STOREFRONT_SECTION_PATHS.map((section) => (
                    <Route key={`custom-subagent-${section}`} path={`/__custom/subagent/:storeName/${section}`} element={<SubagentStorefront />} />
                  ))}
                  {STOREFRONT_SECTION_PATHS.map((section) => (
                    <Route key={`custom-subsubagent-${section}`} path={`/__custom/subsubagent/:subagentStoreName/:subSubagentStoreName/${section}`} element={<SubSubagentStorefront />} />
                  ))}
                  <Route path="/__custom/subagent/:storeName" element={<SubagentStorefront />} />
                  <Route path="/__custom/subagent/:storeName/gamehub" element={<SubagentStorefront />} />
                  <Route path="/__custom/subagent/:storeName/gamehub/:gameId" element={<SubagentStorefront />} />
                  <Route path="/__custom/subsubagent/:subagentStoreName/:subSubagentStoreName" element={<SubSubagentStorefront />} />
                  <Route path="/__custom/subsubagent/:subagentStoreName/:subSubagentStoreName/gamehub" element={<SubSubagentStorefront />} />
                  <Route path="/__custom/subsubagent/:subagentStoreName/:subSubagentStoreName/gamehub/:gameId" element={<SubSubagentStorefront />} />
                  <Route path="/marketplace/product/:productId/:slug" element={<ProductDetail />} />
                  <Route path="/marketplace/product/:productId" element={<ProductDetail />} />
                  <Route path="/private-subscription/:serviceId" element={<PrivateSubscriptionCheckout />} />
                  <Route path="/service-access/:serviceId" element={<PublicServiceAccess />} />
                  <Route path="*" element={<CustomDomainResolver />} />
                </Routes>
              ) : isSubagentDomain ? (
                // agentsstore.shop - Subagent domain with separate routing
                <Routes>
                  {/* Specific routes BEFORE catch-all routes */}
                  <Route path="/" element={<SubagentLogin />} />
                  <Route path="/login" element={<SubagentLogin />} />
                  <Route path="/sub-subagent-login" element={<SubSubagentLogin />} />
                  <Route path="/subagent-payment-complete" element={<SubagentPaymentComplete />} />
                  <Route path="/reset-password" element={<ResetPassword />} />
                  <Route path="/auth/callback" element={<AuthCallback />} />
                  <Route path="/impersonate" element={<Impersonate />} />
                  <Route
                    path="/dashboard"
                    element={
                      <AuthGuard requiredRole="subagent">
                        <SubagentDashboard />
                      </AuthGuard>
                    }
                  />
                  <Route
                    path="/sub-subagent-dashboard"
                    element={
                      <AuthGuard>
                        <SubSubagentDashboard />
                      </AuthGuard>
                    }
                  />
                  <Route
                    path="/agent"
                    element={
                      <AuthGuard requiredRole="agent">
                        <AgentDashboard />
                      </AuthGuard>
                    }
                  />
                  {/* Account paths that live on the main site must never fall through to the storefront catch-all. */}
                  {["/pending-approval", "/agent-onboarding", "/user-dashboard", "/only-admin/log.in", "/sub-admin-login", "/sub-admin", "/signup", "/become-agent"].map((path) => (
                    <Route key={`main-site-${path}`} path={path} element={<ExternalRedirect baseUrl="https://dataplug.store" />} />
                  ))}
                  {/* Product pages must be declared before storefront catch-all routes. */}
                  <Route path="/marketplace/product/:productId/:slug" element={<ProductDetail />} />
                  <Route path="/marketplace/product/:productId" element={<ProductDetail />} />
                  <Route path="/private-subscription/:serviceId" element={<PrivateSubscriptionCheckout />} />
                  <Route path="/service-access/:serviceId" element={<PublicServiceAccess />} />
                  {/* Catch-all routes for storefronts */}
                  <Route path="/gamehub" element={<SubagentLogin />} />
                  <Route path="/gamehub/:gameId" element={<SubagentLogin />} />
                  <Route path="/:subagentStoreName/store/:subSubagentStoreName/gamehub" element={<SubSubagentStorefront />} />
                  <Route path="/:subagentStoreName/store/:subSubagentStoreName/gamehub/:gameId" element={<SubSubagentStorefront />} />
                  <Route path="/:storeName/gamehub" element={<SubagentStorefront />} />
                  <Route path="/:storeName/gamehub/:gameId" element={<SubagentStorefront />} />
                  {STOREFRONT_SECTION_PATHS.map((section) => (
                    <Route key={`subsubagent-${section}`} path={`/:subagentStoreName/store/:subSubagentStoreName/${section}`} element={<SubSubagentStorefront />} />
                  ))}
                  {SUBAGENT_SECTION_PATHS.map((section) => (
                    <Route key={`subagent-${section}`} path={`/:storeName/${section}`} element={<SubagentStorefront />} />
                  ))}
                  <Route path="/:subagentStoreName/store/:subSubagentStoreName" element={<SubSubagentStorefront />} />
                  <Route path="/:storeName" element={<SubagentStorefront />} />
                  <Route path="*" element={<NotFound />} />
                </Routes>
              ) : isAgentSubdomain ? (
                // 🎯 On any agent subdomain, keep product pages reachable before the storefront fallback.
                <Routes>
                  <Route path="/become-agent" element={<BecomeAgent />} />
                  <Route path="/store/:storeName/product/:productId" element={<ProductDetail />} />
                  <Route path="/marketplace/product/:productId/:slug" element={<ProductDetail />} />
                  <Route path="/marketplace/product/:productId" element={<ProductDetail />} />
                  <Route path="/private-subscription/:serviceId" element={<PrivateSubscriptionCheckout />} />
                  <Route path="/service-access/:serviceId" element={<PublicServiceAccess />} />
                  <Route path="/subagent-payment-complete" element={<SubagentPaymentComplete />} />
                  <Route
                    path="/subagent-dashboard"
                    element={
                      <AuthGuard requiredRole="subagent">
                        <SubagentDashboard />
                      </AuthGuard>
                    }
                  />
                  <Route path="*" element={<AgentStorefront />} />
                </Routes>
              ) : (
                // 🌐 On the main datastores.shop domain, use normal routes
                <Routes>
                  <Route path="/" element={<Index />} />
                  <Route path="/gamehub" element={<Index />} />
                  <Route path="/gamehub/:gameId" element={<Index />} />
                  <Route path="/login" element={<Login />} />
                  <Route path="/signup" element={<Signup />} />
                  <Route path="/become-agent" element={<Signup />} />
                  <Route path="/only-admin/log.in" element={<AdminLogin />} />
                  <Route path="/packages" element={<Packages />} />
                  <Route path="/products" element={<Packages />} />
                  <Route path="/afa-bundles" element={<Packages />} />
                  <Route path="/instant-data" element={<Packages />} />
                  <Route path="/services" element={<Packages />} />
                  <Route path="/subscription" element={<Packages />} />
                  <Route path="/bulk-orders" element={<Packages />} />
                  <Route path="/bulk-sms" element={<Packages />} />
 <Route path="/social-boost" element={<SocialBoost />} />
                  <Route path="/agent-onboarding" element={<AgentOnboarding />} />
                  <Route path="/pending-approval" element={<PendingApproval />} />
                  {/* Old paths – redirect to subdomain */}
                  <Route path="/store/:storeName/product/:productId" element={<ProductDetail />} />
                  <Route path="/marketplace/product/:productId/:slug" element={<ProductDetail />} />
                  <Route path="/marketplace/product/:productId" element={<ProductDetail />} />
                  <Route path="/private-subscription/:serviceId" element={<PrivateSubscriptionCheckout />} />
                  <Route path="/service-access/:serviceId" element={<PublicServiceAccess />} />
                  <Route path="/agent/:storeName" element={<RedirectToAgentSubdomain />} />
                  <Route path="/reset-password" element={<ResetPassword />} />
                  <Route path="/auth/callback" element={<AuthCallback />} />
                  <Route path="/agent-registration-callback" element={<AgentRegistrationCallback />} />
                  <Route path="/subagent-registration/:agentStoreId" element={<SubagentRegistration />} />
                  <Route path="/sub-subagent-registration/:subagentStoreId" element={<SubagentRegistration />} />
                  <Route path="/subagent-payment-complete" element={<SubagentPaymentComplete />} />
                  <Route path="/subagent-approval-payment" element={<SubagentApprovalPayment />} />
                  <Route path="/verify-subagent-payment" element={<VerifySubagentPayment />} />
                  <Route path="/sub-admin-login" element={<SubAdminLogin />} />
                  <Route
                    path="/sub-admin"
                    element={
                      <AuthGuard requiredRole="sub_admin">
                        <SubAdminDashboard />
                      </AuthGuard>
                    }
                  />
                  <Route
                    path="/admin-only"
                    element={
                      <AuthGuard requiredRole="admin">
                        <AdminDashboard />
                      </AuthGuard>
                    }
                  />
                  <Route
                    path="/agent"
                    element={
                      <AuthGuard requiredRole="agent">
                        <AgentDashboard />
                      </AuthGuard>
                    }
                  />
                  <Route
                    path="/user-dashboard"
                    element={
                      <AuthGuard>
                        <UserDashboard />
                      </AuthGuard>
                    }
                  />
                  <Route
                    path="/subagent-dashboard"
                    element={
                      <AuthGuard requiredRole="subagent">
                        <SubagentDashboard />
                      </AuthGuard>
                    }
                  />
                  <Route
                    path="/agent-dashboard"
                    element={
                      <AuthGuard requiredRole="subagent">
                        <SubagentDashboard />
                      </AuthGuard>
                    }
                  />
                  <Route
                    path="/dashboard"
                    element={
                      <AuthGuard requiredRole="subagent">
                        <SubagentDashboard />
                      </AuthGuard>
                    }
                  />
                  {/* SEO landing pages */}
                  <Route path="/mtn-data-bundles" element={<MtnDataBundles />} />
                  <Route path="/telecel-data-bundles" element={<TelecelDataBundles />} />
                  <Route path="/airteltigo-data-bundles" element={<AirtelTigoDataBundles />} />
                  <Route path="/cheap-data-bundles-ghana" element={<CheapDataBundlesGhana />} />
                  <Route path="/data-reseller-agent-ghana" element={<DataResellerAgent />} />
                  <Route path="/data-api-ghana" element={<DataApiGhana />} />
                  {/* SEO landing pages — Phase 2 */}
                  <Route path="/streaming-data-bundles-ghana" element={<StreamingDataBundles />} />
                  <Route path="/student-data-bundles-ghana" element={<StudentDataBundles />} />
                  <Route path="/airtime-top-up-ghana" element={<AirtimeTopUpGhana />} />
                  <Route path="/premium-subscription" element={<PremiumSubscriptionPage />} />
 <Route path="/games" element={<GamesGhanaPage />} />
                  <Route path="/data-agent-business-ghana" element={<DataAgentBusiness />} />
                  <Route path="/ussd-data-services-ghana" element={<UssdDataServices />} />
                  <Route path="/bece-results-checker" element={<BeceResultsChecker />} />
                  <Route path="/wassce-results-checker" element={<WassceResultsChecker />} />
                  {/* Blog */}
                  <Route path="/guides" element={<Guides />} />
                  <Route path="/guides/:slug" element={<GuidePage />} />
                  <Route path="/blog" element={<Blog />} />
                  <Route path="/blog/cheapest-data-bundles-ghana-2026" element={<BlogCheapestData2026 />} />
                  <Route path="/blog/how-to-buy-cheap-data-bundles-ghana" element={<BlogHowToBuyCheapData />} />
                  <Route path="/blog/how-to-start-data-reseller-business-ghana" element={<BlogDataResellerBusiness />} />
                  <Route path="/blog/best-data-bundles-for-students-ghana" element={<BlogStudentData />} />
                  <Route path="/blog/how-much-data-does-streaming-use-ghana" element={<BlogStreamingData />} />
  <Route path="/blog/:slug" element={<EditorialArticle />} />
                  {/* SEO landing pages — Phase 3 */}
                  <Route path="/buy-data-online-ghana" element={<BuyDataOnlineGhana />} />
                  <Route path="/wholesale-data-bundles-ghana" element={<WholesaleDataBundlesGhana />} />
                  <Route path="/internet-bundles-ghana" element={<InternetBundlesGhana />} />
                  <Route path="/become-sub-agent" element={<BecomeSubAgent />} />
                  <Route path="/afa-bundle-ghana" element={<AfaBundleGhana />} />
                  <Route path="/data-bundle-prices-ghana" element={<DataBundlePricesGhana />} />
                  {/* Trust & legal pages */}
                  <Route path="/about" element={<About />} />
                  <Route path="/contact" element={<Contact />} />
                  <Route path="/privacy-policy" element={<PrivacyPolicy />} />
                  <Route path="/terms" element={<TermsOfService />} />
                  <Route path="/refund-policy" element={<RefundPolicy />} />
                  <Route path="/cookie-policy" element={<CookiePolicy />} />
                  <Route path="*" element={<NotFound />} />
                </Routes>
              )}
            </Suspense>
            {!isCustomDomain && (
              <Suspense fallback={null}>
                <SeoPageContent />
                <SeoFooter />
              </Suspense>
            )}
            </RouteErrorBoundary>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ThemeProvider>
  );
};

export default App;
