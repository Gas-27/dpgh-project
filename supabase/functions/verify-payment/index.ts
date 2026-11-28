import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const respond = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const { reference } = await req.json();
    if (!reference) return respond({ error: "Missing reference" }, 400);
    const secret = Deno.env.get("PAYSTACK_SECRET_KEY");
    if (!secret) return respond({ error: "Paystack not configured" }, 500);
    const verifyRes = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, { headers: { Authorization: `Bearer ${secret}`, Accept: "application/json" } });
    const verifyData = await verifyRes.json();
    if (!verifyData.status || verifyData.data?.status !== "success") return respond({ error: "Payment not verified", details: verifyData.message }, 400);
    const txData = verifyData.data;
    const metadata = (typeof txData.metadata === "string" ? (() => { try { return JSON.parse(txData.metadata); } catch { return {}; } })() : txData.metadata) || {};
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const paymentType = metadata.type;

    // Marketplace guest listing: activate right away (idempotent with paystack-webhook).
    if (paymentType === "guest_product") {
      const productId = String(metadata.product_id || metadata.guest_product_id || metadata.store_product_id || "").trim();
      if (!productId) return respond({ error: "Payment verified, but the product id is missing", payment_confirmed: true }, 400);
      const { data: activation, error: activationError } = await supabase.rpc("activate_guest_store_product", { p_product_id: productId, p_reference: txData.reference || reference, p_amount: Number(txData.amount) / 100 });
      if (activationError) {
        console.error("[GUEST PRODUCT] verify activation failed", productId, activationError);
        return respond({ error: activationError.message || "Could not publish the product", payment_confirmed: true, product_id: productId, retryable: true }, 202);
      }
      return respond({ success: true, payment_confirmed: true, product_id: productId, ...(activation || {}) });
    }

    if (paymentType === "service_payment" || paymentType === "subscription" || metadata.service_payment === true || metadata.service_payment === "true") {
      const ref = String(txData.reference || reference);
      const selectSub = () => supabase.from("private_share_subscriptions").select("id, payment_status, confirmation_status, whatsapp_url, payment_reference, service_name").eq("payment_reference", ref).maybeSingle();
      let { data: subscription } = await selectSub();

      // The webhook may have been missed: record the verified payment here (same checks, recorded once).
      if (!subscription && String(txData.currency || "GHS").toUpperCase() === "GHS") {
        const { error: creditError } = await supabase.rpc("credit_private_share_subscription", {
          p_reference: ref, p_amount_paid: Number(txData.amount) / 100, p_metadata: metadata, p_payload: { event: "api-verify", data: txData },
        });
        if (creditError) console.error("[SUBSCRIPTION] verify could not record", ref, creditError.message);
        ({ data: subscription } = await selectSub());
      }
      if (!subscription) return respond({ error: "Payment verified, but subscription record is still being processed", payment_confirmed: true, retryable: true }, 202);

      const paid = subscription.payment_status === "paid";
      let assignmentResult: unknown = null;
      let assignmentError: unknown = null;
      if (paid) {
        const r = await supabase.rpc("private_share_assign", { p_subscription_id: subscription.id });
        assignmentResult = r.data; assignmentError = r.error;
      }
      const { data: assignment } = await supabase.from("private_share_assignments").select("id,status,account_id,entitlement_expires_at,private_share_accounts(login_identifier,login_password,customer_instructions,verification_required)").eq("subscription_id", subscription.id).maybeSingle();

      // Logins are only handed out while the subscription is paid, active and not past its end date.
      const entitled = Boolean(paid && assignment?.status === "active" && assignment?.account_id &&
        (!assignment?.entitlement_expires_at || new Date(assignment.entitlement_expires_at).getTime() > Date.now()));
      const account = entitled ? (Array.isArray(assignment?.private_share_accounts) ? assignment?.private_share_accounts[0] : assignment?.private_share_accounts) : null;

      let verificationEmail: string | null = null;
      if (entitled && assignment?.account_id) {
        const { data: emailLink } = await supabase.from("private_share_account_email_links").select("private_share_email_identities(email)").eq("account_id", assignment.account_id).eq("role", "verification").maybeSingle();
        const identity = Array.isArray(emailLink?.private_share_email_identities) ? emailLink?.private_share_email_identities[0] : emailLink?.private_share_email_identities;
        verificationEmail = identity?.email || null;
      }
      const verificationRequired = Boolean(verificationEmail && (account?.verification_required || /netflix/i.test(subscription.service_name || "")));
      const expired = Boolean(assignment?.entitlement_expires_at && new Date(assignment.entitlement_expires_at).getTime() <= Date.now()) || assignment?.status === "expired";
      const assignmentPending = Boolean(paid && !expired && (assignmentError || !assignment || assignment.status !== "active"));
      return respond({
        success: true,
        payment_confirmed: paid,
        payment_status: subscription.payment_status,
        subscription_id: subscription.id,
        payment_reference: subscription.payment_reference,
        service_name: subscription.service_name,
        confirmation_status: subscription.confirmation_status,
        assignment: assignmentResult || null,
        assignment_id: assignment?.id || null,
        assignment_status: expired ? "expired" : (assignment?.status || (paid ? "pending_fulfillment" : subscription.payment_status)),
        entitlement_expires_at: assignment?.entitlement_expires_at || null,
        login_identifier: account?.login_identifier || null,
        login_password: account?.login_password || null,
        customer_instructions: account?.customer_instructions || null,
        verification_required: verificationRequired,
        verification_email: verificationEmail,
        credentials_ready: Boolean(entitled && account?.login_identifier && account?.login_password && !verificationRequired),
        assignment_error: assignmentError ? "Assignment is pending" : null,
        retryable: assignmentPending,
        whatsapp_url: subscription.whatsapp_url,
      });
    }
    return respond({ success: true, payment_confirmed: true });
  } catch (error) {
    return respond({ error: error instanceof Error ? error.message : "Payment verification failed" }, 500);
  }
});
