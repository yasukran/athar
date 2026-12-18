-- Demonstration data, part 4: Market Intelligence and Resource Exchange.
-- Run once after migration 8 and demo_seed_3.sql.
--
-- IMPORTANT: every price observation added here is SIMULATED. It is generated
-- by the formula below, flagged data_class = 'demo' and attributed to the
-- "Athar demonstration dataset" source. None of it is a real UAE market price.
insert into public.market_sources (id, name_en, name_ar, kind, url, licence_note) values
  ('athar-demo', 'Athar demonstration dataset (simulated, not real prices)', 'بيانات أثر التجريبية (محاكاة وليست أسعاراً حقيقية)', 'demo', null, 'Generated for the pilot. Not market data.'),
  ('athar-platform', 'Athar marketplace listings and orders', 'عروض وطلبات منصة أثر', 'platform', null, 'Aggregated from activity on Athar.'),
  ('moet-essential-goods', 'Ministry of Economy and Tourism: Essential Goods Prices Platform (not connected)', 'وزارة الاقتصاد والسياحة: منصة أسعار السلع الأساسية (غير مرتبطة)', 'official',
   'https://www.moet.gov.ae/en/essential-goods-prices-platform', 'Candidate source for retail reference prices. No integration exists; terms of reuse must be confirmed first.')
on conflict (id) do nothing;
update public.market_sources set is_active = false where id = 'moet-essential-goods';

insert into public.market_products (key, name_en, name_ar, unit, category_id, keywords) values
  ('tomatoes', 'Tomatoes', 'طماطم', 'kg', 'vegetables', '{tomato,طماطم}'),
  ('cucumbers', 'Cucumbers', 'خيار', 'kg', 'vegetables', '{cucumber,خيار}'),
  ('sweet-peppers', 'Sweet peppers', 'فلفل حلو', 'kg', 'vegetables', '{pepper,capsicum,فلفل}'),
  ('aubergines', 'Aubergines', 'باذنجان', 'kg', 'vegetables', '{aubergine,eggplant,باذنجان}'),
  ('onions', 'Onions', 'بصل', 'kg', 'vegetables', '{onion,بصل}'),
  ('potatoes', 'Potatoes', 'بطاطس', 'kg', 'vegetables', '{potato,بطاطس,بطاطا}'),
  ('carrots', 'Carrots', 'جزر', 'kg', 'vegetables', '{carrot,جزر}'),
  ('zucchini', 'Zucchini', 'كوسا', 'kg', 'vegetables', '{zucchini,courgette,كوسا}'),
  ('lettuce', 'Lettuce', 'خس', 'piece', 'herbs', '{lettuce,خس}'),
  ('khalas-dates', 'Khalas dates', 'تمر خلاص', 'kg', 'dates', '{khalas,خلاص}'),
  ('medjool-dates', 'Medjool dates', 'تمر مجدول', 'kg', 'dates', '{medjool,مجدول}'),
  ('lemons', 'Lemons', 'ليمون', 'kg', 'fruit', '{lemon,ليمون}'),
  ('oranges', 'Oranges', 'برتقال', 'kg', 'fruit', '{orange,برتقال}'),
  ('watermelon', 'Watermelon', 'بطيخ', 'kg', 'fruit', '{watermelon,بطيخ}'),
  ('eggs', 'Eggs (tray of 30)', 'بيض (طبق 30)', 'box', 'eggs', '{eggs,بيض}')
on conflict (key) do nothing;

do $$
declare
  p record; e record; w int; d date; base numeric; season numeric; price numeric;
