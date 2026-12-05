-- Admin-only list of paid service orders (public-share purchases) with the service price,
-- so the admin Paid Subscriptions section can show public and private purchases side by side.

create or replace function public.admin_list_service_purchases(p_limit integer default 2000)
returns table (
  id uuid,
  service_name text,
  service_type text,
  customer_phone text,
  amount numeric,
  payment_status text,
  purchased_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.private_share_require_admin();

  return query
  select o.id, s.name, s.service_type::text, o.customer_phone, coalesce(s.price, 0)::numeric,
         o.payment_status::text, o.access_granted_at
  from public.digital_service_orders o
  join public.digital_services s on s.id = o.service_id
  where o.payment_status = 'paid' and o.access_granted_at is not null
  order by o.access_granted_at desc
  limit greatest(1, least(coalesce(p_limit, 2000), 5000));
end; $$;

revoke all on function public.admin_list_service_purchases(integer) from public, anon;
grant execute on function public.admin_list_service_purchases(integer) to authenticated;
