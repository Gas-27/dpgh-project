import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { authorizeApiKey, extractApiKey, withHeaders } from "../_shared/api-authorize.ts";
import { formatOrder, ORDER_COLUMNS } from "../_shared/order-lookup.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-api-key, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

const STATUS_FILTERS = new Set(["processing", "waiting", "unverified", "delivered", "failed", "refunded", "completed", "cancelled"]);

function jsonResponse(body: unknown, status: number) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET") return jsonResponse({ success: false, error: "method_not_allowed", message: "Use GET." }, 405);

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const authorization = await authorizeApiKey(supabase, extractApiKey(req), "get-orders", corsHeaders);
  if (!authorization.ok) return authorization.response;
  const { auth, rateHeaders } = authorization;
  const reply = (body: unknown, status = 200) => withHeaders(jsonResponse(body, status), rateHeaders);

  const params = new URL(req.url).searchParams;
  const limit = Math.min(Math.max(parseInt(params.get("limit") ?? "50", 10) || 50, 1), 100);
  const offset = Math.max(parseInt(params.get("offset") ?? "0", 10) || 0, 0);
  const status = params.get("status")?.toLowerCase();
  const network = params.get("network")?.toLowerCase();

  if (status && !STATUS_FILTERS.has(status)) {
    return reply({ success: false, error: "invalid_status", message: `status must be one of: ${[...STATUS_FILTERS].join(", ")}` }, 400);
  }

  let query = supabase
    .from("orders")
    .select(ORDER_COLUMNS, { count: "exact" })
    .eq("api_user", auth.api_user_id)
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (status) query = query.eq("fulfillment_status", status);
  if (network) query = query.eq("network", network);

  const { data, error, count } = await query;
  if (error) {
    console.error("[get-orders] query failed:", error.message);
    return reply({ success: false, error: "server_error", message: "Unable to load orders." }, 500);
  }

  const orders = (data ?? []).map(formatOrder);
  return reply({
    success: true,
    data: { orders, pagination: { limit, offset, total: count ?? orders.length, returned: orders.length } },
  });
});
// Deploy with: supabase functions deploy get-orders
