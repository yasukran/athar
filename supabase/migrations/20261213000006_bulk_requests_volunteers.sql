-- Athar: bulk requests ("demand") and volunteers.
--
-- Bulk requests: a restaurant, shop or household says what it needs and by when.
-- Farm owners and workers of verified farms see the open requests (the demand),
-- send offers, and the customer accepts one.
--
-- Volunteers: a person offers time to help farms in an emirate (for example with
-- a surplus harvest). They agree to share their name and phone with the owners
-- of verified farms in that emirate.

create type public.bulk_request_status as enum ('open', 'matched', 'closed');
create type public.bulk_offer_status as enum ('pending', 'accepted', 'declined');

create table public.bulk_requests (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles (id) on delete cascade,
  business_name text check (business_name is null or char_length(business_name) <= 120),
  category_id text not null references public.product_categories (id),
  product_name text not null check (char_length(product_name) between 2 and 120),
  quantity numeric(12, 2) not null check (quantity > 0),
  unit public.product_unit not null default 'kg',
  needed_by date not null,
  emirate public.emirate_code not null,
  fulfilment public.fulfilment_type not null default 'delivery',
  repeats_weekly boolean not null default false,
  contact_phone text not null check (contact_phone ~ '^\+971[0-9]{8,9}$'),
  note text check (note is null or char_length(note) <= 500),
  status public.bulk_request_status not null default 'open',
  created_at timestamptz not null default now()
);
create index bulk_requests_open_idx on public.bulk_requests (status, needed_by);
create index bulk_requests_customer_idx on public.bulk_requests (customer_id, created_at desc);

create table public.bulk_offers (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.bulk_requests (id) on delete cascade,
  farm_id uuid not null references public.farms (id) on delete cascade,
  offered_by uuid not null references public.profiles (id),
  price_aed numeric(10, 2) not null check (price_aed > 0),
  quantity numeric(12, 2) not null check (quantity > 0),
  message text check (message is null or char_length(message) <= 500),
  status public.bulk_offer_status not null default 'pending',
  created_at timestamptz not null default now(),
  unique (request_id, farm_id)
);
create index bulk_offers_request_idx on public.bulk_offers (request_id);
create index bulk_offers_farm_idx on public.bulk_offers (farm_id);

create table public.volunteers (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 120),
  phone text not null check (phone ~ '^\+971[0-9]{8,9}$'),
  emirate public.emirate_code not null,
  availability text not null check (char_length(availability) between 2 and 200),
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now()
);
create index volunteers_emirate_idx on public.volunteers (emirate);

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'reservation_new', 'reservation_status', 'reservation_cancelled', 'product_new', 'product_unavailable',
  'surplus_new', 'farm_review', 'delivery_ready', 'team_added',
  'bulk_request_new', 'bulk_offer_new', 'bulk_offer_accepted'
));

-- Owner or worker of at least one verified farm.
create or replace function public.is_farm_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.farm_members m join public.farms f on f.id = m.farm_id
    where m.user_id = auth.uid() and m.member_role in ('owner', 'worker')
      and f.status = 'verified' and f.deleted_at is null
  )
$$;

-- Owner of a verified farm in the given emirate.
create or replace function public.owns_farm_in(p_emirate public.emirate_code)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.farm_members m join public.farms f on f.id = m.farm_id
    where m.user_id = auth.uid() and m.member_role = 'owner'
      and f.status = 'verified' and f.deleted_at is null and f.emirate = p_emirate
  )
$$;

-- Helpers used by the policies below. They run with definer rights so that the
-- two tables' policies do not call each other in a loop.
create or replace function public.has_offered_on(p_request_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.bulk_offers o join public.farm_members m on m.farm_id = o.farm_id
    where o.request_id = p_request_id and m.user_id = auth.uid() and m.member_role in ('owner', 'worker')
  )
$$;

create or replace function public.owns_bulk_request(p_request_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.bulk_requests where id = p_request_id and customer_id = auth.uid())
$$;

create or replace function public.bulk_request_is_open(p_request_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.bulk_requests where id = p_request_id and status = 'open')
$$;

alter table public.bulk_requests enable row level security;
alter table public.bulk_offers enable row level security;
alter table public.volunteers enable row level security;

create policy bulk_requests_select on public.bulk_requests for select to authenticated
  using (customer_id = auth.uid() or (status = 'open' and public.is_farm_staff())
         or public.has_offered_on(id));
