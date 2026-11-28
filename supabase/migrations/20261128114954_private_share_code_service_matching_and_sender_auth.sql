-- Applied directly in Supabase on 2026-11-28. Do not re-run.
-- 1. Which sender domains belong to which service (Netflix codes only for Netflix accounts, Canva only for Canva, ...)
create table if not exists public.private_share_service_code_senders (
  service_id uuid not null references public.digital_services(id) on delete cascade,
  domain text not null check (domain ~ '^[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$'),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (service_id, domain)
);
alter table public.private_share_service_code_senders enable row level security;
drop policy if exists private_share_service_code_senders_admin_read on public.private_share_service_code_senders;
create policy private_share_service_code_senders_admin_read on public.private_share_service_code_senders
  for select to authenticated using ((select public.is_wallet_admin()));
revoke insert, update, delete on public.private_share_service_code_senders from anon, authenticated;

insert into public.private_share_service_code_senders (service_id, domain)
select ds.id, m.domain
from public.digital_services ds
join (values ('netflix','netflix.com'), ('canva','canva.com'), ('spotify','spotify.com'),
             ('apple','apple.com'), ('crunchyroll','crunchyroll.com'), ('claude','anthropic.com'),
             ('disney','disneyplus.com'), ('prime','primevideo.com'), ('prime','amazon.com'),
             ('hbo','hbomax.com'), ('hbo','max.com')) as m(keyword, domain)
  on lower(ds.name) like '%' || m.keyword || '%' or lower(coalesce(ds.slug,'')) like '%' || m.keyword || '%'
where ds.service_type = 'private_shared'
on conflict do nothing;

insert into public.private_share_code_senders (domain, active)
values ('canva.com', true), ('apple.com', true), ('crunchyroll.com', true), ('anthropic.com', true)
on conflict (domain) do nothing;

