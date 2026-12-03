-- Extra profit sources: agent registrations, AFA, domains, spin payments, product payments,
-- promo codes, SMS by sales channel and API services, plus admin-set costs for each.

create table if not exists public.profit_extra_costs (
  key text primary key,
  cost numeric not null check (cost >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table public.profit_extra_costs enable row level security;

alter table public.sms_messages add column if not exists sales_channel text;

create or replace function public.admin_set_extra_cost(p_key text, p_cost numeric)
returns void language plpgsql security definer set search_path to 'public' as $function$
begin
  if not public.is_wallet_admin() then raise exception 'Admin only' using errcode = '42501'; end if;
  if p_key not in ('agent_registration_cost', 'subagent_registration_cost', 'afa_cost', 'domain_cost') then
    raise exception 'Unknown cost key';
  end if;
  if p_cost is null then delete from public.profit_extra_costs where key = p_key; return; end if;
  if p_cost < 0 then raise exception 'Cost cannot be negative'; end if;
  insert into public.profit_extra_costs (key, cost, updated_by) values (p_key, p_cost, auth.uid())
  on conflict (key) do update set cost = excluded.cost, updated_at = now(), updated_by = auth.uid();
end $function$;
revoke all on function public.admin_set_extra_cost(text, numeric) from public, anon;
grant execute on function public.admin_set_extra_cost(text, numeric) to authenticated;

create or replace function public.admin_profit_extra_costs()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
begin
  if not public.is_wallet_admin() then raise exception 'Admin only' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('key', k.key, 'label', k.label, 'cost', c.cost) order by k.ord), '[]'::jsonb)
    from (values
      (1, 'agent_registration_cost', 'Cost per agent registration'),
      (2, 'subagent_registration_cost', 'Cost per sub-agent registration'),
      (3, 'afa_cost', 'Cost per AFA registration (provider)'),
      (4, 'domain_cost', 'Cost per domain purchase (registrar)')
    ) as k(ord, key, label)
    left join public.profit_extra_costs c on c.key = k.key);
end $function$;
revoke all on function public.admin_profit_extra_costs() from public, anon;
grant execute on function public.admin_profit_extra_costs() to authenticated;

