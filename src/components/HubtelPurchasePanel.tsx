"use client";

import { useEffect, useState } from "react";
import { scrubProviderNames } from "@/lib/scrubProviderNames";
import { toHubtelBillService, verifyHubtelMsisdn } from "@/services/hubtelService";
import { getKorbaDataBundles, lookupKorbaUtility, purchaseWithKorba, registerKorbaMeter } from "@/services/korbaService";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { assertNumbersNotBlocked } from "@/lib/assertNumbersNotBlocked";
import { checkWalletPurchase } from "@/lib/walletCheck";
import { getFriendlyBlockedMessage } from "@/lib/blockedMessages";

type Mode = "instant" | "services";
type InstantProduct = "data" | "airtime";
type ServiceCategory = "electricity" | "water" | "tv";

const networks = [
  { value: "MTN", label: "MTN", tone: "bg-yellow-400 text-slate-950" },
  { value: "TELECEL", label: "Telecel", tone: "bg-red-600 text-white" },
  { value: "AIRTELTIGO", label: "AirtelTigo", tone: "bg-blue-700 text-white" },
];

const networkBundles: Record<string, { name: string; price: string; value?: string }[]> = {};
  /* Live normal-data bundles are loaded from the connected service. */
/*
  MTN: [
    ["Midnight 2.01GB", "₵1.00"],
    ["Video 158.05MB", "₵1.00"],
    ["Social Media 82.57MB", "₵1.00"],
    ["Kokrokoo 460.1MB, 5am to 8am", "₵1.22"],
    ["Midnight 4.02GB", "₵2.00"],
    ["Midnight 5.03GB", "₵2.50"],
    ["406.89MB", "₵3.00"],
    ["Midnight 8.48GB", "₵3.00"],
    ["Video 790.25MB", "₵5.00"],
    ["Social Media 412.85MB", "₵5.00"],
    ["837.55MB", "₵10.00"],
    ["Video 1.54GB", "₵10.00"],
    ["Social Media 825.7MB", "₵10.00"],
    ["1.39GB", "₵20.00"],
    ["Social Media 1.61GB", "₵20.00"],
    ["2.78GB", "₵40.00"],
    ["Video 6.17GB", "₵40.00"],
    ["4.17GB", "₵60.00"],
    ["Video 9.26GB", "₵60.00"],
    ["Social Media 4.84GB", "₵60.00"],
    ["5.56GB", "₵80.00"],
    ["9.17GB", "₵100.00"],
    ["Social Media 8.06GB", "₵100.00"],
    ["11.00GB", "₵120.00"],
    ["13.75GB", "₵150.00"],
    ["30.87GB", "₵200.00"],
    ["Video 30.87GB", "₵200.00"],
    ["38.59GB", "₵250.00"],
    ["Video 38.59GB", "₵250.00"],
    ["92.75GB", "₵300.00"],
    ["Video 46.30GB", "₵300.00"],
    ["Social Media 24.19GB", "₵300.00"],
    ["108.21GB", "₵350.00"],
    ["Video 54.02GB", "₵350.00"],
    ["217.34GB", "₵399.00"],
    ["Social Media 32.17GB", "₵399.00"],
    ["Video 77.17GB", "₵500.00"],
  ].map(([name, price]) => ({ name, price })),
  TELECEL: [
    ["No Expiry - 22.29MB", "₵0.50"],
    ["No Expiry - 50.14MB", "₵1.00"],
    ["1 Hour - 440MB", "₵1.00"],
    ["No Expiry - 111.43MB", "₵2.00"],
    ["No Expiry (12am - 5am) - 3.85GB", "₵2.00"],
    ["1 Hour - 1.1GB", "₵2.00"],
    ["No Expiry (12am - 5am) - 9.9GB", "₵3.00"],
    ["1 day - 445.72MB", "₵3.00"],
    ["No Expiry - 557.15MB", "₵5.00"],
    ["3 days - 780MB", "₵5.00"],
    ["No Expiry - 891.44MB", "₵10.00"],
    ["5 days - 1.14GB", "₵10.00"],
    ["15 days - 1GB", "₵10.00"],
    ["5 days - 2.0GB", "₵15.00"],
    ["No Expiry - 1.71GB", "₵20.00"],
    ["30 days - 2.51GB", "₵20.00"],
    ["5 days - 2.62GB", "₵20.00"],
    ["15 days - 5.13GB", "₵43.50"],
    ["No Expiry - 4.56GB", "₵50.00"],
    ["30 days - 6.27GB", "₵50.00"],
    ["No Expiry - 10.27GB", "₵100.00"],
    ["30 days - 13.12GB", "₵100.00"],
    ["No Expiry - 34.2GB", "₵200.00"],
    ["30 days - 39.93GB", "₵200.00"],
    ["No Expiry - 102.7GB", "₵300.00"],
    ["30 days - 114.1GB", "₵300.00"],
    ["No Expiry - 259.3GB", "₵400.00"],
    ["30 days - 269.7GB", "₵400.00"],
  ].map(([name, price]) => ({ name, price })),
  AIRTELTIGO: [
    ["51MB", "₵1.00"],
    ["111MB", "₵2.00"],
    ["26mins 40MB", "₵2.00"],
    ["390MB", "₵3.00"],
    ["Kokoo 446MB (GHS3-1Day(s))", "₵3.00"],
    ["557MB", "₵5.00"],
    ["66mins 120MB", "₵5.00"],
    ["Kokoo 780MB (GHS5-3Day(s))", "₵5.00"],
    ["Kokoo 1GB (GHS6-2Day(s))", "₵6.00"],
    ["891MB", "₵10.00"],
    ["138mins 260MB", "₵10.00"],
    ["Kokoo 1.1GB (GHS10-5Day(s))", "₵10.00"],
    ["Kokoo 1.2GB (GHS11-2Day(s))", "₵11.00"],
    ["210mins 400MB", "₵15.00"],
    ["Kokoo 2GB (GHS15-4Day(s))", "₵15.00"],
    ["1.7GB", "₵20.00"],
    ["280mins 500MB", "₵20.00"],
    ["Kokoo 2.5GB (GHS20-5Day(s))", "₵20.00"],
    ["450mins 1GB", "₵30.00"],
    ["4.5GB", "₵50.00"],
    ["600mins 2.4GB", "₵50.00"],
    ["Kokoo 6.1GB (GHS50-15Day(s))", "₵50.00"],
    ["XXL 12.8GB", "₵99.00"],
    ["10GB", "₵100.00"],
    ["33.4GB", "₵200.00"],
    ["XXL 39GB", "₵200.00"],
    ["100.3GB", "₵300.00"],
    ["117GB", "₵350.00"],
    ["XXL Pack 130.4GB", "₵350.00"],
    ["253.3GB", "₵400.00"],
  ].map(([name, price]) => ({ name, price })),
};
*/
const services = {
  electricity: ["ECG"],
  water: ["Ghana Water"],
  tv: ["DStv", "GOtv", "StarTimes", "Telecel Postpaid"],
};

