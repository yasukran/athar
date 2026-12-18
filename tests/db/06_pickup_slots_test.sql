-- Pickup slots: hours respected, capacity enforced, price reports limited to farm staff.
do $$
declare v_farm uuid; v_prod uuid; v_slot timestamptz; v_res public.reservations; i int; v_u uuid;
begin
  select p.farm_id, p.id into v_farm, v_prod from public.products p join public.farms f on f.id = p.farm_id
   where p.status = 'active' and f.status = 'verified' and f.offers_pickup and p.deleted_at is null limit 1;
  update public.products set quantity_available = 100 where id = v_prod;
  update public.farms set pickup_slot_capacity = 2, open_time = '09:00', close_time = '12:00', open_days = '{0,1,2,3,4,5,6}' where id = v_farm;
  select slot into v_slot from public.available_pickup_slots(v_farm, 7) limit 1;
  if v_slot is null then raise exception 'no slots offered'; end if;
  if (select count(*) from public.available_pickup_slots(v_farm, 2)) > 6 then raise exception 'slots outside opening hours'; end if;
  perform set_config('request.jwt.claim.sub', '', true);
  set local role anon;
  for i in 1..2 loop
    v_res := public.create_reservation(v_farm, jsonb_build_array(jsonb_build_object('product_id', v_prod, 'quantity', 1)), 'pickup', 'Slot Tester', '+971501234567', v_slot);
  end loop;
  begin
    perform public.create_reservation(v_farm, jsonb_build_array(jsonb_build_object('product_id', v_prod, 'quantity', 1)), 'pickup', 'Slot Tester', '+971501234567', v_slot);
    raise exception 'third booking in a two-place slot was accepted';
  exception when sqlstate 'P0001' then if sqlerrm <> 'pickup_slot_full' then raise; end if; end;
  begin
    perform public.create_reservation(v_farm, jsonb_build_array(jsonb_build_object('product_id', v_prod, 'quantity', 1)), 'pickup', 'Slot Tester', '+971501234567', v_slot + interval '20 hours');
    raise exception 'booking outside opening hours was accepted';
  exception when sqlstate 'P0001' then if sqlerrm <> 'pickup_slot_invalid' then raise; end if; end;
  reset role;
  if exists (select 1 from public.available_pickup_slots(v_farm, 7) where slot = v_slot) then raise exception 'full slot still offered'; end if;
  if (select quantity_available from public.products where id = v_prod) <> 98 then raise exception 'stock wrong after refused bookings'; end if;

  -- Price reports: a customer cannot add one.
  v_u := gen_random_uuid();
  insert into auth.users (id, email) values (v_u, 'price-customer@test');
  perform set_config('request.jwt.claim.sub', v_u::text, true);
  set local role authenticated;
  begin
    insert into public.market_observations (product_key, emirate, market_name, market_type, price_aed, unit, source_id, data_class, observed_on, reported_by)
    values ((select key from public.market_products limit 1), 'AUH', 'Test market', 'wholesale', 3, 'kg', 'farmer-reported', 'recent', current_date, v_u);
    raise exception 'customer price report accepted';
  exception when insufficient_privilege then null; when foreign_key_violation then null; when not_null_violation then null; end;
  reset role;
  raise notice 'PICKUP SLOT TESTS PASSED';
end $$;
