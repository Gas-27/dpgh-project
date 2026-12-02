import { DOMAINS } from "@/config/domains";

/**
 * Utility to find a store from ANY input (subdomain, path parameter, etc)
 * Handles consistent normalization and matching across the entire app
 */

export interface StoreData {
  id: string;
  store_name: string;
  [key: string]: any;
}

export type StoreType = "agent" | "subagent";

/**
 * Generic slugify function matching the one used in storefronts
 */
export const STORE_NAME_PATTERN = /^[A-Za-z0-9 ]+$/;

export const sanitizeStoreName = (name: string): string => name.replace(/[^A-Za-z0-9 ]/g, "").replace(/\s+/g, " ").trim();

export const isValidStoreName = (name: string): boolean => {
  const value = name.trim();
  return value.length >= 2 && STORE_NAME_PATTERN.test(value);
};

export const STORE_NAME_RULE = "Use letters, numbers, and spaces only. Emojis and special characters are not allowed because your store URL supports only text and numbers.";

export const slugify = (name: string): string => {
  return name
    .toLowerCase()
    .trim()
    .replace(/'/g, "")
    .replace(/\./g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
};

/**
 * Fetch ALL rows from a table, bypassing Supabase/PostgREST's default
 * "Max rows" cap (1000). We page through the data in batches using .range()
 * until we receive a page smaller than the batch size.
 *
 * This is critical: `.limit(10000)` is silently capped at 1000 rows by the
 * server, which caused stores beyond row 1000 (e.g. "jerry") to never be
 * returned to the client, showing "Store Not Found".
 */
export const PUBLIC_SUB_SUBAGENT_STORE_COLUMNS =
  "id, subagent_store_id, agent_store_id, store_name, store_name_slug, url_slug, full_store_url, custom_domain, custom_domain_status, store_headline, theme_config, whatsapp_number, support_number, whatsapp_group, whatsapp_group_link, show_whatsapp_group_icon, approved, suspended, allow_registration, show_ussd_on_storefront, afa_bundle_price, created_at, user_id";

export const fetchAllStores = async (
  supabase: any,
  table: string,
  selectStr: string = "*"
): Promise<StoreData[]> => {
  const publicAgentColumns =
    "id, user_id, store_name, store_name_slug, url_slug, full_store_url, approved, created_at, parent_agent_id, theme_config, store_headline, tutorial_video_url, whatsapp_number, whatsapp_group, support_number, phone_number, topup_reference, show_whatsapp_group_icon, show_ussd_on_storefront, allow_registration, allow_subagent_registration, subagent_commission_rate, subagent_fee_enabled, subagent_fee_amount, afa_bundle_price, afa_profit, afa_subagent_base_price, custom_domain, custom_domain_status";
  // Sensitive columns (wallet, momo, email) are not readable by anon, so a bare "*" fails the whole query.
  const publicSubagentColumns =
    "id, user_id, agent_store_id, store_name, whatsapp_number, support_number, whatsapp_group, approved, allow_registration, created_at, theme_config, show_whatsapp_group_icon, store_headline, whatsapp_group_link, store_name_slug, total_orders, total_revenue, last_activity, pending_orders, session_active, url_slug, full_store_url, agent_price, suspended, topup_reference, show_ussd_on_storefront, afa_bundle_price, afa_profit, top_reference, updated_at, allow_sub_subagent_registration, afa_subsubagent_base_price, custom_domain, custom_domain_status";
  const publicColumnsByTable: Record<string, string> = {
    agent_stores: publicAgentColumns,
    subagent_stores: publicSubagentColumns,
    sub_subagent_stores: PUBLIC_SUB_SUBAGENT_STORE_COLUMNS,
  };
  const publicColumns = publicColumnsByTable[table];
  if (publicColumns && (selectStr === "*" || selectStr.startsWith("*,"))) {
    selectStr = selectStr === "*" ? publicColumns : `${publicColumns},${selectStr.slice(2)}`;
  }
  const pageSize = 1000;
  let allRows: StoreData[] = [];
  let from = 0;

  // Safety cap: 50 pages = 50,000 rows max, prevents infinite loops
  for (let page = 0; page < 50; page++) {
    const { data, error } = await supabase
      .from(table)
      .select(selectStr)
      .range(from, from + pageSize - 1);

    if (error) {
      console.error(`[v0] fetchAllStores error for ${table}:`, error);
      break;
    }
    if (!data || data.length === 0) break;

    allRows = allRows.concat(data as StoreData[]);

    // If we got fewer than a full page, we've reached the end
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return allRows;
};

/**
 * Find a store by name using normalized matching
 * Works for both agent_stores and subagent_stores
 */
export const findStoreByName = (
  storeName: string | null | undefined,
  stores: StoreData[]
): StoreData | null => {
  if (!storeName || !stores || stores.length === 0) {
    return null;
  }

  const normalized = storeName.toLowerCase().trim();
  const normalizedSlugified = slugify(normalized);
  const normalizedClean = normalized.replace(/[^a-z0-9]/g, "");

  // Strategy 1: Try exact name match (case-insensitive)
  let matched = stores.find(
    (s) => s.store_name && s.store_name.toLowerCase().trim() === normalized
  );
  if (matched) return matched;

  // Strategy 2: Try database slug field if populated
  matched = stores.find((s) => s.store_name_slug && s.store_name_slug === normalizedSlugified);
  if (matched) return matched;

  // Strategy 3: Try slugified comparison
  matched = stores.find((s) => s.store_name && slugify(s.store_name) === normalizedSlugified);
  if (matched) return matched;

  // Strategy 4: Try normalized clean comparison (all special chars removed)
  matched = stores.find(
    (s) =>
      s.store_name &&
      slugify(s.store_name).replace(/[^a-z0-9]/g, "") === normalizedClean
  );
  if (matched) return matched;

  // Strategy 5: Last resort - clean both sides completely
  matched = stores.find(
    (s) =>
      s.store_name &&
      s.store_name.toLowerCase().replace(/[^a-z0-9]/g, "") === normalizedClean
  );
  if (matched) return matched;

  return null;
};

/**
 * Extract store name from subdomain
 * e.g., "emefa-datahub.datastores.shop" → "emefa-datahub"
 */
export const getStoreNameFromSubdomain = (hostname: string): string | null => {
  if (hostname.endsWith(`.${DOMAINS.AGENT_STORE}`)) {
    const parts = hostname.split(".");
    if (parts.length >= 3) {
      return parts[0].toLowerCase().trim();
    }
  }
  return null;
};

/**
 * Normalize store name for display (inverse of slugify when needed)
 * Handles converting kebab-case back to readable format if needed
 */
export const normalizeStoreName = (name: string): string => {
  return name.replace(/-/g, " ").trim();
};
