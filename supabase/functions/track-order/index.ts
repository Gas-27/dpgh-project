import { handleSingleOrderStatus } from "../_shared/order-lookup.ts";

Deno.serve((req) => handleSingleOrderStatus(req, "track-order"));
// Deploy with: supabase functions deploy track-order
