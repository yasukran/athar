-- Athar: guest orders and a DEMO online payment marker.
--
-- Guest orders: a visitor can reserve without an account. The order has no
-- customer_id; the farm still gets the name and phone, and the visitor keeps
-- the reference to look the order up.
--
-- Demo payment: no payment provider is connected. "online_demo" records that
-- the customer went through the simulated checkout screen. No money moves and
-- no card details are collected or stored.

alter table public.reservations alter column customer_id drop not null;
alter table public.reservations
  add column if not exists payment_method text not null default 'on_collection'
    check (payment_method in ('on_collection', 'online_demo')),
  add column if not exists payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'demo_paid'));

-- Let create_reservation run without a signed-in user. Everything else in the
-- function (stock locks, totals, notifications) stays exactly as defined.
do $$
declare v_def text; v_new text;
begin
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'create_reservation';
  v_new := replace(v_def, 'if v_uid is null then raise exception ''not_authenticated'' using errcode = ''28000''; end if;', '');
  if v_new = v_def then raise exception 'create_reservation: sign-in check not found'; end if;
  execute v_new;
end $$;
grant execute on function public.create_reservation(uuid, jsonb, public.fulfilment_type, text, text, timestamptz, text, text) to anon;

-- Marks a fresh order as paid through the demo checkout. Only works in the
-- first 15 minutes, on a pending order, and needs the unguessable reference.
create or replace function public.mark_demo_paid(p_reference text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.reservations
     set payment_method = 'online_demo', payment_status = 'demo_paid'
   where reference = p_reference and status = 'pending' and created_at > now() - interval '15 minutes';
  if not found then raise exception 'not_found'; end if;
end $$;
revoke execute on function public.mark_demo_paid(text) from public;
grant execute on function public.mark_demo_paid(text) to anon, authenticated;

-- What a guest sees when they look an order up by its reference. Only guest
-- orders are returned, and no phone number or address.
create or replace function public.guest_reservation(p_reference text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'reference', r.reference, 'status', r.status, 'fulfilment', r.fulfilment, 'total_aed', r.total_aed,
    'created_at', r.created_at, 'customer_name', r.customer_name,
    'payment_method', r.payment_method, 'payment_status', r.payment_status,
    'farm_id', f.id, 'farm_name_en', f.name_en, 'farm_name_ar', f.name_ar, 'farm_phone', f.phone,
    'items', (select jsonb_agg(jsonb_build_object('name_en', i.product_name_en, 'name_ar', i.product_name_ar,
              'unit', i.unit, 'quantity', i.quantity, 'unit_price_aed', i.unit_price_aed))
              from public.reservation_items i where i.reservation_id = r.id))
  from public.reservations r join public.farms f on f.id = r.farm_id
  where r.reference = upper(trim(p_reference)) and r.customer_id is null
$$;
revoke execute on function public.guest_reservation(text) from public;
grant execute on function public.guest_reservation(text) to anon, authenticated;
