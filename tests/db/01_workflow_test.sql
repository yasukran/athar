-- End-to-end database test of the core Athar workflows.
-- Each step raises an exception if an expectation fails, which fails the run.
\set ON_ERROR_STOP on

-- Fixed ids make the script readable.
\set farmer   '''11111111-1111-1111-1111-111111111111'''
\set customer '''22222222-2222-2222-2222-222222222222'''
\set gov      '''33333333-3333-3333-3333-333333333333'''
\set other    '''44444444-4444-4444-4444-444444444444'''

-- 1. Sign-up creates profiles; a requested 'gov_admin' role is ignored.
insert into auth.users (id, email, raw_user_meta_data) values
  (:farmer,   'farmer@test.local',   '{"full_name":"Test Farmer","role":"farmer"}'),
  (:customer, 'customer@test.local', '{"full_name":"Test Customer","role":"customer","language":"ar"}'),
  (:gov,      'gov@test.local',      '{"full_name":"Test Official","role":"gov_admin"}'),
  (:other,    'other@test.local',    '{"full_name":"Other Farmer","role":"farmer"}');

do $$ begin
  assert (select role from profiles where id = '11111111-1111-1111-1111-111111111111') = 'farmer';
  assert (select role from profiles where id = '33333333-3333-3333-3333-333333333333') = 'customer',
    'sign-up must not grant gov_admin';
  assert (select language from profiles where id = '22222222-2222-2222-2222-222222222222') = 'ar';
end $$;

-- Government accounts are provisioned by an administrator.
update profiles set role = 'gov_admin' where id = :gov;
insert into gov_permissions (user_id, can_review_farms, can_suspend, can_export) values (:gov, true, true, true);

-- Helper to act as a signed-in user.
create schema if not exists test;
create or replace function test.login(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p::text, ''), false);
  if p is null then execute 'set role anon'; else execute 'set role authenticated'; end if;
end $$;
grant usage on schema test to anon, authenticated;

-- 14a. A user cannot promote themselves.
select test.login(:customer);
do $$ begin
  begin
    update profiles set role = 'gov_admin' where id = auth.uid();
    raise exception 'self-promotion was allowed';
  exception when insufficient_privilege then null;
  end;
end $$;
update profiles set theme = 'dark', language = 'ar' where id = auth.uid();

-- 2. A farmer registers a farm; it starts as a draft whatever the client sends.
select test.login(:farmer);
insert into farms (id, owner_id, name_en, name_ar, owner_name, phone, emirate, region_id, latitude, longitude,
                   farm_type, status, is_demo)
values ('aaaaaaaa-0000-0000-0000-000000000001', :farmer, 'Test Date Farm', 'مزرعة تجريبية', 'Test Farmer',
        '+971501234567', 'AUH', (select id from regions where name_en = 'Liwa'), 23.13, 53.77, 'date_palm',
        'verified', true);
do $$ begin
  assert (select status from farms where id = 'aaaaaaaa-0000-0000-0000-000000000001') = 'draft', 'farm must start as draft';
  assert (select is_demo from farms where id = 'aaaaaaaa-0000-0000-0000-000000000001') = false;
  begin
    update farms set status = 'verified' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
    raise exception 'farmer verified own farm';
  exception when insufficient_privilege then null;
  end;
end $$;

-- A customer cannot create a farm.
select test.login(:customer);
do $$ begin
  begin
    insert into farms (owner_id, name_en, owner_name, phone, emirate)
    values (auth.uid(), 'Not allowed', 'Test Customer', '+971501234567', 'DXB');
    raise exception 'customer created a farm';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 4. The farmer adds a product before verification: the public cannot see it yet.
select test.login(:farmer);
insert into products (id, farm_id, category_id, name_en, name_ar, unit, price_aed, quantity_available)
values ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'dates',
        'Khalas dates', 'تمر خلاص', 'kg', 25, 30);
select test.login(null);
do $$ begin
  assert (select count(*) from products) = 0, 'unverified farm products leaked to the public';
  assert (select count(*) from farms) = 0, 'unverified farm leaked to the public';
end $$;

