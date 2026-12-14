// Logic ported 1:1 from the storefront DeliveryProgressCard (src/components/DeliveryProgressCard.tsx)
// and the live /api/delivery-progress route, so partners get exactly what customers see on the site.

export type Network = "mtn" | "mtn_express" | "telecel" | "airteltigo";
export const NETWORKS: Network[] = ["mtn", "mtn_express", "telecel", "airteltigo"];

export const labels: Record<Network, string> = {
  mtn: "MTN",
  mtn_express: "MTN Express",
  telecel: "Telecel",
  airteltigo: "AirtelTigo",
};

export const NETWORK_ALIASES: Record<Network, string[]> = {
  mtn: ["mtn", "mtn_4g", "mtn_data"],
  mtn_express: ["mtn_express", "mtnexpress", "express_mtn", "mtn"],
  telecel: ["telecel", "vodafone"],
  airteltigo: ["airteltigo", "airtel_tigo", "airtel", "tigo"],
};

export const PREFIXES: Record<Network, string[]> = {
  mtn: ["024", "054", "055", "059"],
  mtn_express: ["024", "054", "055", "059"],
  telecel: ["020", "050"],
  airteltigo: ["026", "056", "027", "057"],
};

export type Setting = {
  network: string;
  enabled: boolean;
  is_default?: boolean;
  source: "manual" | "orders" | "fake";
  min_minutes: number;
  max_minutes: number;
  rotation_minutes: number;
  fake_enabled: boolean;
  fake_prefix: string;
  fake_count: number;
  status_color?: "green" | "red" | "yellow" | null;
  message: string;
  updated_at?: string | null;
};

export type RealSummary = {
  lastDelivered: { customerNumber: string | null; placedAt: string | null; deliveredAt: string | null } | null;
  recentDurations: { minMinutes: number; maxMinutes: number } | null;
};

export function normalizeNetwork(value: unknown): Network {
  const n = String(value || "mtn").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (["mtnexpress", "express_mtn"].includes(n)) return "mtn_express";
  if (["mtn_4g", "mtn_data"].includes(n)) return "mtn";
  if (n === "vodafone") return "telecel";
  if (["airtel", "airtel_tigo", "tigo"].includes(n)) return "airteltigo";
  return (NETWORKS as string[]).includes(n) ? (n as Network) : "mtn";
}

// Same defaults the card falls back to when a settings row is missing.
export function defaultSetting(network: Network): Setting {
  return {
    network,
    enabled: true,
    source: network === "mtn" || network === "mtn_express" ? "orders" : "manual",
    min_minutes: 30,
    max_minutes: 240,
    rotation_minutes: 30,
    fake_enabled: false,
    fake_prefix: network === "telecel" ? "020" : network === "airteltigo" ? "026" : "024",
    fake_count: 10,
    message: `${labels[network]} orders are being processed. Please allow the estimated delivery window.`,
  };
}

export const maskNumber = (value: unknown): string | null => {
  const s = String(value ?? "").replace(/\D/g, "");
  return s.length >= 6 ? `${s.slice(0, 3)}****${s.slice(-3)}` : null;
};

export const durationMinutes = (a?: string | null, b?: string | null): number | null => {
  if (!a || !b) return null;
  return Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000));
};

// Card: Intl en-GH, short month, 2-digit day/hour/minute. Ghana is UTC, so UTC matches what customers see.
export const fmtDate = (v?: string | null): string => {
  if (!v) return "—";
  const d = new Date(v);
  if (isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GH", { timeZone: "UTC", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(d);
};

export const durText = (a?: string | null, b?: string | null): string => {
  if (!a || !b) return "—";
  const m = Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000));
  if (m === 0) return "instant";
  return m < 60 ? `${m} minutes` : `${Math.floor(m / 60)}h ${m % 60 ? `${m % 60}m` : ""}`.trim();
};

export const windowText = (m: number): string =>
  m < 60 ? `${m} minutes` : `${Math.floor(m / 60)}${m % 60 ? `h ${m % 60}m` : " hours"}`;

// --- Fake entry: copied verbatim from the card -------------------------------------------------
export const fakeId = (prefixes: string, slot: number): string => {
  const list = prefixes.split(",").map((p) => p.replace(/\D/g, "").slice(0, 3)).filter((p) => p.length === 3);
  const safeSlot = Math.max(0, slot);
  const prefix = list[safeSlot % Math.max(1, list.length)] || "024";
  const seed = `${safeSlot}:${prefix}`.split("").reduce((total, character) => (total * 31 + character.charCodeAt(0)) >>> 0, 7);
  const suffix = String((seed * 2654435761) % 1000000).padStart(6, "0");
  return `${prefix}${suffix}`;
};

export const isFakeMode = (item: Setting | undefined): boolean => item?.fake_enabled === true || item?.source === "fake";

export function buildFake(item: Setting, network: Network, now: number) {
  const prefixes = item.fake_prefix || PREFIXES[network].join(",");
  const customer_number = fakeId(prefixes, Math.floor(now / Math.max(1, Number(item.rotation_minutes) * 60000)));
  const min = Math.max(2, Number(item.min_minutes) || 2);
  const max = Math.max(min, Number(item.max_minutes) || min);
  const slot = Math.floor(now / Math.max(1, Number(item.rotation_minutes) || 1) / 60000);
  const took = min + (Math.abs(slot * 7919) % (max - min + 1));
  return {
    customer_number,
    created_at: new Date(now - took * 60000).toISOString(),
    updated_at: new Date(now).toISOString(),
  };
}

// --- Build the exact payload the card would render -------------------------------------------
export function buildData(opts: {
  network: Network;
  saved: Partial<Setting> | null;
  globalEnabled: boolean;
  real: RealSummary | null;
  now: number;
}) {
  const { network, saved, globalEnabled, real, now } = opts;
  const item: Setting = { ...defaultSetting(network), ...(saved ?? {}) } as Setting;

  const realRow = real?.lastDelivered
    ? { customer_number: real.lastDelivered.customerNumber, created_at: real.lastDelivered.placedAt, updated_at: real.lastDelivered.deliveredAt }
    : null;
  const realDurations = real?.recentDurations ?? null;

  const fake = isFakeMode(item) ? buildFake(item, network, now) : null;
  const shown = fake ?? realRow;

  const estimateMin = item.source === "orders" && realDurations ? realDurations.minMinutes : item.min_minutes;
  const estimateMax = item.source === "orders" && realDurations ? realDurations.maxMinutes : item.max_minutes;

  const enabled = globalEnabled && item.enabled !== false;
  const message = item.message?.trim() || `${labels[network]} orders are being processed. Please allow the estimated delivery window.`;

  return {
    network,
    label: labels[network],
    enabled,
    statusColor: item.status_color === "red" ? "red" : item.status_color === "yellow" ? "yellow" : "green",
    message,
    estimatedDelivery: { minMinutes: estimateMin, maxMinutes: estimateMax, text: `${windowText(estimateMin)} – ${windowText(estimateMax)}` },
    lastDelivered: enabled && shown
      ? {
          customerNumber: maskNumber(shown.customer_number),
          placedAt: shown.created_at ?? null,
          deliveredAt: shown.updated_at ?? null,
          placedText: fmtDate(shown.created_at),
          deliveredText: fmtDate(shown.updated_at),
          durationMinutes: durationMinutes(shown.created_at, shown.updated_at),
          durationText: durText(shown.created_at, shown.updated_at),
        }
      : null,
    infoMessage: "This is an estimated delivery window, not a guarantee. Track your own order for its actual status.",
    updatedAt: item.updated_at ?? null,
  };
}
