// supabase/functions/get-packages/index.ts
//
// 2026-12-02: API key check + per-key rate limit via public.api_authorize.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Expose-Headers": "X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, Retry-After",
};

// Networks whose packages are named (size_gb_text) rather than plain GB sizes.
const NAMED_NETWORKS = new Set(["mtn_mashup", "mashup", "mtn_special", "telecel_special"]);

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } }
);

type Auth = { ok: boolean; status: number; api_user_id?: string; custom_price?: boolean; limit?: number; remaining?: number; reset_seconds?: number; retry_after?: number };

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

const respond = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, ...extra, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  let auth: Auth | null = null;
  try {
    // ============================================
    // STEP 1: Validate API Key + rate limit
    // ============================================
    const authHeader = req.headers.get("authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return respond({ error: "Missing or invalid Authorization header. Use: Bearer YOUR_API_KEY" }, 401);
    }
    const apiKey = authHeader.replace("Bearer ", "").trim();

    const { data: authData, error: authError } = await supabase.rpc("api_authorize", {
      p_api_key: apiKey,
      p_endpoint: "get-packages",
    });
    if (authError || !authData) {
      console.error("[GET-PACKAGES] api_authorize error:", authError);
      return respond({ error: "Service temporarily unavailable. Please retry shortly." }, 503, { "Retry-After": "5" });
    }
    auth = authData as Auth;
    const rh = rateHeaders(auth);
    if (!auth.ok) {
      if (auth.status === 429) {
        return respond({ success: false, error: "rate_limited", message: `Rate limit exceeded. Max ${auth.limit} requests per minute. Retry after ${auth.retry_after}s. Package lists change rarely — cache them.`, retry_after: auth.retry_after }, 429, rh);
      }
      if (auth.status === 403) return respond({ error: "API key is inactive" }, 403);
      return respond({ error: "Invalid API key" }, 401);
    }
    const apiUserId = auth.api_user_id!;
    const customPrice = auth.custom_price === true;

    // ============================================
    // STEP 2: Parse Query Parameters
    // ============================================
    const url = new URL(req.url);
    const network = url.searchParams.get("network");
    const networks = url.searchParams.getAll("networks[]");

    // ============================================
    // STEP 3: Build Query
    // ============================================
    let query = supabase
      .from("data_packages")
      .select(`
        id,
        network,
        size_gb,
        size_gb_text,
        api_price
      `)
      .eq("active", true);

    if (network) {
      query = query.eq("network", network);
    } else if (networks && networks.length > 0) {
      query = query.in("network", networks);
    }

    const { data: packages, error: fetchError } = await query
      .order("network", { ascending: true })
      .order("size_gb", { ascending: true });

    if (fetchError) {
      console.error("[GET-PACKAGES] Fetch error:", fetchError);
      return respond({ error: "Failed to fetch packages" }, 500, rh);
    }

    // ============================================
    // STEP 4: Get Custom Prices (if applicable)
    // ============================================
    let customPrices: Record<string, number> = {};

    if (customPrice) {
      const { data: customPriceData, error: priceError } = await supabase
        .from("api_user_package_prices")
        .select("package_id, custom_price")
        .eq("api_user_id", apiUserId);

      if (priceError) {
        console.error("[GET-PACKAGES] Custom price fetch error:", priceError);
      } else if (customPriceData) {
        customPrices = customPriceData.reduce((acc: Record<string, number>, item) => {
          acc[item.package_id] = Number(item.custom_price);
          return acc;
        }, {});
      }
    }

    // ============================================
    // STEP 5: Format Response with Prices
    // ============================================
    const formattedPackages = (packages ?? [])
      .map((pkg) => {
        let finalPrice = Number(pkg.api_price);
        if (customPrice && customPrices[pkg.id] !== undefined) {
          finalPrice = customPrices[pkg.id];
        }

        const result: any = {
          network: pkg.network,
          size_gb: pkg.size_gb,
          price: finalPrice,
        };

        // Named packages (mashup, MTN Special, Telecel Special): order them by size_gb_text
        if (NAMED_NETWORKS.has(pkg.network)) {
          result.size_gb_text = pkg.size_gb_text;
        }

        return result;
      })
      // Packages without a valid API price cannot be bought on the API, so they are not listed.
      .filter((p) => Number.isFinite(p.price) && p.price > 0);

    return respond({
      success: true,
      count: formattedPackages.length,
      data: formattedPackages,
    }, 200, rh);

  } catch (err) {
    console.error("[GET-PACKAGES] Fatal error:", err);
    return respond({ error: "Something went wrong. Please try again." }, 500, rateHeaders(auth));
  }
});
