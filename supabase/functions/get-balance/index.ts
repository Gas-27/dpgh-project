// supabase/functions/get-balance/index.ts
//
// Lets an API user check their API wallet balance with their API key.
//   GET  /functions/v1/get-balance   Authorization: Bearer YOUR_API_KEY
//   (POST with the same header also works.)
//
// Reads api_users.wallet — the same balance `purchase` debits — so the figure
// is exactly what is available to spend on the next order.
//
// 2026-12-02: API key check + per-key rate limit via public.api_authorize.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-api-key, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Expose-Headers": "X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, Retry-After",
  "Cache-Control": "no-store",
};

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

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
  if (req.method !== "GET" && req.method !== "POST") {
    return json({ success: false, error: "Method not allowed. Use GET." }, 405);
  }

  let auth: Auth | null = null;
  try {
    // API key only from headers (never the URL, so it doesn't end up in logs).
    let apiKey: string | null = null;
    const authHeader = req.headers.get("authorization") ?? "";
    if (authHeader.toLowerCase().startsWith("bearer ")) apiKey = authHeader.slice(7).trim();
    if (!apiKey) apiKey = (req.headers.get("x-api-key") ?? "").trim() || null;

    if (!apiKey || apiKey.length < 10 || apiKey.length > 200) {
      return json({ success: false, error: "Missing or invalid Authorization header. Use: Bearer YOUR_API_KEY" }, 401);
    }

    const { data: authData, error: authError } = await supabase.rpc("api_authorize", {
      p_api_key: apiKey,
      p_endpoint: "get-balance",
    });
    if (authError || !authData) {
      console.error("[GET-BALANCE] api_authorize error:", authError?.message);
      return json({ success: false, error: "Service temporarily unavailable. Please retry shortly." }, 503, { "Retry-After": "5" });
    }
    auth = authData as Auth;
    const rh = rateHeaders(auth);
    if (!auth.ok) {
      if (auth.status === 429) {
        return json({ success: false, error: "rate_limited", message: `Rate limit exceeded. Max ${auth.limit} requests per minute. Retry after ${auth.retry_after}s.`, retry_after: auth.retry_after }, 429, rh);
      }
      if (auth.status === 403) return json({ success: false, error: "API key is inactive" }, 403);
      return json({ success: false, error: "Invalid API key" }, 401);
    }

    const { data: apiUser, error } = await supabase
      .from("api_users")
      .select("wallet")
      .eq("id", auth.api_user_id!)
      .maybeSingle();

    if (error || !apiUser) {
      console.error("[GET-BALANCE] Lookup error:", error?.message);
      return json({ success: false, error: "Internal server error" }, 500, rh);
    }

    const balance = Number(Number(apiUser.wallet ?? 0).toFixed(2));

    return json({
      success: true,
      data: {
        balance,
        wallet_balance: balance,
        currency: "GHS",
        checked_at: new Date().toISOString(),
      },
    }, 200, rh);
  } catch (err) {
    console.error("[GET-BALANCE] Fatal error:", err);
    return json({ success: false, error: "Internal server error" }, 500, rateHeaders(auth));
  }
});
