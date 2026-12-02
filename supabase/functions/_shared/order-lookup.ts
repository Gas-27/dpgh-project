import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { authorizeApiKey, extractApiKey, withHeaders } from "./api-authorize.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-api-key, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const FINAL_STATUSES = new Set(["delivered", "completed", "failed", "refunded", "cancelled"]);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NEXT_CHECK_SECONDS = 60;

export const ORDER_COLUMNS =
  "id, customer_number, network, size_gb, size_gb_text, amount, order_status, fulfillment_status, payment_status, payment_method, provider_reference, created_at, updated_at";

// deno-lint-ignore no-explicit-any
export function formatOrder(order: Record<string, any>) {
  const status = String(order.fulfillment_status ?? order.order_status ?? "processing").toLowerCase();
  const final = FINAL_STATUSES.has(status);
  return {
    order_id: order.id,
    id: order.id,
    reference: order.id,
    provider_reference: order.provider_reference ?? null,
    phone: order.customer_number,
    customer_number: order.customer_number,
    network: order.network,
    size_gb: order.size_gb,
    size_gb_text: order.size_gb_text ?? null,
    amount: order.amount,
    status,
    order_status: status,
    fulfillment_status: status,
    payment_status: order.payment_status ?? null,
    is_final: final,
    final,
    ...(final ? {} : { next_check_after_seconds: NEXT_CHECK_SECONDS }),
    payment_method: order.payment_method,
    created_at: order.created_at,
    updated_at: order.updated_at,
  };
}

function jsonResponse(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// Shared handler for /track-order and /order-status: single order, exact match only.
export async function handleSingleOrderStatus(req: Request, endpoint: string): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET" && req.method !== "POST") {
    return jsonResponse({ success: false, error: "method_not_allowed", message: "Use GET or POST." }, 405);
  }

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const authorization = await authorizeApiKey(supabase, extractApiKey(req), endpoint, corsHeaders);
  if (!authorization.ok) return authorization.response;
  const { auth, rateHeaders } = authorization;
  const reply = (body: unknown, status = 200) => withHeaders(jsonResponse(body, status), rateHeaders);

  const url = new URL(req.url);
  let identifier = url.searchParams.get("reference") || url.searchParams.get("order_id") || url.searchParams.get("id") || "";
  if (!identifier && req.method === "POST") {
    try {
      const body = await req.json();
      identifier = String(body?.reference ?? body?.order_id ?? body?.id ?? "");
    } catch {
      identifier = "";
    }
  }
  identifier = identifier.trim();

  if (!identifier || identifier.length > 128) {
    return reply(
      { success: false, error: "missing_identifier", message: "Provide the exact order id or reference returned by /purchase, e.g. ?reference=ORDER_ID." },
      400,
    );
  }

  let order = null;
  if (UUID_PATTERN.test(identifier)) {
    const { data, error } = await supabase
      .from("orders")
      .select(ORDER_COLUMNS)
      .eq("id", identifier)
      .eq("api_user", auth.api_user_id)
      .maybeSingle();
    if (error) {
      console.error(`[${endpoint}] order lookup failed:`, error.message);
      return reply({ success: false, error: "server_error", message: "Unable to load the order." }, 500);
    }
    order = data;
  }

  if (!order) {
    const { data, error } = await supabase
      .from("orders")
      .select(ORDER_COLUMNS)
      .eq("provider_reference", identifier)
      .eq("api_user", auth.api_user_id)
      .limit(1)
      .maybeSingle();
    if (error) {
      console.error(`[${endpoint}] reference lookup failed:`, error.message);
      return reply({ success: false, error: "server_error", message: "Unable to load the order." }, 500);
    }
    order = data;
  }

  if (!order) return reply({ success: false, error: "order_not_found", message: "Order not found." }, 404);

  const data = formatOrder(order);
  return reply({ success: true, data, ...data }, 200);
}
