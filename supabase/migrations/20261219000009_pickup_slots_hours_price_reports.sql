-- Athar: farm opening hours, pickup slots and farmer-reported market prices.
-- These come from tester feedback: a customer wants the pickup pin and hours
-- before ordering, and a seller wants a pickup time so a packed box is not left waiting.

-- ---------------------------------------------------------------------------
-- Opening hours and pickup slots
-- ---------------------------------------------------------------------------
alter table public.farms
  add column if not exists open_time time not null default '08:00',
  add column if not exists close_time time not null default '18:00',
  -- Days the farm is open for collection: 0 = Sunday ... 6 = Saturday.
  add column if not exists open_days int[] not null default '{0,1,2,3,4,5,6}',
  add column if not exists pickup_slot_capacity int not null default 4 check (pickup_slot_capacity between 1 and 100);
alter table public.farms drop constraint if exists farms_hours_valid;
alter table public.farms add constraint farms_hours_valid check (close_time > open_time and open_days <@ '{0,1,2,3,4,5,6}'::int[]);
grant update (open_time, close_time, open_days, pickup_slot_capacity) on public.farms to authenticated;

-- One-hour pickup slots a farm still has room in, in UAE time. Slots start at
-- least one hour from now, inside opening hours, on open days.
create or replace function public.available_pickup_slots(p_farm_id uuid, p_days int default 7)
returns table (slot timestamptz, remaining int)
language sql stable security definer set search_path = public as $$
  with f as (
    select * from public.farms where id = p_farm_id and status = 'verified' and deleted_at is null and offers_pickup
  ),
  days as (
    select (now() at time zone 'Asia/Dubai')::date + g as d from generate_series(0, least(greatest(p_days, 1), 14) - 1) g
  ),
  slots as (
    select ((d.d + f.open_time) + make_interval(hours => h)) at time zone 'Asia/Dubai' as slot, f.pickup_slot_capacity as capacity
    from f cross join days d
    cross join lateral generate_series(0, (extract(epoch from (f.close_time - f.open_time)) / 3600)::int - 1) h
    where extract(dow from d.d)::int = any (f.open_days)
  )
  select s.slot, (s.capacity - count(r.id))::int
  from slots s
  left join public.reservations r on r.farm_id = p_farm_id and r.pickup_at = s.slot and r.status not in ('cancelled', 'rejected')
  where s.slot >= now() + interval '1 hour'
  group by s.slot, s.capacity
  having count(r.id) < s.capacity
  order by s.slot
$$;
revoke execute on function public.available_pickup_slots(uuid, int) from public;
grant execute on function public.available_pickup_slots(uuid, int) to anon, authenticated;

-- Checks a requested pickup time against the farm's hours and the slot's capacity.
-- It takes a lock on the farm and slot, so two people cannot take the last place at once.
create or replace function public.check_pickup_slot(p_farm_id uuid, p_fulfilment public.fulfilment_type, p_pickup_at timestamptz)
returns void language plpgsql security definer set search_path = public as $$
declare v_farm public.farms; v_local timestamp; v_taken int;
begin
  if p_fulfilment <> 'pickup' or p_pickup_at is null then return; end if;
  if p_pickup_at < now() then raise exception 'pickup_in_past' using errcode = 'P0001'; end if;
  select * into v_farm from public.farms where id = p_farm_id;
  v_local := p_pickup_at at time zone 'Asia/Dubai';
  if extract(minute from v_local) <> 0 or extract(second from v_local) <> 0
     or not (extract(dow from v_local)::int = any (v_farm.open_days))
     or v_local::time < v_farm.open_time or v_local::time >= v_farm.close_time
     or p_pickup_at > now() + interval '15 days' then
    raise exception 'pickup_slot_invalid' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_farm_id::text || p_pickup_at::text, 0));
  select count(*) into v_taken from public.reservations
   where farm_id = p_farm_id and pickup_at = p_pickup_at and status not in ('cancelled', 'rejected');
  if v_taken >= v_farm.pickup_slot_capacity then raise exception 'pickup_slot_full' using errcode = 'P0001'; end if;
end $$;
revoke execute on function public.check_pickup_slot(uuid, public.fulfilment_type, timestamptz) from public, anon, authenticated;

-- Call the check from create_reservation, in place of its simple "not in the past" test.
do $$
declare v_def text; v_new text;
begin
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'create_reservation';
  v_new := replace(v_def, 'if p_pickup_at is not null and p_pickup_at < now() then raise exception ''pickup_in_past''; end if;',
                          'perform public.check_pickup_slot(p_farm_id, p_fulfilment, p_pickup_at);');
  if v_new = v_def then raise exception 'create_reservation: pickup check not found'; end if;
  execute v_new;
end $$;

-- ---------------------------------------------------------------------------
-- Farmer-reported market prices: real observations, kept apart from demo data
-- ---------------------------------------------------------------------------
alter table public.market_observations add column if not exists reported_by uuid references public.profiles (id) on delete set null;
-- One report per person, product, market and day.
create unique index if not exists market_observations_report_once
  on public.market_observations (reported_by, product_key, emirate, lower(market_name), market_type, observed_on)
  where reported_by is not null;

insert into public.market_sources (id, name_en, name_ar, kind, licence_note) values
  ('farmer-reported', 'Prices reported by farmers on Athar', 'أسعار أبلغ عنها مزارعون على أثر', 'manual',
   'Entered by farm owners and workers from what they saw at a market. Not independently verified.')
on conflict (id) do nothing;

create policy market_observations_report on public.market_observations for insert to authenticated
  with check (
    reported_by = auth.uid()
    and source_id = 'farmer-reported'
    and data_class = 'recent'
    and observed_on between current_date - 14 and current_date
    and price_aed < 2000
    and exists (select 1 from public.farm_members m where m.user_id = auth.uid() and m.member_role in ('owner', 'worker'))
  );
grant insert (product_key, emirate, market_name, market_type, price_aed, unit, grade, source_id, data_class, observed_on, reported_by)
  on public.market_observations to authenticated;
grant usage, select on sequence public.market_observations_id_seq to authenticated;

-- The guest order lookup now also returns the pickup time, the farm's pin and its hours.
create or replace function public.guest_reservation(p_reference text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'reference', r.reference, 'status', r.status, 'fulfilment', r.fulfilment, 'total_aed', r.total_aed,
    'created_at', r.created_at, 'customer_name', r.customer_name, 'pickup_at', r.pickup_at,
    'payment_method', r.payment_method, 'payment_status', r.payment_status,
    'farm_id', f.id, 'farm_name_en', f.name_en, 'farm_name_ar', f.name_ar, 'farm_phone', f.phone,
    'farm_latitude', f.latitude, 'farm_longitude', f.longitude,
    'farm_hours', jsonb_build_object('open_time', f.open_time, 'close_time', f.close_time, 'open_days', f.open_days),
    'items', (select jsonb_agg(jsonb_build_object('name_en', i.product_name_en, 'name_ar', i.product_name_ar,
              'unit', i.unit, 'quantity', i.quantity, 'unit_price_aed', i.unit_price_aed))
              from public.reservation_items i where i.reservation_id = r.id))
  from public.reservations r join public.farms f on f.id = r.farm_id
  where r.reference = upper(trim(p_reference)) and r.customer_id is null
$$;