const tvProviders = ["dstv", "gotv", "startimes"] as const;
type TvProvider = (typeof tvProviders)[number];
const tvProviderLabels: Record<TvProvider, string> = {
  dstv: "DStv",
  gotv: "GOtv",
  startimes: "StarTimes",
};

function readUtilityLookup(response: unknown) {
  const record = (response ?? {}) as Record<string, unknown>;
  const resultRoot = (record.results || record.result || record) as Record<string, unknown>;
  const dataValue = resultRoot.data || record.data || resultRoot;
  const data = ((Array.isArray(dataValue) ? dataValue[0] : dataValue) ?? {}) as Record<string, unknown>;
  const name = record.customer_name ?? record.customerName ?? data.customer_name ?? data.customerName ?? data.nameOnMeter ?? data.account_name ?? data.accountName ?? data.registered_name ?? data.name;
  const detail = record.detail ?? data.display ?? data.description ?? data.package_name ?? data.bouquet ?? data.account_type ?? data.service_name;
  const meterId = record.meter_id ?? record.meterId ?? data.meter_id ?? data.meterId ?? data.customer_id ?? data.customerId ?? data.account_id ?? data.accountId ?? data.id;
  const physicalMeter = record.meter_number ?? record.meterNumber ?? data.meter_number ?? data.meterNumber;
  const meterCategory = record.meter_category ?? record.meterCategory ?? data.meter_category ?? data.meterCategory;
  const sessionId = record.session_id ?? record.sessionId ?? data.session_id ?? data.sessionId ?? data.token ?? data.reference;
  const phoneMasked = record.phone_masked ?? data.phone_masked;
  return { name, detail, meterId, physicalMeter, meterCategory, sessionId, phoneMasked };
}

// A decoder number only belongs to one TV provider. When it does not verify
// against the selected provider, check the others so the customer is told which
// one to pick instead of buying the wrong package.
async function detectOtherTvProvider(selected: string, decoderNumber: string): Promise<TvProvider | null> {
  const matches = await Promise.all(
    tvProviders
      .filter((provider) => provider !== selected)
      .map(async (provider) => {
        try {
          const result = readUtilityLookup(
            await lookupKorbaUtility({ productType: provider, accountNumber: decoderNumber, decoderNumber }),
          );
          return result.name ? provider : null;
        } catch {
          return null;
        }
      }),
  );
  return matches.find((provider): provider is TvProvider => provider !== null) ?? null;
}

