-- Complaints may only exist for orders whose delivery status is "delivered".
-- Mirrors src/utils/orderStatus.ts normalizeOrderStatus().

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
  v_valid text[] := ARRAY['refunded','failed','delivered','completed','in-queue','queued','queue','processing','waiting','pending','placed'];
  v_delivery text;
BEGIN
  IF v_order_status = 'refunded' OR v_fulfillment = 'refunded' OR v_payment IN ('refunded', 'failed')
     OR coalesce(p_order.refunded_amount, 0) > 0 THEN
    RETURN false;
  END IF;

  IF v_network IN ('mtn_special', 'telecel_special') THEN
    RETURN v_order_status = 'delivered';
  END IF;

  v_delivery := CASE
    WHEN v_order_status = ANY (v_valid) THEN v_order_status
    WHEN v_fulfillment = ANY (v_valid) THEN v_fulfillment
    ELSE ''
  END;

  RETURN v_delivery IN ('delivered', 'completed');
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_chat_order_complaint()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
BEGIN
  IF NEW.order_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = NEW.order_id FOR SHARE;
  IF NOT FOUND OR NOT public.order_is_delivered(v_order) THEN
    RAISE EXCEPTION 'ORDER_NOT_DELIVERED' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_chat_order_complaint ON public.complaints;
CREATE TRIGGER trg_validate_chat_order_complaint
BEFORE INSERT ON public.complaints
FOR EACH ROW EXECUTE FUNCTION public.validate_chat_order_complaint();

-- Remove existing complaints whose order is not delivered (waiting, processing, queued, pending...).
DELETE FROM public.complaints c
USING public.orders o
WHERE c.order_id = o.id
  AND NOT public.order_is_delivered(o)
  AND coalesce(lower(o.order_status), '') <> 'refunded';
