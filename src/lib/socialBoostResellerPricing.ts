import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetchAllRows";

export const SAVE_CHUNK_SIZE = 200;
const MAX_ATTEMPTS = 3;
const PRICE_TOLERANCE = 0.005;

export type PriceBounds = { min: number; max: number; defaultPrice: number };
export type PriceEntry = { service_id: number; price: number };
export type SaveFailure = { service_id: number; error: string };
export type SaveResult = {
  stored: Record<number, number>;
  failed: SaveFailure[];
  mismatched: { service_id: number; requested: number; stored: number }[];
};

const db = supabase as any;
const toNumber = (value: unknown) => Number(value);
const positive = (value: unknown) => (Number.isFinite(toNumber(value)) && toNumber(value) > 0 ? toNumber(value) : 0);

// The database floor is admin_price_per_1000, the UI used base_price_per_1000: take the higher so the two never disagree.
export function boundsOf(row: { admin_price_per_1000?: unknown; base_price_per_1000?: unknown; default_price_per_1000?: unknown; max_reseller_price_per_1000?: unknown }): PriceBounds {
  const min = Math.max(positive(row.admin_price_per_1000), positive(row.base_price_per_1000));
  const max = positive(row.max_reseller_price_per_1000) || Number.POSITIVE_INFINITY;
  const defaultPrice = positive(row.default_price_per_1000) || min;
  return { min, max, defaultPrice };
}

export function validatePrice(price: unknown, bounds: PriceBounds, serviceName?: string): string | null {
  const label = serviceName ? ` for ${serviceName}` : " for this service";
  const value = typeof price === "number" ? price : Number.NaN;
  if (!Number.isFinite(value) || value <= 0) return `Enter a valid price${label}.`;
  if (value < bounds.min - PRICE_TOLERANCE) return `Minimum price${label} is GHS ${bounds.min.toFixed(2)}.`;
  if (Number.isFinite(bounds.max) && value > bounds.max + PRICE_TOLERANCE) return `Maximum price${label} is GHS ${bounds.max.toFixed(2)}.`;
  return null;
}

const chunk = <T,>(items: T[], size = SAVE_CHUNK_SIZE) => {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
};

export async function fetchSavedPrices(userId: string): Promise<Record<number, number>> {
  const rows = await fetchAllRows<any>(() => db.from("social_boost_reseller_pricing").select("service_id,price_per_1000").eq("user_id", userId).order("service_id"));
  return Object.fromEntries(rows.map((row) => [Number(row.service_id), Number(row.price_per_1000)]));
}

export async function fetchBounds(serviceIds: number[]): Promise<Record<number, PriceBounds>> {
  const result: Record<number, PriceBounds> = {};
  for (const ids of chunk(serviceIds)) {
    const { data, error } = await db.from("social_boost_service_pricing").select("service_id,admin_price_per_1000,base_price_per_1000,default_price_per_1000,max_reseller_price_per_1000").in("service_id", ids);
    if (error) throw error;
    for (const row of data ?? []) result[Number(row.service_id)] = boundsOf(row);
  }
  return result;
}

async function withRetry<T>(run: () => Promise<{ data?: T; error: { message: string } | null }>) {
  let lastError = "Unknown error";
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const { data, error } = await run();
    if (!error) return { data, error: null as string | null };
    lastError = error.message;
    await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
  }
  return { data: undefined, error: lastError };
}

async function readStored(userId: string, ids: number[]) {
  const stored: Record<number, number> = {};
  const { data, error } = await withRetry<any[]>(() => db.from("social_boost_reseller_pricing").select("service_id,price_per_1000").eq("user_id", userId).in("service_id", ids));
  if (error) return { stored, error };
  for (const row of data ?? []) stored[Number(row.service_id)] = Number(row.price_per_1000);
  return { stored, error: null as string | null };
}

export async function saveChangedPrices(userId: string, entries: PriceEntry[]): Promise<SaveResult> {
  const result: SaveResult = { stored: {}, failed: [], mismatched: [] };
  for (const batch of chunk(entries)) {
    const now = new Date().toISOString();
    const rows = batch.map((entry) => ({ user_id: userId, service_id: entry.service_id, price_per_1000: entry.price, updated_at: now }));
    const { error } = await withRetry(() => db.from("social_boost_reseller_pricing").upsert(rows, { onConflict: "user_id,service_id" }));
    if (error) {
      batch.forEach((entry) => result.failed.push({ service_id: entry.service_id, error }));
      continue;
    }
    const { stored, error: readError } = await readStored(userId, batch.map((entry) => entry.service_id));
    if (readError) {
      batch.forEach((entry) => result.failed.push({ service_id: entry.service_id, error: `Saved but could not be confirmed: ${readError}` }));
      continue;
    }
    for (const entry of batch) {
      const actual = stored[entry.service_id];
      if (actual === undefined) result.failed.push({ service_id: entry.service_id, error: "Row was not found after saving." });
      else if (Math.abs(actual - entry.price) > PRICE_TOLERANCE) result.mismatched.push({ service_id: entry.service_id, requested: entry.price, stored: actual });
      if (actual !== undefined) result.stored[entry.service_id] = actual;
    }
  }
  return result;
}

export async function resetPrices(userId: string, serviceIds: number[]): Promise<{ failed: SaveFailure[] }> {
  const failed: SaveFailure[] = [];
  for (const ids of chunk(serviceIds)) {
    const { error } = await withRetry(() => db.from("social_boost_reseller_pricing").delete().eq("user_id", userId).in("service_id", ids));
    if (error) ids.forEach((id) => failed.push({ service_id: id, error }));
  }
  return { failed };
}

export async function resolvePricingUserId(ownerId?: string | null, ownerType?: string | null): Promise<string | null> {
  const { data } = await supabase.auth.getUser();
  const authId = data.user?.id ?? null;
  if (!ownerId) return authId;
  const tables = ownerType === "agent" ? ["agent_stores"] : ownerType === "subagent" ? ["subagent_stores"] : ownerType ? ["sub_subagent_stores"] : ["agent_stores", "subagent_stores", "sub_subagent_stores"];
  for (const table of tables) {
    const { data: store } = await db.from(table).select("user_id").eq("id", ownerId).maybeSingle();
    if (store?.user_id) return store.user_id;
  }
  return authId;
}
