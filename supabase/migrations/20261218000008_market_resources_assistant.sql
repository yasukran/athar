-- Athar: Market Intelligence, Resource Exchange and the farm assistant.
--
-- Market Intelligence stores price OBSERVATIONS with their source and a data
-- class, so demonstration figures can never be mistaken for live prices:
--   live        collected from a provider today
--   recent      observed in the last weeks
--   historical  older observations kept for seasonal analysis
--   estimate    worked out by Athar from platform activity
--   demo        simulated demonstration data, not real market prices

-- ---------------------------------------------------------------------------
-- Market intelligence
-- ---------------------------------------------------------------------------
create table public.market_sources (
  id text primary key,
  name_en text not null,
  name_ar text not null,
  kind text not null check (kind in ('demo', 'platform', 'official', 'manual')),
  url text,
  licence_note text,
  is_active boolean not null default true
);

create table public.market_products (
  key text primary key,
  name_en text not null,
  name_ar text not null,
  unit public.product_unit not null default 'kg',
  category_id text references public.product_categories (id),
  -- Lower-case words (English and Arabic) that tie a farmer's listing name to this product.
  keywords text[] not null default '{}'
);

create table public.market_observations (
  id bigserial primary key,
  product_key text not null references public.market_products (key) on delete cascade,
  emirate public.emirate_code not null,
  market_name text not null,
  market_type text not null check (market_type in ('wholesale', 'retail', 'farm_gate')),
  price_aed numeric(10, 2) not null check (price_aed > 0),
  unit public.product_unit not null,
  grade text check (grade in ('A', 'B', 'C')),
  source_id text not null references public.market_sources (id),
  data_class text not null check (data_class in ('live', 'recent', 'historical', 'estimate', 'demo')),
  observed_on date not null,
  collected_at timestamptz not null default now()
);
create index market_observations_product_idx on public.market_observations (product_key, observed_on desc);

-- A record of each fair-price analysis a farmer asked for: the inputs and the result.
create table public.price_recommendations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  product_key text not null references public.market_products (key) on delete cascade,
  input jsonb not null,
  output jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.market_sources enable row level security;
alter table public.market_products enable row level security;
alter table public.market_observations enable row level security;
alter table public.price_recommendations enable row level security;

-- Reference data: any signed-in person may read it. Nobody writes through the API.
create policy market_sources_read on public.market_sources for select to authenticated using (true);
create policy market_products_read on public.market_products for select to authenticated using (true);
create policy market_observations_read on public.market_observations for select to authenticated using (true);
create policy price_recommendations_own on public.price_recommendations for select to authenticated using (user_id = auth.uid());
create policy price_recommendations_add on public.price_recommendations for insert to authenticated with check (user_id = auth.uid());

grant select on public.market_sources, public.market_products, public.market_observations to authenticated;
grant select, insert on public.price_recommendations to authenticated;

-- Platform-wide supply and demand per market product, for farm staff. It
-- returns totals only, never who ordered what.
create or replace function public.market_supply_demand()
returns table (product_key text, listings bigint, listed_qty numeric, orders_30d bigint, ordered_qty_30d numeric,
               ordered_qty_prev_30d numeric, bulk_requests bigint, bulk_qty numeric)
language sql stable security definer set search_path = public as $$
  with mine as (select 1 where exists (select 1 from public.farm_members where user_id = auth.uid()) or public.is_gov()),
  match as (
    select m.key, p.id as product_id, p.quantity_available, p.status
    from public.market_products m
    join public.products p on p.deleted_at is null and exists (
      select 1 from unnest(m.keywords) k where lower(coalesce(p.name_en, '') || ' ' || coalesce(p.name_ar, '')) like '%' || k || '%')
  ),
  sold as (
    select mt.key,
           count(distinct r.id) filter (where r.created_at > now() - interval '30 days') as orders_30d,
           coalesce(sum(i.quantity) filter (where r.created_at > now() - interval '30 days'), 0) as qty_30d,
           coalesce(sum(i.quantity) filter (where r.created_at <= now() - interval '30 days'), 0) as qty_prev
    from match mt
    join public.reservation_items i on i.product_id = mt.product_id
    join public.reservations r on r.id = i.reservation_id
    where r.status not in ('cancelled', 'rejected') and r.created_at > now() - interval '60 days'
    group by mt.key
  ),
  asked as (
    select m.key, count(*) as n, coalesce(sum(b.quantity), 0) as qty
    from public.market_products m
    join public.bulk_requests b on b.status = 'open'
      and exists (select 1 from unnest(m.keywords) k where lower(b.product_name) like '%' || k || '%')
    group by m.key
  )
  select m.key,
         (select count(*) from match mt where mt.key = m.key and mt.status = 'active'),
         (select coalesce(sum(mt.quantity_available), 0) from match mt where mt.key = m.key and mt.status = 'active'),
         coalesce(s.orders_30d, 0), coalesce(s.qty_30d, 0), coalesce(s.qty_prev, 0), coalesce(a.n, 0), coalesce(a.qty, 0)
  from public.market_products m
  cross join mine
  left join sold s on s.key = m.key
  left join asked a on a.key = m.key
