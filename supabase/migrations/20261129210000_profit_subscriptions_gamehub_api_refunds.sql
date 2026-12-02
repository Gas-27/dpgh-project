-- Profit report: subscriptions (private + public share) with admin-set cost prices,
-- Game Hub spending, per-service API user profit, and refunded-order counts.
-- Profit stays computed only from non-refunded orders.

create table if not exists public.profit_subscription_costs (
  service_id uuid primary key references public.digital_services(id) on delete cascade,
  cost numeric not null check (cost >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table public.profit_subscription_costs enable row level security;

create or replace function public.admin_set_subscription_cost(p_service_id uuid, p_cost numeric)
returns void language plpgsql security definer set search_path to 'public' as $function$
begin
  if not public.is_wallet_admin() then raise exception 'Admin only' using errcode = '42501'; end if;
  if p_cost is null then delete from public.profit_subscription_costs where service_id = p_service_id; return; end if;
  if p_cost < 0 then raise exception 'Cost cannot be negative'; end if;
  insert into public.profit_subscription_costs (service_id, cost, updated_by) values (p_service_id, p_cost, auth.uid())
  on conflict (service_id) do update set cost = excluded.cost, updated_at = now(), updated_by = auth.uid();
end $function$;

revoke all on function public.admin_set_subscription_cost(uuid, numeric) from public, anon;
grant execute on function public.admin_set_subscription_cost(uuid, numeric) to authenticated;

create or replace function public.admin_profit_costs()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
begin
  if not public.is_wallet_admin() then raise exception 'Admin only' using errcode = '42501'; end if;
  return jsonb_build_object(
    'settings', (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'value', value, 'label', label) order by key), '[]'::jsonb) from public.profit_settings),
    'data_packages', (
      select coalesce(jsonb_agg(jsonb_build_object(
          'package_id', p.id, 'network', p.network, 'size_gb', p.size_gb, 'size_gb_text', p.size_gb_text, 'active', p.active,
          'price', p.price, 'agent_price', p.agent_price, 'api_price', p.api_price,
          'costs', (select coalesce(jsonb_object_agg(c.provider, c.cost), '{}'::jsonb) from public.profit_data_costs c where c.package_id = p.id),
          'providers_used', (select coalesce(jsonb_agg(distinct o.fulfillment_provider), '[]'::jsonb) from public.orders o
                              where o.package_id = p.id and o.fulfillment_provider is not null and o.created_at > now() - interval '30 days'))
        order by p.network, p.size_gb), '[]'::jsonb)
      from public.data_packages p),
    'boost_services', (
      select coalesce(jsonb_agg(jsonb_build_object(
          'service_id', sp.service_id, 'name', sp.service_name, 'provider', coalesce(sp.provider, 'exoboost'),
          'provider_rate', sp.provider_rate, 'price_per_1000', sp.admin_price_per_1000, 'cost_override', bc.cost_per_1000)
        order by sp.service_id), '[]'::jsonb)
      from public.social_boost_service_pricing sp
      left join public.profit_boost_costs bc on bc.service_id = sp.service_id
      where sp.service_id in (select split_part(service, ':', 1)::int from public.social_boost_orders
                               where created_at > now() - interval '90 days' and split_part(service, ':', 1) ~ '^\d+$')
         or bc.service_id is not null),
    'subscription_services', (
      select coalesce(jsonb_agg(jsonb_build_object(
          'service_id', d.id, 'name', d.name, 'service_type', d.service_type, 'price', d.price,
          'active', d.active, 'cost', sc.cost)
        order by d.service_type, d.name), '[]'::jsonb)
      from public.digital_services d
      left join public.profit_subscription_costs sc on sc.service_id = d.id
      where coalesce(d.archived, false) = false or sc.service_id is not null));
end $function$;

