-- Demonstration data, part 3: two months of order history (so the farmer and
-- government dashboards have something to chart), guest and demo-paid orders,
-- and two farms waiting for verification. Run once, after migration 7 and
-- demo_seed_2.sql. Everything is fictional.
do $$
declare
  v_customer uuid; v_farmer uuid; v_p public.products%rowtype; v_res uuid;
  i int; d numeric; q numeric; st text; v_guest boolean; v_deliver boolean; v_when timestamptz; n int := 0;
  names text[] := array['Mariam Al Hashmi','Ahmed Al Marzouqi','Fatima Al Ketbi','Omar Al Suwaidi','Noura Al Mazrouei','Saeed Al Dhaheri',
                        'Hessa Al Shamsi','Rashid Al Kaabi','Layla Haddad','Priya Nair','James Carter','Aisha Al Zaabi'];
begin
  select id into v_customer from auth.users where email = 'customer@athar-demo.ae';
  select id into v_farmer from auth.users where email = 'farmer@athar-demo.ae';
  if v_customer is null or v_farmer is null then raise exception 'run demo_seed_2.sql first'; end if;
  if (select count(*) from public.reservations) > 100 then raise exception 'demo history is already loaded'; end if;
  perform setseed(0.42);

  for i in 1..420 loop
    exit when n >= 210;
    -- More orders in recent weeks than two months ago, and more on Thursdays and Fridays.
    d := 0.2 + 58 * power(random(), 1.5);
    v_when := now() - (d || ' days')::interval;
    v_when := date_trunc('day', v_when) + interval '5 hours' + (random() * 11 || ' hours')::interval;
    continue when v_when > now();
    continue when extract(dow from v_when at time zone 'Asia/Dubai') not in (4, 5) and random() < 0.45;
    select * into v_p from public.products where is_demo and deleted_at is null and price_aed > 0 order by random() limit 1;
    q := case when v_p.unit = 'kg' then 1 + floor(random() * 9) else 1 + floor(random() * 4) end;
    if random() < 0.08 then q := q * 6; end if;  -- the occasional restaurant-sized order
    st := case
      when d > 3 then (case when random() < 0.9 then 'completed' when random() < 0.5 then 'cancelled' else 'rejected' end)
      when d > 1.2 then (array['ready', 'preparing', 'accepted', 'completed'])[1 + floor(random() * 4)]
      else (array['pending', 'pending', 'accepted'])[1 + floor(random() * 3)] end;
    v_guest := random() < 0.25;
    v_deliver := random() < 0.45 and (select offers_delivery from public.farms where id = v_p.farm_id);
    insert into public.reservations (reference, customer_id, farm_id, status, fulfilment, delivery_address, customer_name, customer_phone,
                                     total_aed, payment_method, payment_status, created_at)
    values ('ATH-' || to_char(v_when, 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
            case when v_guest then null else v_customer end, v_p.farm_id, st::public.reservation_status,
            (case when v_deliver then 'delivery' else 'pickup' end)::public.fulfilment_type,
            case when v_deliver then 'Demo address, ' || (array['Khalifa City', 'Al Barsha', 'Al Majaz', 'Madinat Zayed'])[1 + floor(random() * 4)] end,
            names[1 + floor(random() * array_length(names, 1))], '+97150' || lpad(floor(random() * 9999999)::text, 7, '0'),
            q * v_p.price_aed,
            case when random() < 0.4 then 'online_demo' else 'on_collection' end, 'unpaid', v_when)
    returning id into v_res;
    update public.reservations set payment_status = 'demo_paid' where id = v_res and payment_method = 'online_demo';
    insert into public.reservation_items (reservation_id, product_id, product_name_en, product_name_ar, unit, quantity, unit_price_aed)
    values (v_res, v_p.id, v_p.name_en, v_p.name_ar, v_p.unit, q, v_p.price_aed);
    n := n + 1;
  end loop;

  -- A few products running low, so the "needs attention" list has something in it.
  update public.products set quantity_available = 8 where is_demo and name_en in ('Honeycomb', 'Fresh cheese', 'Papaya');
  update public.products set quantity_available = 14 where is_demo and name_en in ('Strawberries', 'Ghaf honey');

  -- Two farms waiting in the government verification queue.
  insert into public.farms (owner_id, name_en, name_ar, description_en, description_ar, owner_name, phone, emirate, latitude, longitude,
                            farm_type, size_hectares, crops, offers_pickup, offers_delivery, status, is_demo)
  values
    (v_farmer, 'Demo: Sweihan Fodder and Dates', 'تجريبي: أعلاف وتمور سويحان', 'Alfalfa and date palms east of Abu Dhabi. Awaiting verification. (Fictional demo farm.)',
     'برسيم ونخيل شرق أبوظبي. بانتظار التحقق. (مزرعة تجريبية افتراضية.)', 'Salem Al Mansoori', '+971500000031', 'AUH', 24.47, 55.33, 'mixed', 11, '{Alfalfa,Dates}', true, false, 'pending', true),
    (v_farmer, 'Demo: Khatt Springs Farm', 'تجريبي: مزرعة عيون خت', 'Vegetables watered from the Khatt springs. Awaiting verification. (Fictional demo farm.)',
     'خضروات تُروى من عيون خت. بانتظار التحقق. (مزرعة تجريبية افتراضية.)', 'Salem Al Mansoori', '+971500000032', 'RAK', 25.62, 56.01, 'open_field', 5, '{Tomatoes,Cucumbers}', true, true, 'pending', true);
  insert into public.farm_members (farm_id, user_id, member_role)
  select id, v_farmer, 'owner' from public.farms where is_demo and status = 'pending' on conflict do nothing;
end $$;

select (select count(*) from public.reservations) as orders,
       (select count(*) from public.reservations where customer_id is null) as guest_orders,
       (select count(*) from public.reservations where payment_status = 'demo_paid') as demo_paid,
       (select count(*) from public.farms where status = 'pending') as pending_farms;

-- Tie some of the order history to the surplus deals, so the surplus figures
-- on the government dashboard show declared, reserved and collected amounts.
do $$
declare r record; v_take numeric;
begin
  for r in
    select i.id, i.quantity, s.id as surplus_id, s.quantity_remaining, s.price_aed, i.reservation_id
    from public.reservation_items i
    join public.reservations o on o.id = i.reservation_id
    join public.surplus_listings s on s.product_id = i.product_id and s.status = 'active'
    where i.surplus_listing_id is null and o.created_at > now() - interval '6 days' and o.status not in ('cancelled', 'rejected')
    order by o.created_at
  loop
    select quantity_remaining into v_take from public.surplus_listings where id = r.surplus_id;
    continue when v_take < r.quantity + 5;
    update public.reservation_items set surplus_listing_id = r.surplus_id, unit_price_aed = r.price_aed where id = r.id;
    update public.reservations set total_aed = r.quantity * r.price_aed where id = r.reservation_id;
    update public.surplus_listings set quantity_remaining = quantity_remaining - r.quantity where id = r.surplus_id;
  end loop;
end $$;
select count(*) as surplus_order_lines from public.reservation_items where surplus_listing_id is not null;

-- Put the two pending demo farms into the government review queue.
insert into public.farm_verification_requests (farm_id, submitted_by)
select f.id, f.owner_id from public.farms f
where f.is_demo and f.status = 'pending'
  and not exists (select 1 from public.farm_verification_requests r where r.farm_id = f.id and r.status = 'pending');
