-- Guest order + demo payment. Runs after the other tests on the same database.
do $$
declare v_farm uuid; v_prod uuid; v_res public.reservations; v_stock numeric; j jsonb;
begin
  select p.farm_id, p.id, p.quantity_available into v_farm, v_prod, v_stock
    from public.products p join public.farms f on f.id = p.farm_id
   where p.status = 'active' and f.status = 'verified' and f.offers_pickup and p.quantity_available >= 2 and p.deleted_at is null limit 1;
  if v_prod is null then raise exception 'no product to test with'; end if;
  perform set_config('request.jwt.claim.sub', '', true);
  set local role anon;
  v_res := public.create_reservation(v_farm, jsonb_build_array(jsonb_build_object('product_id', v_prod, 'quantity', 1)),
                                     'pickup', 'Guest Tester', '+971501234567');
  if v_res.customer_id is not null then raise exception 'guest order has a customer'; end if;
  perform public.mark_demo_paid(v_res.reference);
  j := public.guest_reservation(v_res.reference);
  if j->>'payment_status' <> 'demo_paid' or j ? 'customer_phone' then raise exception 'guest lookup wrong: %', j; end if;
  begin
    perform count(*) from public.reservations;
    raise exception 'anon can read reservations';
  exception when insufficient_privilege then null;
  end;
  reset role;
  if (select quantity_available from public.products where id = v_prod) <> v_stock - 1 then raise exception 'stock not reduced'; end if;
  raise notice 'GUEST ORDER TESTS PASSED';
end $$;
