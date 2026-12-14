export type FailureTag = { label: string; className: string };

export const FULFILLMENT_STATUS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "all", label: "All" },
  { value: "failed", label: "Failed" },
  { value: "processing_uncertain", label: "Processing / Uncertain" },
  { value: "pending", label: "Pending" },
  { value: "completed", label: "Completed" },
  { value: "delivered", label: "Delivered" },
  { value: "processed", label: "Processed" },
  { value: "refunded", label: "Refunded" },
];

// Values of orders.fulfillment_status that each filter option matches.
export const FULFILLMENT_STATUS_VALUES: Record<string, string[]> = {
  failed: ["failed"],
  processing_uncertain: ["processing", "uncertain"],
  pending: ["pending"],
  completed: ["completed"],
  delivered: ["delivered"],
  processed: ["processed"],
  refunded: ["refunded"],
};

const TEXT_KEYS = ["message", "error_description", "detail", "reason"];

const pickText = (value: unknown): string | null => {
  if (typeof value === "string" && value.trim()) return value.trim();
  return null;
};

/** Returns the human-readable failure reason from orders.api_response (JSON or plain text). */
export function extractFailureReason(apiResponse: string | null | undefined): string {
  const raw = (apiResponse || "").trim();
  if (!raw) return "";
  if (raw.startsWith("{") || raw.startsWith("[")) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const obj = parsed as Record<string, any>;
        const direct = pickText(obj.message);
        if (direct) return direct;
        const nested = obj.error;
        const nestedText = pickText(nested?.message) ?? pickText(nested);
        if (nestedText) return nestedText;
        for (const key of TEXT_KEYS) {
          const text = pickText(obj[key]);
          if (text) return text;
        }
      }
    } catch {
      // Not valid JSON — fall through and show the raw text.
    }
  }
  return raw;
}

export function classifyFailure(apiResponse: string | null | undefined, reason: string): FailureTag {
  const raw = (apiResponse || "").trimStart();
  if (raw.startsWith("NOT_CONFIRMED_BY_PROVIDER") || reason.trimStart().startsWith("NOT_CONFIRMED_BY_PROVIDER")) {
    return { label: "Not confirmed — check provider first", className: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30" };
  }
  if (/insufficient[\s_-]*balance/i.test(reason) || /insufficient[\s_-]*balance/i.test(raw)) {
    return { label: "Provider low balance", className: "bg-orange-500/20 text-orange-400 border-orange-500/30" };
  }
  if (/rate[\s_-]*limit/i.test(reason) || /rate[\s_-]*limit/i.test(raw)) {
    return { label: "Rate limited", className: "bg-blue-500/20 text-blue-400 border-blue-500/30" };
  }
  return { label: "Failed", className: "bg-red-500/20 text-red-400 border-red-500/30" };
}
