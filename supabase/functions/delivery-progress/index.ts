import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  NETWORKS,
  NETWORK_ALIASES,
  buildData,
  durationMinutes,
  isFakeMode,
  maskNumber,
  normalizeNetwork,
  defaultSetting,
  type Network,
  type RealSummary,
  type Setting,
} from "./core.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-api-key, x-progress-key, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

const RECENT_DELIVERED_LIMIT = 50;
const SUMMARY_TTL_MS = 60_000;

// Same real-order query and 60s per-instance cache the storefront's /api/delivery-progress uses.
const summaryCache = new Map<Network, { expiresAt: number; promise: Promise<RealSummary> }>();

// deno-lint-ignore no-explicit-any
function getRealSummary(supabase: any, network: Network): Promise<RealSummary> {
  const cached = summaryCache.get(network);
  if (cached && cached.expiresAt > Date.now()) return cached.promise;

  const promise = (async (): Promise<RealSummary> => {
    const { data, error } = await supabase
      .from("orders")
      .select("id,customer_number,created_at,updated_at")
      .in("network", NETWORK_ALIASES[network])
      .in("fulfillment_status", ["completed", "delivered"])
      .order("updated_at", { ascending: false })
      .limit(RECENT_DELIVERED_LIMIT);
    if (error) throw error;
    const rows = (data || []) as { customer_number: string | null; created_at: string | null; updated_at: string | null }[];
    const latest = rows[0] || null;
    const durations = rows
      .map((r) => durationMinutes(r.created_at, r.updated_at))
      .filter((v): v is number => v !== null);
    return {
      lastDelivered: latest ? { customerNumber: maskNumber(latest.customer_number), placedAt: latest.created_at, deliveredAt: latest.updated_at } : null,
      recentDurations: durations.length ? { minMinutes: Math.min(...durations), maxMinutes: Math.max(...durations) } : null,
    };
  })();

  summaryCache.set(network, { expiresAt: Date.now() + SUMMARY_TTL_MS, promise });
  promise.catch(() => {
    if (summaryCache.get(network)?.promise === promise) summaryCache.delete(network);
  });
  return promise;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);

  const url = new URL(req.url);
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  // --- Auth (unchanged) --------------------------------------------------
  // 1) Read-only progress key (dpk_...): safe in browser code, can only read this card.
  // 2) Main API key: server-to-server only. Never in the URL, never from a browser.
  const progressKey = String(req.headers.get("x-progress-key") || url.searchParams.get("key") || "").trim();
  const headerKey = String(req.headers.get("x-api-key") || req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "").trim();

  if (url.searchParams.get("api_key")) {
    return json({ error: "Do not put your API key in the URL. Use your read-only progress key (dpk_...) as ?key= instead." }, 400);
  }

  let apiUser: { id: string; active: boolean } | null = null;

  if (progressKey.startsWith("dpk_") || headerKey.startsWith("dpk_")) {
    const key = progressKey.startsWith("dpk_") ? progressKey : headerKey;
    const { data } = await supabase.from("api_users").select("id,active").eq("progress_key", key).maybeSingle();
    apiUser = data;
  } else if (headerKey.length >= 12) {
    // Browsers always send Origin on cross-site requests; servers normally don't.
    if (req.headers.get("origin")) {
      return json({ error: "Your main API key must never be used from a website's browser code - anyone could copy it and spend your wallet. Use your read-only progress key (dpk_...) instead." }, 403);
    }
    const { data } = await supabase.from("api_users").select("id,active").eq("api_key", headerKey).maybeSingle();
    apiUser = data;
  } else {
    return json({ error: "Provide your read-only progress key as ?key=dpk_... or the x-progress-key header" }, 401);
  }

  if (!apiUser || apiUser.active !== true) return json({ error: "Invalid or inactive key" }, 401);

  // --- Data: same inputs as the storefront card ----------------------------
  const network = normalizeNetwork(url.searchParams.get("network"));

  const { data: rows, error: settingError } = await supabase
    .from("delivery_progress_settings")
    .select("network,enabled,is_default,source,min_minutes,max_minutes,rotation_minutes,fake_enabled,fake_prefix,fake_count,status_color,message,updated_at")
    .in("network", [network, "__global__"]);
  if (settingError) return json({ error: "Unable to load delivery settings" }, 500);

  const saved = ((rows || []) as Setting[]).find((r) => r.network === network) ?? null;
  const globalRow = ((rows || []) as Setting[]).find((r) => r.network === "__global__");
  const globalEnabled = globalRow?.enabled ?? true;

  // The card only needs real orders when it is showing real data, or when it takes its
  // estimate window from recent real deliveries (source = "orders").
  const item = { ...defaultSetting(network), ...(saved ?? {}) } as Setting;
  let real: RealSummary | null = null;
  if (!isFakeMode(item) || item.source === "orders") {
    try {
      real = await getRealSummary(supabase, network);
    } catch {
      return json({ error: "Unable to load delivery history" }, 500);
    }
  }

  const data = buildData({ network, saved, globalEnabled, real, now: Date.now() });

  return json({ success: true, data, meta: { version: "5", generatedAt: new Date().toISOString() } });
});

// Keep the list referenced for clarity of supported networks.
void NETWORKS;
