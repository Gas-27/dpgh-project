// supabase/functions/track-order/index.ts
//
// Public order-status endpoint for API users (polling).
//
// FIX (2026-11-13): `order_status` used to return the internal fulfillment_status
// ("completed" = the provider ACCEPTED the order, not delivered it) and
// `payment_status` used to return the real order status. API users saw
// "completed" a few hundred ms after buying. Now every status field reports the
// real delivery state, the same value the webhook sends in data.status.
//
// 2026-12-02: API key check + per-key rate limiting via public.api_authorize
// (one DB round trip). Status endpoints: max 60 requests/minute per key.
// Adds X-RateLimit-* headers, 429 + Retry-After, `final` and
// `next_check_after_seconds` fields. Existing fields unchanged.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const baseHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Expose-Headers": "X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, Retry-After",
  "Cache-Control": "no-store",
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ORDER_COLUMNS =
  "id, customer_number, network, size_gb, size_gb_text, amount, order_status, payment_method, refunded, created_at, updated_at, provider_reference";

const FINAL_STATUSES = new Set(["delivered", "failed", "refunded"]);
const NEXT_CHECK_SECONDS = 60;

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

/** The one status API users see (polling + webhook). */
export function publicStatus(orderStatus: string | null | undefined): string {
  const s = String(orderStatus ?? "").toLowerCase().trim();
  switch (s) {
    case "delivered": case "completed": case "success": return "delivered";
    case "failed": case "failure": case "cancelled": case "canceled": return "failed";
    case "refunded": case "refund": return "refunded";
    case "waiting": return "waiting";
    case "unverified": return "unverified";
    default: return "processing"; // processing, pending, placed, paid, verified, empty
  }
}

type Auth = {
  ok: boolean; status: number; error?: string; api_user_id?: string;
  limit?: number; remaining?: number; reset_seconds?: number; retry_after?: number;
};

function rateHeaders(auth: Auth | null): Record<string, string> {
  if (!auth || auth.limit == null) return {};
  const h: Record<string, string> = {
    "X-RateLimit-Limit": String(auth.limit),
    "X-RateLimit-Remaining": String(Math.max(0, auth.remaining ?? 0)),
    "X-RateLimit-Reset": String(auth.reset_seconds ?? 60),
  };
  if (auth.retry_after != null) h["Retry-After"] = String(auth.retry_after);
  return h;
}

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...baseHeaders, ...extra, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: baseHeaders });

  let auth: Auth | null = null;
  try {
    const authHeader = req.headers.get("authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return json({ error: "Missing or invalid Authorization header. Use: Bearer YOUR_API_KEY" }, 401);
    }
    const apiKey = authHeader.replace("Bearer ", "").trim();

    // API key check + rate limit in one call.
    const { data: authData, error: authError } = await supabase.rpc("api_authorize", {
      p_api_key: apiKey,
      p_endpoint: "track-order",
    });
    if (authError || !authData) {
      console.error("[TRACK-ORDER] api_authorize error:", authError);
      return json({ error: "Service temporarily unavailable. Please retry shortly." }, 503, { "Retry-After": "5" });
    }
    auth = authData as Auth;
    const rh = rateHeaders(auth);

    if (!auth.ok) {
      if (auth.status === 429) {
        return json({
          success: false,
          error: "rate_limited",
          message: `Rate limit exceeded. Max ${auth.limit} order-status requests per minute. Retry after ${auth.retry_after}s. Use webhooks for order status updates instead of polling.`,
          retry_after: auth.retry_after,
        }, 429, rh);
      }
      if (auth.status === 403) return json({ error: "API key is inactive" }, 403);
      return json({ error: "Invalid API key" }, 401);
    }
    const apiUserId = auth.api_user_id!;

    const url = new URL(req.url);
    let reference = (url.searchParams.get("reference") ?? url.searchParams.get("order_id") ?? "").trim();
    if (!reference && req.method === "POST") {
      try {
        const b = await req.json();
        reference = String(b?.reference ?? b?.order_id ?? "").trim();
      } catch { /* no body */ }
    }
    if (!reference) return json({ error: "Missing reference parameter (use ?reference=ORDER_ID)" }, 400, rh);
    if (reference.length > 200) return json({ error: "Invalid reference" }, 400, rh);

    // Exact match only, and only orders belonging to the calling API user.
    // Order id first, then provider reference.
    let order: any = null;
    if (UUID_RE.test(reference)) {
      const byId = await supabase.from("orders").select(ORDER_COLUMNS)
        .eq("api_user", apiUserId).eq("id", reference).maybeSingle();
      if (byId.error) { console.error("[TRACK-ORDER] db error (id):", byId.error); return json({ error: "Failed to fetch order" }, 500, rh); }
      order = byId.data;
    }
    if (!order) {
      const byRef = await supabase.from("orders").select(ORDER_COLUMNS)
        .eq("api_user", apiUserId).eq("provider_reference", reference).limit(1).maybeSingle();
      if (byRef.error) { console.error("[TRACK-ORDER] db error (ref):", byRef.error); return json({ error: "Failed to fetch order" }, 500, rh); }
      order = byRef.data;
    }
    if (!order) return json({ error: "Order not found" }, 404, rh);

    const status = publicStatus(order.order_status);
    const refunded = status === "refunded" || order.refunded === true;
    const isFinal = FINAL_STATUSES.has(status);

    return json({
      success: true,
      data: {
        order_id: order.id,
        reference: order.id, // stable: always your order_id
        phone: order.customer_number,
        network: order.network,
        size_gb: order.size_gb,
        size_gb_text: order.size_gb_text || null,
        amount: order.amount,
        // Delivery status. Use this one. Same value as the webhook's data.status.
        status,
        // Kept for older integrations; always equal to `status`.
        order_status: status,
        fulfillment_status: status,
        // Your wallet was charged when the order was placed.
        payment_status: refunded ? "refunded" : "paid",
        is_final: isFinal,
        final: isFinal,
        // Stop polling once final. Otherwise wait at least this long before checking again.
        next_check_after_seconds: isFinal ? null : NEXT_CHECK_SECONDS,
        payment_method: order.payment_method,
        created_at: order.created_at,
        updated_at: order.updated_at,
      },
    }, 200, rh);
  } catch (err) {
    console.error("[TRACK-ORDER] Fatal error:", err);
    return json({ error: "Internal server error" }, 500, rateHeaders(auth));
  }
});
