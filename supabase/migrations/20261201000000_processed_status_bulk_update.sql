-- "Processed" order status, bulk status update audit log, and admin-complaint hiding for Processed orders.
-- orders.order_status / fulfillment_status are plain text (no enum or CHECK), so 'processed' needs no schema change.

-- 1. Audit log for bulk status runs (written only by the admin API using the service role).
create table if not exists public.bulk_order_status_runs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null,
  admin_email text,
  target_status text not null,
  mode text not null default 'all',
  filters jsonb not null default '{}'::jsonb,
  counts jsonb not null default '{}'::jsonb,
  order_ids uuid[] not null default '{}',
  created_at timestamptz not null default now()
);

alter table public.bulk_order_status_runs enable row level security;

drop policy if exists "Admins can read bulk status runs" on public.bulk_order_status_runs;
create policy "Admins can read bulk status runs"
  on public.bulk_order_status_runs for select
  to authenticated
  using (public.has_role(auth.uid(), 'admin'::app_role));

revoke all on public.bulk_order_status_runs from anon, authenticated;
grant select on public.bulk_order_status_runs to authenticated;

-- 2. Complaints on Processed orders stay on the order but are hidden from the admin queue.
alter table public.complaints add column if not exists hidden_from_admin boolean not null default false;
create index if not exists idx_complaints_hidden_from_admin on public.complaints (hidden_from_admin);

create or replace function public.is_processed_order(p_order_status text, p_fulfillment_status text)
returns boolean
language sql
immutable
as $$
  select lower(coalesce(p_order_status, '')) = 'processed'
      or (lower(coalesce(p_order_status, '')) in ('', 'unknown') and lower(coalesce(p_fulfillment_status, '')) = 'processed');
$$;

create or replace function public.complaints_set_hidden_from_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  select public.is_processed_order(o.order_status, o.fulfillment_status)
    into new.hidden_from_admin
  from public.orders o
  where o.id = new.order_id;
  new.hidden_from_admin := coalesce(new.hidden_from_admin, false);
  return new;
end;
$$;

drop trigger if exists trg_complaints_set_hidden_from_admin on public.complaints;
create trigger trg_complaints_set_hidden_from_admin
  before insert on public.complaints
  for each row execute function public.complaints_set_hidden_from_admin();

create or replace function public.orders_sync_complaint_visibility()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_processed boolean := public.is_processed_order(new.order_status, new.fulfillment_status);
begin
  update public.complaints
     set hidden_from_admin = v_processed
   where order_id = new.id
     and hidden_from_admin is distinct from v_processed;
  return new;
end;
$$;

drop trigger if exists trg_orders_sync_complaint_visibility on public.orders;
create trigger trg_orders_sync_complaint_visibility
  after update of order_status, fulfillment_status on public.orders
  for each row
  when (old.order_status is distinct from new.order_status or old.fulfillment_status is distinct from new.fulfillment_status)
  execute function public.orders_sync_complaint_visibility();

-- Backfill (no-op until a Processed order exists).
update public.complaints c
   set hidden_from_admin = true
  from public.orders o
 where o.id = c.order_id
   and public.is_processed_order(o.order_status, o.fulfillment_status)
   and c.hidden_from_admin = false;