begin
  if exists (select 1 from public.market_observations where source_id = 'athar-demo') then
    raise notice 'demo observations already loaded'; return;
  end if;
  perform setseed(0.17);
  for p in select * from (values
    -- key, base wholesale price, month when the simulated price peaks, seasonal swing
    ('tomatoes', 3.4, 8, 0.28), ('cucumbers', 2.9, 8, 0.25), ('sweet-peppers', 5.6, 8, 0.22), ('aubergines', 3.2, 9, 0.20),
    ('onions', 2.1, 10, 0.15), ('potatoes', 2.4, 10, 0.14), ('carrots', 3.0, 9, 0.16), ('zucchini', 3.8, 8, 0.24),
    ('lettuce', 3.2, 7, 0.26), ('khalas-dates', 21.0, 4, 0.18), ('medjool-dates', 38.0, 4, 0.12), ('lemons', 5.2, 6, 0.15),
    ('oranges', 4.1, 7, 0.14), ('watermelon', 1.9, 12, 0.30), ('eggs', 19.0, 1, 0.05)
  ) as t(key, base, peak, swing)
  loop
    for e in select * from (values
      ('AUH'::public.emirate_code, 'Abu Dhabi wholesale market (simulated)', 1.00), ('DXB', 'Dubai wholesale market (simulated)', 1.06),
      ('SHJ', 'Sharjah wholesale market (simulated)', 0.97), ('AJM', 'Ajman wholesale market (simulated)', 0.95),
      ('RAK', 'Ras Al Khaimah wholesale market (simulated)', 0.93)
    ) as m(emirate, market, factor)
    loop
      for w in 0..103 loop
        d := current_date - (w * 7 + (random() * 3)::int);
        season := 1 + p.swing * cos(2 * pi() * (extract(month from d) - p.peak) / 12.0);
        price := round((p.base * season * e.factor * (0.93 + random() * 0.14))::numeric, 2);
        insert into public.market_observations (product_key, emirate, market_name, market_type, price_aed, unit, grade, source_id, data_class, observed_on, collected_at)
        select p.key, e.emirate, e.market, 'wholesale', price, mp.unit, 'B', 'athar-demo', 'demo', d, d + interval '18 hours'
        from public.market_products mp where mp.key = p.key;
        -- A retail observation about once a month, so the engine has a second market type to adjust for.
        if w % 4 = 0 then
          insert into public.market_observations (product_key, emirate, market_name, market_type, price_aed, unit, grade, source_id, data_class, observed_on, collected_at)
          select p.key, e.emirate, replace(e.market, 'wholesale market', 'retail outlets'), 'retail', round(price * 1.45, 2), mp.unit, 'B', 'athar-demo', 'demo', d, d + interval '18 hours'
          from public.market_products mp where mp.key = p.key;
        end if;
      end loop;
    end loop;
  end loop;
end $$;

