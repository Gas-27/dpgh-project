-- Ad-number packs: one price everywhere (GHS 1.5 / 3 / 6), per-channel tracking,
-- a guest-safe lookup of paid packs, and a profit report section.

alter table public.generated_sms_numbers add column if not exists sales_channel text;
create index if not exists idx_generated_sms_numbers_channel on public.generated_sms_numbers (sales_channel, created_at);

create or replace function public.generate_sms_numbers(
  p_owner_type text,
  p_owner_id uuid,
  p_count integer,
  p_network text default 'mixed'
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_type text := case when p_owner_type = 'sub_subagent' then 'subsubagent' else p_owner_type end;
  v_price numeric;
  v_owner uuid;
  v_batch uuid := gen_random_uuid();
  v_have integer := 0;
  v_added integer;
  v_attempt integer := 0;
  v_row public.wallet_ledger;
  v_numbers jsonb;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if v_type not in ('customer', 'agent', 'subagent', 'subsubagent') then
    raise exception 'Unsupported wallet owner type' using errcode = '22023';
  end if;
  if p_network not in ('mixed', 'mtn', 'telecel') then
    raise exception 'Invalid network' using errcode = '22023';
  end if;
  v_price := case p_count when 250 then 1.5 when 500 then 3 when 1000 then 6 else null end;
  if v_price is null then raise exception 'Invalid package size' using errcode = '22023'; end if;

  v_owner := public.wallet_resolve_own(v_type, p_owner_id);
  v_row := public.wallet_apply_internal(v_type, v_owner, -v_price, 'sms_numbers', v_batch::text,
    p_count || ' generated SMS numbers', auth.uid());

  while v_have < p_count and v_attempt < 16 loop
    v_attempt := v_attempt + 1;
    with others as materialized (
      select right(regexp_replace(k.customer_number, '\D', '', 'g'), 9) n9 from public.korba_transaction_history k
      union
      select right(regexp_replace(u.recipient_number, '\D', '', 'g'), 9) from public.ussd_transactions u
      union
      select right(regexp_replace(o.customer_number, '\D', '', 'g'), 9) from public.old_extracted_contacts o
    ), raw as (
      select g,
        case when p_network = 'mtn' then 'mtn'
             when p_network = 'telecel' then 'telecel'
             when random() < 0.5 then 'mtn' else 'telecel' end net
      from generate_series(1, (p_count - v_have) * 4 + 80) g
    ), cand as (
      select r.net,
        (case when r.net = 'mtn'
              then (array['24','25','53','54','55','59'])[1 + floor(random() * 6)::int]
              else (array['20','50'])[1 + floor(random() * 2)::int] end)
        || lpad((1000000 + floor(random() * 9000000))::bigint::text, 7, '0') n9
      from raw r
    ), fresh as (
      select distinct on (c.n9) c.n9, c.net
      from cand c
      where ('0' || c.n9) ~ '^0(24|25|53|54|55|59|20|50)[0-9]{7}$'
        -- skip subscriber parts that look made up: long runs, 4-digit sequences, repeated halves
        and right(c.n9, 7) !~ '(\d)\1{3}'
        and right(c.n9, 7) !~ '(0123|1234|2345|3456|4567|5678|6789|9876|8765|7654|6543|5432|4321|3210)'
        and right(c.n9, 7) !~ '^(\d{2})\1{2}'
        and right(c.n9, 7) !~ '^(\d{3})\1'
        and right(c.n9, 7) !~ '(000|999)'
        and not exists (
          select 1 from public.orders o
          where right(regexp_replace(o.customer_number, '\D', '', 'g'), 9) = c.n9)
        and not exists (select 1 from others x where x.n9 = c.n9)
        and not exists (select 1 from public.generated_sms_numbers gn where gn.number9 = c.n9)
      limit (p_count - v_have)
    )
    insert into public.generated_sms_numbers (number9, phone_number, network, owner_type, owner_id, owner_user_id, batch_id, sales_channel)
    select f.n9, '0' || f.n9, f.net, v_type, v_owner, auth.uid(), v_batch, 'dashboard' from fresh f
    on conflict (number9) do nothing;
    get diagnostics v_added = row_count;
    v_have := v_have + v_added;
  end loop;

  if v_have < p_count then
    raise exception 'Could not generate enough fresh numbers. Your wallet was not charged.' using errcode = 'P0001';
  end if;

  select jsonb_agg(phone_number) into v_numbers from public.generated_sms_numbers where batch_id = v_batch;
  return jsonb_build_object('batch_id', v_batch, 'count', v_have, 'price', v_price,
    'balance_after', v_row.balance_after, 'numbers', v_numbers);
end;
$$;

revoke all on function public.generate_sms_numbers(text, uuid, integer, text) from public, anon;
grant execute on function public.generate_sms_numbers(text, uuid, integer, text) to authenticated;

-- Guests (storefront / packages page) have no account, so they look their packs up by the
-- Paystack reference they were given. Numbers only exist after the webhook confirmed payment.
create or replace function public.get_paid_sms_numbers(p_references text[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'reference', x.ref, 'count', x.cnt, 'network', x.net, 'created_at', x.created_at, 'numbers', x.nums)
      order by x.created_at desc), '[]'::jsonb)
  from (
    select substr(g.owner_type, 9) ref, count(*) cnt, min(g.created_at) created_at,
           case when count(distinct g.network) = 1 then min(g.network) else 'mixed' end net,
           jsonb_agg(g.phone_number order by g.phone_number) nums
      from public.generated_sms_numbers g
     where g.owner_type = any (select 'payment:' || r from unnest(p_references[1:20]) r)
     group by g.owner_type
  ) x;