-- 2b/3. Submit for verification; an authorised official approves it.
select test.login(:farmer);
select submit_farm_for_verification('aaaaaaaa-0000-0000-0000-000000000001', 'LIC-TEST-1', 'Please review');
select test.login(:customer);
do $$ begin
  begin
    perform review_farm((select id from farm_verification_requests limit 1), true);
    raise exception 'customer reviewed a farm';
  exception when insufficient_privilege then null; when others then
    if sqlerrm <> 'forbidden' then raise; end if;
  end;
  begin
    perform gov_overview();
    raise exception 'customer read the government dashboard';
  exception when insufficient_privilege then null;
  end;
end $$;
select test.login(:gov);
do $$ begin
  assert (select count(*) from gov_review_queue()) = 1;
  perform review_farm((select request_id from gov_review_queue() limit 1), true, 'Documents checked');
end $$;
reset role;
do $$ begin
  assert (select status from farms where id = 'aaaaaaaa-0000-0000-0000-000000000001') = 'verified';
  assert (select count(*) from audit_logs where action = 'farm_approved') = 1;
  assert (select count(*) from notifications where type = 'farm_review') = 1;
end $$;

-- 5/6. The product is now in the marketplace and searchable in both languages.
select test.login(null);
do $$ begin
  assert (select count(*) from search_products(p_query => 'khalas')) = 1, 'English search failed';
  assert (select count(*) from search_products(p_query => 'خلاص')) = 1, 'Arabic search failed';
  assert (select count(*) from search_products(p_emirate => 'DXB')) = 0;
  assert (select count(*) from search_products(p_category => 'dates', p_max_price => 30)) = 1;
  assert (select distance_km from search_products(p_sort => 'nearest', p_lat => 24.45, p_lng => 54.38)) between 130 and 200;
  begin
    perform create_reservation('aaaaaaaa-0000-0000-0000-000000000001',
      '[{"product_id":"bbbbbbbb-0000-0000-0000-000000000001","quantity":1}]', 'pickup', 'Anon', '+971501234567');
    raise exception 'anonymous reservation was allowed';
  exception when invalid_authorization_specification then null;
  end;
end $$;

-- 7/10. A customer follows the farm and reserves 10 kg; stock drops from 30 to 20.
select test.login(:customer);
insert into saved_farms (user_id, farm_id) values (auth.uid(), 'aaaaaaaa-0000-0000-0000-000000000001');
select reference, total_aed from create_reservation('aaaaaaaa-0000-0000-0000-000000000001',
  '[{"product_id":"bbbbbbbb-0000-0000-0000-000000000001","quantity":10}]', 'pickup', 'Test Customer', '+971501234567');
do $$ begin
  assert (select quantity_available from products) = 20, 'stock not reduced';
  assert (select total_aed from reservations) = 250;
  begin
    perform create_reservation('aaaaaaaa-0000-0000-0000-000000000001',
      '[{"product_id":"bbbbbbbb-0000-0000-0000-000000000001","quantity":21}]', 'pickup', 'Test Customer', '+971501234567');
    raise exception 'oversell was allowed';
  exception when others then if sqlerrm <> 'insufficient_stock' then raise; end if;
  end;
  begin
    perform create_reservation('aaaaaaaa-0000-0000-0000-000000000001',
      '[{"product_id":"bbbbbbbb-0000-0000-0000-000000000001","quantity":1}]', 'delivery', 'Test Customer', '+971501234567',
      null, 'Somewhere');
    raise exception 'delivery allowed for pickup-only farm';
  exception when others then if sqlerrm <> 'delivery_unavailable' then raise; end if;
  end;
  assert (select quantity_available from products) = 20, 'failed reservations must not change stock';
  assert (select count(*) from reservations) = 1, 'failed reservations must not leave rows';
end $$;

-- 14b. Another farmer cannot see or manage this reservation.
select test.login(:other);
do $$ begin
  assert (select count(*) from reservations) = 0, 'reservation leaked to another farmer';
  begin
    perform update_reservation_status((select id from reservations limit 1), 'accepted');
  exception when others then null;
  end;
  begin
    update products set price_aed = 1 where id = 'bbbbbbbb-0000-0000-0000-000000000001';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  assert (select price_aed from products) = 25, 'another farmer changed the price';
  assert (select status from reservations) = 'pending';
end $$;

