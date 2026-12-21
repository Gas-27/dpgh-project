-- Replace the silent clamp with an explicit error so users learn why a price was refused.
-- Previously a price below social_boost_service_pricing.admin_price_per_1000 was silently raised
-- to the admin price, so the save looked successful but stored a different value.
-- Run AFTER deploying the frontend change (the UI now validates before saving).

CREATE OR REPLACE FUNCTION public.clamp_social_boost_reseller_price()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_admin_price numeric;
  v_max_price numeric;
BEGIN
  IF NEW.price_per_1000 IS NULL OR NEW.price_per_1000 <= 0 THEN
    RETURN NEW;
  END IF;

  SELECT admin_price_per_1000, max_reseller_price_per_1000
    INTO v_admin_price, v_max_price
    FROM public.social_boost_service_pricing
   WHERE service_id = NEW.service_id;

  IF v_admin_price IS NOT NULL AND v_admin_price > 0 AND NEW.price_per_1000 < v_admin_price THEN
    RAISE EXCEPTION 'Minimum price for this service is GHS %', to_char(v_admin_price, 'FM999999990.00')
      USING ERRCODE = '23514';
  END IF;

  IF v_max_price IS NOT NULL AND v_max_price > 0 AND NEW.price_per_1000 > v_max_price THEN
    RAISE EXCEPTION 'Maximum price for this service is GHS %', to_char(v_max_price, 'FM999999990.00')
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;