$$;
revoke all on function public.get_paid_sms_numbers(text[]) from public;
grant execute on function public.get_paid_sms_numbers(text[]) to anon, authenticated;

-- Profit report: number-pack sales by channel. Numbers cost nothing to make, so profit is
-- the amount paid minus the Paystack fee on public (Paystack) sales.
alter function public.admin_profit_extras(text, timestamptz, timestamptz)
  rename to admin_profit_extras_pre_numbers;
revoke all on function public.admin_profit_extras_pre_numbers(text, timestamptz, timestamptz) from public, anon, authenticated;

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
  v_fee numeric := public.profit_setting('paystack_fee_percent') / 100.0;
  v_unit constant numeric := 0.006;
  v_numbers jsonb;
  v_profit numeric;
begin
  if not public.is_wallet_admin() then
    raise exception 'Admin only' using errcode = '42501';
  end if;

  v_report := public.admin_profit_extras_pre_numbers(p_period, p_from, p_to);
  v_from := (v_report->>'from')::timestamptz;
  v_to := (v_report->>'to')::timestamptz;

  begin
    select jsonb_build_object(
        'channels', coalesce(jsonb_agg(jsonb_build_object(
          'channel', ch, 'packs', packs, 'numbers', nums,
          'revenue', round(rev, 2), 'paystack_fees', round(fees, 2), 'profit', round(rev - fees, 2)) order by ch), '[]'::jsonb),
        'revenue', round(coalesce(sum(rev), 0), 2),
        'paystack_fees', round(coalesce(sum(fees), 0), 2),
        'packs', coalesce(sum(packs), 0),
        'numbers', coalesce(sum(nums), 0),
        'profit', round(coalesce(sum(rev - fees), 0), 2))
      into v_numbers
      from (
        select ch, count(*) packs, sum(n) nums, sum(n) * v_unit rev,
               case when ch = 'dashboard' then 0 else sum(n) * v_unit * v_fee end fees
          from (
            select case when g.owner_type like 'payment:%' then coalesce(nullif(g.sales_channel, ''), 'packages')
                        else 'dashboard' end ch,
                   count(*) n
              from public.generated_sms_numbers g
             where g.created_at >= v_from and g.created_at < v_to
             group by g.batch_id, g.owner_type, g.sales_channel
          ) b
         group by ch
      ) t;
  exception when others then
    v_numbers := null;
  end;

  v_numbers := coalesce(v_numbers, jsonb_build_object('channels', '[]'::jsonb, 'revenue', 0, 'paystack_fees', 0, 'packs', 0, 'numbers', 0, 'profit', 0));
  v_profit := coalesce((v_numbers->>'profit')::numeric, 0);

  return v_report
    || jsonb_build_object('number_generation', v_numbers)
    || jsonb_build_object('total_profit', round(coalesce((v_report->>'total_profit')::numeric, 0) + v_profit, 2));
end;
$function$;
revoke all on function public.admin_profit_extras(text, timestamptz, timestamptz) from public, anon;
grant execute on function public.admin_profit_extras(text, timestamptz, timestamptz) to authenticated;