-- 8/9. The farmer is notified and moves the order through its statuses.
select test.login(:farmer);
do $$ declare v uuid; begin
  assert (select count(*) from notifications where type = 'reservation_new') = 1, 'farmer not notified';
  select id into v from reservations;
  begin
    perform update_reservation_status(v, 'completed');
    raise exception 'skipped statuses';
  exception when others then if sqlerrm <> 'invalid_transition' then raise; end if;
  end;
  perform update_reservation_status(v, 'accepted');
  perform update_reservation_status(v, 'preparing');
  perform update_reservation_status(v, 'ready');
  perform update_reservation_status(v, 'completed');
end $$;
select test.login(:customer);
do $$ begin
  assert (select count(*) from notifications where type = 'reservation_status') = 4, 'customer not notified of each status';
  assert (select count(*) from order_status_history) = 5;
end $$;

-- Cancelling returns the stock.
select create_reservation('aaaaaaaa-0000-0000-0000-000000000001',
  '[{"product_id":"bbbbbbbb-0000-0000-0000-000000000001","quantity":20}]', 'pickup', 'Test Customer', '+971501234567');
do $$ begin
  assert (select status from products) = 'sold_out', 'product should be sold out at zero stock';
  perform update_reservation_status((select id from reservations where status = 'pending'), 'cancelled');
  assert (select quantity_available from products) = 20 and (select status from products) = 'active', 'stock not restored';
end $$;

-- 11/12. The farmer declares surplus; followers are notified; it shows in the marketplace.
select test.login(:farmer);
insert into surplus_listings (id, product_id, farm_id, quantity_declared, quantity_remaining, price_aed, available_until)
values ('cccccccc-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001',
        'aaaaaaaa-0000-0000-0000-000000000001', 50, 1, 12, now() + interval '3 days');
do $$ begin
  assert (select quantity_remaining from surplus_listings) = 50, 'remaining must start at declared';
  begin
    update surplus_listings set quantity_remaining = 500;
    raise exception 'farmer edited surplus stock counter';
  exception when insufficient_privilege then null;
  end;
end $$;
select test.login(:customer);
do $$ begin
  assert (select count(*) from notifications where type = 'surplus_new') = 1, 'follower not notified of surplus';
  assert (select surplus_price_aed from search_products(p_surplus_only => true)) = 12;
  perform create_reservation('aaaaaaaa-0000-0000-0000-000000000001',
    '[{"product_id":"bbbbbbbb-0000-0000-0000-000000000001","quantity":15,"surplus_listing_id":"cccccccc-0000-0000-0000-000000000001"}]',
    'pickup', 'Test Customer', '+971501234567');
  assert (select quantity_remaining from surplus_listings) = 35;
  assert (select quantity_available from products) = 20, 'surplus must not touch regular stock';
end $$;

-- 13. Dashboard figures come from the rows above.
select test.login(:gov);
do $$ declare o jsonb; begin
  o := gov_overview();
  assert (o ->> 'farms_verified')::int = 1, o::text;
  assert (o ->> 'reservations_total')::int = 3, o::text;
  assert (o ->> 'reservations_completed')::int = 1, o::text;
  assert (o ->> 'surplus_declared_kg')::numeric = 50, o::text;
  assert (o ->> 'surplus_reserved_kg')::numeric = 15, o::text;
  assert (o ->> 'surplus_completed_kg')::numeric = 0, o::text;
  assert (select verified from gov_farms_by_emirate() where emirate = 'AUH') = 1;
  assert (select available_kg from gov_supply_by_region() where category_id = 'dates') = 20;
  assert (select declared_kg from gov_surplus_by_month()) = 50;
  -- Officials read aggregates, not individual orders.
  assert (select count(*) from reservations) = 0, 'gov can read individual reservations';
  perform set_farm_suspended('aaaaaaaa-0000-0000-0000-000000000001', true, 'Test suspension');
end $$;
select test.login(null);
do $$ begin
  assert (select count(*) from search_products()) = 0, 'suspended farm still listed';
end $$;
select test.login(:gov);
select set_farm_suspended('aaaaaaaa-0000-0000-0000-000000000001', false, 'Reinstated after test');
reset role;
\echo 'WORKFLOW TESTS PASSED'
