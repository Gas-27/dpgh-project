import type { VercelRequest, VercelResponse } from "@vercel/node";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL)!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const NETWORKS = ["mtn", "mtn_express", "telecel", "airteltigo"] as const;
type Network = (typeof NETWORKS)[number];

function normalizeNetwork(value: unknown): Network {
  const normalized = String(value || "mtn").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (["mtnexpress", "express_mtn"].includes(normalized)) return "mtn_express";
  if (["vodafone"].includes(normalized)) return "telecel";
  if (["airtel", "airtel_tigo", "tigo"].includes(normalized)) return "airteltigo";
  return NETWORKS.includes(normalized as Network) ? (normalized as Network) : "mtn";
}

function maskNumber(value: unknown) {
  const digits = String(value || "").replace(/\D/g, "");
  return digits.length >= 6 ? `${digits.slice(0, 3)}****${digits.slice(-3)}` : null;
}

function durationMinutes(start: unknown, end: unknown) {
  if (!start || !end) return null;
  return Math.max(0, Math.round((new Date(String(end)).getTime() - new Date(String(start)).getTime()) / 60000));
}

const NETWORK_ALIASES: Record<Network, string[]> = {
  mtn: ["mtn", "mtn_4g", "mtn_data"],
  mtn_express: ["mtn_express", "mtnexpress", "express_mtn", "mtn"],
  telecel: ["telecel", "vodafone"],
  airteltigo: ["airteltigo", "airtel_tigo", "airtel", "tigo"],
};

const SUMMARY_TTL_MS = 60_000;
const RECENT_DELIVERED_LIMIT = 50;

type DeliveredRow = { id: string | number; customer_number: string | null; created_at: string | null; updated_at: string | null };
type NetworkSummary = {
  lastDelivered: { orderId: string | number; customerNumber: string | null; placedAt: string | null; deliveredAt: string | null; durationMinutes: number | null } | null;
  recentDurations: { minMinutes: number; maxMinutes: number } | null;
};

async function loadNetworkSummary(network: Network): Promise<NetworkSummary> {
  const { data, error } = await supabase
    .from("orders")
    .select("id,customer_number,created_at,updated_at")
    .in("network", NETWORK_ALIASES[network])
    .in("fulfillment_status", ["completed", "delivered"])
    .order("updated_at", { ascending: false })
    .limit(RECENT_DELIVERED_LIMIT);
  if (error) throw error;

  const rows = (data || []) as DeliveredRow[];
  const latest = rows[0] || null;
  const durations = rows
    .map((row) => durationMinutes(row.created_at, row.updated_at))
    .filter((value): value is number => value !== null);

  return {
    lastDelivered: latest ? {
      orderId: latest.id,
      customerNumber: maskNumber(latest.customer_number),
      placedAt: latest.created_at,
      deliveredAt: latest.updated_at,
      durationMinutes: durationMinutes(latest.created_at, latest.updated_at),
    } : null,
    recentDurations: durations.length ? { minMinutes: Math.min(...durations), maxMinutes: Math.max(...durations) } : null,
  };
}

// Per-instance cache: every browser poll within 60s shares one database read per network.
const summaryCache = new Map<Network, { expiresAt: number; promise: Promise<NetworkSummary> }>();

function getNetworkSummary(network: Network): Promise<NetworkSummary> {
  const cached = summaryCache.get(network);
  if (cached && cached.expiresAt > Date.now()) return cached.promise;

  const promise = loadNetworkSummary(network);
  summaryCache.set(network, { expiresAt: Date.now() + SUMMARY_TTL_MS, promise });
  promise.catch(() => {
    if (summaryCache.get(network)?.promise === promise) summaryCache.delete(network);
  });
  return promise;
}

// Vercel serves only the root /api directory. src/pages/api/delivery-progress.ts is never deployed
// for this Vite app, so this file is the production endpoint used by DeliveryProgressCard.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  // Keys are only accepted in a header so they never end up in URLs, logs or page source.
  // The delivery status itself is public, non-sensitive information, so the key is optional.
  const apiKey = String(req.headers["x-api-key"] || "").trim();
  if (apiKey) {
    if (apiKey.length < 12) return res.status(401).json({ error: "Invalid API key" });
    const { data: apiUser, error: apiUserError } = await supabase
      .from("api_users")
      .select("id, is_active")
      .eq("api_key", apiKey)
      .maybeSingle();
    if (apiUserError || !apiUser || apiUser.is_active === false) return res.status(401).json({ error: "Invalid or inactive API key" });
  }

  const requested = String(Array.isArray(req.query.network) ? req.query.network[0] : req.query.network || "").trim().toLowerCase();

  if (requested === "all") {
    try {
      const summaries = await Promise.all(NETWORKS.map((name) => getNetworkSummary(name)));
      const networks = Object.fromEntries(NETWORKS.map((name, index) => [name, summaries[index]]));
      res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=120");
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Headers", "x-api-key, content-type");
      return res.status(200).json({ success: true, data: { networks }, meta: { version: "1", generatedAt: new Date().toISOString() } });
    } catch {
      return res.status(500).json({ error: "Unable to load delivery history" });
    }
  }

  const network = normalizeNetwork(requested);
  const { data: setting, error: settingError } = await supabase
    .from("delivery_progress_settings")
    .select("network,enabled,is_default,source,min_minutes,max_minutes,status_color,message,updated_at")
    .eq("network", network)
    .maybeSingle();
  if (settingError) return res.status(500).json({ error: "Unable to load delivery settings" });

  let summary: NetworkSummary;
  try {
    summary = await getNetworkSummary(network);
  } catch {
    return res.status(500).json({ error: "Unable to load delivery history" });
  }

  res.setHeader("Access-Control-Allow-Origin", "*");
  return res.status(200).json({
    success: true,
    data: {
      network,
      enabled: setting?.enabled ?? true,
      statusColor: setting?.status_color || "green",
      source: setting?.source || "orders",
      message: setting?.message || `${network} orders are being processed.`,
      estimatedDelivery: {
        minMinutes: Number(setting?.min_minutes || 30),
        maxMinutes: Number(setting?.max_minutes || 240),
      },
      lastDelivered: summary.lastDelivered,
      updatedAt: setting?.updated_at || null,
    },
    meta: { version: "1", generatedAt: new Date().toISOString() },
  });
}
