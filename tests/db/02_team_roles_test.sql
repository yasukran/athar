-- Farm team tiers: owner, worker, driver. Runs after 01_workflow_test.sql.
\set ON_ERROR_STOP on
\set farmer   '''11111111-1111-1111-1111-111111111111'''
\set customer '''22222222-2222-2222-2222-222222222222'''
\set worker   '''55555555-5555-5555-5555-555555555555'''
\set driver   '''66666666-6666-6666-6666-666666666666'''
reset role;
insert into auth.users (id, email, raw_user_meta_data) values
  (:worker, 'worker@test.local', '{"full_name":"Test Worker"}'),
  (:driver, 'driver@test.local', '{"full_name":"Test Driver"}');
update farms set offers_delivery = true where id = 'aaaaaaaa-0000-0000-0000-000000000001';
update products set quantity_available = 100, status = 'active' where id = 'bbbbbbbb-0000-0000-0000-000000000001';

-- Only the owner manages the team.
select test.login(:customer);
do $$ begin
  begin
    perform add_farm_member('aaaaaaaa-0000-0000-0000-000000000001', 'worker@test.local', 'worker');
    raise exception 'non-owner added a member';
  exception when insufficient_privilege then null;
  end;
end $$;
select test.login(:farmer);
select add_farm_member('aaaaaaaa-0000-0000-0000-000000000001', 'worker@test.local', 'worker');
select add_farm_member('aaaaaaaa-0000-0000-0000-000000000001', 'DRIVER@test.local', 'driver');
do $$ begin
  assert (select count(*) from farm_team('aaaaaaaa-0000-0000-0000-000000000001')) = 3;
  begin
    perform add_farm_member('aaaaaaaa-0000-0000-0000-000000000001', 'nobody@test.local', 'worker');
    raise exception 'unknown email accepted';
  exception when others then if sqlerrm <> 'user_not_found' then raise; end if;
  end;
end $$;
reset role;
do $$ begin
  assert (select role from profiles where id = '55555555-5555-5555-5555-555555555555') = 'farmer', 'worker should get portal access';
  assert (select count(*) from notifications where type = 'team_added') = 2;
end $$;

-- Customer places one pickup and one delivery order.
select test.login(:customer);
select create_reservation('aaaaaaaa-0000-0000-0000-000000000001',
  '[{"product_id":"bbbbbbbb-0000-0000-0000-000000000001","quantity":2}]', 'pickup', 'Test Customer', '+971501234567');
select create_reservation('aaaaaaaa-0000-0000-0000-000000000001',
  '[{"product_id":"bbbbbbbb-0000-0000-0000-000000000001","quantity":3}]', 'delivery', 'Test Customer', '+971501234567',
  null, 'Villa 1, Liwa');
reset role;
do $$ begin
  assert (select count(*) from notifications where type = 'reservation_new'
          and user_id = '66666666-6666-6666-6666-666666666666') = 0, 'driver was told about a new reservation';
  assert (select count(*) from notifications where type = 'reservation_new'
          and user_id = '55555555-5555-5555-5555-555555555555') = 2, 'worker was not told';
end $$;

-- Worker: stock and orders, but not the farm profile or the team.
select test.login(:worker);
do $$ declare v uuid; begin
  update products set quantity_available = 90 where id = 'bbbbbbbb-0000-0000-0000-000000000001';
  assert (select quantity_available from products where id = 'bbbbbbbb-0000-0000-0000-000000000001') = 90, 'worker could not update stock';
  update farms set name_en = 'Hijacked' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
  assert (select name_en from farms where id = 'aaaaaaaa-0000-0000-0000-000000000001') <> 'Hijacked', 'worker edited the farm profile';
  begin
    perform farm_team('aaaaaaaa-0000-0000-0000-000000000001');
    raise exception 'worker read the team list';
  exception when insufficient_privilege then null;
  end;
  select id into v from reservations where fulfilment = 'delivery' and status = 'pending';
  perform update_reservation_status(v, 'accepted');
end $$;

-- Driver: sees only accepted delivery orders, and can only mark a ready one delivered.
select test.login(:driver);
do $$ declare v uuid; begin
  assert (select count(*) from reservations) = 1, 'driver should see exactly the accepted delivery order';
  assert (select fulfilment from reservations) = 'delivery';
  select id into v from reservations;
  begin
    perform update_reservation_status(v, 'ready');
    raise exception 'driver changed an order that was not ready';
  exception when others then if sqlerrm <> 'invalid_transition' then raise; end if;
  end;
  begin
    update products set price_aed = 1 where id = 'bbbbbbbb-0000-0000-0000-000000000001';
  exception when insufficient_privilege then null;
  end;
end $$;
select test.login(:worker);
select update_reservation_status((select id from reservations where fulfilment = 'delivery' and status = 'accepted'), 'ready');
select test.login(:driver);
do $$ begin
  assert (select count(*) from notifications where type = 'delivery_ready') = 1, 'driver not told the order is ready';
  perform update_reservation_status((select id from reservations where status = 'ready'), 'completed');
end $$;
reset role;
do $$ begin
  assert (select price_aed from products where id = 'bbbbbbbb-0000-0000-0000-000000000001') = 25, 'driver changed a price';
  assert (select status from reservations where fulfilment = 'delivery' and delivery_address = 'Villa 1, Liwa') = 'completed';
end $$;

-- Owner removes the driver; the owner row itself cannot be removed.
select test.login(:farmer);
select remove_farm_member('aaaaaaaa-0000-0000-0000-000000000001', :driver);
select remove_farm_member('aaaaaaaa-0000-0000-0000-000000000001', :farmer);
do $$ begin
  assert (select count(*) from farm_team('aaaaaaaa-0000-0000-0000-000000000001')) = 2;
end $$;
reset role;
\echo 'TEAM ROLE TESTS PASSED'
