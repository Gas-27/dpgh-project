-- Applied directly in Supabase on 2026-11-28. Do not re-run.
-- credit_private_share_subscription now credits the seller store ONLY its profit
-- (store sell price - greatest(admin price, store base_price)) via wallet_apply_internal,
-- once per payment reference. Plus a 13-argument compatibility overload used by paystack-webhook.

create or replace function public.credit_private_share_subscription(p_reference text, p_amount_paid numeric, p_metadata jsonb, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $function$
declare
  v_existing public.private_share_subscriptions;
  v_row public.private_share_subscriptions;
  v_svc record;
  v_service_id uuid;
  v_kind text; v_store uuid; v_store_ok boolean := false;
  v_sell numeric; v_base numeric; v_required numeric; v_fee numeric; v_status text := 'paid';
  v_problem text; v_phone text; v_customer uuid; v_mode text; v_wa text; v_url text; v_msg text;
  v_assign jsonb;
  v_cost numeric; v_revenue numeric; v_profit numeric := 0; v_credit jsonb;
begin
  if coalesce(auth.role(), '') <> 'service_role' and current_user not in ('postgres','supabase_admin') then
    raise exception 'Server only' using errcode = '42501';
  end if;
  if coalesce(trim(p_reference), '') = '' then raise exception 'Missing reference'; end if;

  select * into v_existing from public.private_share_subscriptions where payment_reference = p_reference;
  if found then
    return jsonb_build_object('id', v_existing.id, 'payment_status', v_existing.payment_status, 'already_processed', true);
  end if;

  begin v_service_id := nullif(trim(p_metadata->>'service_id'), '')::uuid; exception when others then v_service_id := null; end;
  select id, name, price, service_type, active into v_svc from public.digital_services where id = v_service_id;
  if v_svc.id is null then v_problem := 'unknown service';
  elsif v_svc.active is false then v_problem := 'service is switched off';
  end if;

  v_kind := nullif(lower(trim(coalesce(nullif(p_metadata->>'seller_store_kind',''),
              case when coalesce(p_metadata->>'subsubagent_store_id','') <> '' then 'subsubagent'
                   when coalesce(p_metadata->>'subagent_store_id','') <> '' then 'subagent'
                   when coalesce(p_metadata->>'agent_store_id','') <> '' then 'agent' end, ''))), '');
  begin
    v_store := nullif(trim(coalesce(nullif(p_metadata->>'seller_store_id',''), nullif(p_metadata->>'subsubagent_store_id',''),
                 nullif(p_metadata->>'subagent_store_id',''), nullif(p_metadata->>'agent_store_id',''), '')), '')::uuid;
  exception when others then v_store := null; end;
  if v_kind = 'agent' then v_store_ok := exists (select 1 from public.agent_stores where id = v_store);
  elsif v_kind = 'subagent' then v_store_ok := exists (select 1 from public.subagent_stores where id = v_store);
  elsif v_kind = 'subsubagent' then v_store_ok := exists (select 1 from public.sub_subagent_stores where id = v_store);
  end if;
  if not v_store_ok then v_kind := null; v_store := null; end if;

  if v_store is not null then
    select sell_price, base_price into v_sell, v_base from public.agent_service_pricing where agent_store_id = v_store and service_id = v_service_id;
  end if;
  v_required := greatest(coalesce(v_svc.price, 0), coalesce(v_sell, 0));
  begin v_fee := coalesce(nullif(trim(p_metadata->>'fee_amount'),'')::numeric, 0); exception when others then v_fee := 0; end;
  v_fee := least(greatest(coalesce(v_fee, 0), 0), greatest(coalesce(p_amount_paid, 0) - v_required, 0));
  if v_problem is null and v_required <= 0 then v_problem := 'service has no price set'; end if;
  if v_problem is null and coalesce(p_amount_paid, 0) + 0.01 < v_required then
    v_problem := format('underpaid: paid %s, minimum %s', p_amount_paid, v_required);
  end if;

  v_phone := nullif(regexp_replace(coalesce(p_metadata->>'customer_phone', ''), '\D', '', 'g'), '');
  if v_phone is not null and public.is_phone_blocked(v_phone) then
    v_problem := coalesce(v_problem || '; ', '') || 'blocked number ' || v_phone;
    v_phone := null;
  end if;
  if v_problem is not null then v_status := 'failed'; end if;

  begin v_customer := nullif(p_metadata->>'customer_id','')::uuid; exception when others then v_customer := null; end;
  if v_customer is not null and not exists (select 1 from auth.users where id = v_customer) then v_customer := null; end if;

  v_mode := case when lower(coalesce(p_metadata->>'private_delivery_mode', p_metadata->>'delivery_mode', '')) = 'whatsapp' then 'whatsapp' else 'onsite' end;
  if v_mode = 'whatsapp' and v_status = 'paid' then
    select whatsapp_number into v_wa from public.subscription_settings limit 1;
    v_msg := format('Hello, I paid for %s. Payment reference: %s', coalesce(v_svc.name, p_metadata->>'service_name'), p_reference);
    if v_wa is not null then
      v_url := 'https://wa.me/' || regexp_replace(v_wa, '\D', '', 'g') || '?text=' || replace(replace(v_msg, ' ', '%20'), ':', '%3A');
    end if;
  end if;

  insert into public.private_share_subscriptions (
    payment_reference, customer_id, customer_name, customer_email, customer_phone,
    service_id, service_name, service_link, amount, fee_amount, selling_price,
    seller_store_kind, seller_store_id, payment_status, paid_at,
    whatsapp_number, whatsapp_url, whatsapp_message, delivery_mode, provider_payload)
  values (
    p_reference, v_customer, nullif(p_metadata->>'customer_name',''), nullif(p_metadata->>'customer_email',''), v_phone,
    coalesce(v_service_id::text, nullif(p_metadata->>'service_id','')), coalesce(v_svc.name, p_metadata->>'service_name', 'Subscription'),
    nullif(p_metadata->>'service_link',''), round(coalesce(p_amount_paid, 0), 2), round(v_fee, 2),
    round(greatest(coalesce(p_amount_paid, 0) - v_fee, 0), 2),
    v_kind, v_store, v_status, now(),
    case when v_url is not null then v_wa end, v_url, case when v_url is not null then v_msg end, v_mode,
    coalesce(p_payload, '{}'::jsonb) || jsonb_build_object('audit', jsonb_build_object('required_minimum', v_required, 'problem', v_problem)))
  on conflict (payment_reference) do nothing
  returning * into v_row;

  if v_row.id is null then
    select * into v_row from public.private_share_subscriptions where payment_reference = p_reference;
    return jsonb_build_object('id', v_row.id, 'payment_status', v_row.payment_status, 'already_processed', true);
  end if;

  if v_status = 'paid' and v_store is not null then
    v_cost := greatest(coalesce(v_svc.price, 0), coalesce(v_base, 0));
    v_revenue := least(coalesce(v_sell, v_row.selling_price), v_row.selling_price);
    v_profit := round(greatest(coalesce(v_revenue, 0) - v_cost, 0), 2);
    if v_profit > 0 then
      begin
        perform public.wallet_apply_internal(v_kind, v_store, v_profit, 'subscription_profit', p_reference,
          'Subscription sale profit: ' || coalesce(v_svc.name, 'subscription'), null, false);
        v_credit := jsonb_build_object('store_profit', v_profit, 'cost', v_cost, 'revenue', v_revenue);
      exception when others then
        v_credit := jsonb_build_object('store_profit_error', sqlerrm, 'store_profit', v_profit);
      end;
    else
      v_credit := jsonb_build_object('store_profit', 0, 'cost', v_cost, 'revenue', v_revenue);
    end if;
    update public.private_share_subscriptions
      set provider_payload = coalesce(provider_payload, '{}'::jsonb) || jsonb_build_object('store_credit', v_credit)
      where id = v_row.id;
  end if;

  if v_status = 'paid' and v_svc.service_type = 'private_shared' then
    begin v_assign := public.private_share_assign(v_row.id);
    exception when others then v_assign := jsonb_build_object('status', 'pending_fulfillment', 'error', sqlerrm); end;
  end if;

  return jsonb_build_object('id', v_row.id, 'payment_status', v_status, 'problem', v_problem, 'assignment', v_assign,
    'store_profit', v_profit, 'already_processed', false);
end $function$;

create or replace function public.credit_private_share_subscription(
  p_reference text, p_amount numeric, p_customer_id text, p_customer_name text, p_customer_email text,
  p_customer_phone text, p_service_id text, p_service_name text, p_service_link text,
  p_seller_store_kind text, p_seller_store_id text, p_fee_amount numeric, p_provider_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $function$
declare
  v_meta jsonb := '{}'::jsonb;
  v_raw jsonb := p_provider_payload #> '{data,metadata}';
begin
  if coalesce(auth.role(), '') <> 'service_role' and current_user not in ('postgres','supabase_admin') then
    raise exception 'Server only' using errcode = '42501';
  end if;
  if v_raw is not null then
    if jsonb_typeof(v_raw) = 'object' then v_meta := v_raw;
    elsif jsonb_typeof(v_raw) = 'string' then
      begin v_meta := (v_raw #>> '{}')::jsonb; exception when others then v_meta := '{}'::jsonb; end;
      if jsonb_typeof(v_meta) <> 'object' then v_meta := '{}'::jsonb; end if;
    end if;
  end if;
  v_meta := v_meta || jsonb_strip_nulls(jsonb_build_object(
    'customer_id', p_customer_id, 'customer_name', p_customer_name, 'customer_email', p_customer_email,
    'customer_phone', p_customer_phone, 'service_id', p_service_id, 'service_name', p_service_name,
    'service_link', p_service_link, 'seller_store_kind', p_seller_store_kind, 'seller_store_id', p_seller_store_id,
    'fee_amount', p_fee_amount));
  return public.credit_private_share_subscription(p_reference, p_amount, v_meta,
    coalesce(p_provider_payload, '{}'::jsonb) || jsonb_build_object('event_source', 'paystack-webhook'));
end $function$;

revoke execute on function public.credit_private_share_subscription(text, numeric, jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.credit_private_share_subscription(text, numeric, text, text, text, text, text, text, text, text, text, numeric, jsonb) from public, anon, authenticated;
grant execute on function public.credit_private_share_subscription(text, numeric, jsonb, jsonb) to service_role;
grant execute on function public.credit_private_share_subscription(text, numeric, text, text, text, text, text, text, text, text, text, numeric, jsonb) to service_role;
