-- Demonstration data for the pilot. Run once in the Supabase SQL Editor.
-- Every farm and product is fictional and flagged is_demo, so the site shows
-- a "Demo" badge on it. The farms belong to one demo farmer account, which
-- must already exist (sign it up on the site, then put its email below).
do $$
declare
  v_owner uuid;
  f uuid;
  note_en text := 'Demonstration data. A fictional farm used to show how Athar works.';
  note_ar text := 'بيانات تجريبية. مزرعة افتراضية لتوضيح طريقة عمل أثر.';
  r record;
begin
  select id into v_owner from auth.users where email like 'athar.e2e.farmer.%' order by created_at limit 1;
  if v_owner is null then raise exception 'demo farmer account not found'; end if;
  if exists (select 1 from public.farms where name_en = 'Demo: Madinat Zayed Greenhouses') then
    raise exception 'demo data is already loaded';
  end if;
  update public.profiles set full_name = 'Demo Farmer' where id = v_owner;

  -- Tidy the farm and product left by the first end-to-end test into demo records.
  select id into f from public.farms where name_en like 'E2E Test Farm%' limit 1;
  if f is not null then
    update public.farms set name_en = 'Demo: Liwa Date Grove', name_ar = 'تجريبي: بستان نخيل ليوا',
      description_en = note_en, description_ar = note_ar, farm_type = 'date_palm', size_hectares = 12,
      crops = '{Khalas,Dabbas,Fardh}', practices = '{Drip irrigation}', latitude = 23.132, longitude = 53.771, is_demo = true
    where id = f;
    update public.products set name_en = 'Khalas dates', name_ar = 'تمر خلاص', quantity_available = 420, is_demo = true,
      description_en = note_en, description_ar = note_ar
    where farm_id = f;
    insert into public.products (farm_id, category_id, name_en, name_ar, unit, price_aed, quantity_available, is_demo, description_en, description_ar)
    values (f, 'dates', 'Dabbas dates', 'تمر دباس', 'kg', 20, 900, true, note_en, note_ar),
           (f, 'dates', 'Fardh dates', 'تمر فرض', 'kg', 22, 300, true, note_en, note_ar);
  end if;

  for r in
    select * from (values
      ('Demo: Madinat Zayed Greenhouses', 'تجريبي: بيوت مدينة زايد المحمية', 'AUH', 'Madinat Zayed', 23.684, 53.705, 'greenhouse', 3.5, '{Cucumbers,Sweet peppers,Tomatoes}', true),
      ('Demo: Ghayathi Vegetable Farm', 'تجريبي: مزرعة غياثي للخضروات', 'AUH', 'Ghayathi', 23.835, 52.805, 'open_field', 8, '{Onions,Watermelon,Okra}', false),
      ('Demo: Al Ain Citrus Gardens', 'تجريبي: بساتين العين للحمضيات', 'AUH', 'Al Ain', 24.2, 55.72, 'mixed', 5, '{Lemons,Oranges,Mint}', true),
      ('Demo: Hamraniyah Growers', 'تجريبي: مزارعو الحمرانية', 'RAK', 'Al Hamraniyah', 25.67, 55.98, 'open_field', 6, '{Mangoes,Okra,Eggs}', false),
      ('Demo: Dibba Mountain Apiary', 'تجريبي: منحل جبال دبا', 'FUJ', 'Dibba', 25.59, 56.26, 'apiary', 1.5, '{Sidr honey,Samar honey}', true)
    ) as t(name_en, name_ar, emirate, region, lat, lng, ftype, size, crops, delivers)
  loop
    insert into public.farms (owner_id, name_en, name_ar, description_en, description_ar, owner_name, phone, emirate, region_id,
                              latitude, longitude, farm_type, size_hectares, crops, offers_pickup, offers_delivery, status, is_demo)
    values (v_owner, r.name_en, r.name_ar, note_en, note_ar, 'Demo Farmer', '+971500000001', r.emirate::public.emirate_code,
            (select id from public.regions where name_en = r.region), r.lat, r.lng, r.ftype::public.farm_type, r.size,
            r.crops::text[], true, r.delivers, 'verified', true);
  end loop;

  -- Winter vegetables are marked seasonal (November to April), so they show under "In season now" in winter.
  insert into public.products (farm_id, category_id, name_en, name_ar, unit, price_aed, quantity_available,
                               is_seasonal, season_start_month, season_end_month, is_demo, description_en, description_ar)
  select (select id from public.farms where name_en = t.farm), t.cat, t.en, t.ar, t.unit::public.product_unit, t.price, t.qty,
         t.s1 is not null, t.s1, t.s2, true, note_en, note_ar
  from (values
    ('Demo: Madinat Zayed Greenhouses', 'vegetables', 'Cucumbers', 'خيار', 'kg', 4.5, 260, 11, 4),
    ('Demo: Madinat Zayed Greenhouses', 'vegetables', 'Sweet peppers', 'فلفل حلو', 'kg', 9, 120, 11, 4),
    ('Demo: Madinat Zayed Greenhouses', 'vegetables', 'Tomatoes', 'طماطم', 'kg', 5, 180, 11, 4),
    ('Demo: Ghayathi Vegetable Farm', 'vegetables', 'Onions', 'بصل', 'kg', 3, 600, 12, 5),
    ('Demo: Ghayathi Vegetable Farm', 'vegetables', 'Aubergines', 'باذنجان', 'kg', 5, 310, 11, 4),
    ('Demo: Ghayathi Vegetable Farm', 'fruit', 'Watermelon', 'بطيخ', 'kg', 3.5, 0, 4, 8),
    ('Demo: Al Ain Citrus Gardens', 'fruit', 'Lemons', 'ليمون', 'kg', 8, 200, null, null),
    ('Demo: Al Ain Citrus Gardens', 'fruit', 'Oranges', 'برتقال', 'kg', 7, 340, 12, 3),
    ('Demo: Al Ain Citrus Gardens', 'herbs', 'Fresh mint', 'نعناع طازج', 'bunch', 3, 80, null, null),
    ('Demo: Hamraniyah Growers', 'fruit', 'Mangoes', 'مانجو', 'kg', 22, 0, 5, 8),
    ('Demo: Hamraniyah Growers', 'vegetables', 'Okra', 'بامية', 'kg', 12, 90, null, null),
    ('Demo: Hamraniyah Growers', 'eggs', 'Farm eggs (tray of 30)', 'بيض المزرعة (طبق 30)', 'box', 24, 40, null, null),
    ('Demo: Dibba Mountain Apiary', 'honey', 'Sidr honey', 'عسل سدر', 'jar', 180, 40, null, null),
    ('Demo: Dibba Mountain Apiary', 'honey', 'Samar honey', 'عسل سمر', 'jar', 150, 35, null, null)
  ) as t(farm, cat, en, ar, unit, price, qty, s1, s2);
  update public.products set status = 'sold_out' where is_demo and quantity_available = 0;

  insert into public.surplus_listings (product_id, farm_id, quantity_declared, quantity_remaining, price_aed, available_until, note)
  select p.id, p.farm_id, t.qty, t.qty, t.price, now() + (t.days || ' days')::interval, 'Demonstration surplus listing.'
  from (values ('Dabbas dates', 300, 12, 10), ('Aubergines', 150, 3, 5), ('Cucumbers', 100, 3, 4)) as t(en, qty, price, days)
  join public.products p on p.name_en = t.en and p.is_demo;
end $$;

select (select count(*) from public.farms where is_demo) as demo_farms,
       (select count(*) from public.products where is_demo) as demo_products,
       (select count(*) from public.surplus_listings) as surplus_listings;
