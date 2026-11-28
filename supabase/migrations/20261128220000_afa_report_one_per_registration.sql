-- AFA report fixes:
--  1) Visitors (not signed in) must be able to upload the report screenshot.
--  2) A registration can only be reported once; later attempts are rejected.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'complaint-screenshots',
  'complaint-screenshots',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif']
)
on conflict (id) do update set public = true;

drop policy if exists "Report screenshots can be uploaded" on storage.objects;
create policy "Report screenshots can be uploaded"
  on storage.objects for insert
  to anon, authenticated
  with check (
    bucket_id = 'complaint-screenshots'
    and (name like 'afa-reports/%' or name like 'chatbot/%')
  );

drop policy if exists "Report screenshots can be read" on storage.objects;
create policy "Report screenshots can be read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'complaint-screenshots');

create or replace function public.get_reported_afa_registration_ids(p_ids uuid[])
returns table (registration_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct r.registration_id
  from public.afa_registration_reports r
  where r.registration_id = any (p_ids);
$$;

revoke all on function public.get_reported_afa_registration_ids(uuid[]) from public;
grant execute on function public.get_reported_afa_registration_ids(uuid[]) to anon, authenticated;

create or replace function public.submit_afa_registration_report(
  p_registration_id uuid,
  p_phone text,
  p_name text,
  p_dialed_1848 boolean,
  p_notes text,
  p_screenshot_url text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_phone text;
  v_name text;
begin
  if not coalesce(p_dialed_1848, false) then
    raise exception 'Dial confirmation is required';
  end if;
  if length(trim(coalesce(p_notes, ''))) > 2000 then
    raise exception 'Report notes are too long';
  end if;
  if p_screenshot_url is not null and length(p_screenshot_url) > 2048 then
    raise exception 'Screenshot URL is too long';
  end if;

  select r.customer_phone, r.customer_name into v_phone, v_name
  from public.afa_registrations r
  where r.id = p_registration_id
    and regexp_replace(coalesce(r.customer_phone, ''), '[^0-9]', '', 'g') = regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');

  if v_phone is null then
    raise exception 'Registration not found';
  end if;

  -- Serialise concurrent submissions for the same registration.
  perform pg_advisory_xact_lock(hashtext('afa-report:' || p_registration_id::text));

  if exists (
    select 1 from public.afa_registration_reports x
    where x.registration_id = p_registration_id
  ) then
    raise exception 'ALREADY_REPORTED' using errcode = '23505';
  end if;

  insert into public.afa_registration_reports
    (customer_phone, customer_name, registration_id, dialed_1848, notes, status)
  values
    (v_phone, coalesce(v_name, p_name), p_registration_id, true,
      nullif(concat_ws(E'\n', nullif(trim(p_notes), ''), case when p_screenshot_url is not null then 'Screenshot: ' || p_screenshot_url end), ''),
      'pending')
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.submit_afa_registration_report(uuid, text, text, boolean, text, text) from public;
grant execute on function public.submit_afa_registration_report(uuid, text, text, boolean, text, text) to anon, authenticated;
