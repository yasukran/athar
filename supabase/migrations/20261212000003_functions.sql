-- Athar: business logic.
-- Reservations and inventory changes are atomic: each function runs in one
-- transaction and locks the stock rows it touches (FOR UPDATE, in a fixed
-- order), so simultaneous reservations cannot oversell.

-- ---------------------------------------------------------------------------
-- Notifications helper
-- ---------------------------------------------------------------------------
create or replace function public.notify_user(p_user uuid, p_type text, p_payload jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (user_id, type, payload)
  select p_user, p_type, p_payload
  from public.profiles where id = p_user and notify_in_app;
end $$;
revoke execute on function public.notify_user(uuid, text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Accounts
-- ---------------------------------------------------------------------------
create or replace function public.become_farmer()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  update public.profiles set role = 'farmer' where id = auth.uid() and role = 'customer';
end $$;

-- ---------------------------------------------------------------------------
-- Farm verification workflow
-- ---------------------------------------------------------------------------
create or replace function public.submit_farm_for_verification(
  p_farm_id uuid, p_licence_number text default null, p_note text default null, p_document_paths text[] default '{}'
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_status public.farm_status; v_id uuid;
begin
  if not public.is_farm_member(p_farm_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  select status into v_status from public.farms where id = p_farm_id and deleted_at is null for update;
  if v_status is null then raise exception 'farm_not_found'; end if;
  if v_status not in ('draft', 'rejected') then raise exception 'farm_not_submittable'; end if;
  update public.farms set status = 'pending' where id = p_farm_id;
  insert into public.farm_verification_requests (farm_id, submitted_by, licence_number, farmer_note, document_paths)
  values (p_farm_id, auth.uid(), nullif(trim(p_licence_number), ''), nullif(trim(p_note), ''), coalesce(p_document_paths, '{}'))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.review_farm(p_request_id uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_req public.farm_verification_requests; v_farm public.farms;
begin
  if not public.gov_can('review_farms') then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_req from public.farm_verification_requests where id = p_request_id for update;
  if not found or v_req.status <> 'pending' then raise exception 'request_not_pending'; end if;
  select * into v_farm from public.farms where id = v_req.farm_id for update;
  if not public.gov_in_scope(v_farm.emirate) then raise exception 'out_of_scope' using errcode = '42501'; end if;

  update public.farm_verification_requests
     set status = case when p_approve then 'approved' else 'rejected' end::public.verification_status,
         reviewer_id = auth.uid(), reviewer_note = nullif(trim(p_note), ''), reviewed_at = now()
   where id = p_request_id;
  update public.farms
     set status = case when p_approve then 'verified' else 'rejected' end::public.farm_status
   where id = v_farm.id;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), case when p_approve then 'farm_approved' else 'farm_rejected' end, 'farm', v_farm.id,
          jsonb_build_object('request_id', p_request_id, 'note', p_note));
  perform public.notify_user(v_farm.owner_id, 'farm_review', jsonb_build_object(
    'farm_id', v_farm.id, 'farm_name_en', v_farm.name_en, 'farm_name_ar', v_farm.name_ar,
    'approved', p_approve, 'note', nullif(trim(p_note), '')));
end $$;

create or replace function public.set_farm_suspended(p_farm_id uuid, p_suspend boolean, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare v_farm public.farms;
begin
  if not public.gov_can('suspend') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_reason is null or char_length(trim(p_reason)) < 5 then raise exception 'reason_required'; end if;
  select * into v_farm from public.farms where id = p_farm_id for update;
  if not found then raise exception 'farm_not_found'; end if;
  if not public.gov_in_scope(v_farm.emirate) then raise exception 'out_of_scope' using errcode = '42501'; end if;
  if p_suspend and v_farm.status <> 'verified' then raise exception 'farm_not_verified'; end if;
  if not p_suspend and v_farm.status <> 'suspended' then raise exception 'farm_not_suspended'; end if;
  update public.farms set status = case when p_suspend then 'suspended' else 'verified' end::public.farm_status
   where id = p_farm_id;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), case when p_suspend then 'farm_suspended' else 'farm_reinstated' end, 'farm', p_farm_id,
          jsonb_build_object('reason', p_reason));
end $$;

-- ---------------------------------------------------------------------------
-- Reservations
-- ---------------------------------------------------------------------------
-- p_items: [{"product_id": uuid, "quantity": number, "surplus_listing_id": uuid|null}, ...]
create or replace function public.create_reservation(
  p_farm_id uuid,
  p_items jsonb,
  p_fulfilment public.fulfilment_type,
  p_customer_name text,
  p_customer_phone text,
  p_pickup_at timestamptz default null,
  p_delivery_address text default null,
  p_note text default null
) returns public.reservations language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_farm public.farms;
  v_res public.reservations;
  v_item record;
  v_p public.products;
  v_s public.surplus_listings;
  v_price numeric(10, 2);
  v_total numeric(12, 2) := 0;
  v_member record;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into v_farm from public.farms where id = p_farm_id and status = 'verified' and deleted_at is null;
  if not found then raise exception 'farm_unavailable'; end if;
  if public.is_farm_member(p_farm_id) then raise exception 'own_farm'; end if;
  if p_fulfilment = 'pickup' and not v_farm.offers_pickup then raise exception 'pickup_unavailable'; end if;
  if p_fulfilment = 'delivery' and not v_farm.offers_delivery then raise exception 'delivery_unavailable'; end if;
  if p_fulfilment = 'delivery' and nullif(trim(p_delivery_address), '') is null then raise exception 'address_required'; end if;
  if p_pickup_at is not null and p_pickup_at < now() then raise exception 'pickup_in_past'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 20 then
    raise exception 'invalid_items';
  end if;

  insert into public.reservations (reference, customer_id, farm_id, fulfilment, pickup_at, delivery_address,
                                   customer_name, customer_phone, customer_note)
  values ('ATH-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
          v_uid, p_farm_id, p_fulfilment, p_pickup_at,
          case when p_fulfilment = 'delivery' then trim(p_delivery_address) end,
          trim(p_customer_name), p_customer_phone, nullif(trim(p_note), ''))
  returning * into v_res;

  -- Fixed lock order (product id, then surplus id) prevents deadlocks.
  for v_item in
    select x.product_id, x.surplus_listing_id, x.quantity
    from jsonb_to_recordset(p_items) as x(product_id uuid, surplus_listing_id uuid, quantity numeric)
    order by x.product_id, x.surplus_listing_id nulls first
  loop
    if v_item.product_id is null or v_item.quantity is null or v_item.quantity <= 0 then
      raise exception 'invalid_quantity';
    end if;
    select * into v_p from public.products
     where id = v_item.product_id and farm_id = p_farm_id and deleted_at is null for update;
    if not found then raise exception 'product_unavailable'; end if;
    if v_p.unit in ('box', 'bunch', 'piece', 'jar') and v_item.quantity <> trunc(v_item.quantity) then
      raise exception 'whole_units_only';
    end if;

    if v_item.surplus_listing_id is not null then
      select * into v_s from public.surplus_listings
       where id = v_item.surplus_listing_id and product_id = v_p.id for update;
      if not found or v_s.status <> 'active' or now() < v_s.available_from or now() > v_s.available_until
         or v_p.status = 'archived' then
        raise exception 'product_unavailable';
      end if;
      if v_item.quantity > v_s.quantity_remaining then raise exception 'insufficient_stock'; end if;
      update public.surplus_listings
         set quantity_remaining = quantity_remaining - v_item.quantity,
             status = case when quantity_remaining - v_item.quantity = 0 then 'sold_out' else status end
       where id = v_s.id;
      v_price := v_s.price_aed;
    else
      if v_p.status <> 'active'
         or (v_p.available_from is not null and current_date < v_p.available_from)
         or (v_p.available_until is not null and current_date > v_p.available_until) then
        raise exception 'product_unavailable';
      end if;
      if v_item.quantity > v_p.quantity_available then raise exception 'insufficient_stock'; end if;
      update public.products
         set quantity_available = quantity_available - v_item.quantity,
             status = case when quantity_available - v_item.quantity = 0 then 'sold_out' else status end
       where id = v_p.id;
      v_price := v_p.price_aed;
    end if;

    insert into public.reservation_items (reservation_id, product_id, surplus_listing_id, product_name_en,
                                          product_name_ar, unit, quantity, unit_price_aed)
    values (v_res.id, v_p.id, v_item.surplus_listing_id, v_p.name_en, v_p.name_ar, v_p.unit, v_item.quantity, v_price);
    v_total := v_total + round(v_price * v_item.quantity, 2);
  end loop;

  update public.reservations set total_aed = v_total where id = v_res.id returning * into v_res;
  insert into public.order_status_history (reservation_id, status, changed_by) values (v_res.id, 'pending', v_uid);

  for v_member in select user_id from public.farm_members where farm_id = p_farm_id loop
    perform public.notify_user(v_member.user_id, 'reservation_new', jsonb_build_object(
      'reservation_id', v_res.id, 'reference', v_res.reference, 'farm_id', p_farm_id,
      'customer_name', v_res.customer_name, 'total_aed', v_total));
  end loop;
  return v_res;
end $$;

create or replace function public.restore_reservation_stock(p_reservation_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_item record;
begin
  for v_item in
    select product_id, surplus_listing_id, quantity from public.reservation_items
    where reservation_id = p_reservation_id order by product_id, surplus_listing_id nulls first
  loop
    if v_item.surplus_listing_id is not null then
      update public.surplus_listings
         set quantity_remaining = least(quantity_declared, quantity_remaining + v_item.quantity),
             status = case when status = 'sold_out' and available_until > now() then 'active' else status end
       where id = v_item.surplus_listing_id;
    else
      update public.products
         set quantity_available = quantity_available + v_item.quantity,
             status = case when status = 'sold_out' then 'active' else status end
       where id = v_item.product_id;
    end if;
  end loop;
end $$;
revoke execute on function public.restore_reservation_stock(uuid) from public, anon, authenticated;

-- Farmers: pending -> accepted | rejected; accepted -> preparing | ready;
--          preparing -> ready; ready -> completed.
-- Customers: pending | accepted -> cancelled.
-- Rejecting or cancelling returns the stock.
create or replace function public.update_reservation_status(
  p_reservation_id uuid, p_status public.reservation_status, p_note text default null
) returns public.reservations language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_res public.reservations;
  v_is_farmer boolean;
  v_allowed boolean := false;
  v_member record;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into v_res from public.reservations where id = p_reservation_id for update;
  if not found then raise exception 'reservation_not_found'; end if;
  v_is_farmer := public.is_farm_member(v_res.farm_id);
  if not v_is_farmer and v_res.customer_id <> v_uid then raise exception 'forbidden' using errcode = '42501'; end if;

  if v_is_farmer then
    v_allowed := (v_res.status = 'pending' and p_status in ('accepted', 'rejected'))
              or (v_res.status = 'accepted' and p_status in ('preparing', 'ready'))
              or (v_res.status = 'preparing' and p_status = 'ready')
              or (v_res.status = 'ready' and p_status = 'completed');
  else
    v_allowed := v_res.status in ('pending', 'accepted') and p_status = 'cancelled';
  end if;
  if not v_allowed then raise exception 'invalid_transition'; end if;

  if p_status in ('rejected', 'cancelled') then
    perform public.restore_reservation_stock(v_res.id);
  end if;
  update public.reservations set status = p_status where id = v_res.id returning * into v_res;
  insert into public.order_status_history (reservation_id, status, changed_by, note)
  values (v_res.id, p_status, v_uid, nullif(trim(p_note), ''));

  if v_is_farmer then
    perform public.notify_user(v_res.customer_id, 'reservation_status', jsonb_build_object(
      'reservation_id', v_res.id, 'reference', v_res.reference, 'status', p_status));
  else
    for v_member in select user_id from public.farm_members where farm_id = v_res.farm_id loop
      perform public.notify_user(v_member.user_id, 'reservation_cancelled', jsonb_build_object(
        'reservation_id', v_res.id, 'reference', v_res.reference, 'customer_name', v_res.customer_name));
    end loop;
  end if;
  return v_res;
end $$;

-- ---------------------------------------------------------------------------
-- Event notifications tied to real rows
-- ---------------------------------------------------------------------------
create or replace function public.on_product_event()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_farm public.farms; v_user record;
begin
  select * into v_farm from public.farms where id = new.farm_id;
  if v_farm.status <> 'verified' then return new; end if;
  if tg_op = 'INSERT' and new.status = 'active' then
    for v_user in select user_id from public.saved_farms where farm_id = new.farm_id loop
      perform public.notify_user(v_user.user_id, 'product_new', jsonb_build_object(
        'product_id', new.id, 'name_en', new.name_en, 'name_ar', new.name_ar,
        'farm_id', v_farm.id, 'farm_name_en', v_farm.name_en, 'farm_name_ar', v_farm.name_ar));
    end loop;
  elsif tg_op = 'UPDATE' and old.status = 'active' and new.status in ('sold_out', 'paused', 'archived') then
    for v_user in select user_id from public.saved_products where product_id = new.id loop
      perform public.notify_user(v_user.user_id, 'product_unavailable', jsonb_build_object(
        'product_id', new.id, 'name_en', new.name_en, 'name_ar', new.name_ar));
    end loop;
  end if;
  return new;
end $$;
create trigger products_notify after insert or update of status on public.products
  for each row execute function public.on_product_event();

create or replace function public.on_surplus_created()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_farm public.farms; v_p public.products; v_user record;
begin
  select * into v_farm from public.farms where id = new.farm_id;
  if v_farm.status <> 'verified' then return new; end if;
  select * into v_p from public.products where id = new.product_id;
  for v_user in select user_id from public.saved_farms where farm_id = new.farm_id loop
    perform public.notify_user(v_user.user_id, 'surplus_new', jsonb_build_object(
      'product_id', v_p.id, 'surplus_id', new.id, 'name_en', v_p.name_en, 'name_ar', v_p.name_ar,
      'farm_id', v_farm.id, 'farm_name_en', v_farm.name_en, 'farm_name_ar', v_farm.name_ar,
      'price_aed', new.price_aed));
  end loop;
  return new;
end $$;
create trigger surplus_notify after insert on public.surplus_listings
  for each row execute function public.on_surplus_created();

-- Marks surplus whose window has passed. Safe to call from a scheduled job.
create or replace function public.expire_surplus()
returns int language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  update public.surplus_listings set status = 'expired'
   where status = 'active' and available_until < now();
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke execute on function public.expire_surplus() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Marketplace search (runs with the caller's rights, so RLS applies)
-- ---------------------------------------------------------------------------
create or replace function public.search_products(
  p_query text default null,
  p_emirate public.emirate_code default null,
  p_region_id int default null,
  p_category text default null,
  p_surplus_only boolean default false,
  p_in_season boolean default false,
  p_in_stock boolean default true,
  p_min_price numeric default null,
  p_max_price numeric default null,
  p_sort text default 'recent',
  p_lat numeric default null,
  p_lng numeric default null,
  p_limit int default 24,
  p_offset int default 0
) returns table (
  id uuid, name_en text, name_ar text, unit public.product_unit, price_aed numeric, quantity_available numeric,
  category_id text, is_seasonal boolean, status public.product_status, created_at timestamptz, is_demo boolean,
  image_path text, farm_id uuid, farm_name_en text, farm_name_ar text, emirate public.emirate_code,
  region_en text, region_ar text, surplus_id uuid, surplus_price_aed numeric, surplus_remaining numeric,
  surplus_until timestamptz, distance_km numeric, total_count bigint
) language sql stable set search_path = public as $$
  with base as (
    select p.id, p.name_en, p.name_ar, p.unit, p.price_aed, p.quantity_available, p.category_id, p.is_seasonal,
           p.status, p.created_at, p.is_demo,
           (select pi.path from public.product_images pi where pi.product_id = p.id order by pi.sort_order, pi.created_at limit 1) as image_path,
           f.id as farm_id, f.name_en as farm_name_en, f.name_ar as farm_name_ar, f.emirate,
           r.name_en as region_en, r.name_ar as region_ar,
           s.id as surplus_id, s.price_aed as surplus_price_aed, s.quantity_remaining as surplus_remaining,
           s.available_until as surplus_until,
           case when p_lat is not null and p_lng is not null and f.latitude is not null and f.longitude is not null then
             round((6371 * acos(least(1, greatest(-1,
               cos(radians(p_lat)) * cos(radians(f.latitude)) * cos(radians(f.longitude) - radians(p_lng))
               + sin(radians(p_lat)) * sin(radians(f.latitude))))))::numeric, 1)
           end as distance_km
    from public.products p
    join public.farms f on f.id = p.farm_id and f.status = 'verified' and f.deleted_at is null
    left join public.regions r on r.id = f.region_id
    left join lateral (
      select sl.* from public.surplus_listings sl
      where sl.product_id = p.id and sl.status = 'active' and sl.quantity_remaining > 0
        and now() between sl.available_from and sl.available_until
      order by sl.price_aed limit 1
    ) s on true
    where p.deleted_at is null
      and p.status in ('active', 'sold_out')
      and (not p_in_stock or (p.status = 'active' and p.quantity_available > 0) or s.id is not null)
      and (p_emirate is null or f.emirate = p_emirate)
      and (p_region_id is null or f.region_id = p_region_id)
      and (p_category is null or p.category_id = p_category)
      and (not p_surplus_only or s.id is not null)
      and (not p_in_season or not p.is_seasonal or (
        case when p.season_start_month <= p.season_end_month
          then extract(month from now())::int between p.season_start_month and p.season_end_month
          else extract(month from now())::int >= p.season_start_month or extract(month from now())::int <= p.season_end_month
        end))
      and (p_min_price is null or coalesce(s.price_aed, p.price_aed) >= p_min_price)
      and (p_max_price is null or coalesce(s.price_aed, p.price_aed) <= p_max_price)
      and (nullif(trim(p_query), '') is null or (
        coalesce(p.name_en, '') || ' ' || coalesce(p.name_ar, '') || ' ' || coalesce(f.name_en, '') || ' ' ||
        coalesce(f.name_ar, '') || ' ' || coalesce(r.name_en, '') || ' ' || coalesce(r.name_ar, '')
      ) ilike '%' || replace(replace(trim(p_query), '%', '\%'), '_', '\_') || '%')
  )
  select b.*, count(*) over () as total_count
  from base b
  order by
    case when p_sort = 'price_asc' then coalesce(b.surplus_price_aed, b.price_aed) end asc,
    case when p_sort = 'price_desc' then coalesce(b.surplus_price_aed, b.price_aed) end desc,
    case when p_sort = 'nearest' then b.distance_km end asc nulls last,
    b.created_at desc, b.id
  limit least(greatest(coalesce(p_limit, 24), 1), 60) offset greatest(coalesce(p_offset, 0), 0)
$$;

-- ---------------------------------------------------------------------------
-- Government analytics: aggregated only, no customer or farmer contact data.
-- Quantities are reported for products sold by the kilogram; other units are
-- counted as listings, because they cannot be summed meaningfully.
-- ---------------------------------------------------------------------------
create or replace function public.gov_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_gov() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'farms_total', (select count(*) from farms where deleted_at is null and status <> 'draft'),
    'farms_verified', (select count(*) from farms where deleted_at is null and status = 'verified'),
    'farms_pending', (select count(*) from farms where deleted_at is null and status = 'pending'),
    'emirates_participating', (select count(distinct emirate) from farms where deleted_at is null and status = 'verified'),
    'listings_active', (select count(*) from products p join farms f on f.id = p.farm_id
                         where p.deleted_at is null and p.status = 'active' and f.status = 'verified' and f.deleted_at is null),
    'available_kg', (select coalesce(sum(p.quantity_available), 0) from products p join farms f on f.id = p.farm_id
                      where p.deleted_at is null and p.status = 'active' and p.unit = 'kg' and f.status = 'verified' and f.deleted_at is null),
    'reservations_total', (select count(*) from reservations),
    'reservations_completed', (select count(*) from reservations where status = 'completed'),
    'surplus_listings', (select count(*) from surplus_listings),
    'surplus_declared_kg', (select coalesce(sum(s.quantity_declared), 0) from surplus_listings s join products p on p.id = s.product_id where p.unit = 'kg'),
    'surplus_reserved_kg', (select coalesce(sum(i.quantity), 0) from reservation_items i join reservations r on r.id = i.reservation_id
                             where i.surplus_listing_id is not null and i.unit = 'kg' and r.status not in ('rejected', 'cancelled')),
    'surplus_completed_kg', (select coalesce(sum(i.quantity), 0) from reservation_items i join reservations r on r.id = i.reservation_id
                              where i.surplus_listing_id is not null and i.unit = 'kg' and r.status = 'completed'),
    'surplus_unsold_kg', (select coalesce(sum(s.quantity_remaining), 0) from surplus_listings s join products p on p.id = s.product_id
                           where p.unit = 'kg' and (s.status in ('expired', 'withdrawn') or s.available_until < now()))
  );
end $$;

create or replace function public.gov_farms_by_emirate()
returns table (emirate public.emirate_code, farms bigint, verified bigint, pending bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_gov() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select f.emirate, count(*), count(*) filter (where f.status = 'verified'), count(*) filter (where f.status = 'pending')
    from farms f where f.deleted_at is null and f.status <> 'draft'
    group by f.emirate order by f.emirate;
end $$;

create or replace function public.gov_supply_by_region()
returns table (emirate public.emirate_code, region_en text, region_ar text, category_id text,
               listings bigint, available_kg numeric, surplus_declared_kg numeric, surplus_remaining_kg numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_gov() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select f.emirate, r.name_en, r.name_ar, p.category_id,
           count(*) filter (where p.status = 'active'),
           coalesce(sum(p.quantity_available) filter (where p.status = 'active' and p.unit = 'kg'), 0),
           coalesce(sum(s.declared) filter (where p.unit = 'kg'), 0),
           coalesce(sum(s.remaining) filter (where p.unit = 'kg'), 0)
    from products p
    join farms f on f.id = p.farm_id and f.status = 'verified' and f.deleted_at is null
    left join regions r on r.id = f.region_id
    left join lateral (
      select sum(sl.quantity_declared) as declared, sum(sl.quantity_remaining) as remaining
      from surplus_listings sl where sl.product_id = p.id
    ) s on true
    where p.deleted_at is null
    group by f.emirate, r.name_en, r.name_ar, p.category_id
    order by f.emirate, r.name_en, p.category_id;
end $$;

create or replace function public.gov_surplus_by_month()
returns table (month date, listings bigint, declared_kg numeric, reserved_kg numeric, completed_kg numeric, unsold_kg numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_gov() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select date_trunc('month', s.created_at)::date,
           count(*),
           coalesce(sum(s.quantity_declared) filter (where p.unit = 'kg'), 0),
           coalesce(sum(x.reserved) filter (where p.unit = 'kg'), 0),
           coalesce(sum(x.completed) filter (where p.unit = 'kg'), 0),
           coalesce(sum(s.quantity_remaining) filter (where p.unit = 'kg'
             and (s.status in ('expired', 'withdrawn') or s.available_until < now())), 0)
    from surplus_listings s
    join products p on p.id = s.product_id
    left join lateral (
      select coalesce(sum(i.quantity) filter (where r.status not in ('rejected', 'cancelled')), 0) as reserved,
             coalesce(sum(i.quantity) filter (where r.status = 'completed'), 0) as completed
      from reservation_items i join reservations r on r.id = i.reservation_id
      where i.surplus_listing_id = s.id
    ) x on true
    group by 1 order by 1;
end $$;

-- Farm review queue with the details a reviewer needs.
create or replace function public.gov_review_queue()
returns table (request_id uuid, farm_id uuid, name_en text, name_ar text, owner_name text, phone text,
               emirate public.emirate_code, region_en text, region_ar text, farm_type public.farm_type,
               licence_number text, farmer_note text, document_paths text[], submitted_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.gov_can('review_farms') then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select q.id, f.id, f.name_en, f.name_ar, f.owner_name, f.phone, f.emirate, r.name_en, r.name_ar, f.farm_type,
           q.licence_number, q.farmer_note, q.document_paths, q.created_at
    from farm_verification_requests q
    join farms f on f.id = q.farm_id
    left join regions r on r.id = f.region_id
    where q.status = 'pending' and public.gov_in_scope(f.emirate)
    order by q.created_at;
end $$;

-- Records a CSV export in the audit log. Requires the export permission.
create or replace function public.gov_log_export(p_kind text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.gov_can('export') then raise exception 'forbidden' using errcode = '42501'; end if;
  insert into public.audit_logs (actor_id, action, entity_type, details)
  values (auth.uid(), 'csv_export', 'export', jsonb_build_object('kind', left(p_kind, 40)));
end $$;