export default function HubtelPurchasePanel({
  mode,
  orderId,
  walletOnly = false,
  walletBalance = 0,
  ownerType,
  ownerId,
  purchaseSource = "dashboard",
  }: {
  mode: Mode;
  orderId?: string;
  walletOnly?: boolean;
  walletBalance?: number;
  ownerType?: string;
  ownerId?: string;
  purchaseSource?: "dashboard" | "storefront";
  }) {
  const { toast } = useToast();
  const [instantProduct, setInstantProduct] = useState<InstantProduct>("data");
  const [network, setNetwork] = useState("MTN");
  const [serviceCategory, setServiceCategory] =
    useState<ServiceCategory>("electricity");
  const [service, setService] = useState("ECG Prepaid");
  const [amount, setAmount] = useState("");
  const [selectedInstantItem, setSelectedInstantItem] = useState<{
    label: string;
    amount: string;
    value?: string;
  } | null>(null);
  const [liveBundles, setLiveBundles] = useState<
    Record<string, { name: string; category: string; price: string; value: string }[]>
  >({});
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [customAirtimeAmount, setCustomAirtimeAmount] = useState("");
  const [phone, setPhone] = useState("");
  const [phoneMasked, setPhoneMasked] = useState("");
  const [account, setAccount] = useState("");
  const [busy, setBusy] = useState(false);
  const [verifiedName, setVerifiedName] = useState<string | null>(null);
  const [verifyingName, setVerifyingName] = useState(false);
  const [verificationError, setVerificationError] = useState<string | null>(
    null,
  );
  const [billAccountName, setBillAccountName] = useState<string | null>(null);
  const [billAccountDetail, setBillAccountDetail] = useState<string | null>(
    null,
  );
  const [billSessionId, setBillSessionId] = useState<string | null>(null);
  const [billLookupLoading, setBillLookupLoading] = useState(false);
  const [otherTvProvider, setOtherTvProvider] = useState<TvProvider | null>(null);
  const [meterName, setMeterName] = useState("");
  const [meterCategory, setMeterCategory] = useState<"PREPAID" | "POSTPAID">("PREPAID");
  const [registeredMeterId, setRegisteredMeterId] = useState("");
  const [meterRegistrationLoading, setMeterRegistrationLoading] = useState(false);
  const [meterRegistrationOpen, setMeterRegistrationOpen] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reference = params.get("reference") || params.get("trxref");
    if (purchaseSource === "storefront" && reference) {
      setPaymentSuccess(true);
    }
  }, [purchaseSource]);

  const normalizedPhone = phone.replace(/\D/g, "");
  const detectedNetwork = normalizedPhone.startsWith("0")
    ? (
        {
          "024": "MTN",
          "025": "MTN",
          "053": "MTN",
          "054": "MTN",
          "055": "MTN",
          "059": "MTN",
          "020": "TELECEL",
          "050": "TELECEL",
          "026": "AIRTELTIGO",
          "027": "AIRTELTIGO",
          "056": "AIRTELTIGO",
          "057": "AIRTELTIGO",
        } as Record<string, string>
      )[normalizedPhone.slice(0, 3)] || null
    : null;

  useEffect(() => {
    let cancelled = false;
    if (mode !== "instant" || instantProduct !== "data") {
      return;
    }
    setCatalogLoading(true);
    setCatalogError(null);
  setLiveBundles((current) => ({ ...current, [network]: [] }));
  const catalogNetwork = network.toLowerCase() === "airteltigo" ? "airteltigo" : network.toLowerCase();
  supabase
  .from("network_bundle_catalog" as any)
  .select("category,name,short_name,product_id,amount")
  .eq("network", catalogNetwork)
  .eq("active", true)
  .order("amount", { ascending: true })
  .then(({ data: catalogRows, error: catalogQueryError }) => {
  if (catalogRows?.length && !catalogQueryError) {
    setCatalogLoading(false);
    setLiveBundles((current) => ({
      ...current,
      [network]: catalogRows.map((row) => ({
        name: row.name,
        category: row.category,
        price: `₵${Number(row.amount).toFixed(2)}`,
        value: row.product_id,
      })),
    }));
    return null;
  }
  return getKorbaDataBundles(network);
  })
  .then((response) => {
  if (!response) return;

        const raw = response.bundles ?? response.data ?? response.result ?? response;
        const flattenBundles = (value: unknown): Record<string, unknown>[] => {
          if (!Array.isArray(value)) return [];
          return value.flatMap((entry) => {
            if (!entry || typeof entry !== "object") return [];
            const record = entry as Record<string, unknown>;
            return Array.isArray(record.bundles)
              ? flattenBundles(record.bundles)
              : [record];
          });
        };
        const collectBundleArrays = (value: unknown, depth = 0): unknown[] => {
          if (depth > 5 || value == null) return [];
          if (Array.isArray(value)) return value;
          if (typeof value !== "object") return [];
          const record = value as Record<string, unknown>;
          const preferredKeys = ["Data", "data", "results", "bundles", "products", "items"];
          for (const key of preferredKeys) {
            const found = collectBundleArrays(record[key], depth + 1);
            if (found.length) return found;
          }
          for (const child of Object.values(record)) {
            const found = collectBundleArrays(child, depth + 1);
            if (found.length) return found;
          }
          return [];
        };
        const items = flattenBundles(collectBundleArrays(raw));
        const bundles = items
          .map((item) => {
            const name = item.name ?? item.display ?? item.description ?? item.product_name ?? item.bundle_name ?? item.package_name ?? item.product_title ?? item.title ?? item.bundle_size ?? item.data_bundle;
            const price = item.amount ?? item.price ?? item.value ?? item.bundle_price;
            const value = item.product_id ?? item.bundle_id ?? item.id ?? item.code ?? item.value;
            const category = item.category ?? item.bundle_category ?? item.group_name ?? item.group ?? item.type ?? item.product_type ?? (String(name ?? "").match(/midnight|kokrokoo|social|video|idd/i)?.[0] ?? "Normal Data");
            return name && value && Number.isFinite(Number(price))
              ? { name: String(name), category: String(category), price: `₵${Number(price).toFixed(2)}`, value: String(value) }
              : null;
          })
          .filter((item): item is { name: string; category: string; price: string; value: string } => Boolean(item));
        if (!cancelled) {
          setCatalogLoading(false);
          if (!bundles.length) {
            setCatalogError("No bundles are currently available for this network.");
            return;
          }
          setLiveBundles((current) => ({ ...current, [network]: bundles }));
        }
      })
      .catch((error: Error) => {
        if (!cancelled) {
          setCatalogLoading(false);
          setCatalogError(scrubProviderNames(error.message || "Couldn’t load available bundles."));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [mode, instantProduct, network]);

  useEffect(() => {
    let cancelled = false;
    if (
      mode !== "instant" ||
      normalizedPhone.length !== 10 ||
      !/^0\d{9}$/.test(normalizedPhone)
    ) {
      setVerifiedName(null);
      setVerificationError(null);
      return;
    }
    setVerifyingName(true);
    setVerificationError(null);
    verifyHubtelMsisdn(normalizedPhone)
      .then((response) => {
        if (!cancelled)
          setVerifiedName(response.name || response.data?.name || null);
      })
      .catch((error: Error) => {
        if (!cancelled) setVerificationError(scrubProviderNames(error.message));
      })
      .finally(() => {
        if (!cancelled) setVerifyingName(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, normalizedPhone]);

  // ECG (meter/registered mobile) and TV (decoder/smart card) accounts can be
  // verified so the customer sees the registered name before paying. The lookup
  // is informational and never blocks the payment.
  const billService = toHubtelBillService(service);
  const supportsAccountLookup =
    mode !== "instant" &&
    !!billService &&
    ["ecg", "dstv", "gotv", "startimes", "ghana_water"].includes(billService);
  const trimmedAccount = account.trim().replace(/\s+/g, "");
  const isEcg = billService === "ecg";
  const isTvService = billService === "dstv" || billService === "gotv" || billService === "startimes";
  const accountLabel =
    serviceCategory === "electricity" ? "Meter number" : serviceCategory === "tv" ? "Decoder number" : "Account number";
  const trimmedEcgPhone = phone.trim().replace(/\s+/g, "");
  const isValidEcgMeter = /^P?[A-Z0-9]{6,}$/i.test(trimmedAccount) && !/^0\d{9}$/.test(trimmedAccount);

  useEffect(() => {
    let cancelled = false;
    setBillAccountName(null);
    setBillAccountDetail(null);
    setBillSessionId(null);
    setOtherTvProvider(null);
    setPhoneMasked("");
const lookupNumber = isEcg ? (isValidEcgMeter ? trimmedAccount : trimmedEcgPhone) : trimmedAccount;
  if (!supportsAccountLookup || (isEcg ? (isValidEcgMeter || trimmedEcgPhone.replace(/\D/g, "").length >= 10) : lookupNumber.replace(/\D/g, "").length >= 5) === false) {
      setBillLookupLoading(false);
      return;
    }
    setBillLookupLoading(true);
    const handle = setTimeout(() => {
        lookupKorbaUtility({
          productType: billService === "ecg" ? "ecg" : billService,
          meterNumber: isEcg && isValidEcgMeter ? trimmedAccount : undefined,
          phoneNumber: isEcg ? trimmedEcgPhone : undefined,
          accountNumber: !isEcg ? trimmedAccount : undefined,
          decoderNumber: !isEcg ? trimmedAccount : undefined,
        })
        .then(async (response) => {
          if (cancelled) return;
          const { name, detail, meterId, physicalMeter, meterCategory: meterCategoryValue, sessionId, phoneMasked: maskedFromLookup } = readUtilityLookup(response);
          if (isEcg && physicalMeter) setAccount(String(physicalMeter));
          if (isEcg && maskedFromLookup) setPhoneMasked(String(maskedFromLookup));
          if (isEcg && (meterCategoryValue === "PREPAID" || meterCategoryValue === "POSTPAID")) setMeterCategory(meterCategoryValue);
          setBillAccountName(name ? String(name) : null);
          setBillAccountDetail(detail ? String(detail) : null);
          if (meterId) setRegisteredMeterId(String(meterId));
          setBillSessionId(sessionId ? String(sessionId) : "verified");
          if (isTvService && !name) {
            const other = await detectOtherTvProvider(billService, trimmedAccount);
            if (!cancelled) setOtherTvProvider(other);
          }
        })
        .catch(async () => {
          if (cancelled) return;
          setBillAccountName(null);
          setBillAccountDetail(null);
          setBillSessionId(null);
          if (isTvService) {
            const other = await detectOtherTvProvider(billService, trimmedAccount);
            if (!cancelled) setOtherTvProvider(other);
          }
        })
        .finally(() => {
          if (!cancelled) setBillLookupLoading(false);
        });
    }, 600);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [mode, service, trimmedAccount, trimmedEcgPhone, supportsAccountLookup, billService]);

  function chooseServiceCategory(category: ServiceCategory) {
    setServiceCategory(category);
    setService(services[category][0]);
    setAccount("");
    setRegisteredMeterId("");
  }

  async function registerMeter() {
    if (!meterName.trim() || !account.trim() || !phone.trim()) {
      toast({ title: "Complete meter details", description: "Enter the meter name, physical meter number, and ECG phone number.", variant: "destructive" });
      return;
    }
    setMeterRegistrationLoading(true);
    try {
      const result = await registerKorbaMeter({ alias: meterName.trim(), meterNumber: account.trim(), phoneNumber: phone.trim(), meterCategory, accountNumber: undefined });
      const resultData = (result.data || result) as Record<string, unknown>;
      const meterId = resultData.meter_id || resultData.id || result.meter_id;
      if (meterId) setRegisteredMeterId(String(meterId));
      toast({ title: "Meter registered", description: "The ECG meter is ready for payment." });
    } catch (error) {
      toast({ title: "Meter registration failed", description: error instanceof Error ? scrubProviderNames(error.message) : "Could not register this meter.", variant: "destructive" });
    } finally {
      setMeterRegistrationLoading(false);
    }
  }

  async function submit() {
    const customer = mode === "instant" ? phone : account;
    if (
      mode === "instant" &&
      instantProduct === "data" &&
      !selectedInstantItem
    ) {
      toast({
        title: "Choose a bundle first",
        description: "Select a data bundle to continue.",
        variant: "destructive",
      });
      return;
    }
    if (
      mode === "instant" &&
      instantProduct === "airtime" &&
      (!customAirtimeAmount || Number(customAirtimeAmount) <= 0)
    ) {
      toast({
        title: "Enter an airtime amount",
        description: "Enter an amount between GHS 0.01 and GHS 100.00.",
        variant: "destructive",
      });
      return;
    }
    if (mode === "instant" && detectedNetwork && detectedNetwork !== network) {
      toast({
        title: "Network mismatch",
        description: `This number is ${detectedNetwork}. Select ${detectedNetwork} before purchasing.`,
        variant: "destructive",
      });
      return;
    }
    if (mode === "instant" && normalizedPhone.length !== 10) {
      toast({
        title: "Invalid phone number",
        description: "Enter a valid 10-digit Ghana number.",
        variant: "destructive",
      });
      return;
    }
    if (mode === "services" && isTvService && otherTvProvider) {
      toast({
        title: `Select ${tvProviderLabels[otherTvProvider]}`,
        description: `This decoder number belongs to ${tvProviderLabels[otherTvProvider]}. You can't buy ${service} for it. Select ${tvProviderLabels[otherTvProvider]} to continue.`,
        variant: "destructive",
      });
      return;
    }
    if (mode === "services" && (isTvService || isEcg) && billLookupLoading) {
      toast({
        title: isEcg ? "Checking meter" : "Checking decoder number",
        description: "Please wait a moment while we verify the number, then try again.",
      });
      return;
    }
    if (billService === "ghana_water" && !phone.trim()) {
      toast({
        title: "Registered mobile number required",
        description: "Enter the mobile number linked to the account before paying.",
        variant: "destructive",
      });
      return;
    }
    if (billService === "ghana_water" && !billSessionId) {
      toast({ title: "Verify water account first", description: "Complete the Ghana Water account lookup before paying.", variant: "destructive" });
      return;
    }
    const purchaseAmount =
      mode === "instant" && instantProduct === "airtime"
        ? customAirtimeAmount
        : amount;
    if (!purchaseAmount || Number(purchaseAmount) <= 0 || !customer) {
      toast({
        title: "Complete the form",
        description: "Enter an amount and recipient number.",
        variant: "destructive",
      });
      return;
    }
    let currentWalletBalance = Number(walletBalance);
    if (walletOnly && ownerType === "agent" && ownerId) {
      const { data: freshStore, error: balanceError } = await (supabase as any)
        .rpc("get_agent_stores_private", { p_ids: [ownerId] })
        .maybeSingle();
      if (!balanceError && freshStore)
        currentWalletBalance = Number(freshStore.wallet_balance ?? 0);
    }
    const walletCheck = checkWalletPurchase({ balance: currentWalletBalance, price: purchaseAmount });
    if (walletOnly && !walletCheck.ok) {
      toast({
        title: walletCheck.title,
        description: walletCheck.description,
        variant: "destructive",
      });
      return;
    }
    try {
      await assertNumbersNotBlocked([customer, phone]);
    } catch (blockedErr: any) {
      toast({ title: "Number blocked", description: scrubProviderNames(String(blockedErr?.message ?? "")), variant: "destructive" });
      return;
    }
    setBusy(true);
    try {
      if (purchaseSource === "storefront") {
        const billService = mode === "instant" ? null : toHubtelBillService(service);
        const productType = mode === "instant"
          ? instantProduct
          : ({ ecg: "ecg", startimes: "startimes", gotv: "gotv", dstv: "dstv", ghana_water: "water" } as Record<string, string>)[billService || ""];
        const amountToPay = mode === "instant" && instantProduct === "airtime" ? Number(customAirtimeAmount) : Number(amount);
        const { data, error } = await supabase.functions.invoke("initialize-payment", {
          body: {
            email: "",
            phone: phone || customer,
            amount: amountToPay,
            callback_url: window.location.href,
            metadata: {
              type: "storefront_korba_purchase",
              product_type: productType,
              amount: amountToPay,
              customer_number: customer,
              phone_number: phone || customer,
              network_code: network.toUpperCase().replace(/[^A-Z]/g, ""),
              package_code: selectedInstantItem?.value,
              meter_id: registeredMeterId || undefined,
              meter_number: mode === "services" && productType === "ecg" ? customer : undefined,
              meter_category: mode === "services" && productType === "ecg" ? meterCategory : undefined,
              seller_store_kind: ownerType,
              seller_store_id: ownerId,
            },
          },
        });
        if (error || !data?.authorization_url) throw new Error(data?.error || "Could not start Paystack payment.");
        window.location.href = data.authorization_url;
        return;
      }

      const wallet = walletOnly
        ? {
            walletOnly: true,
            ...(ownerType ? { walletOwnerType: ownerType } : {}),
            ...(ownerId ? { walletOwnerId: ownerId } : {}),
          }
        : {};
      let response;
      if (mode === "instant") {
        response = await purchaseWithKorba({
          productType: instantProduct,
          amount: instantProduct === "data" ? Number(amount) : Number(customAirtimeAmount),
          customerNumber: customer,
          networkCode: (() => {
            const normalized = network.toUpperCase().replace(/[^A-Z]/g, "");
            if (normalized.includes("AIRTEL")) return "AIRTELTIGO";
            if (normalized.includes("TELECEL") || normalized.includes("VODAFONE")) return "TELECEL";
            return normalized;
          })(),
          packageCode: selectedInstantItem?.value,
          purchaseSource,
          ...wallet,
        });
      } else {
        const billService = toHubtelBillService(service);
        if (!billService)
          throw new Error(
            "This utility service is not configured yet.",
          );
        response = await purchaseWithKorba({
          productType:
            billService === "ecg"
              ? "ecg"
              : billService === "startimes"
                ? "startimes"
                : billService === "gotv"
                  ? "gotv"
                  : billService === "dstv"
                    ? "dstv"
                    : billService === "ghana_water"
                      ? "water"
                      : "ecg",
          accountNumber: customer,
          customerNumber: customer,
          phoneNumber: phone || undefined,
          meterNumber: billService === "ecg" ? customer : undefined,
          meterId: billService === "ecg" ? registeredMeterId || undefined : undefined,
          meterCategory: billService === "ecg" ? meterCategory : undefined,
          amount: Number(amount),
          networkCode: billService,
          purchaseSource,
          ...wallet,
        });
      }
      if (response.pending === true) {
        toast({
          title: "Payment being confirmed",
          description: String(response.message || "Your payment is being confirmed. If it does not go through, your wallet will be refunded automatically."),
          className: "border-amber-500/40 bg-amber-50 text-amber-900",
        });
      } else {
        toast({
          title: "Purchase started",
          description: `Transaction ${response.clientReference || "received"} is processing.`,
        });
      }
      setAmount("");
      setCustomAirtimeAmount("");
      setSelectedInstantItem(null);
      setPhone("");
    } catch (error) {
      console.error("[v0] Purchase failed", {
        error,
        message: error instanceof Error ? error.message : String(error),
        mode,
        product: mode === "instant" ? instantProduct : service,
        amount,
        customer,
        network,
      });
      toast({
        title: "Purchase could not start",
        description:
          error instanceof Error
            ? scrubProviderNames(error.message)
            : "This request could not be processed. Please try again.",
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  }

  if (mode === "instant") {
  return (
  <>
  {paymentSuccess && (
    <div className="mb-4 w-full rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-200" role="status">
      <p className="font-semibold">Payment successful</p>
      <p className="text-sm">Your purchase service is on its way.</p>
    </div>
  )}
  <Card className="storefront-light-form w-full overflow-hidden rounded-none border-x-0 border-primary/25 shadow-sm sm:rounded-lg sm:border-x">
  <CardHeader>
            <CardTitle>Airtime & Instant Data</CardTitle>
            <CardDescription>
              Choose a product, network, and bundle to continue.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-5">
            <div
              className="grid grid-cols-2 gap-2 rounded-xl bg-muted p-1"
              role="tablist"
              aria-label="Instant purchase type"
            >
              {(
                [
                  ["data", "Normal Data"],
                  ["airtime", "Airtime"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={instantProduct === value}
                  onClick={() => setInstantProduct(value)}
                  className={`rounded-lg px-4 py-3 text-sm font-semibold transition ${instantProduct === value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div
              className="grid grid-cols-3 gap-2"
              role="tablist"
              aria-label="Mobile network"
            >
              {networks.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => {
                    setNetwork(item.value);
                    setSelectedInstantItem(null);
                    setAmount("");
                  }}
                  className={`rounded-xl px-3 py-3 text-sm font-bold ring-offset-background transition ${network === item.value ? `ring-2 ring-primary ring-offset-2 ${item.tone}` : "border bg-card text-foreground"}`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {instantProduct === "data" ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {catalogLoading ? (
                  <p className="col-span-full rounded-lg border border-dashed bg-muted/30 px-4 py-6 text-center text-sm text-muted-foreground">
                    Loading bundles…
                  </p>
                ) : catalogError ? (
                  <p className="col-span-full rounded-lg border border-dashed bg-muted/30 px-4 py-6 text-center text-sm text-destructive">
                    {getFriendlyBlockedMessage(catalogError) ?? catalogError}
                  </p>
                ) : null}
                {(liveBundles[network] || []).map(
                  (bundle) => (
                    <button
                      key={`${network}-${bundle.name}`}
                      type="button"
                      onClick={() => {
                        const selectedAmount = bundle.price.replace(
                          /[^0-9.]/g,
                          "",
                        );
                        setAmount(selectedAmount);
                        setSelectedInstantItem({
                          label: bundle.name,
                          amount: selectedAmount,
                          value: bundle.value,
                        });
                      }}
                      className="flex min-h-12 items-center justify-between gap-3 rounded-lg border bg-card px-3 py-2 text-left text-sm transition hover:border-primary hover:bg-muted"
                    >
                      <span className="min-w-0 leading-5"><span className="block font-semibold">{bundle.name}</span><span className="block text-xs text-muted-foreground">{bundle.category} • {network} normal data</span></span>
                      <span className="shrink-0 font-semibold text-primary">
                        {bundle.price}
                      </span>
                    </button>
                  ),
                )}
              </div>
            ) : (
              <div className="grid gap-4">
                <p className="text-sm font-semibold text-primary">{network} Airtime</p>
                <div className="grid gap-2">
                  <Label htmlFor="custom-airtime-amount">
                    Exact airtime amount (GHS)
                  </Label>
                  <Input
                    id="custom-airtime-amount"
                    inputMode="decimal"
                    min="0.01"
                    max="100"
                    step="0.01"
                    value={customAirtimeAmount}
                    onChange={(event) => {
                      const value = event.target.value;
                      setCustomAirtimeAmount(value);
                      setAmount(value);
                      setSelectedInstantItem(
                        value
                          ? { label: `GHS ${value} airtime`, amount: value }
                          : null,
                      );
                    }}
                    placeholder="Enter any amount from 0.01 to 100.00"
                  />
                  <p className="text-xs text-muted-foreground">
                    Airtime top-ups are available up to GHS 100 per request.
                  </p>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {["1", "2", "5", "10", "20", "50", "100"].map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => {
                        setCustomAirtimeAmount(value);
                        setAmount(value);
                        setSelectedInstantItem({
                          label: `GHS ${value} airtime`,
                          amount: value,
                        });
                      }}
                      className="flex items-center justify-between rounded-lg border bg-card px-4 py-3 text-left text-sm transition hover:border-primary hover:bg-muted"
                    >
                      <span>GHS {value} airtime</span>
                      <span className="font-semibold text-primary">
                        GHS {value}.00
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <p className="rounded-lg border border-dashed bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
              Select a data bundle or airtime amount, then enter the recipient number. The SIM registration lookup runs automatically and is informational only.
            </p>
            <p className="text-center text-sm text-muted-foreground">
              Tap a bundle or airtime amount to open the wallet purchase form.
            </p>
          </CardContent>
        </Card>
        <Dialog
          open={selectedInstantItem !== null}
          onOpenChange={(open) => {
            if (!open) setSelectedInstantItem(null);
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>
                {instantProduct === "airtime" ? "Buy airtime" : "Buy data"}
              </DialogTitle>
              <DialogDescription>
                {selectedInstantItem?.label} selected. The amount is fixed from
                your selection.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4">
              <div className="rounded-xl border bg-muted/40 px-4 py-3">
                <p className="text-sm text-muted-foreground">Amount</p>
                <p className="text-2xl font-bold text-primary">
                  GHS {selectedInstantItem?.amount || "0.00"}
                </p>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="hubtel-instant-phone">Phone number</Label>
                <Input
                  id="hubtel-instant-phone"
                  inputMode="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="0240000000"
                  autoFocus
                />
                {detectedNetwork && (
                  <p className="text-xs text-muted-foreground">
                    Detected network:{" "}
                    <span className="font-semibold text-foreground">
                      {detectedNetwork}
                    </span>
                  </p>
                )}
                {verifyingName && (
                  <p className="text-xs text-muted-foreground">
                      Looking up the SIM registration…
                  </p>
                )}
                {verifiedName && (
                  <p className="rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-xs">
                    SIM registered to{" "}
                    <span className="font-semibold">{verifiedName}</span>
                  </p>
                )}
                {verificationError && (
                    <p className="text-xs text-muted-foreground">
                    SIM lookup unavailable. You can still continue with the purchase.
                  </p>
                )}
                {!verifyingName &&
                  !verifiedName &&
                  !verificationError &&
                  normalizedPhone.length === 10 && (
                    <p className="text-xs text-muted-foreground">
The registered name could not be confirmed. You can still
                continue if the number is correct.
                    </p>
                  )}
              </div>
              {walletOnly && (
                <p className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
                  This dashboard purchase uses your wallet only. Available: GHC{" "}
                  {Number(walletBalance).toFixed(2)}.
                </p>
              )}
              <Button onClick={submit} disabled={busy || !phone}>
                {busy
                  ? "Starting purchase…"
                  : instantProduct === "airtime"
                    ? "Buy airtime"
                    : "Buy data"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  return (
  <>
  {paymentSuccess && (
    <div className="mb-4 w-full rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-200" role="status">
      <p className="font-semibold">Payment successful</p>
      <p className="text-sm">Your purchase service is on its way.</p>
    </div>
  )}
  <Card className="storefront-light-form w-full rounded-none border-x-0 border-primary/25 shadow-sm sm:rounded-lg sm:border-x">
  <CardHeader className="text-center">
        <CardTitle className="text-3xl">Pay Bills & Utilities</CardTitle>
        <CardDescription>
          Top up ECG, settle Ghana Water, or renew TV subscriptions instantly.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-[1.35fr_0.65fr]">
        <div className="grid gap-5 rounded-2xl border bg-card p-4 sm:p-6">
          <div
            className="grid grid-cols-3 gap-2 rounded-xl bg-muted p-1"
            role="tablist"
            aria-label="Service category"
          >
            {(
              [
                ["electricity", "Electricity"],
                ["water", "Water"],
                ["tv", "TV"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={serviceCategory === value}
                onClick={() => chooseServiceCategory(value)}
                className={`rounded-lg px-3 py-3 text-sm font-semibold transition ${serviceCategory === value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="grid gap-3">
            <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
              Select provider
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              {services[serviceCategory].map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setService(item)}
                  className={`rounded-xl border px-3 py-5 text-sm font-semibold transition ${service === item ? "border-primary bg-primary/10 text-primary" : "bg-background hover:border-primary/50"}`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
          {isEcg && (
            <div className="rounded-xl border border-primary/20 bg-primary/5">
              <button
                type="button"
                aria-expanded={meterRegistrationOpen}
                onClick={() => setMeterRegistrationOpen((open) => !open)}
                className="flex w-full items-center justify-between gap-3 p-4 text-left"
              >
                <span>
                  <span className="block text-sm font-semibold">Register ECG meter</span>
                  <span className="mt-1 block text-xs text-muted-foreground">Tap to add a meter for future payments.</span>
                </span>
                <span aria-hidden="true" className="text-lg text-primary">{meterRegistrationOpen ? "−" : "+"}</span>
              </button>
              {meterRegistrationOpen && (
                <div className="grid gap-4 border-t border-primary/20 p-4">
                  <div className="grid gap-2">
                    <Label htmlFor="ecg-meter-name">Meter name or alias</Label>
                    <Input id="ecg-meter-name" value={meterName} onChange={(event) => setMeterName(event.target.value)} placeholder="Home meter" />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid gap-2">
                      <Label htmlFor="ecg-physical-meter-number">Physical meter number</Label>
                      <Input id="ecg-physical-meter-number" inputMode="numeric" value={account} onChange={(event) => setAccount(event.target.value)} placeholder="Enter meter number" />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="ecg-meter-category">Meter category</Label>
                      <select id="ecg-meter-category" className="h-10 rounded-md border bg-background px-3 text-sm" value={meterCategory} onChange={(event) => setMeterCategory(event.target.value as "PREPAID" | "POSTPAID")}>
                        <option value="PREPAID">Prepaid</option>
                        <option value="POSTPAID">Postpaid</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="ecg-phone-number">ECG phone number</Label>
                    <Input id="ecg-phone-number" inputMode="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="024 000 0000" />
                  </div>
                  <Button type="button" variant="outline" onClick={registerMeter} disabled={meterRegistrationLoading}>
                    {meterRegistrationLoading ? "Registering meter…" : "Register meter"}
                  </Button>
                  {registeredMeterId && <p className="text-xs text-primary">Meter registered and ready for payment.</p>}
                </div>
              )}
            </div>
          )}
          {isEcg && (
            <div className="grid gap-2">
              <Label htmlFor="hubtel-ecg-mobile">Registered mobile number</Label>
              <Input
                id="hubtel-ecg-mobile"
                inputMode="tel"
                value={phone || phoneMasked}
                onChange={(event) => {
                  setPhoneMasked("");
                  setPhone(event.target.value);
                }}
                placeholder="024 000 0000"
              />
              <p className="text-xs text-muted-foreground">
                Enter the meter number, meter ID or registered mobile number. We look the meter up and fill in the rest. The phone number is partly hidden for privacy and is used automatically when you pay.
              </p>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="hubtel-service-account">{accountLabel}</Label>
              <Input
                id="hubtel-service-account"
                inputMode={isEcg ? "text" : "numeric"}
                value={account}
                onChange={(event) => setAccount(event.target.value)}
                placeholder={`Enter ${accountLabel.toLowerCase()}`}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="hubtel-service-amount">Amount (GHS)</Label>
              <Input
                id="hubtel-service-amount"
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="2.00"
              />
            </div>
          </div>
          {supportsAccountLookup && billLookupLoading && (
            <p className="text-xs text-muted-foreground">
              {isEcg ? "Looking up meter…" : isTvService ? "Verifying decoder number…" : "Verifying account…"}
            </p>
          )}
          {isTvService && !billLookupLoading && otherTvProvider && (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              <p>
                This decoder number belongs to{" "}
                <span className="font-semibold">{tvProviderLabels[otherTvProvider]}</span>, not {service}. You can&apos;t buy {service} for it.
              </p>
              <button
                type="button"
                onClick={() => setService(tvProviderLabels[otherTvProvider])}
                className="mt-1 font-semibold underline"
              >
                Select {tvProviderLabels[otherTvProvider]}
              </button>
            </div>
          )}
          {supportsAccountLookup && !billLookupLoading && billAccountName && (
            <div className="rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-xs">
              <p>
                Registered to{" "}
                <span className="font-semibold">{billAccountName}</span>
              </p>
              {billAccountDetail && (
                <p className="mt-1 text-muted-foreground">
                  {billAccountDetail}
                </p>
              )}
            </div>
          )}
          {walletOnly && (
            <p className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
              This dashboard payment uses your wallet only. Available: GHC{" "}
              {Number(walletBalance).toFixed(2)}.
            </p>
          )}
          <Button
            onClick={submit}
            disabled={
              busy ||
              (isTvService && !!otherTvProvider) ||
              (walletOnly && Number(amount) > Number(walletBalance))
            }
          >
            {busy ? "Starting payment…" : "Proceed to payment"}
          </Button>
        </div>
        <aside className="h-fit rounded-2xl border bg-muted/40 p-5">
          <p className="text-sm font-bold uppercase tracking-wide">
            Payment summary
          </p>
          <dl className="mt-5 grid gap-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Provider</dt>
              <dd className="font-semibold">{service}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">{accountLabel}</dt>
              <dd className="font-semibold">{account || "—"}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Top up amount</dt>
              <dd className="font-semibold">GHS {amount || "0.00"}</dd>
            </div>
          </dl>
        </aside>
  </CardContent>
  </Card>
  </>
  );
  }
