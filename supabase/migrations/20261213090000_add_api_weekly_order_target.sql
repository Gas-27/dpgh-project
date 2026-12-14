ALTER TABLE public.weekly_order_target_settings
  ADD COLUMN IF NOT EXISTS api_weekly_order_target integer NOT NULL DEFAULT 14000;
