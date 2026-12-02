import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!serviceKey) return json({ error: "Refund service is not configured" }, 500);

  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "").trim();
  const admin = createClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: auth } = token ? await admin.auth.getUser(token) : { data: { user: null } };
  if (!auth.user) return json({ error: "You must be signed in as an admin." }, 401);
  const { data: role } = await admin.from("user_roles").select("role").eq("user_id", auth.user.id).eq("role", "admin").maybeSingle();
  if (!role) return json({ error: "Only admins can refund Paystack orders from this dashboard." }, 403);

  const body = await req.json().catch(() => null);
  const orderId = String(body?.order_id ?? "").trim();
  if (!orderId) return json({ error: "Order id is required" }, 400);
  const { data: order, error: orderError } = await admin.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (orderError) return json({ error: orderError.message }, 500);
  if (!order) return json({ error: "Order not found" }, 404);
  const amount = Number(order.amount ?? order.selling_price ?? order.base_price ?? 0);
  if (!Number.isFinite(amount) || amount <= 0) return json({ error: "This order has no valid refundable amount." }, 400);

  const paidWithPaystack = String(order.payment_method ?? "").toLowerCase().includes("paystack") && !order.api_user;
  const reference = String(order.paystack_reference ?? "").trim();
  if (paidWithPaystack && reference) {
    const alreadyRefunded = String(order.status ?? "").toLowerCase() === "refunded" || String(order.fulfillment_status ?? "").toLowerCase() === "refunded" || order.refunded === true;
    const { data: existing } = await admin.from("paystack_refunds").select("id, status").eq("order_id", orderId).eq("paystack_reference", reference).in("status", ["pending", "processed"]).maybeSingle();
    if (alreadyRefunded || existing) return json({ success: true, status: existing?.status ?? "processed", amount, already_allocated: true, message: "This order has already been refunded to the customer through Paystack." });

    const secret = Deno.env.get("PAYSTACK_API_KEY") ?? Deno.env.get("PAYSTACK_SECRET_KEY");
    if (!secret) return json({ error: "Paystack is not configured" }, 500);

    const { data: reservation, error: reservationError } = await admin.from("paystack_refunds").insert({
      order_id: orderId, actor_user_id: auth.user.id, actor_role: "admin", purchase_phone: String(order.customer_number ?? ""),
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

  const { data, error } = await admin.rpc("admin_allocate_order_refund", { p_order_id: orderId, p_actor: auth.user.id });
  if (error) return json({ error: error.message }, 400);
  return json({ success: true, status: data?.status ?? "allocated", amount: data?.amount, owner_type: data?.owner_type, owner_id: data?.owner_id, already_allocated: data?.already_allocated ?? false, message: data?.already_allocated ? "This order has already been refunded and the wallet credit was not repeated." : "Refund completed. The correct wallet was credited with the recorded admin base price." });
});
