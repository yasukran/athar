-- Athar: core schema
-- Tables, enums, constraints, indexes and reference data.

create extension if not exists pgcrypto;

create type public.user_role as enum ('customer', 'farmer', 'gov_admin');
create type public.emirate_code as enum ('AUH', 'DXB', 'SHJ', 'AJM', 'UAQ', 'RAK', 'FUJ');
create type public.farm_status as enum ('draft', 'pending', 'verified', 'rejected', 'suspended');
create type public.farm_type as enum ('date_palm', 'open_field', 'greenhouse', 'hydroponic', 'apiary', 'mixed', 'other');
create type public.product_unit as enum ('kg', 'g', 'box', 'bunch', 'piece', 'litre', 'jar');
create type public.product_status as enum ('active', 'paused', 'sold_out', 'archived');
create type public.reservation_status as enum ('pending', 'accepted', 'rejected', 'preparing', 'ready', 'completed', 'cancelled');
create type public.fulfilment_type as enum ('pickup', 'delivery');
create type public.surplus_status as enum ('active', 'sold_out', 'expired', 'withdrawn');
create type public.verification_status as enum ('pending', 'approved', 'rejected');
create type public.cert_status as enum ('unverified', 'verified', 'rejected');

-- ---------------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  phone text check (phone is null or phone ~ '^\+971[0-9]{8,9}$'),
  avatar_path text,
  role public.user_role not null default 'customer',
  language text not null default 'en' check (language in ('en', 'ar')),
  theme text not null default 'system' check (theme in ('light', 'dark', 'system')),
  notify_in_app boolean not null default true,
  notify_email boolean not null default true,
  notify_push boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Fine-grained permissions for government accounts. Rows are provisioned by a
-- database administrator (service role); there is no self-service path.
create table public.gov_permissions (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  can_review_farms boolean not null default false,
  can_suspend boolean not null default false,
  can_export boolean not null default false,
  emirate_scope public.emirate_code[],
  granted_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Reference data
-- ---------------------------------------------------------------------------
create table public.regions (
  id serial primary key,
  emirate public.emirate_code not null,
  name_en text not null,
  name_ar text not null,
  is_pilot boolean not null default false,
  unique (emirate, name_en)
);

create table public.product_categories (
  id text primary key check (id ~ '^[a-z][a-z0-9_]*$'),
  name_en text not null,
  name_ar text not null,
  sort_order int not null default 0
);

-- ---------------------------------------------------------------------------
-- Farms
-- ---------------------------------------------------------------------------
create table public.farms (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id),
  name_en text check (name_en is null or char_length(name_en) between 2 and 120),
  name_ar text check (name_ar is null or char_length(name_ar) between 2 and 120),
  description_en text check (description_en is null or char_length(description_en) <= 2000),
  description_ar text check (description_ar is null or char_length(description_ar) <= 2000),
  owner_name text not null check (char_length(owner_name) between 2 and 120),
  phone text not null check (phone ~ '^\+971[0-9]{8,9}$'),
  emirate public.emirate_code not null,
  region_id int references public.regions (id),
  address text check (address is null or char_length(address) <= 300),
  latitude numeric(9, 6) check (latitude is null or latitude between 22.4 and 26.5),
  longitude numeric(9, 6) check (longitude is null or longitude between 51.0 and 56.7),
  farm_type public.farm_type not null default 'other',
  size_hectares numeric(10, 2) check (size_hectares is null or size_hectares > 0),
  crops text[] not null default '{}',
  practices text[] not null default '{}',
  offers_pickup boolean not null default true,
  offers_delivery boolean not null default false,
  cover_image_path text,
  status public.farm_status not null default 'draft',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint farms_name_present check (name_en is not null or name_ar is not null),
  constraint farms_fulfilment_present check (offers_pickup or offers_delivery)
);
create index farms_status_idx on public.farms (status) where deleted_at is null;
create index farms_emirate_region_idx on public.farms (emirate, region_id);
create index farms_owner_idx on public.farms (owner_id);

create table public.farm_members (
  farm_id uuid not null references public.farms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  member_role text not null default 'owner' check (member_role in ('owner', 'manager')),
  created_at timestamptz not null default now(),
  primary key (farm_id, user_id)
);
create index farm_members_user_idx on public.farm_members (user_id);

