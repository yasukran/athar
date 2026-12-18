-- Resource exchange rules and market tables. Runs after the other tests.
do $$
declare v_a uuid := gen_random_uuid(); v_b uuid := gen_random_uuid(); v_c uuid := gen_random_uuid();
        v_fa uuid; v_fb uuid; v_res uuid; v_r1 public.resource_requests; v_r2 public.resource_requests; ok boolean;
begin
  insert into auth.users (id, email) values (v_a, 'res-a@test'), (v_b, 'res-b@test'), (v_c, 'res-c@test');
  update public.profiles set role = 'farmer' where id in (v_a, v_b, v_c);
  insert into public.farms (owner_id, name_en, owner_name, phone, emirate, farm_type, status) values (v_a, 'Res farm A', 'Owner A', '+971500000090', 'AUH', 'mixed', 'verified') returning id into v_fa;
  insert into public.farms (owner_id, name_en, owner_name, phone, emirate, farm_type, status) values (v_b, 'Res farm B', 'Owner B', '+971500000091', 'AUH', 'mixed', 'verified') returning id into v_fb;
  insert into public.farm_members (farm_id, user_id, member_role) values (v_fa, v_a, 'owner'), (v_fb, v_b, 'owner'), (v_fb, v_c, 'worker') on conflict do nothing;

  perform set_config('request.jwt.claim.sub', v_a::text, true);
  set local role authenticated;
  insert into public.resources (farm_id, name, category, transaction_type, price_aed, price_unit, emirate)
  values (v_fa, 'Test tractor', 'machinery', 'rent', 100, 'day', 'AUH') returning id into v_res;
  -- Owner cannot request their own listing.
  begin perform public.request_resource(v_res, current_date + 1, current_date + 2, ''); raise exception 'own request allowed';
  exception when sqlstate 'P0001' then if sqlerrm <> 'own_resource' then raise; end if; end;
  -- Cannot list a resource for someone else's farm.
  begin insert into public.resources (farm_id, name, category, transaction_type, emirate) values (v_fb, 'Not mine', 'tools', 'lend', 'AUH'); raise exception 'foreign listing allowed';
  exception when insufficient_privilege then null; end;
  reset role;

  perform set_config('request.jwt.claim.sub', v_b::text, true);
  set local role authenticated;
  v_r1 := public.request_resource(v_res, current_date + 1, current_date + 3, 'please');
  begin perform public.respond_resource_request(v_r1.id, 'accepted'); raise exception 'requester accepted own request';
  exception when sqlstate 'P0001' then if sqlerrm <> 'invalid_transition' then raise; end if; end;
  reset role;
  perform set_config('request.jwt.claim.sub', v_c::text, true);
  set local role authenticated;
  v_r2 := public.request_resource(v_res, current_date + 2, current_date + 4, 'overlaps');
  select count(*) = 1 into ok from public.resource_requests; -- sees only their own
  if not ok then raise exception 'requester sees other requests'; end if;
  reset role;

  perform set_config('request.jwt.claim.sub', v_a::text, true);
  set local role authenticated;
  perform public.respond_resource_request(v_r1.id, 'accepted', 'ok');
  begin perform public.respond_resource_request(v_r2.id, 'accepted'); raise exception 'conflicting booking accepted';
  exception when sqlstate 'P0001' then if sqlerrm <> 'booking_conflict' then raise; end if; end;
  perform public.respond_resource_request(v_r2.id, 'rejected');
  perform public.respond_resource_request(v_r1.id, 'completed');
  if (select count(*) from public.market_supply_demand()) < 0 then raise exception 'unreachable'; end if;
  reset role;
  if (select count(*) from public.notifications where type like 'resource_%') < 4 then raise exception 'resource notifications missing'; end if;
  raise notice 'RESOURCE AND MARKET TESTS PASSED';
end $$;
