const FAILURE_STATUSES = new Set([
  "failed", "failure", "error", "rejected", "invalid", "declined", "cancelled", "canceled", "refunded",
]);

/**
 * A provider call only counts as successful when the HTTP call succeeded AND the body does not
 * report a failure. Providers such as FastDealsGH can answer HTTP 200 with
 * { error: "invalid_phone", ... } or { status: "failed" } without a `success` field.
 */
export function isProviderSuccess(httpOk: boolean, parsed: any): boolean {
  if (!httpOk) return false;
  if (!parsed || typeof parsed !== "object") return true;
  if (parsed.success === false) return false;
  if (parsed.error) return false;
  const status = String(parsed.status ?? "").trim().toLowerCase();
  if (FAILURE_STATUSES.has(status)) return false;
  return true;
}

export function providerErrorMessage(parsed: any, raw: string): string {
  const err = parsed?.error;
  const errText = typeof err === "string" ? err : err?.message;
  return String(parsed?.message || errText || raw || "Provider rejected the order");
}
