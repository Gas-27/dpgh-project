const PROVIDER_NAMES = /\b(maptech(?:\s*gh)?|tsk(?:\s*data)?|cledanet|cleda\s*net|dakazina|korba|fast\s*deals|fastdeals|realest|txtconnect|txt\s*connect|moolre|hubnet|datamart)\b/gi;

/** Replaces any upstream provider name with "our team" before a reply is shown to the customer. */
export const sanitizeSupportReply = (text: string | null | undefined): string =>
  (text ?? "").replace(PROVIDER_NAMES, "our team").trim();

/** A sender ID is rejected if either the site review or the gateway review rejected it. */
export const isSenderRejected = (row: { status?: string | null; moolre_status?: string | null }): boolean => {
  if ((row.status ?? "").toLowerCase() === "rejected") return true;
  return ["rejected", "declined", "failed"].includes((row.moolre_status ?? "").toLowerCase());
};
