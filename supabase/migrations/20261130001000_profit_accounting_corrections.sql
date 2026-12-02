-- Correct extra-income reporting: exclude pass-through sub-agent fees and
-- promo-code face value, and include only completed domain purchases.

alter function public.admin_profit_extras(text, timestamptz, timestamptz)
  rename to admin_profit_extras_legacy;
revoke all on function public.admin_profit_extras_legacy(text, timestamptz, timestamptz) from public, anon, authenticated;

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
  v_domain_count numeric;
  v_domain_revenue numeric;
  v_domain_cost numeric := coalesce((select cost from public.profit_extra_costs where key = 'domain_cost'), 0);
  v_domain_cost_set boolean := exists(select 1 from public.profit_extra_costs where key = 'domain_cost');
  v_domain jsonb;
  v_total numeric;
begin
  if not public.is_wallet_admin() then
    raise exception 'Admin only' using errcode = '42501';
  end if;

  v_report := public.admin_profit_extras_legacy(p_period, p_from, p_to);
  v_from := (v_report->>'from')::timestamptz;
  v_to := (v_report->>'to')::timestamptz;

  select count(*), coalesce(sum(price), 0)
    into v_domain_count, v_domain_revenue
    from public.domain_purchases
   where lower(coalesce(status, '')) in ('active', 'completed', 'complete', 'success', 'successful')
     and created_at >= v_from and created_at < v_to;

  v_domain := jsonb_build_object(
    'count', v_domain_count,
    'revenue', round(v_domain_revenue, 2),
    'paystack_fees', 0,
    'cost', round(v_domain_count * v_domain_cost, 2),
    'profit', round(v_domain_revenue - v_domain_count * v_domain_cost, 2),
    'cost_set', v_domain_cost_set
  );

  v_report := v_report - 'subagent_registrations';
  v_report := jsonb_set(v_report, '{domains}', v_domain, true);
  v_report := jsonb_set(v_report, '{promo_codes,revenue}', '0'::jsonb, true);

  v_total := coalesce((v_report#>>'{agent_registrations,profit}')::numeric, 0)
           + coalesce((v_report#>>'{afa,profit}')::numeric, 0)
           + coalesce((v_report#>>'{domains,profit}')::numeric, 0)
           + coalesce((v_report#>>'{spin,profit}')::numeric, 0)
           + coalesce((v_report#>>'{products,profit}')::numeric, 0);

  return v_report || jsonb_build_object('total_profit', round(v_total, 2));
end;
$function$;
revoke all on function public.admin_profit_extras(text, timestamptz, timestamptz) from public, anon;
grant execute on function public.admin_profit_extras(text, timestamptz, timestamptz) to authenticated;

create or replace function public.admin_profit_extra_costs()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
begin
  if not public.is_wallet_admin() then
    raise exception 'Admin only' using errcode = '42501';
  end if;

  return (
    select coalesce(jsonb_agg(jsonb_build_object('key', k.key, 'label', k.label, 'cost', c.cost) order by k.ord), '[]'::jsonb)
      from (values
        (1, 'agent_registration_cost', 'Agent registration provider cost'),
        (2, 'afa_cost', 'AFA registration provider cost'),
        (3, 'domain_cost', 'Registrar cost per completed domain')
      ) as k(ord, key, label)
      left join public.profit_extra_costs c on c.key = k.key
  );
end;
$function$;
revoke all on function public.admin_profit_extra_costs() from public, anon;
grant execute on function public.admin_profit_extra_costs() to authenticated;

create or replace function public.admin_set_extra_cost(p_key text, p_cost numeric)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.is_wallet_admin() then
    raise exception 'Admin only' using errcode = '42501';
  end if;
  if p_key not in ('agent_registration_cost', 'afa_cost', 'domain_cost') then
    raise exception 'Unknown cost key';
  end if;
  if p_cost is null then
    delete from public.profit_extra_costs where key = p_key;
    return;
  end if;
  if p_cost < 0 then
    raise exception 'Cost cannot be negative';
  end if;
  insert into public.profit_extra_costs (key, cost, updated_by)
  values (p_key, p_cost, auth.uid())
  on conflict (key) do update
    set cost = excluded.cost, updated_at = now(), updated_by = auth.uid();
end;
$function$;
revoke all on function public.admin_set_extra_cost(text, numeric) from public, anon;
grant execute on function public.admin_set_extra_cost(text, numeric) to authenticated;
