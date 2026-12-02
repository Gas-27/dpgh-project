import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { authorizeApiKey, extractApiKey, withHeaders } from "../_shared/api-authorize.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-api-key, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function jsonResponse(body: unknown, status: number) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET" && req.method !== "POST") return jsonResponse({ success: false, error: "method_not_allowed", message: "Use GET." }, 405);

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const authorization = await authorizeApiKey(supabase, extractApiKey(req), "get-balance", corsHeaders);
  if (!authorization.ok) return authorization.response;
  const { auth, rateHeaders } = authorization;
  const reply = (body: unknown, status = 200) => withHeaders(jsonResponse(body, status), rateHeaders);

  const { data, error } = await supabase.from("api_users").select("wallet").eq("id", auth.api_user_id).maybeSingle();
  if (error || !data) {
    console.error("[get-balance] wallet lookup failed:", error?.message ?? "not found");
    return reply({ success: false, error: "server_error", message: "Unable to load your balance." }, 500);
  }

  const balance = Number(data.wallet ?? 0);
  return reply({
    success: true,
    data: { balance, wallet_balance: balance, currency: "GHS", checked_at: new Date().toISOString() },
  });
});
// Deploy with: supabase functions deploy get-balance