create table public.farm_images (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms (id) on delete cascade,
  path text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index farm_images_farm_idx on public.farm_images (farm_id);

create table public.farm_certifications (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 160),
  issuer text check (issuer is null or char_length(issuer) <= 160),
  document_path text,
  status public.cert_status not null default 'unverified',
  created_at timestamptz not null default now()
);
create index farm_certifications_farm_idx on public.farm_certifications (farm_id);

create table public.farm_verification_requests (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms (id) on delete cascade,
  submitted_by uuid not null references public.profiles (id),
  licence_number text check (licence_number is null or char_length(licence_number) <= 60),
  farmer_note text check (farmer_note is null or char_length(farmer_note) <= 1000),
  document_paths text[] not null default '{}',
  status public.verification_status not null default 'pending',
  reviewer_id uuid references public.profiles (id),
  reviewer_note text check (reviewer_note is null or char_length(reviewer_note) <= 1000),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create unique index farm_verification_one_pending_idx
  on public.farm_verification_requests (farm_id) where status = 'pending';

-- ---------------------------------------------------------------------------
-- Products and surplus
-- ---------------------------------------------------------------------------
create table public.products (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms (id) on delete cascade,
  category_id text not null references public.product_categories (id),
  name_en text check (name_en is null or char_length(name_en) between 2 and 120),
  name_ar text check (name_ar is null or char_length(name_ar) between 2 and 120),
  description_en text check (description_en is null or char_length(description_en) <= 2000),
  description_ar text check (description_ar is null or char_length(description_ar) <= 2000),
  unit public.product_unit not null default 'kg',
  price_aed numeric(10, 2) not null check (price_aed > 0 and price_aed <= 100000),
  quantity_available numeric(12, 2) not null default 0 check (quantity_available >= 0),
  is_seasonal boolean not null default false,
  season_start_month smallint check (season_start_month between 1 and 12),
  season_end_month smallint check (season_end_month between 1 and 12),
  available_from date,
  available_until date,
  status public.product_status not null default 'active',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint products_name_present check (name_en is not null or name_ar is not null),
  constraint products_season_complete check (
    not is_seasonal or (season_start_month is not null and season_end_month is not null)
  ),
  constraint products_dates_ordered check (
    available_from is null or available_until is null or available_from <= available_until
  )
);
create index products_farm_idx on public.products (farm_id);
create index products_browse_idx on public.products (status, category_id, created_at desc) where deleted_at is null;

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  path text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index product_images_product_idx on public.product_images (product_id);

-- Surplus has its own stock, separate from the product's regular quantity.
create table public.surplus_listings (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  farm_id uuid not null references public.farms (id) on delete cascade,
  quantity_declared numeric(12, 2) not null check (quantity_declared > 0),
  quantity_remaining numeric(12, 2) not null check (quantity_remaining >= 0),
  price_aed numeric(10, 2) not null check (price_aed > 0),
  available_from timestamptz not null default now(),
  available_until timestamptz not null,
  note text check (note is null or char_length(note) <= 500),
  status public.surplus_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint surplus_remaining_within_declared check (quantity_remaining <= quantity_declared),
  constraint surplus_window_ordered check (available_from < available_until)
);
create index surplus_active_idx on public.surplus_listings (status, available_until);
create index surplus_farm_idx on public.surplus_listings (farm_id);
create index surplus_product_idx on public.surplus_listings (product_id);

-- ---------------------------------------------------------------------------
-- Reservations
-- ---------------------------------------------------------------------------
create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  customer_id uuid not null references public.profiles (id),
  farm_id uuid not null references public.farms (id),
  status public.reservation_status not null default 'pending',
  fulfilment public.fulfilment_type not null default 'pickup',
  pickup_at timestamptz,
  delivery_address text check (delivery_address is null or char_length(delivery_address) <= 300),
  customer_name text not null check (char_length(customer_name) between 2 and 120),
  customer_phone text not null check (customer_phone ~ '^\+971[0-9]{8,9}$'),
  customer_note text check (customer_note is null or char_length(customer_note) <= 500),
  total_aed numeric(12, 2) not null default 0 check (total_aed >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reservations_delivery_address check (fulfilment <> 'delivery' or delivery_address is not null)
);
create index reservations_customer_idx on public.reservations (customer_id, created_at desc);
create index reservations_farm_idx on public.reservations (farm_id, status, created_at desc);

create table public.reservation_items (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations (id) on delete cascade,
  product_id uuid not null references public.products (id),
  surplus_listing_id uuid references public.surplus_listings (id),
  product_name_en text,
  product_name_ar text,
  unit public.product_unit not null,
  quantity numeric(12, 2) not null check (quantity > 0),
  unit_price_aed numeric(10, 2) not null check (unit_price_aed > 0)
);
create index reservation_items_reservation_idx on public.reservation_items (reservation_id);
create index reservation_items_surplus_idx on public.reservation_items (surplus_listing_id) where surplus_listing_id is not null;

create table public.order_status_history (
  id bigserial primary key,
  reservation_id uuid not null references public.reservations (id) on delete cascade,
  status public.reservation_status not null,
  changed_by uuid references public.profiles (id),
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now()
);
create index order_status_history_reservation_idx on public.order_status_history (reservation_id, created_at);

-- ---------------------------------------------------------------------------
-- Engagement, notifications, audit
-- ---------------------------------------------------------------------------
create table public.saved_farms (
  user_id uuid not null references public.profiles (id) on delete cascade,
  farm_id uuid not null references public.farms (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, farm_id)
);
create index saved_farms_farm_idx on public.saved_farms (farm_id);

create table public.saved_products (
  user_id uuid not null references public.profiles (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);
create index saved_products_product_idx on public.saved_products (product_id);

-- type is a stable key rendered by the clients in the user's language;
-- payload carries the ids and names needed to render and link it.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in (
    'reservation_new', 'reservation_status', 'reservation_cancelled',
    'product_new', 'product_unavailable', 'surplus_new', 'farm_review'
  )),
  payload jsonb not null default '{}',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

create table public.audit_logs (
  id bigserial primary key,
  actor_id uuid references public.profiles (id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);

-- ---------------------------------------------------------------------------
-- Reference data (real places and generic categories, not demo content)
-- ---------------------------------------------------------------------------
insert into public.regions (emirate, name_en, name_ar, is_pilot) values
  ('AUH', 'Liwa', 'ليوا', true),
  ('AUH', 'Madinat Zayed', 'مدينة زايد', true),
  ('AUH', 'Ghayathi', 'غياثي', true),
  ('AUH', 'Al Mirfa', 'المرفأ', true),
  ('AUH', 'Al Sila', 'السلع', true),
  ('AUH', 'Delma', 'دلما', true),
  ('AUH', 'Abu Dhabi', 'أبوظبي', false),
  ('AUH', 'Al Wathba', 'الوثبة', false),
  ('AUH', 'Al Ain', 'العين', false),
  ('DXB', 'Dubai', 'دبي', false),
  ('DXB', 'Hatta', 'حتا', false),
  ('SHJ', 'Sharjah', 'الشارقة', false),
  ('SHJ', 'Al Dhaid', 'الذيد', false),
  ('SHJ', 'Mleiha', 'مليحة', false),
  ('AJM', 'Ajman', 'عجمان', false),
  ('AJM', 'Manama', 'المنامة', false),
  ('UAQ', 'Umm Al Quwain', 'أم القيوين', false),
  ('UAQ', 'Falaj Al Mualla', 'فلج المعلا', false),
  ('RAK', 'Ras Al Khaimah', 'رأس الخيمة', false),
  ('RAK', 'Al Hamraniyah', 'الحمرانية', false),
  ('FUJ', 'Fujairah', 'الفجيرة', false),
  ('FUJ', 'Dibba', 'دبا', false),
  ('FUJ', 'Masafi', 'مسافي', false);

insert into public.product_categories (id, name_en, name_ar, sort_order) values
  ('dates', 'Dates', 'تمور', 1),
  ('vegetables', 'Vegetables', 'خضروات', 2),
  ('fruit', 'Fruit', 'فواكه', 3),
  ('herbs', 'Herbs and leafy greens', 'أعشاب وورقيات', 4),
  ('honey', 'Honey', 'عسل', 5),
  ('eggs', 'Eggs', 'بيض', 6),
  ('dairy', 'Dairy', 'ألبان', 7),
  ('other', 'Other produce', 'منتجات أخرى', 8);
