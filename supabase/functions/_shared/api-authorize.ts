// Shared API-key authorization + per-key rate limiting for public reseller endpoints.
// One call to public.api_authorize validates the key and counts the request.
export type ApiAuth = {
  api_user_id: string;
  custom_price: boolean | null;
  is_agent: boolean | null;
  is_user: boolean | null;
  identity_id: string | null;
  role: string | null;
  limit: number;
  remaining: number;
  reset_seconds: number;
};

export type ApiAuthResult =
  | { ok: true; auth: ApiAuth; rateHeaders: Record<string, string> }
  | { ok: false; response: Response };

type RpcClient = {
  rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

const EXPOSE_HEADERS = "X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, Retry-After";

export function rateLimitHeaders(source: { limit?: unknown; remaining?: unknown; reset_seconds?: unknown } | null | undefined) {
  const headers: Record<string, string> = { "Access-Control-Expose-Headers": EXPOSE_HEADERS };
  if (!source) return headers;
  if (source.limit != null) headers["X-RateLimit-Limit"] = String(source.limit);
  if (source.remaining != null) headers["X-RateLimit-Remaining"] = String(Math.max(0, Number(source.remaining) || 0));
  if (source.reset_seconds != null) headers["X-RateLimit-Reset"] = String(source.reset_seconds);
  return headers;
}

export function withHeaders(response: Response, headers: Record<string, string>) {
  const merged = new Response(response.body, { status: response.status, statusText: response.statusText, headers: response.headers });
  for (const [name, value] of Object.entries(headers)) merged.headers.set(name, value);
  return merged;
}

export function extractApiKey(request: Request) {
  const key = request.headers.get("x-api-key") || request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  return key ? key.trim() : "";
}

function failure(status: number, error: string, message: string, headers: Record<string, string>) {
  return new Response(JSON.stringify({ success: false, error, message }), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

export async function authorizeApiKey(
  supabase: RpcClient,
  apiKey: string,
  endpoint: string,
  baseHeaders: Record<string, string> = {},
): Promise<ApiAuthResult> {
  const respond = (status: number, error: string, message: string, extra: Record<string, string> = {}) =>
    ({ ok: false, response: failure(status, error, message, { ...baseHeaders, ...extra }) }) as const;

  if (!apiKey) return respond(401, "invalid_api_key", "Missing API key. Send it as 'Authorization: Bearer YOUR_API_KEY'.");

  const { data, error } = await supabase.rpc("api_authorize", { p_api_key: apiKey, p_endpoint: endpoint });
  const result = (Array.isArray(data) ? data[0] : data) as Record<string, any> | null;

  // Never fail open: if the limiter cannot be reached, refuse the request.
  if (error || !result || typeof result.ok !== "boolean") {
    console.error(`[api_authorize] ${endpoint} RPC failed:`, error?.message ?? "empty result");
    return respond(503, "service_unavailable", "Unable to verify your API key right now. Please retry shortly.", { "Retry-After": "5" });
  }

  const rate = rateLimitHeaders(result);

  if (result.ok) {
    return { ok: true, auth: result as unknown as ApiAuth, rateHeaders: rate };
  }

  const status = Number(result.status) || 401;
  const code = String(result.error ?? "invalid_api_key");

  if (status === 429 || code === "rate_limited") {
    const retryAfter = String(result.retry_after ?? result.reset_seconds ?? 60);
    return respond(
      429,
      "rate_limited",
      `Rate limit exceeded. Max ${result.limit ?? 60} requests per minute. Use webhooks for order status updates.`,
      { ...rate, "Retry-After": retryAfter },
    );
  }
  if (code === "api_key_disabled" || status === 403) {
    return respond(403, "api_key_disabled", "This API key is disabled. Contact support.", rate);
  }
  return respond(status === 401 ? 401 : status, "invalid_api_key", "Invalid API key.", rate);
}