create policy bulk_requests_insert on public.bulk_requests for insert to authenticated
  with check (customer_id = auth.uid() and status = 'open' and needed_by >= current_date);
create policy bulk_requests_close on public.bulk_requests for update to authenticated
  using (customer_id = auth.uid() and status = 'open') with check (customer_id = auth.uid() and status = 'closed');

create policy bulk_offers_select on public.bulk_offers for select to authenticated
  using (public.has_farm_role(farm_id, '{owner,worker}')
         or public.owns_bulk_request(request_id));
create policy bulk_offers_insert on public.bulk_offers for insert to authenticated
  with check (offered_by = auth.uid() and status = 'pending'
              and public.has_farm_role(farm_id, '{owner,worker}') and public.farm_is_public(farm_id)
              and public.bulk_request_is_open(request_id));

create policy volunteers_select on public.volunteers for select to authenticated
  using (user_id = auth.uid() or public.owns_farm_in(emirate));
create policy volunteers_write on public.volunteers for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.bulk_requests, public.bulk_offers, public.volunteers from anon, authenticated;
grant select, insert on public.bulk_requests, public.bulk_offers to authenticated;
grant update (status) on public.bulk_requests to authenticated;
grant select, insert, update, delete on public.volunteers to authenticated;

-- Tell the staff of farms that sell in this category about a new request.
create or replace function public.on_bulk_request_created()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_user record;
begin
  for v_user in
    select distinct m.user_id
    from public.products p
    join public.farms f on f.id = p.farm_id and f.status = 'verified' and f.deleted_at is null
    join public.farm_members m on m.farm_id = f.id and m.member_role in ('owner', 'worker')
    where p.category_id = new.category_id and p.deleted_at is null and m.user_id <> new.customer_id
  loop
    perform public.notify_user(v_user.user_id, 'bulk_request_new', jsonb_build_object(
      'request_id', new.id, 'product_name', new.product_name, 'quantity', new.quantity, 'unit', new.unit));
  end loop;
  return new;
end $$;
create trigger bulk_requests_notify after insert on public.bulk_requests
  for each row execute function public.on_bulk_request_created();

create or replace function public.on_bulk_offer_created()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_req public.bulk_requests; v_farm public.farms;
begin
  select * into v_req from public.bulk_requests where id = new.request_id;
  select * into v_farm from public.farms where id = new.farm_id;
  perform public.notify_user(v_req.customer_id, 'bulk_offer_new', jsonb_build_object(
    'request_id', v_req.id, 'product_name', v_req.product_name,
    'farm_name_en', v_farm.name_en, 'farm_name_ar', v_farm.name_ar, 'price_aed', new.price_aed));
  return new;
end $$;
create trigger bulk_offers_notify after insert on public.bulk_offers
  for each row execute function public.on_bulk_offer_created();

-- The customer accepts one offer: the request is matched and the other offers are declined.
create or replace function public.accept_bulk_offer(p_offer_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_offer public.bulk_offers; v_req public.bulk_requests; v_member record;
begin
  select * into v_offer from public.bulk_offers where id = p_offer_id for update;
  if not found then raise exception 'offer_not_found'; end if;
  select * into v_req from public.bulk_requests where id = v_offer.request_id for update;
  if v_req.customer_id is distinct from auth.uid() then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_req.status <> 'open' or v_offer.status <> 'pending' then raise exception 'invalid_transition'; end if;
  update public.bulk_offers set status = case when id = p_offer_id then 'accepted' else 'declined' end::public.bulk_offer_status
   where request_id = v_req.id;
  update public.bulk_requests set status = 'matched' where id = v_req.id;
  for v_member in select user_id from public.farm_members
                  where farm_id = v_offer.farm_id and member_role in ('owner', 'worker') loop
    perform public.notify_user(v_member.user_id, 'bulk_offer_accepted', jsonb_build_object(
      'request_id', v_req.id, 'product_name', v_req.product_name, 'quantity', v_offer.quantity, 'unit', v_req.unit));
  end loop;
end $$;

-- Open demand by category, for the farmer portal. Aggregated, kilograms only.
create or replace function public.open_demand()
returns table (category_id text, requests bigint, total_kg numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_farm_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select r.category_id, count(*), coalesce(sum(r.quantity) filter (where r.unit = 'kg'), 0)
    from public.bulk_requests r where r.status = 'open' and r.needed_by >= current_date
    group by r.category_id order by count(*) desc;
end $$;
