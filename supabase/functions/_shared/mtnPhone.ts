// Server-side mirror of src/lib/phoneUtils.ts (MTN_PREFIXES, normalizePhone, isMtnNumber).
// Keep both lists identical: only numbers that can buy normal MTN data can buy MTN Mashup.

export const MTN_PREFIXES = ["024", "025", "053", "054", "055", "059"];

export const MASHUP_MTN_ONLY_MESSAGE = "Mashup is only available for MTN numbers";

export function normalizePhone(phone: unknown): string {
  const digits = String(phone ?? "").replace(/\D/g, "");
  if (digits.startsWith("233") && digits.length === 12) return "0" + digits.slice(3);
  if (digits.length === 9 && !digits.startsWith("0")) return "0" + digits;
  return digits;
}

export function isMtnNumber(phone: unknown): boolean {
  const normalized = normalizePhone(phone);
  return normalized.length === 10 && MTN_PREFIXES.includes(normalized.substring(0, 3));
}

export function isMashupNetworkKey(network: unknown): boolean {
  const key = String(network ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  return key === "mashup" || key === "mtn_mashup";
}

/** Returns an error message when a Mashup order targets a non-MTN number, otherwise null. */
export function mashupPhoneError(network: unknown, phone: unknown): string | null {
  if (!isMashupNetworkKey(network)) return null;
  return isMtnNumber(phone) ? null : MASHUP_MTN_ONLY_MESSAGE;
}
