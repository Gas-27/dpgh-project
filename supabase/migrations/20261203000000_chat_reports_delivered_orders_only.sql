CREATE OR REPLACE FUNCTION public.validate_chat_order_complaint()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_delivery_status text;
  v_network text;
BEGIN
  IF NEW.complaint_type <> 'not_received' THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = NEW.order_id FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_DELIVERED' USING ERRCODE = '23514';
  END IF;

  v_network := replace(lower(trim(coalesce(v_order.network, ''))), '-', '_');
  v_delivery_status := lower(trim(coalesce(nullif(trim(v_order.order_status), ''), v_order.fulfillment_status, '')));

  IF lower(trim(coalesce(v_order.status, ''))) IN ('refunded', 'failed')
     OR lower(trim(coalesce(v_order.fulfillment_status, ''))) = 'refunded'
     OR lower(trim(coalesce(v_order.order_status, ''))) = 'refunded'
     OR coalesce(v_order.refunded_amount, 0) > 0
     OR (v_network IN ('mtn_special', 'telecel_special') AND v_delivery_status <> 'delivered')
     OR (v_network NOT IN ('mtn_special', 'telecel_special') AND v_delivery_status NOT IN ('delivered', 'completed')) THEN
    RAISE EXCEPTION 'ORDER_NOT_DELIVERED' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_chat_order_complaint ON public.complaints;
CREATE TRIGGER trg_validate_chat_order_complaint
BEFORE INSERT ON public.complaints
FOR EACH ROW EXECUTE FUNCTION public.validate_chat_order_complaint();
