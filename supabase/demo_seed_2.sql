-- Demonstration data, part 2. Run once in the Supabase SQL Editor, after
-- demo_seed.sql and after the three demo accounts have been registered on
-- the site. Everything it adds is fictional and flagged is_demo.
--
--   farmer@athar-demo.ae    becomes owner of every demo farm
--   customer@athar-demo.ae  gets sample orders, bulk requests and a volunteer entry
--   official@athar-demo.ae  becomes a government official with full permissions
do $$
declare
  v_farmer uuid; v_customer uuid; v_gov uuid; v_old uuid; v_old_customer uuid;
  f uuid; r record; v_res uuid; v_req uuid; n int := 0; v_p public.products%rowtype; v_deliver boolean;
begin
  select id into v_farmer from auth.users where email = 'farmer@athar-demo.ae';
  select id into v_customer from auth.users where email = 'customer@athar-demo.ae';
  select id into v_gov from auth.users where email = 'official@athar-demo.ae';
  if v_farmer is null or v_customer is null or v_gov is null then
    raise exception 'register farmer@, customer@ and official@athar-demo.ae on the site first';
  end if;
  if exists (select 1 from public.farms where name_en = 'Demo: Al Wathba Hydroponics') then
    raise exception 'demo data part 2 is already loaded';
  end if;
  select id into v_old from auth.users where email like 'athar.e2e.farmer.%' order by created_at limit 1;
  select id into v_old_customer from auth.users where email like 'athar.e2e.customer.%' order by created_at limit 1;

  -- Accounts ---------------------------------------------------------------
  update public.profiles set role = 'farmer', full_name = 'Salem Al Mansoori', phone = '+971500000001' where id = v_farmer;
  update public.profiles set full_name = 'Mariam Al Hashmi', phone = '+971500000002' where id = v_customer;
  update public.profiles set role = 'gov_admin', full_name = 'Khalid Al Nuaimi' where id = v_gov;
  insert into public.gov_permissions (user_id, can_review_farms, can_suspend, can_export)
  values (v_gov, true, true, true)
  on conflict (user_id) do update set can_review_farms = true, can_suspend = true, can_export = true;

  -- Hand the existing demo farms to the demo farmer.
  update public.farms set owner_id = v_farmer, owner_name = 'Salem Al Mansoori' where is_demo;
  delete from public.farm_members where farm_id in (select id from public.farms where is_demo);
  insert into public.farm_members (farm_id, user_id, member_role) select id, v_farmer, 'owner' from public.farms where is_demo;

  -- Longer, farm-specific descriptions for the first six farms.
  for r in select * from (values
    ('Demo: Liwa Date Grove', 'A family date grove on the edge of the Liwa oasis with around 1,400 palms. Khalas and Dabbas are picked from July; dates are sorted and packed by hand on the farm. (Fictional demo farm.)', 'بستان نخيل عائلي على أطراف واحة ليوا يضم نحو 1400 نخلة. يبدأ جني الخلاص والدباس في يوليو ويتم الفرز والتعبئة يدوياً في المزرعة. (مزرعة تجريبية افتراضية.)'),
    ('Demo: Madinat Zayed Greenhouses', 'Twelve cooled greenhouses growing cucumbers, peppers and tomatoes through the winter season, with drip irrigation and recycled drainage water. (Fictional demo farm.)', 'اثنا عشر بيتاً محمياً مبرداً لزراعة الخيار والفلفل والطماطم طوال موسم الشتاء، بالري بالتنقيط وإعادة استخدام مياه الصرف. (مزرعة تجريبية افتراضية.)'),
    ('Demo: Ghayathi Vegetable Farm', 'Open-field vegetables grown on eight hectares near Ghayathi. Onions and aubergines in winter, watermelon from April. (Fictional demo farm.)', 'خضروات حقلية على ثمانية هكتارات قرب غياثي. بصل وباذنجان في الشتاء وبطيخ من أبريل. (مزرعة تجريبية افتراضية.)'),
    ('Demo: Al Ain Citrus Gardens', 'Lemon and orange trees shaded by date palms and watered by a traditional falaj channel. Mint is cut fresh every morning. (Fictional demo farm.)', 'أشجار ليمون وبرتقال في ظل النخيل تُروى بقناة فلج تقليدية. يُقطف النعناع طازجاً كل صباح. (مزرعة تجريبية افتراضية.)'),
    ('Demo: Hamraniyah Growers', 'A mixed holding in the Hamraniyah plain known for its summer mangoes, with okra and a small free-range laying flock. (Fictional demo farm.)', 'حيازة متنوعة في سهل الحمرانية تشتهر بمانجو الصيف، مع البامية وقطيع صغير من الدجاج البيّاض الطليق. (مزرعة تجريبية افتراضية.)'),
    ('Demo: Dibba Mountain Apiary', 'Sixty hives moved between sidr and samar trees in the wadis above Dibba. Honey is cold-extracted in small batches. (Fictional demo farm.)', 'ستون خلية تُنقل بين أشجار السدر والسمر في أودية دبا. يُستخلص العسل على البارد بكميات صغيرة. (مزرعة تجريبية افتراضية.)')
  ) as t(name_en, d_en, d_ar) loop
    update public.farms set description_en = r.d_en, description_ar = r.d_ar where name_en = r.name_en;
  end loop;

  -- The two accounts left from the first end-to-end test become staff on the
  -- Liwa farm, so the Team page shows all three tiers.
  select id into f from public.farms where name_en = 'Demo: Liwa Date Grove';
  if v_old is not null and f is not null then
    update public.profiles set full_name = 'Rashid (demo worker)' where id = v_old;
    insert into public.farm_members (farm_id, user_id, member_role) values (f, v_old, 'worker') on conflict do nothing;
  end if;
  if v_old_customer is not null and f is not null then
    update public.profiles set role = 'farmer', full_name = 'Yousef (demo driver)' where id = v_old_customer;
    insert into public.farm_members (farm_id, user_id, member_role) values (f, v_old_customer, 'driver') on conflict do nothing;
  end if;

  -- New farms --------------------------------------------------------------
  for r in select * from (values
    ('Demo: Al Wathba Hydroponics', 'تجريبي: الوثبة للزراعة المائية', 'AUH', 'Al Wathba', 24.19, 54.72, 'hydroponic', 1.2, '{Lettuce,Basil,Rocket,Strawberries}', true,
     'An indoor hydroponic farm growing leafy greens and strawberries all year with about 90% less water than open fields. Harvested to order. (Fictional demo farm.)',
     'مزرعة مائية داخلية تنتج الورقيات والفراولة طوال العام بمياه أقل بنحو 90% من الزراعة المكشوفة. يتم الحصاد حسب الطلب. (مزرعة تجريبية افتراضية.)'),
    ('Demo: Liwa Oasis Organics', 'تجريبي: واحة ليوا العضوية', 'AUH', 'Liwa', 23.08, 53.62, 'date_palm', 20, '{Medjool,Khenaizi,Lulu}', true,
     'Twenty hectares of palms farmed without synthetic pesticides. Sells whole dates, date syrup and gift boxes. (Fictional demo farm.)',
     'عشرون هكتاراً من النخيل تُزرع دون مبيدات كيميائية. تبيع التمور الكاملة والدبس وعلب الهدايا. (مزرعة تجريبية افتراضية.)'),
    ('Demo: Al Mirfa Coastal Farm', 'تجريبي: مزرعة المرفأ الساحلية', 'AUH', 'Al Mirfa', 24.07, 53.49, 'greenhouse', 4, '{Zucchini,Cauliflower,Coriander,Parsley}', false,
     'Net houses a few kilometres from the coast growing winter vegetables and herbs with treated brackish water. (Fictional demo farm.)',
     'بيوت شبكية على بعد كيلومترات من الساحل لزراعة خضروات وأعشاب الشتاء بمياه معالجة. (مزرعة تجريبية افتراضية.)'),
    ('Demo: Hatta Mountain Honey', 'تجريبي: عسل جبال حتا', 'DXB', 'Hatta', 24.80, 56.12, 'apiary', 0.8, '{Ghaf honey,Wildflower honey,Honeycomb}', true,
     'A small apiary in the Hajar foothills. Bees forage on ghaf and mountain wildflowers; comb is cut by hand. (Fictional demo farm.)',
     'منحل صغير في سفوح جبال الحجر. يرعى النحل على الغاف وأزهار الجبل ويُقطع الشهد يدوياً. (مزرعة تجريبية افتراضية.)'),
    ('Demo: Al Dhaid Dairy and Dates', 'تجريبي: ألبان وتمور الذيد', 'SHJ', 'Al Dhaid', 25.28, 55.88, 'mixed', 9, '{Camel milk,Laban,Cheese,Lulu dates}', true,
     'A herd of forty milking camels alongside a date garden. Milk is pasteurised on site and delivered chilled the same day. (Fictional demo farm.)',
     'قطيع من أربعين ناقة حلوب بجانب بستان نخيل. يُبستر الحليب في المزرعة ويُسلَّم مبرداً في اليوم نفسه. (مزرعة تجريبية افتراضية.)'),
    ('Demo: Mleiha Wheat and Vegetables', 'تجريبي: قمح وخضروات مليحة', 'SHJ', 'Mleiha', 25.13, 55.87, 'open_field', 15, '{Wheat,Potatoes,Carrots,Cabbage}', false,
     'Centre-pivot fields on the Mleiha plain: wheat in winter, with potatoes, carrots and cabbage in rotation. (Fictional demo farm.)',
     'حقول بالري المحوري في سهل مليحة: قمح في الشتاء مع البطاطس والجزر والملفوف بالتناوب. (مزرعة تجريبية افتراضية.)'),
    ('Demo: Manama Poultry Farm', 'تجريبي: مزرعة المنامة للدواجن', 'AJM', 'Manama', 25.33, 56.00, 'other', 2, '{Eggs,Quail eggs}', true,
     'Free-range laying hens and a small quail flock. Eggs are collected, graded and stamped daily. (Fictional demo farm.)',
     'دجاج بيّاض طليق وقطيع صغير من السمان. يُجمع البيض ويُصنَّف ويُختم يومياً. (مزرعة تجريبية افتراضية.)'),
    ('Demo: Falaj Al Mualla Palm Farm', 'تجريبي: مزرعة نخيل فلج المعلا', 'UAQ', 'Falaj Al Mualla', 25.35, 55.85, 'date_palm', 7, '{Barhi,Khenaizi}', false,
     'An old palm garden known for Barhi dates eaten fresh and yellow in August, and Khenaizi later in the season. (Fictional demo farm.)',
     'بستان نخيل قديم يشتهر ببلح البرحي الأصفر الطازج في أغسطس والخنيزي في آخر الموسم. (مزرعة تجريبية افتراضية.)'),
    ('Demo: Masafi Orchard', 'تجريبي: بستان مسافي', 'FUJ', 'Masafi', 25.31, 56.16, 'mixed', 3, '{Bananas,Figs,Pomegranates,Papaya}', true,
     'Terraced orchard in the mountains at Masafi, watered from a spring. Small quantities, picked ripe. (Fictional demo farm.)',
     'بستان مدرّج في جبال مسافي يُروى من عين ماء. كميات صغيرة تُقطف ناضجة. (مزرعة تجريبية افتراضية.)')
  ) as t(name_en, name_ar, emirate, region, lat, lng, ftype, size, crops, delivers, d_en, d_ar)
  loop
    n := n + 1;
    insert into public.farms (owner_id, name_en, name_ar, description_en, description_ar, owner_name, phone, emirate, region_id,
                              latitude, longitude, farm_type, size_hectares, crops, offers_pickup, offers_delivery, status, is_demo)
    values (v_farmer, r.name_en, r.name_ar, r.d_en, r.d_ar, 'Salem Al Mansoori', '+97150000001' || n, r.emirate::public.emirate_code,
            (select id from public.regions where name_en = r.region), r.lat, r.lng, r.ftype::public.farm_type, r.size,
            r.crops::text[], true, r.delivers, 'verified', true);
  end loop;
  insert into public.farm_members (farm_id, user_id, member_role)
  select id, v_farmer, 'owner' from public.farms where is_demo on conflict do nothing;

  -- New products -----------------------------------------------------------
  insert into public.products (farm_id, category_id, name_en, name_ar, unit, price_aed, quantity_available,
                               is_seasonal, season_start_month, season_end_month, is_demo, description_en, description_ar)
  select (select id from public.farms where name_en = t.farm), t.cat, t.en, t.ar, t.unit::public.product_unit, t.price, t.qty,
         t.s1 is not null, t.s1, t.s2, true, t.d_en, t.d_ar
  from (values
    ('Demo: Al Wathba Hydroponics', 'herbs', 'Lettuce', 'خس', 'piece', 4, 300, null::int, null::int, 'Crisp butterhead lettuce, cut the morning of pickup.', 'خس طري يُقطف صباح يوم الاستلام.'),
    ('Demo: Al Wathba Hydroponics', 'herbs', 'Basil', 'ريحان', 'bunch', 4, 120, null, null, 'Sweet Genovese basil, sold with roots on so it keeps longer.', 'ريحان حلو يُباع بجذوره ليبقى طازجاً أطول.'),
    ('Demo: Al Wathba Hydroponics', 'herbs', 'Rocket', 'جرجير', 'bunch', 3, 150, null, null, 'Peppery rocket leaves, washed and ready to eat.', 'أوراق جرجير حارة مغسولة وجاهزة للأكل.'),
    ('Demo: Al Wathba Hydroponics', 'vegetables', 'Cherry tomatoes', 'طماطم كرزية', 'box', 9, 90, null, null, 'On-the-vine cherry tomatoes in 500 g boxes.', 'طماطم كرزية على العنقود في علب 500 غرام.'),
    ('Demo: Al Wathba Hydroponics', 'fruit', 'Strawberries', 'فراولة', 'box', 18, 60, 11, 4, 'Winter strawberries, 400 g punnets picked ripe.', 'فراولة شتوية في علب 400 غرام تُقطف ناضجة.'),
    ('Demo: Liwa Oasis Organics', 'dates', 'Medjool dates', 'تمر مجدول', 'kg', 48, 250, null, null, 'Large soft Medjool, hand sorted. Sold loose by the kilo.', 'مجدول كبير طري مفروز يدوياً. يُباع بالكيلو.'),
    ('Demo: Liwa Oasis Organics', 'dates', 'Khenaizi dates', 'تمر خنيزي', 'kg', 18, 600, null, null, 'Dark, rich Khenaizi from this year''s harvest.', 'خنيزي داكن غني من محصول هذا العام.'),
    ('Demo: Liwa Oasis Organics', 'dates', 'Lulu dates', 'تمر لولو', 'kg', 24, 380, null, null, 'Small, round and caramel-sweet. A local favourite with coffee.', 'صغير مستدير بحلاوة الكراميل. المفضل محلياً مع القهوة.'),
    ('Demo: Liwa Oasis Organics', 'other', 'Date syrup', 'دبس التمر', 'jar', 22, 140, null, null, 'Pure dibs pressed from Dabbas dates, nothing added. 500 g jar.', 'دبس صافٍ من تمر الدباس دون أي إضافات. عبوة 500 غرام.'),
    ('Demo: Al Mirfa Coastal Farm', 'vegetables', 'Zucchini', 'كوسا', 'kg', 5, 220, 11, 4, 'Small tender zucchini, picked young.', 'كوسا صغيرة طرية تُقطف مبكراً.'),
    ('Demo: Al Mirfa Coastal Farm', 'vegetables', 'Cauliflower', 'قرنبيط', 'piece', 6, 160, 12, 3, 'Whole white heads, about 1 kg each.', 'رؤوس بيضاء كاملة بوزن كيلو تقريباً.'),
    ('Demo: Al Mirfa Coastal Farm', 'herbs', 'Coriander', 'كزبرة', 'bunch', 2, 200, null, null, 'Fresh coriander bunches cut daily.', 'حزم كزبرة طازجة تُقطف يومياً.'),
    ('Demo: Al Mirfa Coastal Farm', 'herbs', 'Parsley', 'بقدونس', 'bunch', 2, 200, null, null, 'Flat-leaf parsley, cut daily.', 'بقدونس عريض الأوراق يُقطف يومياً.'),
    ('Demo: Hatta Mountain Honey', 'honey', 'Ghaf honey', 'عسل غاف', 'jar', 140, 30, null, null, 'Light amber honey from ghaf blossom. 500 g jar.', 'عسل كهرماني فاتح من أزهار الغاف. عبوة 500 غرام.'),
    ('Demo: Hatta Mountain Honey', 'honey', 'Wildflower honey', 'عسل الأزهار البرية', 'jar', 95, 55, null, null, 'Spring mountain wildflower honey. 500 g jar.', 'عسل أزهار الجبل الربيعية. عبوة 500 غرام.'),
    ('Demo: Hatta Mountain Honey', 'honey', 'Honeycomb', 'شهد العسل', 'box', 120, 18, null, null, 'Cut comb in a 350 g box, straight from the frame.', 'شهد مقطوع في علبة 350 غرام من الإطار مباشرة.'),
    ('Demo: Al Dhaid Dairy and Dates', 'dairy', 'Camel milk', 'حليب الإبل', 'litre', 16, 120, null, null, 'Fresh pasteurised camel milk, bottled the same morning.', 'حليب إبل طازج مبستر يُعبأ في الصباح نفسه.'),
    ('Demo: Al Dhaid Dairy and Dates', 'dairy', 'Laban', 'لبن', 'litre', 9, 80, null, null, 'Traditional cultured laban, lightly salted.', 'لبن رائب تقليدي بملح خفيف.'),
    ('Demo: Al Dhaid Dairy and Dates', 'dairy', 'Fresh cheese', 'جبن طازج', 'piece', 14, 45, null, null, 'Soft white chami-style cheese, about 250 g.', 'جبن أبيض طري على طريقة الجامي بوزن 250 غراماً تقريباً.'),
    ('Demo: Mleiha Wheat and Vegetables', 'other', 'Wheat flour', 'طحين القمح', 'kg', 7, 800, null, null, 'Stone-ground wholewheat flour from Mleiha wheat.', 'طحين قمح كامل مطحون على الحجر من قمح مليحة.'),
    ('Demo: Mleiha Wheat and Vegetables', 'vegetables', 'Potatoes', 'بطاطس', 'kg', 3.5, 1200, 12, 5, 'Washed winter potatoes in 5 kg and 20 kg sacks.', 'بطاطس شتوية مغسولة في أكياس 5 و20 كيلو.'),
    ('Demo: Mleiha Wheat and Vegetables', 'vegetables', 'Carrots', 'جزر', 'kg', 4, 500, 12, 4, 'Sweet winter carrots, tops removed.', 'جزر شتوي حلو منزوع الأوراق.'),
    ('Demo: Mleiha Wheat and Vegetables', 'vegetables', 'Cabbage', 'ملفوف', 'piece', 5, 240, 12, 3, 'Firm green heads, 1.5 to 2 kg each.', 'رؤوس خضراء متماسكة بوزن 1.5 إلى 2 كيلو.'),
    ('Demo: Manama Poultry Farm', 'eggs', 'Free-range eggs (tray of 30)', 'بيض طليق (طبق 30)', 'box', 26, 70, null, null, 'Brown free-range eggs, collected and stamped daily.', 'بيض بني من دجاج طليق يُجمع ويُختم يومياً.'),
    ('Demo: Manama Poultry Farm', 'eggs', 'Quail eggs', 'بيض السمان', 'box', 12, 40, null, null, 'Box of 18 quail eggs.', 'علبة من 18 بيضة سمان.'),
    ('Demo: Falaj Al Mualla Palm Farm', 'dates', 'Barhi dates', 'تمر برحي', 'kg', 30, 0, 7, 9, 'Fresh yellow Barhi, crunchy and sweet. Back in season in July.', 'برحي أصفر طازج مقرمش وحلو. يعود في موسمه في يوليو.'),
    ('Demo: Falaj Al Mualla Palm Farm', 'dates', 'Khenaizi dates (5 kg box)', 'تمر خنيزي (علبة 5 كغ)', 'box', 80, 60, null, null, 'A 5 kg family box of Khenaizi.', 'علبة عائلية 5 كيلو من الخنيزي.'),
    ('Demo: Masafi Orchard', 'fruit', 'Bananas', 'موز', 'kg', 9, 110, null, null, 'Small sweet local bananas, cut as whole hands.', 'موز محلي صغير حلو يُقطع بالكف.'),
    ('Demo: Masafi Orchard', 'fruit', 'Figs', 'تين', 'box', 20, 0, 6, 9, 'Soft black figs in summer. Out of season now.', 'تين أسود طري في الصيف. خارج الموسم حالياً.'),
    ('Demo: Masafi Orchard', 'fruit', 'Pomegranates', 'رمان', 'kg', 14, 85, 9, 1, 'Deep red, tart-sweet pomegranates.', 'رمان أحمر داكن بطعم حلو مائل للحموضة.'),
    ('Demo: Masafi Orchard', 'fruit', 'Papaya', 'بابايا', 'piece', 12, 35, null, null, 'Tree-ripened papaya, about 1 kg each.', 'بابايا ناضجة على الشجرة بوزن كيلو تقريباً.')
  ) as t(farm, cat, en, ar, unit, price, qty, s1, s2, d_en, d_ar);
  update public.products set status = 'sold_out' where is_demo and quantity_available = 0;

  -- More surplus -----------------------------------------------------------
  insert into public.surplus_listings (product_id, farm_id, quantity_declared, quantity_remaining, price_aed, available_until, note)
  select p.id, p.farm_id, t.qty, t.qty, t.price, now() + (t.days || ' days')::interval, t.note
  from (values
    ('Potatoes', 400, 2, 6, 'Smaller sizes left after grading. Good for restaurants and community kitchens.'),
    ('Lettuce', 80, 2, 2, 'Extra trays from a cancelled hotel order.'),
    ('Khenaizi dates', 200, 10, 12, 'End-of-season stock, slightly drier.'),
    ('Laban', 30, 5, 2, 'Short date, best within three days.')
  ) as t(en, qty, price, days, note)
  join public.products p on p.name_en = t.en and p.is_demo;

  -- Sample orders from the demo customer -----------------------------------
  for r in select * from (values
    ('Khalas dates', 5, 'completed', 'pickup', 9), ('Dabbas dates', 10, 'completed', 'pickup', 8), ('Tomatoes', 6, 'completed', 'delivery', 7),
    ('Sidr honey', 1, 'completed', 'delivery', 6), ('Lemons', 4, 'completed', 'pickup', 5), ('Camel milk', 6, 'completed', 'delivery', 5),
    ('Medjool dates', 3, 'completed', 'delivery', 4), ('Potatoes', 40, 'completed', 'pickup', 3), ('Lettuce', 12, 'ready', 'delivery', 1),
    ('Strawberries', 4, 'preparing', 'delivery', 1), ('Cucumbers', 8, 'accepted', 'delivery', 0), ('Free-range eggs (tray of 30)', 2, 'pending', 'delivery', 0),
    ('Khalas dates', 12, 'pending', 'pickup', 0), ('Oranges', 5, 'cancelled', 'pickup', 2)
  ) as t(product, qty, status, fulfil, days_ago)
  loop
    select * into v_p from public.products where name_en = r.product and is_demo limit 1;
    if v_p.id is null then continue; end if;
    v_deliver := r.fulfil = 'delivery' and (select offers_delivery from public.farms where id = v_p.farm_id);
    insert into public.reservations (reference, customer_id, farm_id, status, fulfilment, delivery_address, customer_name,
                                     customer_phone, total_aed, created_at)
    values ('ATH-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)), v_customer, v_p.farm_id,
            r.status::public.reservation_status, case when v_deliver then 'delivery' else 'pickup' end::public.fulfilment_type,
            case when v_deliver then 'Villa 12, Al Zahiyah, Abu Dhabi (demo address)' end, 'Mariam Al Hashmi', '+971500000002',
            r.qty * v_p.price_aed, now() - (r.days_ago || ' days')::interval - interval '3 hours')
    returning id into v_res;
    insert into public.reservation_items (reservation_id, product_id, product_name_en, product_name_ar, unit, quantity, unit_price_aed)
    values (v_res, v_p.id, v_p.name_en, v_p.name_ar, v_p.unit, r.qty, v_p.price_aed);
  end loop;

  -- Bulk requests (the farmer's Demand page) --------------------------------
  insert into public.bulk_requests (customer_id, business_name, category_id, product_name, quantity, unit, needed_by, emirate,
                                    fulfilment, repeats_weekly, contact_phone, note)
  values
    (v_customer, 'Bait Al Khair Restaurant (demo)', 'vegetables', 'Tomatoes', 120, 'kg', current_date + 6, 'AUH', 'delivery', true, '+971500000002', 'Weekly order for the kitchen. Medium size, firm.'),
    (v_customer, 'Bait Al Khair Restaurant (demo)', 'herbs', 'Fresh mint and coriander', 60, 'bunch', current_date + 4, 'AUH', 'delivery', true, '+971500000002', 'Delivered before 7 am if possible.'),
    (v_customer, 'Al Dhafra School Canteen (demo)', 'fruit', 'Oranges', 200, 'kg', current_date + 9, 'AUH', 'delivery', false, '+971500000002', 'For a healthy-eating week.'),
    (v_customer, 'Corniche Cafe (demo)', 'dates', 'Khalas dates', 80, 'kg', current_date + 14, 'DXB', 'pickup', false, '+971500000002', 'Gift boxes for National Day orders.'),
    (v_customer, 'Community Iftar Kitchen (demo)', 'vegetables', 'Potatoes and onions', 500, 'kg', current_date + 20, 'SHJ', 'pickup', false, '+971500000002', 'Second-grade produce is welcome.');
  select id into v_req from public.bulk_requests where product_name = 'Tomatoes' and customer_id = v_customer limit 1;
  insert into public.bulk_offers (request_id, farm_id, offered_by, price_aed, quantity, message)
  values (v_req, (select id from public.farms where name_en = 'Demo: Madinat Zayed Greenhouses'), v_farmer, 4.5, 120,
          'We can deliver 120 kg every Sunday morning at AED 4.50 per kg.');

  insert into public.volunteers (user_id, full_name, phone, emirate, availability, note)
  values (v_customer, 'Mariam Al Hashmi', '+971500000002', 'AUH', 'Saturday mornings', 'Happy to help with harvest or packing. (Demo entry.)')
  on conflict (user_id) do nothing;
end $$;

select (select count(*) from public.farms where is_demo) as demo_farms,
       (select count(*) from public.products where is_demo) as demo_products,
       (select count(*) from public.surplus_listings) as surplus,
       (select count(*) from public.reservations) as orders,
       (select count(*) from public.bulk_requests) as bulk_requests,
       (select p.role from public.profiles p join auth.users u on u.id = p.id where u.email = 'official@athar-demo.ae') as official_role;