create or replace function public.admin_profit_report(p_period text default 'today', p_from timestamptz default null, p_to timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare
  v_today timestamptz := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
  v_from timestamptz; v_to timestamptz;
  v_fee numeric := public.profit_setting('paystack_fee_percent') / 100.0;
  v_sms_cost numeric := public.profit_setting('sms_cost_per_page');
  v_data jsonb; v_free jsonb; v_util jsonb; v_sms jsonb; v_boost jsonb; v_daily jsonb; v_missing jsonb;
  v_api_rows jsonb; v_api jsonb; v_sub_rows jsonb; v_sub jsonb; v_game jsonb; v_refunds jsonb;
  v_commission numeric;
  v_ref_data_n bigint; v_ref_data_amt numeric; v_ref_api_n bigint; v_ref_boost_n bigint; v_ref_sub_n bigint;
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

  select coalesce(sum(delta), 0) into v_commission from public.wallet_ledger
   where kind = 'commission' and created_at >= v_from and created_at < v_to;

  with o as (
    select o.id, o.created_at, o.payment_method, o.package_id, o.fulfillment_provider, o.amount, nullif(o.api_user, '') as api_user,
           coalesce(nullif(o.base_price, 0), o.amount, 0) as kept,
           coalesce(p.network, o.network) as network, coalesce(p.size_gb, o.size_gb) as size_gb,
           (lower(coalesce(o.fulfillment_status, '')) in ('completed', 'processing', 'delivered')
            or lower(coalesce(o.order_status, '')) in ('delivered', 'completed')) as sent
      from public.orders o left join public.data_packages p on p.id = o.package_id
     where o.created_at >= v_from and o.created_at < v_to
       and coalesce(o.refunded, false) = false
       and lower(coalesce(o.status, '')) not in ('failed', 'failure', 'refunded', 'cancelled', 'canceled', 'pending', 'unverified', 'abandoned')
  ), c as (
    select o.*, case when o.sent then public.profit_data_cost(o.package_id, o.fulfillment_provider) end as cost
      from o
  )
  select
    jsonb_build_object(
      'orders', count(*) filter (where payment_method not in ('free_data_claim', 'spin_wheel')),
      'gb', coalesce(sum(size_gb) filter (where payment_method not in ('free_data_claim', 'spin_wheel')), 0),
      'sales', round(coalesce(sum(amount) filter (where payment_method not in ('free_data_claim', 'spin_wheel')), 0), 2),
      'revenue', round(coalesce(sum(kept - case when lower(payment_method) = 'paystack' then amount * v_fee else 0 end)
                         filter (where payment_method not in ('free_data_claim', 'spin_wheel')), 0) - v_commission, 2),
      'reseller_commission', round(v_commission, 2),
      'paystack_fees', round(coalesce(sum(amount * v_fee) filter (where lower(payment_method) = 'paystack'), 0), 2),
      'cost', round(coalesce(sum(cost) filter (where payment_method not in ('free_data_claim', 'spin_wheel')), 0), 2),
      'missing_cost', count(*) filter (where sent and cost is null and payment_method not in ('free_data_claim', 'spin_wheel'))),
    jsonb_build_object(
      'orders', count(*) filter (where payment_method in ('free_data_claim', 'spin_wheel')),
      'gb', coalesce(sum(size_gb) filter (where payment_method in ('free_data_claim', 'spin_wheel')), 0),
      'cost', round(coalesce(sum(cost) filter (where payment_method in ('free_data_claim', 'spin_wheel')), 0), 2),
      'missing_cost', count(*) filter (where sent and cost is null and payment_method in ('free_data_claim', 'spin_wheel'))),
    coalesce((select jsonb_agg(m order by m.orders desc) from (
      select c2.network, c2.size_gb, c2.package_id, coalesce(c2.fulfillment_provider, '*') as provider, count(*) as orders
        from c c2 where c2.sent and c2.cost is null group by 1, 2, 3, 4) m), '[]'::jsonb),
    coalesce((select jsonb_agg(a order by a.profit desc) from (
      select c3.network, count(*) as orders,
             round(coalesce(sum(c3.amount), 0), 2) as sales,
             round(coalesce(sum(c3.kept), 0), 2) as revenue,
             round(coalesce(sum(c3.cost), 0), 2) as cost,
             round(coalesce(sum(c3.kept), 0) - coalesce(sum(c3.cost), 0), 2) as profit,
             count(*) filter (where c3.sent and c3.cost is null) as missing_cost
        from c c3
       where c3.api_user is not null and c3.payment_method not in ('free_data_claim', 'spin_wheel')
       group by c3.network) a), '[]'::jsonb)
  into v_data, v_free, v_missing, v_api_rows
  from c;

  v_data := v_data || jsonb_build_object('profit', round((v_data->>'revenue')::numeric - (v_data->>'cost')::numeric, 2));
  v_free := v_free || jsonb_build_object('profit', -((v_free->>'cost')::numeric));

  select jsonb_build_object(
      'orders', coalesce(sum((e->>'orders')::numeric), 0),
      'sales', round(coalesce(sum((e->>'sales')::numeric), 0), 2),
      'revenue', round(coalesce(sum((e->>'revenue')::numeric), 0), 2),
      'cost', round(coalesce(sum((e->>'cost')::numeric), 0), 2),
      'profit', round(coalesce(sum((e->>'profit')::numeric), 0), 2),
      'missing_cost', coalesce(sum((e->>'missing_cost')::numeric), 0),
      'by_network', v_api_rows)
    into v_api from jsonb_array_elements(v_api_rows) e;

  select jsonb_build_object(
      'transactions', coalesce(sum(n), 0), 'sales', round(coalesce(sum(sales), 0), 2),
      'revenue', round(coalesce(sum(comm), 0), 2),
      'reseller_commission', round((select coalesce(sum(c.commission_amount), 0) from public.purchase_commission_credits c
                                     where c.created_at >= v_from and c.created_at < v_to), 2),
      'cost', round((select coalesce(sum(c.commission_amount), 0) from public.purchase_commission_credits c
                      where c.created_at >= v_from and c.created_at < v_to), 2),
      'profit', round(coalesce(sum(comm), 0) - (select coalesce(sum(c.commission_amount), 0) from public.purchase_commission_credits c
                                                 where c.created_at >= v_from and c.created_at < v_to), 2),
      'by_type', coalesce(jsonb_agg(jsonb_build_object('type', product_type, 'transactions', n, 'sales', round(sales, 2),
                    'commission_percent', pct, 'profit', round(comm, 2)) order by sales desc), '[]'::jsonb))
    into v_util
    from (
      select product_type, count(*) n, sum(amount) sales, public.profit_setting('korba:' || product_type) pct,
             sum(amount) * public.profit_setting('korba:' || product_type) / 100.0 comm
        from public.korba_transaction_history
       where created_at >= v_from and created_at < v_to and lower(coalesce(status, '')) in ('completed', 'success', 'successful')
         and product_type <> 'subscription'
       group by product_type) k;

  select jsonb_build_object(
      'campaigns', count(*), 'messages_sent', coalesce(sum(sent_count), 0),
      'pages_sent', coalesce(sum(sent_count * pages), 0),
      'revenue', round(coalesce(sum(kept), 0), 2),
      'cost', round(coalesce(sum(sent_count * pages), 0) * v_sms_cost, 2),
      'profit', round(coalesce(sum(kept), 0) - coalesce(sum(sent_count * pages), 0) * v_sms_cost, 2),
      'cost_per_page_set', v_sms_cost > 0)
    into v_sms
    from (
      select coalesce(sent_count, 0) sent_count,
             greatest(1, ceil(char_length(coalesce(message, '')) / case when unicode = 'unicode' then 70.0 else 160.0 end)) pages,
             case when lower(coalesce(status, '')) = 'failed' then 0
                  when lower(coalesce(status, '')) in ('sent', 'partial') then coalesce(total_charge, 0) - coalesce(unit_price, 0) * coalesce(failed_count, 0)
                  else coalesce(total_charge, 0) end kept
        from public.sms_messages
       where created_at >= v_from and created_at < v_to) s;

  select jsonb_build_object(
      'orders', count(*), 'sales', round(coalesce(sum(amount), 0), 2),
      'revenue', round(coalesce(sum(kept), 0), 2), 'cost', round(coalesce(sum(cost), 0), 2),
      'profit', round(coalesce(sum(kept), 0) - coalesce(sum(cost), 0), 2),
      'missing_cost', count(*) filter (where cost is null))
    into v_boost
    from (
      select b.amount,
             coalesce(b.amount, 0) - coalesce(b.profit_amount, 0)
               - case when lower(coalesce(b.payment_method, '')) = 'paystack' then coalesce(b.amount, 0) * v_fee else 0 end kept,
             b.quantity / 1000.0 * coalesce(bc.cost_per_1000,
               sp.provider_rate * public.profit_setting('boost_rate:' || coalesce(nullif(b.provider, ''), sp.provider, 'exoboost'), 1)) cost
        from public.social_boost_orders b
        left join public.social_boost_service_pricing sp on sp.service_id::text = split_part(b.service, ':', 1)
        left join public.profit_boost_costs bc on bc.service_id::text = split_part(b.service, ':', 1)
       where b.created_at >= v_from and b.created_at < v_to
         and b.refunded_at is null and lower(coalesce(b.status, '')) not in ('failed', 'cancelled', 'canceled', 'refunded', 'pending')) x;

  -- Subscriptions: private share (seller profit already removed) + public share
  with u as (
    select s.service_id as sid, coalesce(d.name, s.service_name, 'Subscription') as name,
           case when d.service_type = 'private_shared' then 'private' else 'public' end as kind,
           coalesce(s.selling_price, 0) - coalesce(nullif(s.provider_payload->'store_credit'->>'store_profit', '')::numeric, 0) as kept
      from public.private_share_subscriptions s
      left join public.digital_services d on d.id::text = s.service_id
     where coalesce(s.paid_at, s.created_at) >= v_from and coalesce(s.paid_at, s.created_at) < v_to
       and lower(coalesce(s.payment_status, '')) = 'paid'
    union all
    select d.id::text, d.name, 'public', coalesce(d.price, 0)
      from public.digital_service_orders o
      join public.digital_services d on d.id = o.service_id
     where o.created_at >= v_from and o.created_at < v_to
       and lower(coalesce(o.payment_status, '')) = 'paid'
       and not exists (select 1 from public.private_share_subscriptions s2 where s2.payment_reference = o.paystack_reference)
  ), g as (
    select u.sid, u.name, u.kind, count(*) as sales, round(sum(u.kept), 2) as revenue, sc.cost as unit_cost
      from u left join public.profit_subscription_costs sc on sc.service_id::text = u.sid
     group by u.sid, u.name, u.kind, sc.cost
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'service_id', sid, 'name', name, 'kind', kind, 'sales', sales, 'revenue', revenue,
           'cost', round(coalesce(unit_cost, 0) * sales, 2),
           'profit', round(revenue - coalesce(unit_cost, 0) * sales, 2),
           'missing_cost', case when unit_cost is null then sales else 0 end) order by revenue desc), '[]'::jsonb)
    into v_sub_rows from g;

  select jsonb_build_object(
      'sales', coalesce(sum((e->>'sales')::numeric), 0),
      'revenue', round(coalesce(sum((e->>'revenue')::numeric), 0), 2),
      'cost', round(coalesce(sum((e->>'cost')::numeric), 0), 2),
      'profit', round(coalesce(sum((e->>'profit')::numeric), 0), 2),
      'missing_cost', coalesce(sum((e->>'missing_cost')::numeric), 0),
      'private_sales', coalesce(sum((e->>'sales')::numeric) filter (where e->>'kind' = 'private'), 0),
      'private_profit', round(coalesce(sum((e->>'profit')::numeric) filter (where e->>'kind' = 'private'), 0), 2),
      'public_sales', coalesce(sum((e->>'sales')::numeric) filter (where e->>'kind' = 'public'), 0),
      'public_profit', round(coalesce(sum((e->>'profit')::numeric) filter (where e->>'kind' = 'public'), 0), 2),
      'by_service', v_sub_rows)
    into v_sub from jsonb_array_elements(v_sub_rows) e;

  -- Game Hub spending: entry fees, lives, arrows and items paid from wallets (net of any refunds)
  select jsonb_build_object(
      'transactions', coalesce(count(*) filter (where delta < 0), 0),
      'revenue', round(coalesce(sum(-delta), 0), 2),
      'cost', 0,
      'profit', round(coalesce(sum(-delta), 0), 2),
      'by_kind', coalesce(jsonb_object_agg(kind, round(amt, 2)), '{}'::jsonb))
    into v_game
    from (
      select kind, sum(-delta) as amt, delta from public.wallet_ledger
       where kind in ('gamehub_tournament_fee', 'gamehub_snake_fee', 'gamehub_life', 'gamehub_arrow', 'gamehub_archery_item')
         and created_at >= v_from and created_at < v_to
       group by kind, delta) l;

  -- Refunded orders in the period (excluded from every profit figure above)
  select count(*), coalesce(sum(coalesce(nullif(refund_amount, 0), nullif(refunded_amount, 0), amount)), 0),
         count(*) filter (where nullif(api_user, '') is not null)
    into v_ref_data_n, v_ref_data_amt, v_ref_api_n
    from public.orders
   where created_at >= v_from and created_at < v_to
     and (coalesce(refunded, false) or lower(coalesce(status, '')) = 'refunded');
  select count(*) into v_ref_boost_n from public.social_boost_orders
   where created_at >= v_from and created_at < v_to
     and (refunded_at is not null or lower(coalesce(status, '')) = 'refunded');
  select count(*) into v_ref_sub_n from public.private_share_subscriptions
   where created_at >= v_from and created_at < v_to and lower(coalesce(payment_status, '')) like 'refund%';
  v_refunds := jsonb_build_object(
    'data_orders', v_ref_data_n, 'data_amount', round(v_ref_data_amt, 2), 'api_orders', v_ref_api_n,
    'boost_orders', v_ref_boost_n, 'subscriptions', v_ref_sub_n,
    'total_orders', v_ref_data_n + v_ref_boost_n + v_ref_sub_n);

  select coalesce(jsonb_agg(jsonb_build_object('day', d, 'orders', n, 'revenue', round(rev, 2), 'cost', round(cost, 2)) order by d), '[]'::jsonb)
    into v_daily
    from (
      select date_trunc('day', o.created_at at time zone 'UTC')::date d, count(*) n,
             sum(case when o.payment_method in ('free_data_claim', 'spin_wheel') then 0 else coalesce(nullif(o.base_price, 0), o.amount, 0)
                 - case when lower(o.payment_method) = 'paystack' then o.amount * v_fee else 0 end end) rev,
             sum(case when lower(coalesce(o.fulfillment_status, '')) in ('completed', 'processing', 'delivered')
                        or lower(coalesce(o.order_status, '')) in ('delivered', 'completed')
                      then coalesce(public.profit_data_cost(o.package_id, o.fulfillment_provider), 0) else 0 end) cost
        from public.orders o
       where o.created_at >= v_from and o.created_at < v_to and coalesce(o.refunded, false) = false
         and lower(coalesce(o.status, '')) not in ('failed', 'failure', 'refunded', 'cancelled', 'canceled', 'pending', 'unverified', 'abandoned')
       group by 1) t;

  return jsonb_build_object(
    'period', p_period, 'from', v_from, 'to', v_to,
    'data', v_data, 'free_data', v_free, 'utilities', v_util, 'sms', v_sms, 'social_boost', v_boost,
    'api', v_api, 'subscriptions', v_sub, 'gamehub', v_game, 'refunds', v_refunds,
    'total_profit', round((v_data->>'profit')::numeric + (v_free->>'profit')::numeric + (v_util->>'profit')::numeric
                          + (v_sms->>'profit')::numeric + (v_boost->>'profit')::numeric
                          + (v_sub->>'profit')::numeric + (v_game->>'profit')::numeric, 2),
    'data_daily', v_daily,
    'data_packages_missing_cost', v_missing);
end $function$;