-- Resource exchange ----------------------------------------------------------
do $$
declare v_farmer uuid; v_other uuid; v_coop uuid; r record; v_res uuid;
begin
  select id into v_farmer from auth.users where email = 'farmer@athar-demo.ae';
  select id into v_other from auth.users where email like 'athar.e2e.farmer.%' order by created_at limit 1;
  if v_farmer is null then raise exception 'run demo_seed_2.sql first'; end if;
  if exists (select 1 from public.resources where is_demo) then raise notice 'demo resources already loaded'; return; end if;

  -- A second farm, owned by another demo account, so the demo farmer has listings to request from someone else.
  if v_other is not null then
    insert into public.farms (owner_id, name_en, name_ar, description_en, description_ar, owner_name, phone, emirate, region_id, latitude, longitude,
                              farm_type, size_hectares, crops, offers_pickup, offers_delivery, status, is_demo)
    values (v_other, 'Demo: Bida Zayed Growers Co-op', 'تجريبي: تعاونية مزارعي بدع زايد', 'A small co-operative that shares equipment between member farms. (Fictional demo farm.)',
            'تعاونية صغيرة تتشارك المعدات بين المزارع الأعضاء. (مزرعة تجريبية افتراضية.)', 'Rashid (demo)', '+971500000041', 'AUH',
            (select id from public.regions where name_en = 'Madinat Zayed'), 23.66, 53.72, 'mixed', 30, '{Dates,Vegetables}', true, false, 'verified', true)
    returning id into v_coop;
    insert into public.farm_members (farm_id, user_id, member_role) values (v_coop, v_other, 'owner') on conflict do nothing;
  end if;

  for r in select * from (values
    ('Demo: Liwa Date Grove', 'Date palm climbing and pollination kit', 'عدة تسلق وتلقيح النخيل', 'tools', 'lend', null::numeric, null::text, 'Harnesses, ropes and a pollen duster. Free to borrow between February and April for neighbouring farms.'),
    ('Demo: Madinat Zayed Greenhouses', 'Cold room space, 12 pallets', 'مساحة في غرفة تبريد، 12 منصة', 'storage', 'rent', 35, 'day', 'Chilled storage at 4°C next to the packing shed. Price is per pallet per day.'),
    ('Demo: Ghayathi Vegetable Farm', 'Tractor with rotavator (75 hp)', 'جرار مع محراث دوراني (75 حصان)', 'machinery', 'rent', 450, 'day', 'With or without our driver. Fuel not included.'),
    ('Demo: Al Wathba Hydroponics', 'Seedling trays, 200 cells (300 trays)', 'صواني شتلات 200 خلية (300 صينية)', 'supplies', 'sell', 4, 'total', 'Used one season, washed and stacked. Price per tray.'),
    ('Demo: Mleiha Wheat and Vegetables', 'Refrigerated pickup, 1 tonne', 'بيك أب مبرّد، حمولة طن', 'transport', 'rent', 280, 'day', 'Daily runs to Sharjah and Dubai markets. Driver included.'),
    ('Demo: Al Ain Citrus Gardens', 'Fruit crates, swap for date boxes', 'صناديق فواكه للمبادلة بعلب تمر', 'supplies', 'exchange', null, null, 'We have 400 spare plastic crates and need 5 kg date boxes. Happy to swap.'),
    ('Demo: Bida Zayed Growers Co-op', 'Drip irrigation kit for 1 hectare', 'طقم ري بالتنقيط لهكتار واحد', 'irrigation', 'rent', 120, 'week', 'Main line, laterals, filters and a timer. Cuts water use compared with flood irrigation.'),
    ('Demo: Bida Zayed Growers Co-op', 'Solar water pump, 3 hp', 'مضخة مياه شمسية 3 حصان', 'irrigation', 'rent', 90, 'day', 'Runs a small well or tank without diesel. Panels and controller included.'),
    ('Demo: Bida Zayed Growers Co-op', 'Date sorting and grading table', 'طاولة فرز وتدريج التمور', 'machinery', 'lend', null, null, 'Free for member and neighbouring farms outside our own harvest weeks.'),
    ('Demo: Bida Zayed Growers Co-op', 'Shade net, 50% (2,000 m²)', 'شبك تظليل 50% (2000 م²)', 'supplies', 'sell', 2600, 'total', 'New rolls left over from a greenhouse project.')
  ) as t(farm, name, name_ar, category, kind, price, per, descr)
  loop
    insert into public.resources (farm_id, created_by, name, name_ar, description, category, transaction_type, price_aed, price_unit, emirate, location_note,
                                  available_from, available_to, is_demo)
    select f.id, f.owner_id, r.name, r.name_ar, r.descr || ' (Demo listing.)', r.category, r.kind, r.price, r.per, f.emirate,
           (select name_en from public.regions where id = f.region_id), current_date, current_date + 120, true
    from public.farms f where f.name_en = r.farm;
  end loop;

  -- One incoming request for the demo farmer to answer, and one booking already accepted.
  if v_other is not null then
    select id into v_res from public.resources where name = 'Tractor with rotavator (75 hp)';
    insert into public.resource_requests (resource_id, requester_id, start_date, end_date, message, status)
    values (v_res, v_other, current_date + 5, current_date + 6, 'We need to prepare two plots before planting onions. Can your driver come too?', 'pending');
    select id into v_res from public.resources where name = 'Cold room space, 12 pallets';
    insert into public.resource_requests (resource_id, requester_id, start_date, end_date, message, status)
    values (v_res, v_other, current_date + 2, current_date + 9, 'Four pallets of dates before a market weekend.', 'accepted');
  end if;
end $$;

select (select count(*) from public.market_observations) as observations,
       (select count(*) from public.market_products) as market_products,
       (select count(*) from public.resources) as resources,
       (select count(*) from public.resource_requests) as resource_requests;
