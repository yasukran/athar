-- Bulk requests (demand) and volunteers. Runs after 02_team_roles_test.sql.
\set ON_ERROR_STOP on
\set farmer   '''11111111-1111-1111-1111-111111111111'''
\set customer '''22222222-2222-2222-2222-222222222222'''
\set other    '''44444444-4444-4444-4444-444444444444'''
\set worker   '''55555555-5555-5555-5555-555555555555'''
\set driver   '''66666666-6666-6666-6666-666666666666'''
reset role;

-- A restaurant asks for 200 kg of dates.
select test.login(:customer);
insert into bulk_requests (id, customer_id, business_name, category_id, product_name, quantity, unit, needed_by, emirate, contact_phone)
values ('dddddddd-0000-0000-0000-000000000001', auth.uid(), 'Test Restaurant', 'dates', 'Khalas dates', 200, 'kg',
        current_date + 7, 'AUH', '+971501234567');
reset role;
do $$ begin
  assert (select count(*) from notifications where type = 'bulk_request_new') = 2, 'owner and worker of the date farm should be told';
end $$;

-- A farmer without a verified farm, and a signed-out visitor, cannot see demand.
select test.login(:other);
do $$ begin
  assert (select count(*) from bulk_requests) = 0, 'unverified farmer saw demand';
  begin
    perform open_demand();
    raise exception 'unverified farmer read demand summary';
  exception when insufficient_privilege then null;
  end;
end $$;

-- The worker sees it and sends an offer; a second offer from the same farm is refused.
select test.login(:worker);
do $$ begin
  assert (select total_kg from open_demand() where category_id = 'dates') = 200;
  insert into bulk_offers (request_id, farm_id, offered_by, price_aed, quantity, message)
  values ('dddddddd-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', auth.uid(), 21, 200, 'Can deliver Thursday');
  begin
    insert into bulk_offers (request_id, farm_id, offered_by, price_aed, quantity)
    values ('dddddddd-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', auth.uid(), 19, 200);
    raise exception 'duplicate offer accepted';
  exception when unique_violation then null;
  end;
  begin
    perform accept_bulk_offer((select id from bulk_offers limit 1));
    raise exception 'farm accepted its own offer';
  exception when insufficient_privilege then null;
  end;
end $$;

-- The customer is told, accepts, and the farm is told.
select test.login(:customer);
do $$ begin
  assert (select count(*) from notifications where type = 'bulk_offer_new') = 1;
  assert (select count(*) from bulk_offers) = 1;
  perform accept_bulk_offer((select id from bulk_offers limit 1));
  assert (select status from bulk_requests) = 'matched';
end $$;
select test.login(:farmer);
do $$ begin
  assert (select count(*) from notifications where type = 'bulk_offer_accepted') = 1, 'farm owner not told the offer was accepted';
  assert (select count(*) from bulk_requests) = 1, 'farm should still see a request it has an offer on';
end $$;

-- Volunteers: visible to themselves and to owners of verified farms in that emirate only.
select test.login(:customer);
insert into volunteers (user_id, full_name, phone, emirate, availability)
values (auth.uid(), 'Test Customer', '+971501234567', 'AUH', 'Weekend mornings');
select test.login(:farmer);
do $$ begin assert (select count(*) from volunteers) = 1, 'owner in the same emirate should see the volunteer'; end $$;
select test.login(:worker);
do $$ begin assert (select count(*) from volunteers) = 0, 'a worker should not see volunteer contact details'; end $$;
select test.login(:other);
do $$ begin assert (select count(*) from volunteers) = 0, 'farmer without a verified farm saw volunteers'; end $$;
reset role;
\echo 'BULK AND VOLUNTEER TESTS PASSED'