create or replace function public.admin_profit_extras(p_period text default 'today', p_from timestamptz default null, p_to timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare
  v_today timestamptz := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
  v_from timestamptz; v_to timestamptz;
  v_fee numeric := public.profit_setting('paystack_fee_percent') / 100.0;
  v_sms_cost numeric := public.profit_setting('sms_cost_per_page');
  c_agent numeric := coalesce((select cost from public.profit_extra_costs where key = 'agent_registration_cost'), 0);
  c_sub numeric := coalesce((select cost from public.profit_extra_costs where key = 'subagent_registration_cost'), 0);
  c_afa numeric := coalesce((select cost from public.profit_extra_costs where key = 'afa_cost'), 0);
  c_domain numeric := coalesce((select cost from public.profit_extra_costs where key = 'domain_cost'), 0);
  v_settings jsonb := '{}'::jsonb;
  v_agent_fee numeric := 0; v_sub_fee numeric := 0;
  n numeric; rev numeric;
  v_agent jsonb; v_sub jsonb; v_afa jsonb; v_domain jsonb; v_spin jsonb; v_products jsonb; v_promo jsonb;
  v_sms jsonb; v_api jsonb; v_prices jsonb;
  v_total numeric := 0;
begin
  if not public.is_wallet_admin() then raise exception 'Admin only' using errcode = '42501'; end if;
  v_from := case p_period
    when 'today' then v_today
    when 'yesterday' then v_today - interval '1 day'
    when 'week' then v_today - interval '6 days'
    when 'month' then v_today - interval '29 days'
    when 'this_month' then date_trunc('month', now() at time zone 'UTC') at time zone 'UTC'
    when 'last_month' then (date_trunc('month', now() at time zone 'UTC') - interval '1 month') at time zone 'UTC'
    else coalesce(p_from, v_today) end;
  v_to := case p_period
    when 'yesterday' then v_today
    when 'last_month' then date_trunc('month', now() at time zone 'UTC') at time zone 'UTC'
    when 'custom' then coalesce(p_to, now())
    else now() end;

  begin
    select to_jsonb(a) into v_settings from public.app_settings a where a.id = 1;
  exception when others then v_settings := '{}'::jsonb;
  end;
  v_settings := coalesce(v_settings, '{}'::jsonb);
  v_agent_fee := coalesce(nullif(v_settings->>'agent_registration_fee', '')::numeric, 0);
  v_sub_fee := coalesce(nullif(v_settings->>'subagent_fee_amount', '')::numeric, 0);

  -- Agent registrations (stores approved after paying the registration fee)
  begin
    select count(*) into n from public.agent_stores where approved = true and created_at >= v_from and created_at < v_to;
    rev := n * v_agent_fee;
    v_agent := jsonb_build_object('count', n, 'unit_fee', v_agent_fee, 'revenue', round(rev, 2),
      'paystack_fees', round(rev * v_fee, 2), 'cost', round(n * c_agent, 2),
      'profit', round(rev - rev * v_fee - n * c_agent, 2), 'cost_set', c_agent > 0);
  exception when others then
    v_agent := jsonb_build_object('count', 0, 'unit_fee', v_agent_fee, 'revenue', 0, 'paystack_fees', 0, 'cost', 0, 'profit', 0, 'cost_set', c_agent > 0);
  end;

  begin
    select count(*), coalesce(sum(coalesce(nullif(coalesce(to_jsonb(r)->>'amount_paid', to_jsonb(r)->>'amount', to_jsonb(r)->>'fee_amount', to_jsonb(r)->>'fee'), '')::numeric, v_sub_fee)), 0)
      into n, rev
      from public.subagent_registrations r
     where r.created_at >= v_from and r.created_at < v_to
       and lower(coalesce(to_jsonb(r)->>'payment_status', to_jsonb(r)->>'status', '')) in ('paid', 'completed', 'approved', 'success', 'active');
    v_sub := jsonb_build_object('count', n, 'unit_fee', v_sub_fee, 'revenue', round(rev, 2),
      'paystack_fees', round(rev * v_fee, 2), 'cost', round(n * c_sub, 2),
      'profit', round(rev - rev * v_fee - n * c_sub, 2), 'cost_set', c_sub > 0);
  exception when others then
    v_sub := jsonb_build_object('count', 0, 'unit_fee', v_sub_fee, 'revenue', 0, 'paystack_fees', 0, 'cost', 0, 'profit', 0, 'cost_set', c_sub > 0);
  end;

  -- AFA registrations
  begin
    select count(*), coalesce(sum(coalesce(amount_paid, 0)), 0) into n, rev
      from public.afa_registrations
     where created_at >= v_from and created_at < v_to and lower(coalesce(registration_status, '')) = 'completed';
    v_afa := jsonb_build_object('count', n, 'revenue', round(rev, 2), 'paystack_fees', round(rev * v_fee, 2),
      'cost', round(n * c_afa, 2), 'profit', round(rev - rev * v_fee - n * c_afa, 2), 'cost_set', c_afa > 0);
  exception when others then
    v_afa := jsonb_build_object('count', 0, 'revenue', 0, 'paystack_fees', 0, 'cost', 0, 'profit', 0, 'cost_set', c_afa > 0);
  end;

  -- Domain purchases (paid from the store wallet, so no Paystack fee)
  begin
    select count(*), coalesce(sum(coalesce(price, 0)), 0) into n, rev
      from public.domain_purchases where created_at >= v_from and created_at < v_to;
    v_domain := jsonb_build_object('count', n, 'revenue', round(rev, 2), 'paystack_fees', 0,
      'cost', round(n * c_domain, 2), 'profit', round(rev - n * c_domain, 2), 'cost_set', c_domain > 0);
  exception when others then
    v_domain := jsonb_build_object('count', 0, 'revenue', 0, 'paystack_fees', 0, 'cost', 0, 'profit', 0, 'cost_set', c_domain > 0);
  end;

  -- Spin to win payments
  begin
    select count(*), coalesce(sum(coalesce(p.amount, 0)), 0) into n, rev
      from public.spin_wheel_payments p
     where coalesce(nullif(to_jsonb(p)->>'created_at', ''), nullif(to_jsonb(p)->>'used_at', ''))::timestamptz >= v_from
       and coalesce(nullif(to_jsonb(p)->>'created_at', ''), nullif(to_jsonb(p)->>'used_at', ''))::timestamptz < v_to;
    v_spin := jsonb_build_object('count', n, 'revenue', round(rev, 2), 'paystack_fees', round(rev * v_fee, 2),
      'cost', 0, 'profit', round(rev - rev * v_fee, 2));
  exception when others then
    v_spin := jsonb_build_object('count', 0, 'revenue', 0, 'paystack_fees', 0, 'cost', 0, 'profit', 0);
  end;

  -- Product payments: posts, plans (weekly/monthly) and boosts paid from wallets, plus guest product payments
  begin
    select jsonb_build_object(
        'count', coalesce(sum(cnt), 0), 'revenue', round(coalesce(sum(amt), 0), 2),
        'paystack_fees', round(coalesce(sum(fee), 0), 2), 'cost', 0,
        'profit', round(coalesce(sum(amt - fee), 0), 2),
        'by_kind', coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'count', cnt, 'revenue', round(amt, 2)) order by amt desc), '[]'::jsonb))
      into v_products
      from (
        select kind, count(*) cnt, sum(-delta) amt, 0::numeric fee
          from public.wallet_ledger
         where kind in ('product_post', 'product_plan', 'product_boost') and delta < 0
           and created_at >= v_from and created_at < v_to
         group by kind
        union all
        select 'guest_product', count(*), coalesce(sum(a), 0), coalesce(sum(a), 0) * v_fee
          from (
            select coalesce(nullif(coalesce(to_jsonb(e)->>'amount_paid', to_jsonb(e)->>'amount', to_jsonb(e)->>'price'), '')::numeric, 0) a
              from public.store_product_entitlements e
             where e.created_at >= v_from and e.created_at < v_to
               and coalesce(to_jsonb(e)->>'payment_reference', to_jsonb(e)->>'reference') is not null
               and not exists (select 1 from public.wallet_ledger l
                                where l.reference = coalesce(to_jsonb(e)->>'payment_reference', to_jsonb(e)->>'reference'))
          ) g
         having count(*) > 0
      ) x;
  exception when others then
    v_products := jsonb_build_object('count', 0, 'revenue', 0, 'paystack_fees', 0, 'cost', 0, 'profit', 0, 'by_kind', '[]'::jsonb);
  end;

  -- Promo codes people generated to share with their customers
  begin
    select jsonb_build_object('count', count(*), 'gb', round(coalesce(sum(size_gb), 0), 2),
        'claimed', count(*) filter (where claimed_at is not null),
        'revenue', round(coalesce(sum(coalesce(nullif(coalesce(to_jsonb(p)->>'price', to_jsonb(p)->>'cost', to_jsonb(p)->>'amount'), '')::numeric, 0)), 0), 2),
        'by_network', coalesce((select jsonb_agg(jsonb_build_object('network', network, 'count', c, 'gb', g)) from (
            select network, count(*) c, round(coalesce(sum(size_gb), 0), 2) g from public.promo_codes
             where created_at >= v_from and created_at < v_to and coalesce(is_fake, false) = false group by network) z), '[]'::jsonb))
      into v_promo
      from public.promo_codes p
     where p.created_at >= v_from and p.created_at < v_to and coalesce(p.is_fake, false) = false;
  exception when others then
    v_promo := jsonb_build_object('count', 0, 'gb', 0, 'claimed', 0, 'revenue', 0, 'by_network', '[]'::jsonb);
  end;

  -- Bulk SMS by sales channel with selling and provider prices
  begin
    select jsonb_build_object(
        'channels', coalesce(jsonb_agg(jsonb_build_object('channel', ch, 'campaigns', camps, 'messages', msgs, 'pages', pgs,
          'revenue', round(rev_c, 2), 'cost', round(pgs * v_sms_cost, 2), 'profit', round(rev_c - pgs * v_sms_cost, 2)) order by ch), '[]'::jsonb),
        'cost_per_page', v_sms_cost)
      into v_sms
      from (
        select ch, count(*) camps, coalesce(sum(sent), 0) msgs, coalesce(sum(sent * pg), 0) pgs, coalesce(sum(kept), 0) rev_c
          from (
            select case when m.api_user_id is not null then 'api'
                        when m.sales_channel in ('dashboard', 'packages', 'storefront') then m.sales_channel
                        when m.owner_type <> 'customer' then 'storefront' else 'dashboard' end ch,
                   coalesce(m.sent_count, 0) sent,
                   greatest(1, ceil(char_length(coalesce(m.message, '')) / case when m.unicode = 'unicode' then 70.0 else 160.0 end)) pg,
                   coalesce(m.total_charge, 0) * coalesce(m.sent_count, 0)
                     / greatest(coalesce(jsonb_array_length(to_jsonb(m.recipients)), 0), 1) kept
              from public.sms_messages m
             where m.created_at >= v_from and m.created_at < v_to and coalesce(m.sent_count, 0) > 0
          ) s group by ch
      ) t;
  exception when others then
    v_sms := jsonb_build_object('channels', '[]'::jsonb, 'cost_per_page', v_sms_cost);
  end;
  v_sms := coalesce(v_sms, jsonb_build_object('channels', '[]'::jsonb, 'cost_per_page', v_sms_cost));

  begin
    select jsonb_build_object(
      'dashboard_recipient', coalesce(nullif(v_settings->>'sms_dashboard_recipient_price', '')::numeric, 0),
      'dashboard_page', coalesce(nullif(v_settings->>'sms_dashboard_page_price', '')::numeric, 0),
      'packages_recipient', coalesce(nullif(v_settings->>'sms_packages_recipient_price', '')::numeric, 0),
      'packages_page', coalesce(nullif(v_settings->>'sms_packages_page_price', '')::numeric, 0),
      'storefront_recipient', coalesce(nullif(v_settings->>'sms_storefront_recipient_price', '')::numeric, 0),
      'storefront_page', coalesce(nullif(v_settings->>'sms_storefront_page_price', '')::numeric, 0),
      'api_recipient', coalesce(nullif(v_settings->>'sms_api_recipient_price', '')::numeric, 0),
      'api_page', coalesce(nullif(v_settings->>'sms_api_page_price', '')::numeric, 0)) into v_prices;
  exception when others then v_prices := '{}'::jsonb;
  end;

  -- Every service with an API and what API users bought from it
  begin
    select coalesce(jsonb_agg(jsonb_build_object('service', service, 'orders', orders, 'sales', round(sales, 2),
        'profit', round(profit, 2)) order by sales desc), '[]'::jsonb)
      into v_api
      from (
        select 'Data bundles' service, count(*) orders, coalesce(sum(coalesce(amount, 0)), 0) sales, 0::numeric profit
          from public.orders
         where nullif(api_user, '') is not null and created_at >= v_from and created_at < v_to and coalesce(refunded, false) = false
        union all
        select 'Bulk SMS', count(*), coalesce(sum(coalesce(total_charge, 0)), 0), coalesce(sum(coalesce(total_charge, 0)), 0)
          from public.sms_messages
         where api_user_id is not null and created_at >= v_from and created_at < v_to
      ) a;
  exception when others then v_api := '[]'::jsonb;
  end;

  v_total := coalesce((v_agent->>'profit')::numeric, 0) + coalesce((v_sub->>'profit')::numeric, 0)
           + coalesce((v_afa->>'profit')::numeric, 0) + coalesce((v_domain->>'profit')::numeric, 0)
           + coalesce((v_spin->>'profit')::numeric, 0) + coalesce((v_products->>'profit')::numeric, 0)
           + coalesce((v_promo->>'revenue')::numeric, 0);

  return jsonb_build_object('from', v_from, 'to', v_to, 'paystack_fee_percent', round(v_fee * 100, 3),
    'agent_registrations', v_agent, 'subagent_registrations', v_sub, 'afa', v_afa, 'domains', v_domain,
    'spin', v_spin, 'products', v_products, 'promo_codes', v_promo,
    'sms', v_sms, 'sms_prices', v_prices, 'api_services', v_api, 'total_profit', round(v_total, 2));
end $function$;
revoke all on function public.admin_profit_extras(text, timestamptz, timestamptz) from public, anon;
grant execute on function public.admin_profit_extras(text, timestamptz, timestamptz) to authenticated;