$$;
revoke execute on function public.market_supply_demand() from public, anon;
grant execute on function public.market_supply_demand() to authenticated;

-- ---------------------------------------------------------------------------
-- Farm assistant: conversation history, private to each person
-- ---------------------------------------------------------------------------
create table public.assistant_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null default '',
  created_at timestamptz not null default now()
);
create table public.assistant_messages (
  id bigserial primary key,
  conversation_id uuid not null references public.assistant_conversations (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) <= 6000),
  data jsonb,
  created_at timestamptz not null default now()
);
create index assistant_messages_conversation_idx on public.assistant_messages (conversation_id, id);
alter table public.assistant_conversations enable row level security;
alter table public.assistant_messages enable row level security;
create policy assistant_conversations_own on public.assistant_conversations for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy assistant_messages_own on public.assistant_messages for all to authenticated
  using (exists (select 1 from public.assistant_conversations c where c.id = conversation_id and c.user_id = auth.uid()))
  with check (exists (select 1 from public.assistant_conversations c where c.id = conversation_id and c.user_id = auth.uid()));
grant select, insert, delete on public.assistant_conversations, public.assistant_messages to authenticated;
grant usage, select on sequence public.assistant_messages_id_seq to authenticated;

-- ---------------------------------------------------------------------------
-- Resource exchange
-- ---------------------------------------------------------------------------
create table public.resources (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms (id) on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles (id),
  name text not null check (char_length(name) between 2 and 120),
  name_ar text check (char_length(name_ar) <= 120),
  description text not null default '' check (char_length(description) <= 2000),
  category text not null check (category in ('machinery', 'tools', 'irrigation', 'storage', 'transport', 'supplies', 'other')),
  transaction_type text not null check (transaction_type in ('rent', 'lend', 'exchange', 'sell')),
  price_aed numeric(10, 2) check (price_aed >= 0),
  price_unit text check (price_unit in ('day', 'week', 'month', 'total')),
  emirate public.emirate_code not null,
  location_note text check (char_length(location_note) <= 200),
  image_path text,
  available_from date,
  available_to date,
  status text not null default 'active' check (status in ('active', 'paused', 'archived')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (available_to is null or available_from is null or available_to >= available_from)
);
create index resources_browse_idx on public.resources (status, category, emirate);

create table public.resource_requests (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.resources (id) on delete cascade,
  requester_id uuid not null references public.profiles (id) on delete cascade,
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  message text not null default '' check (char_length(message) <= 1000),
  owner_note text check (char_length(owner_note) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index resource_requests_resource_idx on public.resource_requests (resource_id, status);
create index resource_requests_requester_idx on public.resource_requests (requester_id);

create table public.resource_reports (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.resources (id) on delete cascade,
  reporter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  reason text not null check (char_length(reason) between 5 and 1000),
  created_at timestamptz not null default now(),
  unique (resource_id, reporter_id)
);

-- Is the signed-in person an owner or worker of the farm that lists this resource?
create or replace function public.manages_resource(p_resource_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.resources r join public.farm_members m on m.farm_id = r.farm_id
    where r.id = p_resource_id and m.user_id = auth.uid() and m.member_role in ('owner', 'worker')
  )
$$;

alter table public.resources enable row level security;
alter table public.resource_requests enable row level security;
alter table public.resource_reports enable row level security;

-- Signed-in people see active listings from verified farms; a farm's own staff see all of theirs.
create policy resources_select on public.resources for select to authenticated
  using ((status = 'active' and public.farm_is_public(farm_id)) or public.has_farm_role(farm_id, array['owner', 'worker']) or public.is_gov());
create policy resources_insert on public.resources for insert to authenticated
  with check (public.has_farm_role(farm_id, array['owner', 'worker']) and created_by = auth.uid() and not is_demo);
create policy resources_update on public.resources for update to authenticated
  using (public.has_farm_role(farm_id, array['owner', 'worker']))
  with check (public.has_farm_role(farm_id, array['owner', 'worker']));
-- Requests are read by the requester and by the listing's farm; they are written only through the functions below.
create policy resource_requests_select on public.resource_requests for select to authenticated
  using (requester_id = auth.uid() or public.manages_resource(resource_id));
create policy resource_reports_insert on public.resource_reports for insert to authenticated
  with check (reporter_id = auth.uid() and not public.manages_resource(resource_id));
create policy resource_reports_select on public.resource_reports for select to authenticated
  using (reporter_id = auth.uid() or public.is_gov());

grant select, insert on public.resources to authenticated;
grant update (name, name_ar, description, category, transaction_type, price_aed, price_unit, emirate, location_note,
              image_path, available_from, available_to, status, updated_at) on public.resources to authenticated;
grant select on public.resource_requests to authenticated;
grant select, insert on public.resource_reports to authenticated;

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'reservation_new', 'reservation_status', 'reservation_cancelled', 'product_new', 'product_unavailable',
  'surplus_new', 'farm_review', 'delivery_ready', 'team_added',
  'bulk_request_new', 'bulk_offer_new', 'bulk_offer_accepted',
  'resource_request_new', 'resource_request_status'
));

-- Ask to rent, borrow, swap or buy a resource for a date range.
create or replace function public.request_resource(p_resource_id uuid, p_start date, p_end date, p_message text default '')
returns public.resource_requests language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_res public.resources; v_req public.resource_requests;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if not exists (select 1 from public.farm_members where user_id = v_uid) then
    raise exception 'farmers_only' using errcode = '42501';
  end if;
  select * into v_res from public.resources where id = p_resource_id;
  if v_res.id is null or v_res.status <> 'active' or not public.farm_is_public(v_res.farm_id) then
    raise exception 'resource_unavailable' using errcode = 'P0001';
  end if;
  if public.is_farm_member(v_res.farm_id) then raise exception 'own_resource' using errcode = 'P0001'; end if;
  if p_start is null or p_end is null or p_end < p_start or p_start < current_date then
    raise exception 'invalid_dates' using errcode = 'P0001';
  end if;
  if (v_res.available_from is not null and p_start < v_res.available_from)
     or (v_res.available_to is not null and p_end > v_res.available_to) then
    raise exception 'outside_availability' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.resource_requests where resource_id = p_resource_id and status = 'accepted'
             and start_date <= p_end and end_date >= p_start) then
    raise exception 'booking_conflict' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.resource_requests where resource_id = p_resource_id and requester_id = v_uid and status = 'pending') then
    raise exception 'already_requested' using errcode = 'P0001';
  end if;
  insert into public.resource_requests (resource_id, requester_id, start_date, end_date, message)
  values (p_resource_id, v_uid, p_start, p_end, left(coalesce(p_message, ''), 1000))
  returning * into v_req;
  perform public.notify_user(m.user_id, 'resource_request_new',
            jsonb_build_object('request_id', v_req.id, 'resource_id', v_res.id, 'resource_name', v_res.name,
                               'start_date', p_start, 'end_date', p_end))
  from public.farm_members m where m.farm_id = v_res.farm_id and m.member_role in ('owner', 'worker');
  return v_req;
