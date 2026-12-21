import { supabase } from "@/integrations/supabase/client";

const PROVIDER_PAGE = 1000;

// Admin-only: provider names live on orders.fulfillment_provider and must never be queried from
// customer, agent or API-user screens. Kept in an Admin* file so the orders column guard test
// treats it as an admin file.
export async function fetchComplaintIdsByProvider(
  providerSlug: string,
): Promise<{ ids: Set<string>; error: unknown }> {
  const ids = new Set<string>();
  const pattern = providerSlug.replace(/[\\%_]/g, (ch) => `\\${ch}`);
  for (let from = 0; ; from += PROVIDER_PAGE) {
    const { data, error } = await (supabase as any)
      .from("complaints")
      .select("id, orders!complaints_order_id_fkey!inner(fulfillment_provider)")
      .ilike("orders.fulfillment_provider", pattern)
      .order("created_at", { ascending: false })
      .range(from, from + PROVIDER_PAGE - 1);
    if (error) return { ids: new Set(), error };
    (data || []).forEach((row: { id: string }) => ids.add(row.id));
    if (!data || data.length < PROVIDER_PAGE) break;
  }
  return { ids, error: null };
}
