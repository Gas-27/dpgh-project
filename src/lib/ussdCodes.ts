export const USSD_CODES = {
  primary: "*365*778#",
  secondary: "*800*00#",
} as const;

export const USSD_SECONDARY_NOTE = "for customers who have bought from us before";

export type UssdCodeKey = keyof typeof USSD_CODES;

/** Dial string for a code, optionally scoped to a store/access code: *365*778*CODE# */
export function ussdDial(key: UssdCodeKey, storeCode?: string | null): string {
  const base = USSD_CODES[key];
  const code = storeCode?.toString().trim();
  if (!code || code === "0") return base;
  return `${base.slice(0, -1)}*${code}#`;
}

/** tel: link with the trailing # encoded as %23 */
export function ussdTelHref(key: UssdCodeKey, storeCode?: string | null): string {
  return `tel:${ussdDial(key, storeCode).replace(/#/g, "%23")}`;
}

/** Both dial options on one line, e.g. "*365*778*CODE# or *800*00*CODE#" */
export function ussdBothText(storeCode?: string | null): string {
  return `${ussdDial("primary", storeCode)} or ${ussdDial("secondary", storeCode)}`;
}