end $$;

-- The listing's farm accepts, rejects or completes; the requester cancels.
create or replace function public.respond_resource_request(p_request_id uuid, p_status text, p_note text default null)
returns public.resource_requests language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_req public.resource_requests; v_res public.resources; v_owner boolean;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into v_req from public.resource_requests where id = p_request_id;
  if v_req.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  -- Locking the listing row makes two simultaneous accepts run one after the other.
  select * into v_res from public.resources where id = v_req.resource_id for update;
  v_owner := public.manages_resource(v_res.id);
  if p_status in ('accepted', 'rejected') and v_owner and v_req.status = 'pending' then null;
  elsif p_status = 'completed' and v_owner and v_req.status = 'accepted' then null;
  elsif p_status = 'cancelled' and v_req.requester_id = v_uid and v_req.status in ('pending', 'accepted') then null;
  else raise exception 'invalid_transition' using errcode = 'P0001';
  end if;
  if p_status = 'accepted' and exists (
       select 1 from public.resource_requests where resource_id = v_req.resource_id and status = 'accepted' and id <> v_req.id
         and start_date <= v_req.end_date and end_date >= v_req.start_date) then
    raise exception 'booking_conflict' using errcode = 'P0001';
  end if;
  update public.resource_requests
     set status = p_status, owner_note = case when v_owner then left(p_note, 1000) else owner_note end, updated_at = now()
   where id = p_request_id returning * into v_req;
  if p_status = 'cancelled' then
    perform public.notify_user(m.user_id, 'resource_request_status',
              jsonb_build_object('request_id', v_req.id, 'resource_id', v_res.id, 'resource_name', v_res.name, 'status', p_status))
    from public.farm_members m where m.farm_id = v_res.farm_id and m.member_role in ('owner', 'worker');
  else
    perform public.notify_user(v_req.requester_id, 'resource_request_status',
              jsonb_build_object('request_id', v_req.id, 'resource_id', v_res.id, 'resource_name', v_res.name, 'status', p_status));
  end if;
  return v_req;
end $$;

revoke execute on function public.request_resource(uuid, date, date, text) from public, anon;
revoke execute on function public.respond_resource_request(uuid, text, text) from public, anon;
grant execute on function public.request_resource(uuid, date, date, text) to authenticated;
grant execute on function public.respond_resource_request(uuid, text, text) to authenticated;
grant execute on function public.manages_resource(uuid) to authenticated;
