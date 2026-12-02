// supabase/functions/get-orders/index.ts
// Same behaviour as get-api-user-orders (kept as a documented alias).
//
// FIX (2026-11-13): every order now carries `status` = the real delivery state
// (same value as track-order and the webhook's data.status). The internal
// fulfillment_status ("completed" = provider accepted, not delivered) is no
// longer exposed; `fulfillment_status` and `order_status` equal `status`.
//
// 2026-12-02: API key check + per-key rate limit via public.api_authorize
// ('status' bucket, max 60/min). Adds X-RateLimit-* headers and 429 + Retry-After.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Expose-Headers": "X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, Retry-After",
  "Cache-Control": "no-store",
};

const FINAL_STATUSES = new Set(["delivered", "failed", "refunded"]);

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

function publicStatus(orderStatus: string | null | undefined): string {
  const s = String(orderStatus ?? "").toLowerCase().trim();
  switch (s) {
    case "delivered": case "completed": case "success": return "delivered";
    case "failed": case "failure": case "cancelled": case "canceled": return "failed";
    case "refunded": case "refund": return "refunded";
    case "waiting": return "waiting";
    case "unverified": return "unverified";
    default: return "processing";
  }
}

const STATUS_FILTER: Record<string, string[]> = {
  delivered: ["delivered", "completed", "success"],
  failed: ["failed", "failure", "cancelled", "canceled"],
  refunded: ["refunded", "refund"],
  waiting: ["waiting"],
  unverified: ["unverified"],
  processing: ["processing", "pending", "placed", "paid", "verified"],
};

function clampInt(raw: string | null, fallback: number, min: number, max: number) {
  const n = parseInt(raw ?? "", 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(n, min), max);
}

type Auth = { ok: boolean; status: number; api_user_id?: string; limit?: number; remaining?: number; reset_seconds?: number; retry_after?: number };

function rateHeaders(a: Auth | null): Record<string, string> {
  if (!a || a.limit == null) return {};
  const h: Record<string, string> = {
    "X-RateLimit-Limit": String(a.limit),
    "X-RateLimit-Remaining": String(Math.max(0, a.remaining ?? 0)),
    "X-RateLimit-Reset": String(a.reset_seconds ?? 60),
  };
  if (a.retry_after != null) h["Retry-After"] = String(a.retry_after);
  return h;
}

const json = (b: unknown, s = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, ...extra, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  let auth: Auth | null = null;
  try {
    let apiKey: string | null = null;
    const authHeader = req.headers.get("authorization");
    if (authHeader && authHeader.startsWith("Bearer ")) apiKey = authHeader.replace("Bearer ", "").trim();
    if (!apiKey) {
      try { const body = await req.json(); apiKey = body.api_key || null; } catch { /* ignore */ }
    }
    if (!apiKey) return json({ error: "API key required. Provide in Authorization header or request body" }, 401);

    const { data: authData, error: authError } = await supabase.rpc("api_authorize", {
      p_api_key: apiKey,
      p_endpoint: "get-orders",
    });
    if (authError || !authData) {
      console.error("[GET-ORDERS] api_authorize error:", authError);
      return json({ error: "Service temporarily unavailable. Please retry shortly." }, 503, { "Retry-After": "5" });
    }
    auth = authData as Auth;
    const rh = rateHeaders(auth);
    if (!auth.ok) {
      if (auth.status === 429) {
        return json({ success: false, error: "rate_limited", message: `Rate limit exceeded. Max ${auth.limit} order-status requests per minute. Retry after ${auth.retry_after}s. Use webhooks for order status updates instead of polling.`, retry_after: auth.retry_after }, 429, rh);
      }
      return json({ error: "Invalid or inactive API key" }, 401);
    }
    const apiUserId = auth.api_user_id!;

    const url = new URL(req.url);
    const limit = clampInt(url.searchParams.get("limit"), 50, 1, 100);
    const offset = clampInt(url.searchParams.get("offset"), 0, 0, 100000);
    const statusParam = (url.searchParams.get("status") ?? "").toLowerCase().trim();
    const network = url.searchParams.get("network");
    const statusValues = statusParam ? (STATUS_FILTER[statusParam] ?? [statusParam]) : null;

    let query = supabase
      .from("orders")
      .select("id, customer_number, network, size_gb, size_gb_text, amount, order_status, refunded, payment_method, created_at, updated_at")
      .eq("api_user", apiUserId)
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);
    if (statusValues) query = query.in("order_status", statusValues);
    if (network) query = query.eq("network", network);

    const { data: rawOrders, error: ordersError } = await query;
    if (ordersError) {
      console.error("[GET-ORDERS] Fetch error:", ordersError);
      return json({ error: "Failed to fetch orders" }, 500, rh);
    }

    const orders = (rawOrders ?? []).map((o: any) => {
      const status = publicStatus(o.order_status);
      const refunded = status === "refunded" || o.refunded === true;
      return {
        id: o.id,
        order_id: o.id,
        customer_number: o.customer_number,
        phone: o.customer_number,
        network: o.network,
        size_gb: o.size_gb,
        size_gb_text: o.size_gb_text,
        amount: o.amount,
        status,
        order_status: status,
        fulfillment_status: status,
        payment_status: refunded ? "refunded" : "paid",
        is_final: FINAL_STATUSES.has(status),
        payment_method: o.payment_method,
        created_at: o.created_at,
        updated_at: o.updated_at,
      };
    });

    let countQuery = supabase.from("orders").select("id", { count: "exact", head: true }).eq("api_user", apiUserId);
    if (statusValues) countQuery = countQuery.in("order_status", statusValues);
    if (network) countQuery = countQuery.eq("network", network);
    const { count, error: countError } = await countQuery;
    if (countError) console.error("[GET-ORDERS] Count error:", countError);

    return json({
      success: true,
      data: { orders, pagination: { limit, offset, total: count || orders.length, returned: orders.length } },
    }, 200, rh);
  } catch (err) {
    console.error("[GET-ORDERS] Fatal error:", err);
    return json({ error: "Internal server error" }, 500, rateHeaders(auth));
  }
});
