import { handleSingleOrderStatus } from "../_shared/order-lookup.ts";

Deno.serve((req) => handleSingleOrderStatus(req, "order-status"));
// Deploy with: supabase functions deploy order-status
