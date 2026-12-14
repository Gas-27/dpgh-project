-- Customers, agents, subagents and sub-subagents must still be able to report a Processed order
-- ("data delivered on an alternative portal, no SMS"). The delivered-only complaint guard
-- (20261210000000) rejected 'processed' with ORDER_NOT_DELIVERED, so allow it here.
-- Refunded / failed orders and orders with a refunded amount remain blocked.
-- Idempotent: CREATE OR REPLACE only; the trigger from 20261210000000 keeps calling this function.

CREATE OR REPLACE FUNCTION public.order_is_delivered(p_order public.orders)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_order_status text := regexp_replace(lower(trim(coalesce(p_order.order_status, ''))), '[\s_]+', '-', 'g');
  v_fulfillment text := regexp_replace(lower(trim(coalesce(p_order.fulfillment_status, ''))), '[\s_]+', '-', 'g');
  v_payment text := regexp_replace(lower(trim(coalesce(p_order.status, ''))), '[\s_]+', '-', 'g');
  v_network text := replace(lower(trim(coalesce(p_order.network, ''))), '-', '_');
  v_valid text[] := ARRAY['refunded','failed','delivered','completed','processed','in-queue','queued','queue','processing','waiting','pending','placed'];
  v_delivery text;
BEGIN
  IF v_order_status = 'refunded' OR v_fulfillment = 'refunded' OR v_payment IN ('refunded', 'failed')
     OR coalesce(p_order.refunded_amount, 0) > 0 THEN
    RETURN false;
  END IF;

  IF v_network IN ('mtn_special', 'telecel_special') THEN
    RETURN v_order_status IN ('delivered', 'processed');
  END IF;

  v_delivery := CASE
    WHEN v_order_status = ANY (v_valid) THEN v_order_status
    WHEN v_fulfillment = ANY (v_valid) THEN v_fulfillment
    ELSE ''
  END;

  RETURN v_delivery IN ('delivered', 'completed', 'processed');
END;
$$;
