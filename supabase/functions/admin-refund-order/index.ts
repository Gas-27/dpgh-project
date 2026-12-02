import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

// admin-refund-order
// - Paystack order from a STORE (agent / subagent / sub-subagent storefront): the customer gets their money
//   back through Paystack, and the store gives up everything it made on the sale: the store wallet is
//   credited its base price and debited what the customer paid (net = minus the profit), and any upline
//   commission is taken back (admin_direct_storefront_refund). If Paystack refuses, it is all reverted.
// - Paystack order with no store (packages page / user checkout): refunded straight through Paystack.
// - Wallet / API orders: refunded to the right wallet (admin_allocate_order_refund).

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!serviceKey) return json({ error: "Refund service is not configured" }, 500);

  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "").trim();
  const admin = createClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: auth } = token ? await admin.auth.getUser(token) : { data: { user: null } };
  if (!auth.user) return json({ error: "You must be signed in as an admin." }, 401);
  const actorId = auth.user.id;
  const { data: role } = await admin.from("user_roles").select("role").eq("user_id", actorId).eq("role", "admin").maybeSingle();
  if (!role) return json({ error: "Only admins can refund orders from this dashboard." }, 403);

  const body = await req.json().catch(() => null);
  const orderId = String(body?.order_id ?? "").trim();
  if (!orderId) return json({ error: "Order id is required" }, 400);
  const { data: order, error: orderError } = await admin.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (orderError) return json({ error: orderError.message }, 500);
  if (!order) return json({ error: "Order not found" }, 404);

  const paidWithPaystack = String(order.payment_method ?? "").toLowerCase().includes("paystack") && !order.api_user;
  const reference = String(order.paystack_reference ?? "").trim();
  const secret = Deno.env.get("PAYSTACK_API_KEY") ?? Deno.env.get("PAYSTACK_SECRET_KEY");
  const isStoreOrder = Boolean(order.agent_store_id || order.subagent_store_id || order.sub_subagent_store_id);

  // ---------- Paystack order from a store: refund the customer AND take back the store's profit ----------
  if (paidWithPaystack && reference && isStoreOrder) {
    if (!secret) return json({ error: "Paystack is not configured" }, 500);
    const { data: existingRefund } = await admin.from("paystack_refunds").select("id, status").eq("order_id", orderId).in("status", ["pending", "processing", "processed", "completed"]).maybeSingle();
    if (existingRefund) return json({ success: true, already_refunded: true, already_allocated: true, status: existingRefund.status, message: "This order was already refunded to the customer through Paystack." });

    const { data: reserved, error: reserveError } = await admin.rpc("admin_direct_storefront_refund", { p_order_id: orderId, p_actor: actorId });
    if (reserveError) return json({ error: reserveError.message }, 400);
    if (reserved?.already_refunded) return json({ success: true, already_refunded: true, already_allocated: true, status: "refunded", amount: reserved.amount, message: "This order was already refunded." });
    if (reserved?.direct) {
      const amount = Number(reserved.amount);
      const refundId = String(reserved.refund_id ?? "");
      const revert = async () => {
        await admin.rpc("admin_direct_storefront_refund_revert", {
          p_order_id: orderId, p_actor: actorId,
          p_prev_status: reserved.prev_status ?? null,
          p_prev_order_status: reserved.prev_order_status ?? null,
          p_prev_fulfillment_status: reserved.prev_fulfillment_status ?? null,
        });
      };
      if (!refundId) {
        await revert();
        return json({ error: "Could not record the refund. Nothing was changed." }, 409);
      }
      await admin.from("paystack_refunds").update({ status: "processing", updated_at: new Date().toISOString() }).eq("id", refundId);

      let paystackBody: any = {};
      let ok = false;
      try {
        const paystack = await fetch("https://api.paystack.co/refund", {
          method: "POST",
          headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
          body: JSON.stringify({ transaction: String(reserved.paystack_reference), amount: Math.round(amount * 100), currency: "GHS", customer_note: "Refund from your original purchase" }),
        });
        paystackBody = await paystack.json().catch(() => ({}));
        ok = paystack.ok && paystackBody?.status !== false;
      } catch (e) {
        // Unknown outcome: leave it recorded as processing (store already charged) for the admin to check.
        await admin.from("paystack_refunds").update({ reason: `Paystack did not answer: ${String(e).slice(0, 200)} - check Paystack before retrying`, updated_at: new Date().toISOString() }).eq("id", refundId);
        return json({ error: "Paystack did not answer. The refund is recorded as processing; check Paystack before retrying." }, 502);
      }
      if (!ok) {
        await revert();
        await admin.from("paystack_refunds").update({ status: "failed", wallet_deduction_status: "reversed", reason: paystackBody?.message ?? "Paystack refund failed", provider_payload: paystackBody, updated_at: new Date().toISOString() }).eq("id", refundId);
        return json({ error: paystackBody?.message ?? "Paystack could not start the refund. Nothing was taken from the store." }, 502);
      }
      const paystackStatus = String(paystackBody?.data?.status ?? "pending").toLowerCase();
      const status = paystackStatus === "processed" || paystackStatus === "completed" ? "processed" : paystackStatus === "failed" ? "failed" : "pending";
      if (status === "failed") await revert();
      await admin.from("paystack_refunds").update({
        paystack_refund_id: String(paystackBody?.data?.id ?? ""),
        status,
        provider_payload: paystackBody,
        processed_at: status === "processed" ? new Date().toISOString() : null,
        wallet_deduction_status: status === "failed" ? "reversed" : "deducted",
        updated_at: new Date().toISOString(),
      }).eq("id", refundId);
      if (status === "failed") return json({ error: "Paystack rejected the refund. Nothing was taken from the store." }, 502);

      const profit = Number(reserved.profit ?? 0);
      const clawback = Number(reserved.subagent_clawback ?? 0) + Number(reserved.agent_clawback ?? 0);
      return json({
        success: true, status, amount, profit, clawback,
        owner_type: reserved.owner_type, owner_id: reserved.owner_id, refund_id: refundId, already_allocated: false,
        message: `Refund of GH₵${amount.toFixed(2)} sent to the customer through Paystack. GH₵${profit.toFixed(2)} profit was taken back from the store${clawback > 0 ? ` and GH₵${clawback.toFixed(2)} upline commission was taken back` : ""}.`,
      });
    }
    // Not a direct storefront order after all: fall through to the plain Paystack refund below.
  }

  // ---------- Paystack order with no store: refund straight through Paystack ----------
  if (paidWithPaystack && reference) {
    if (!secret) return json({ error: "Paystack is not configured" }, 500);
    const amount = Number(order.amount ?? order.selling_price ?? order.base_price ?? 0);
    if (!Number.isFinite(amount) || amount <= 0) return json({ error: "This order has no valid refundable amount." }, 400);
    const alreadyRefunded = String(order.status ?? "").toLowerCase() === "refunded" || String(order.fulfillment_status ?? "").toLowerCase() === "refunded" || order.refunded === true;
    const { data: existing } = await admin.from("paystack_refunds").select("id, status").eq("order_id", orderId).eq("paystack_reference", reference).in("status", ["pending", "processing", "processed"]).maybeSingle();
    if (alreadyRefunded || existing) return json({ success: true, status: existing?.status ?? "processed", amount, already_allocated: true, message: "This order has already been refunded to the customer through Paystack." });

    const { data: reservation, error: reservationError } = await admin.from("paystack_refunds").insert({
      order_id: orderId, actor_user_id: actorId, actor_role: "admin", purchase_phone: String(order.customer_number ?? ""),
      paystack_reference: reference, amount, wallet_amount: amount, wallet_deduction_status: "restored", status: "pending",
      reason: body?.reason ? String(body.reason).slice(0, 500) : "Admin refund directly to the customer's Paystack payment",
    }).select("id").single();
    if (reservationError) return json({ error: reservationError.message }, 409);

    const paystack = await fetch("https://api.paystack.co/refund", {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({ transaction: reference, amount: Math.round(amount * 100), currency: "GHS", customer_note: "Refund from your original purchase" }),
    });
    const paystackBody = await paystack.json().catch(() => ({}));
    if (!paystack.ok || paystackBody?.status === false) {
      await admin.from("paystack_refunds").update({ status: "failed", reason: paystackBody?.message ?? "Paystack refund failed", provider_payload: paystackBody, updated_at: new Date().toISOString() }).eq("id", reservation.id);
      return json({ error: paystackBody?.message ?? "Paystack could not start the refund" }, 502);
    }
    const paystackStatus = String(paystackBody?.data?.status ?? "pending").toLowerCase();
    const refundStatus = paystackStatus === "processed" || paystackStatus === "completed" ? "processed" : paystackStatus === "failed" ? "failed" : "pending";
    await admin.from("paystack_refunds").update({ paystack_refund_id: String(paystackBody?.data?.id ?? ""), status: refundStatus, provider_payload: paystackBody, processed_at: refundStatus === "processed" ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq("id", reservation.id);
    if (refundStatus !== "failed") {
      await admin.from("orders").update({ status: "refunded", order_status: "refunded", fulfillment_status: "refunded", refunded: true, refund_amount: amount, refunded_amount: amount, refunded_at: new Date().toISOString() }).eq("id", orderId);
    }
    return json({ success: true, status: refundStatus, amount, owner_type: "paystack", already_allocated: false, message: `Refund of GH₵${amount.toFixed(2)} sent through Paystack to the customer's original payment account. It usually arrives within 20 minutes to 72 hours.` });
  }

  // ---------- Wallet / API orders ----------
  const { data, error } = await admin.rpc("admin_allocate_order_refund", { p_order_id: orderId, p_actor: actorId });
  if (error) return json({ error: error.message }, 400);
  return json({ success: true, status: data?.status ?? "allocated", amount: data?.amount, owner_type: data?.owner_type, owner_id: data?.owner_id, already_allocated: data?.already_allocated ?? false, message: data?.already_allocated ? "This order has already been refunded and the wallet credit was not repeated." : "Refund completed. The correct wallet was credited with the recorded admin base price." });
});