create or replace function public.private_share_sender_matches_service(p_sender_domain text, p_service_id uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select coalesce(p_sender_domain, '') <> '' and exists (
    select 1 from public.private_share_service_code_senders s
    where s.service_id = p_service_id and s.active
      and (p_sender_domain = s.domain or right(p_sender_domain, length(s.domain) + 1) = '.' || s.domain));
$$;
revoke execute on function public.private_share_sender_matches_service(text, uuid) from public, anon, authenticated;

create or replace function public.private_share_admin_set_service_code_sender(p_service_id uuid, p_domain text, p_active boolean default true)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_admin uuid := public.private_share_require_admin();
  v_domain text := lower(btrim(coalesce(p_domain, '')));
begin
  if v_domain !~ '^[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$' then
    raise exception 'Enter a sender domain such as netflix.com' using errcode = '22023';
  end if;
  if not exists (select 1 from public.digital_services where id = p_service_id) then
    raise exception 'Service not found' using errcode = 'P0002';
  end if;
  insert into public.private_share_service_code_senders (service_id, domain, active)
  values (p_service_id, v_domain, coalesce(p_active, true))
  on conflict (service_id, domain) do update set active = excluded.active;
  insert into public.private_share_code_senders (domain, active) values (v_domain, true) on conflict (domain) do nothing;
  perform public.private_share_log(v_admin, 'service_code_sender_saved', 'service', p_service_id,
    jsonb_build_object('domain', v_domain, 'active', coalesce(p_active, true)));
  return jsonb_build_object('service_id', p_service_id, 'domain', v_domain, 'active', coalesce(p_active, true));
end; $$;
revoke execute on function public.private_share_admin_set_service_code_sender(uuid, text, boolean) from public, anon;
grant execute on function public.private_share_admin_set_service_code_sender(uuid, text, boolean) to authenticated, service_role;

-- 2. Sender verification settings + extra info on stored codes
alter table public.private_share_inbound_settings
  add column if not exists require_sender_auth boolean not null default true,
  add column if not exists trusted_authserv_ids text[] not null default array['mx.google.com','mx.cloudflare.net','mailgun.org'];
alter table public.private_share_verification_codes
  add column if not exists auth_verified boolean not null default false,
  add column if not exists kind text;

-- 3. New ingest: candidate mailboxes (must resolve to exactly one registered email), verified sender, blocked email types
drop function if exists public.private_share_ingest_code(text, text, text, timestamptz);
create function public.private_share_ingest_code(
  p_mailbox text, p_sender text, p_code text, p_received_at timestamptz,
  p_auth_verified boolean default false, p_kind text default null, p_mailboxes text[] default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_candidates text[];
  v_ids uuid[];
  v_identity uuid;
  v_domain text;
  v_allowed boolean;
  v_require boolean;
  v_received timestamptz;
begin
  if p_code is null or p_code !~ '^[0-9]{4,8}$' then
    return jsonb_build_object('stored', false, 'reason', 'invalid_code');
  end if;
  if coalesce(p_kind, '') = 'account_change' then
    return jsonb_build_object('stored', false, 'reason', 'blocked_account_change');
  end if;

  select array_agg(distinct lower(btrim(x))) into v_candidates
  from unnest(array_append(coalesce(p_mailboxes, array[]::text[]), p_mailbox)) x
  where coalesce(btrim(x), '') <> '';

  select array_agg(id) into v_ids from public.private_share_email_identities
  where active and email = any(coalesce(v_candidates, array[]::text[]));
  if v_ids is null then
    return jsonb_build_object('stored', false, 'reason', 'unknown_mailbox');
  end if;
  if array_length(v_ids, 1) > 1 then
    return jsonb_build_object('stored', false, 'reason', 'ambiguous_mailbox');
  end if;
  v_identity := v_ids[1];

  v_domain := lower(substring(coalesce(p_sender, '') from '@([A-Za-z0-9.-]+)\s*>?\s*$'));
  if v_domain is null then
    return jsonb_build_object('stored', false, 'reason', 'sender_not_allowed');
  end if;
  select exists (
    select 1 from public.private_share_code_senders s
    where s.active and (v_domain = s.domain or right(v_domain, length(s.domain) + 1) = '.' || s.domain)
  ) or exists (
    select 1 from public.private_share_service_code_senders s
    where s.active and (v_domain = s.domain or right(v_domain, length(s.domain) + 1) = '.' || s.domain)
  ) into v_allowed;
  if not v_allowed then
    return jsonb_build_object('stored', false, 'reason', 'sender_not_allowed');
  end if;

  select coalesce(require_sender_auth, true) into v_require from public.private_share_inbound_settings where id = true;
  if coalesce(v_require, true) and not coalesce(p_auth_verified, false) then
    perform public.private_share_log(null, 'code_rejected_unverified_sender', 'email_identity', v_identity,
      jsonb_build_object('sender_domain', v_domain));
    return jsonb_build_object('stored', false, 'reason', 'sender_not_verified');
  end if;

  v_received := least(coalesce(p_received_at, now()), now());
  if v_received < now() - interval '15 minutes' then
    return jsonb_build_object('stored', false, 'reason', 'too_old');
  end if;

  insert into public.private_share_verification_codes (email_identity_id, sender_domain, code, received_at, expires_at, auth_verified, kind)
  values (v_identity, v_domain, p_code, v_received, v_received + interval '15 minutes', coalesce(p_auth_verified, false), p_kind)
  on conflict (email_identity_id, code, received_at) do nothing;

  perform public.private_share_log(null, 'code_received', 'email_identity', v_identity,
    jsonb_build_object('sender_domain', v_domain, 'kind', p_kind, 'auth_verified', coalesce(p_auth_verified, false)));
  return jsonb_build_object('stored', true);
end; $$;
revoke execute on function public.private_share_ingest_code(text, text, text, timestamptz, boolean, text, text[]) from public, anon, authenticated;
grant execute on function public.private_share_ingest_code(text, text, text, timestamptz, boolean, text, text[]) to service_role;

-- 4. Customer poll: only codes from the account's own service senders
create or replace function public.private_share_customer_poll_code(p_request_id uuid)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid := auth.uid();
  v_req public.private_share_verification_requests;
  v_asg public.private_share_assignments;
  v_service uuid;
  v_code text; v_expires timestamptz; v_matches integer;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  select * into v_req from public.private_share_verification_requests where id = p_request_id and customer_id = v_uid;
  if not found then raise exception 'Request not found' using errcode = 'P0002'; end if;
  select * into v_asg from public.private_share_assignments where id = v_req.assignment_id;
  if v_asg.status <> 'active' or v_asg.entitlement_expires_at <= now() then
    return jsonb_build_object('status', 'unavailable');
  end if;
  if v_req.status = 'completed' and v_req.customer_visible_note ~ '^[0-9]{4,8}$' and v_req.note_expires_at > now() then
    return jsonb_build_object('status', 'ready', 'code', v_req.customer_visible_note, 'expires_at', v_req.note_expires_at);
  end if;
  if v_req.status not in ('requested','in_progress') then return jsonb_build_object('status', 'expired'); end if;
  if v_req.requested_at < now() - interval '10 minutes' then
    update public.private_share_verification_requests set status = 'expired' where id = v_req.id;
    insert into public.private_share_verification_request_events (request_id, actor_id, event_type) values (v_req.id, v_uid, 'expired');
    return jsonb_build_object('status', 'expired');
  end if;
  select service_id into v_service from public.private_share_accounts where id = v_asg.account_id;

  select count(*) into v_matches
  from public.private_share_verification_codes c
  join public.private_share_account_email_links l on l.email_identity_id = c.email_identity_id
    and l.account_id = v_asg.account_id and l.role = 'verification'
  where c.expires_at > now() and c.received_at >= v_req.requested_at - interval '30 seconds'
    and public.private_share_sender_matches_service(c.sender_domain, v_service);
  if v_matches > 1 then
    update public.private_share_verification_requests set status = 'failed', customer_visible_note = 'Administrator review required' where id = v_req.id;
    insert into public.private_share_verification_request_events (request_id, actor_id, event_type, details)
      values (v_req.id, null, 'ambiguous_match', jsonb_build_object('matches', v_matches));
    return jsonb_build_object('status', 'awaiting_administrator');
  end if;

  select c.code, c.expires_at into v_code, v_expires
  from public.private_share_verification_codes c
  join public.private_share_account_email_links l on l.email_identity_id = c.email_identity_id
    and l.account_id = v_asg.account_id and l.role = 'verification'
  where c.expires_at > now() and c.received_at >= v_req.requested_at - interval '30 seconds'
    and public.private_share_sender_matches_service(c.sender_domain, v_service)
  order by c.received_at desc limit 1;

  if v_code is not null then
    update public.private_share_verification_requests set status = 'completed', customer_visible_note = v_code,
      note_expires_at = v_expires, completed_at = now() where id = v_req.id;
    insert into public.private_share_verification_request_events (request_id, actor_id, event_type) values (v_req.id, v_uid, 'code_delivered');
    return jsonb_build_object('status', 'ready', 'code', v_code, 'expires_at', v_expires);
  end if;
  return jsonb_build_object('status', 'waiting', 'expires_at', v_req.requested_at + interval '10 minutes');
end; $$;

-- 5. Guest poll: same service filter, and only codes that arrived around/after the request (was 10 minutes before)
create or replace function public.private_share_guest_poll_code(p_request_id uuid, p_reference text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_req public.private_share_verification_requests;
  v_asg public.private_share_assignments;
  v_service uuid;
  v_code text; v_expires timestamptz;
begin
  select r.* into v_req
  from public.private_share_verification_requests r
  join public.private_share_assignments a on a.id = r.assignment_id
  join public.private_share_subscriptions s on s.id = a.subscription_id
  where r.id = p_request_id and s.payment_reference = p_reference;
  if not found then raise exception 'Request not found' using errcode = 'P0002'; end if;
  select * into v_asg from public.private_share_assignments where id = v_req.assignment_id;
  if v_asg.status <> 'active' or v_asg.entitlement_expires_at <= now() then
    return jsonb_build_object('status', 'unavailable');
  end if;
  select service_id into v_service from public.private_share_accounts where id = v_asg.account_id;

  select c.code, c.expires_at into v_code, v_expires
  from public.private_share_verification_codes c
  join public.private_share_account_email_links l on l.email_identity_id = c.email_identity_id
    and l.account_id = v_asg.account_id and l.role = 'verification'
  where c.expires_at > now() and c.received_at >= v_req.requested_at - interval '2 minutes'
    and public.private_share_sender_matches_service(c.sender_domain, v_service)
  order by c.received_at desc limit 1;

  if v_code is not null then
    if v_req.status in ('requested','in_progress') then
      update public.private_share_verification_requests set status = 'completed', customer_visible_note = v_code,
        note_expires_at = v_expires, completed_at = now() where id = v_req.id;
      insert into public.private_share_verification_request_events (request_id, actor_id, event_type)
        values (v_req.id, null, 'code_delivered');
    end if;
    return jsonb_build_object('status', 'ready', 'code', v_code, 'expires_at', v_expires);
  end if;

  if v_req.status not in ('requested','in_progress') or v_req.requested_at < now() - interval '10 minutes' then
    if v_req.status in ('requested','in_progress') then
      update public.private_share_verification_requests set status = 'expired' where id = v_req.id;
    end if;
    return jsonb_build_object('status', 'expired');
  end if;
  return jsonb_build_object('status', 'waiting', 'expires_at', v_req.requested_at + interval '10 minutes');
end; $$;

-- 6. Scheduled cleanup of old codes (no longer depends on a new email arriving)
delete from public.private_share_verification_codes where expires_at < now() - interval '1 hour';
select cron.unschedule(jobid) from cron.job where jobname = 'private-share-code-cleanup';
select cron.schedule('private-share-code-cleanup', '*/15 * * * *',
  $c$delete from public.private_share_verification_codes where expires_at < now() - interval '1 hour'$c$);
