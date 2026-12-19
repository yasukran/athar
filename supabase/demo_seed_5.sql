-- More fictional demo farms so the map shows coverage across all seven emirates. Safe to run twice.
do $$
declare v_farmer uuid; v_id uuid; r record;
begin
  select id into v_farmer from auth.users where email = 'farmer@athar-demo.ae';
  if v_farmer is null then raise exception 'demo farmer account not found'; end if;
  for r in select * from (values
    ('AUH', 'Liwa', 'Demo: Mezairaa Date Farm', 'تجريبي: مزرعة تمور مزيرعة', 23.14, 53.78, 'date_palm', '{Dates}', 8, '+971500000100', false),
    ('AUH', 'Liwa', 'Demo: Hameem Date Farm', 'تجريبي: مزرعة تمور حميم', 22.97, 54.3, 'date_palm', '{Dates}', 15, '+971500000101', true),
    ('AUH', 'Liwa', 'Demo: Arada Date Farm', 'تجريبي: مزرعة تمور عرادة', 23.03, 53.47, 'date_palm', '{Dates}', 22, '+971500000102', true),
    ('AUH', 'Madinat Zayed', 'Demo: Madinat Zayed North Vegetable Farm', 'تجريبي: مزرعة خضروات شمال مدينة زايد', 23.74, 53.72, 'open_field', '{Vegetables}', 29, '+971500000103', false),
    ('AUH', 'Ghayathi', 'Demo: Ghayathi West Greenhouses', 'تجريبي: بيوت محمية غرب غياثي', 23.85, 52.76, 'greenhouse', '{Vegetables}', 36, '+971500000104', true),
    ('AUH', 'Al Sila', 'Demo: Al Sila Family Farm', 'تجريبي: مزرعة عائلية السلع', 24.07, 51.76, 'mixed', '{Dates,Vegetables,Fruit}', 43, '+971500000105', true),
    ('AUH', 'Al Mirfa', 'Demo: Al Mirfa East Greenhouses', 'تجريبي: بيوت محمية شرق المرفأ', 24.08, 53.55, 'greenhouse', '{Vegetables}', 10, '+971500000106', false),
    ('AUH', 'Madinat Zayed', 'Demo: Bida Al Mutawa Date Farm', 'تجريبي: مزرعة تمور بدع المطاوعة', 23.62, 53.58, 'date_palm', '{Dates}', 17, '+971500000107', true),
    ('AUH', 'Madinat Zayed', 'Demo: Habshan Vegetable Farm', 'تجريبي: مزرعة خضروات حبشان', 23.85, 53.62, 'open_field', '{Vegetables}', 24, '+971500000108', true),
    ('AUH', null, 'Demo: Al Khatim Vegetable Farm', 'تجريبي: مزرعة خضروات الختم', 24.19, 54.99, 'open_field', '{Vegetables}', 31, '+971500000109', false),
    ('AUH', null, 'Demo: Al Khazna Family Farm', 'تجريبي: مزرعة عائلية الخزنة', 24.16, 55.12, 'mixed', '{Dates,Vegetables,Fruit}', 38, '+971500000110', true),
    ('AUH', null, 'Demo: Al Rahba Greenhouses', 'تجريبي: بيوت محمية الرحبة', 24.61, 54.7, 'greenhouse', '{Vegetables}', 45, '+971500000111', true),
    ('AUH', null, 'Demo: Al Samha Hydroponics', 'تجريبي: زراعة مائية السمحة', 24.67, 54.75, 'hydroponic', '{Herbs,Vegetables}', 12, '+971500000112', false),
    ('AUH', null, 'Demo: Al Foah Date Farm', 'تجريبي: مزرعة تمور الفوعة', 24.33, 55.8, 'date_palm', '{Dates}', 19, '+971500000113', true),
    ('AUH', null, 'Demo: Al Yahar Family Farm', 'تجريبي: مزرعة عائلية اليحر', 24.21, 55.55, 'mixed', '{Dates,Vegetables,Fruit}', 26, '+971500000114', true),
    ('AUH', null, 'Demo: Remah Vegetable Farm', 'تجريبي: مزرعة خضروات رماح', 24.19, 55.3, 'open_field', '{Vegetables}', 33, '+971500000115', false),
    ('AUH', null, 'Demo: Al Wagan Date Farm', 'تجريبي: مزرعة تمور الوقن', 23.58, 55.42, 'date_palm', '{Dates}', 40, '+971500000116', true),
    ('AUH', null, 'Demo: Al Quaa Honey Farm', 'تجريبي: منحل القوع', 23.4, 55.42, 'apiary', '{Honey}', 47, '+971500000117', true),
    ('AUH', null, 'Demo: Al Hayer Vegetable Farm', 'تجريبي: مزرعة خضروات الهير', 24.58, 55.75, 'open_field', '{Vegetables}', 14, '+971500000118', false),
    ('AUH', null, 'Demo: Al Faqa Family Farm', 'تجريبي: مزرعة عائلية الفقع', 24.72, 55.62, 'mixed', '{Dates,Vegetables,Fruit}', 21, '+971500000119', true),
    ('DXB', null, 'Demo: Al Awir Greenhouses', 'تجريبي: بيوت محمية العوير', 25.17, 55.55, 'greenhouse', '{Vegetables}', 28, '+971500000120', true),
    ('DXB', null, 'Demo: Al Khawaneej Hydroponics', 'تجريبي: زراعة مائية الخوانيج', 25.24, 55.48, 'hydroponic', '{Herbs,Vegetables}', 35, '+971500000121', false),
    ('DXB', null, 'Demo: Margham Vegetable Farm', 'تجريبي: مزرعة خضروات مرغم', 24.9, 55.62, 'open_field', '{Vegetables}', 42, '+971500000122', true),
    ('DXB', null, 'Demo: Lahbab Family Farm', 'تجريبي: مزرعة عائلية لهباب', 25.03, 55.6, 'mixed', '{Dates,Vegetables,Fruit}', 9, '+971500000123', true),
    ('SHJ', null, 'Demo: Al Madam Vegetable Farm', 'تجريبي: مزرعة خضروات المدام', 24.97, 55.78, 'open_field', '{Vegetables}', 16, '+971500000124', false),
    ('SHJ', null, 'Demo: Kalba Family Farm', 'تجريبي: مزرعة عائلية كلباء', 25.05, 56.34, 'mixed', '{Dates,Vegetables,Fruit}', 23, '+971500000125', true),
    ('SHJ', null, 'Demo: Khor Fakkan Greenhouses', 'تجريبي: بيوت محمية خورفكان', 25.33, 56.34, 'greenhouse', '{Vegetables}', 30, '+971500000126', true),
    ('SHJ', null, 'Demo: Al Bataeh Date Farm', 'تجريبي: مزرعة تمور البطائح', 25.22, 55.75, 'date_palm', '{Dates}', 37, '+971500000127', false),
    ('AJM', null, 'Demo: Masfout Honey Farm', 'تجريبي: منحل مصفوت', 24.84, 56.09, 'apiary', '{Honey}', 44, '+971500000128', true),
    ('UAQ', null, 'Demo: Al Rashidiya Vegetable Farm', 'تجريبي: مزرعة خضروات الراشدية', 25.42, 55.8, 'open_field', '{Vegetables}', 11, '+971500000129', true),
    ('RAK', null, 'Demo: Digdaga Vegetable Farm', 'تجريبي: مزرعة خضروات الدقداقة', 25.67, 55.97, 'open_field', '{Vegetables}', 18, '+971500000130', false),
    ('RAK', null, 'Demo: Shawka Family Farm', 'تجريبي: مزرعة عائلية شوكة', 25.1, 56.04, 'mixed', '{Dates,Vegetables,Fruit}', 25, '+971500000131', true),
    ('RAK', null, 'Demo: Adhen Date Farm', 'تجريبي: مزرعة تمور أذن', 25.42, 56.05, 'date_palm', '{Dates}', 32, '+971500000132', true),
    ('FUJ', null, 'Demo: Al Bithnah Date Farm', 'تجريبي: مزرعة تمور البثنة', 25.19, 56.23, 'date_palm', '{Dates}', 39, '+971500000133', false),
    ('FUJ', null, 'Demo: Al Taybah Honey Farm', 'تجريبي: منحل الطيبة', 25.4, 56.17, 'apiary', '{Honey}', 46, '+971500000134', true),
    ('FUJ', null, 'Demo: Wadi Al Sidr Family Farm', 'تجريبي: مزرعة عائلية وادي السدر', 25.47, 56.2, 'mixed', '{Dates,Vegetables,Fruit}', 13, '+971500000135', true)
  ) as t(em, reg, en, ar, lat, lng, ft, crops, ha, phone, deliv) loop
    if exists (select 1 from public.farms where name_en = r.en) then continue; end if;
    insert into public.farms (owner_id, name_en, name_ar, description_en, description_ar, owner_name, phone, emirate, region_id, latitude, longitude,
                              farm_type, size_hectares, crops, offers_pickup, offers_delivery, status, is_demo)
    values (v_farmer, r.en, r.ar, 'A fictional demo farm used to show how Athar looks with more farms on the map.', 'مزرعة تجريبية افتراضية لعرض شكل المنصة مع مزارع أكثر على الخريطة.',
            'Demo owner', r.phone, r.em::public.emirate_code, (select id from public.regions where name_en = r.reg), r.lat, r.lng,
            r.ft::public.farm_type, r.ha, r.crops::text[], true, true, 'verified', true)
    returning id into v_id;
    insert into public.farm_members (farm_id, user_id, member_role) values (v_id, v_farmer, 'owner') on conflict do nothing;
    if r.ft = 'date_palm' then
      insert into public.products (farm_id, category_id, name_en, name_ar, unit, price_aed, quantity_available, is_demo)
      select v_id, p.cat, p.en, p.ar, p.unit::public.product_unit, p.price, p.qty, true from (values ('dates', 'Khalas dates', 'تمر خلاص', 'kg', 22, 400), ('dates', 'Lulu dates', 'تمر لولو', 'kg', 24, 250)) as p(cat, en, ar, unit, price, qty);
    end if;
    if r.ft = 'open_field' then
      insert into public.products (farm_id, category_id, name_en, name_ar, unit, price_aed, quantity_available, is_demo)
      select v_id, p.cat, p.en, p.ar, p.unit::public.product_unit, p.price, p.qty, true from (values ('vegetables', 'Tomatoes', 'طماطم', 'kg', 5, 500), ('vegetables', 'Onions', 'بصل', 'kg', 3, 700)) as p(cat, en, ar, unit, price, qty);
    end if;
    if r.ft = 'greenhouse' then
      insert into public.products (farm_id, category_id, name_en, name_ar, unit, price_aed, quantity_available, is_demo)
      select v_id, p.cat, p.en, p.ar, p.unit::public.product_unit, p.price, p.qty, true from (values ('vegetables', 'Cucumbers', 'خيار', 'kg', 4, 450), ('vegetables', 'Sweet peppers', 'فلفل حلو', 'kg', 9, 200)) as p(cat, en, ar, unit, price, qty);
    end if;
    if r.ft = 'hydroponic' then
      insert into public.products (farm_id, category_id, name_en, name_ar, unit, price_aed, quantity_available, is_demo)
      select v_id, p.cat, p.en, p.ar, p.unit::public.product_unit, p.price, p.qty, true from (values ('herbs', 'Lettuce', 'خس', 'piece', 4, 300), ('herbs', 'Fresh mint', 'نعناع طازج', 'bunch', 3, 180)) as p(cat, en, ar, unit, price, qty);
    end if;
    if r.ft = 'apiary' then
      insert into public.products (farm_id, category_id, name_en, name_ar, unit, price_aed, quantity_available, is_demo)
      select v_id, p.cat, p.en, p.ar, p.unit::public.product_unit, p.price, p.qty, true from (values ('honey', 'Sidr honey', 'عسل سدر', 'jar', 120, 60), ('honey', 'Samar honey', 'عسل سمر', 'jar', 95, 80)) as p(cat, en, ar, unit, price, qty);
    end if;
    if r.ft = 'mixed' then
      insert into public.products (farm_id, category_id, name_en, name_ar, unit, price_aed, quantity_available, is_demo)
      select v_id, p.cat, p.en, p.ar, p.unit::public.product_unit, p.price, p.qty, true from (values ('vegetables', 'Zucchini', 'كوسا', 'kg', 5, 260), ('fruit', 'Lemons', 'ليمون', 'kg', 7, 220)) as p(cat, en, ar, unit, price, qty);
    end if;
  end loop;
end $$;
select count(*) as demo_farms, count(distinct emirate) as emirates from public.farms where is_demo and status = 'verified';
