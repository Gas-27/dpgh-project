-- Calculate domain profit from the registrar provider price for each TLD.
-- Keep the existing generic domain cost as a fallback for TLDs without a rate.

alter function public.admin_profit_extras(text, timestamptz, timestamptz)
  rename to admin_profit_extras_pre_tld_costs;
revoke all on function public.admin_profit_extras_pre_tld_costs(text, timestamptz, timestamptz) from public, anon, authenticated;

create or replace function public.admin_profit_extras(
  p_period text default 'today',
  p_from timestamptz default null,
  p_to timestamptz default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  v_report jsonb;
  v_from timestamptz;
  v_to timestamptz;
  v_old_domain_profit numeric := 0;
  v_domain_count numeric := 0;
  v_domain_revenue numeric := 0;
  v_domain_cost numeric := 0;
  v_domain_cost_set boolean := false;
  v_domain_breakdown jsonb := '[]'::jsonb;
  v_domain jsonb;
  v_total numeric := 0;
begin
  if not public.is_wallet_admin() then
    raise exception 'Admin only' using errcode = '42501';
  end if;

  v_report := public.admin_profit_extras_pre_tld_costs(p_period, p_from, p_to);
  v_from := (v_report->>'from')::timestamptz;
  v_to := (v_report->>'to')::timestamptz;
  v_old_domain_profit := coalesce((v_report#>>'{domains,profit}')::numeric, 0);

  with completed as (
    select lower(trim(dp.tld)) as tld,
           count(*)::numeric as purchases,
           coalesce(sum(dp.price), 0) as revenue,
           coalesce(sum(coalesce(nullif(sp.provider_price, 0), legacy.cost, 0)), 0) as cost,
           bool_or(coalesce(sp.provider_price, 0) > 0 or legacy.cost is not null) as cost_set
      from public.domain_purchases dp
      left join public.spaceship_tld_pricing sp on lower(trim(sp.tld)) = lower(trim(dp.tld))
      left join public.profit_extra_costs legacy on legacy.key = 'domain_cost'
     where lower(coalesce(dp.status, '')) in ('active', 'completed', 'complete', 'success', 'successful')
       and dp.created_at >= v_from and dp.created_at < v_to
     group by lower(trim(dp.tld))
  )
  select coalesce(sum(purchases), 0), coalesce(sum(revenue), 0), coalesce(sum(cost), 0),
         coalesce(bool_or(cost_set), false),
         coalesce(jsonb_agg(jsonb_build_object(
           'tld', tld, 'count', purchases, 'revenue', round(revenue, 2),
           'cost', round(cost, 2), 'profit', round(revenue - cost, 2), 'cost_set', cost_set
         ) order by tld), '[]'::jsonb)
    into v_domain_count, v_domain_revenue, v_domain_cost, v_domain_cost_set, v_domain_breakdown
    from completed;

  v_domain := jsonb_build_object(
    'count', v_domain_count,
    'revenue', round(v_domain_revenue, 2),
    'paystack_fees', 0,
    'cost', round(v_domain_cost, 2),
    'profit', round(v_domain_revenue - v_domain_cost, 2),
    'cost_set', v_domain_cost_set,
    'by_tld', v_domain_breakdown
  );

  v_total := coalesce((v_report->>'total_profit')::numeric, 0) - v_old_domain_profit
             + coalesce((v_domain->>'profit')::numeric, 0);
  return jsonb_set(v_report, '{domains}', v_domain, true)
         || jsonb_build_object('total_profit', round(v_total, 2));
end;
$function$;
revoke all on function public.admin_profit_extras(text, timestamptz, timestamptz) from public, anon;
grant execute on function public.admin_profit_extras(text, timestamptz, timestamptz) to authenticated;
