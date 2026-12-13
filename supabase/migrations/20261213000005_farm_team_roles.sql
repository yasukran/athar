-- Athar: three tiers of farm account.
--   owner  - everything: farm profile, verification, team, products, orders, sales
--   worker - products, stock, surplus, and handling orders (accept, prepare, ready, complete)
--   driver - sees delivery orders once accepted and marks them delivered
-- A person is given a tier per farm, by the farm's owner.

update public.farm_members set member_role = 'worker' where member_role = 'manager';
alter table public.farm_members drop constraint if exists farm_members_member_role_check;
alter table public.farm_members add constraint farm_members_member_role_check
  check (member_role in ('owner', 'worker', 'driver'));

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'reservation_new', 'reservation_status', 'reservation_cancelled', 'product_new', 'product_unavailable',
  'surplus_new', 'farm_review', 'delivery_ready', 'team_added'
));

create or replace function public.farm_role(p_farm_id uuid)
returns text language sql stable security definer set search_path = public as $$
  select member_role from public.farm_members where farm_id = p_farm_id and user_id = auth.uid()
$$;

create or replace function public.has_farm_role(p_farm_id uuid, p_roles text[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.farm_members
    where farm_id = p_farm_id and user_id = auth.uid() and member_role = any (p_roles)
  )
$$;

-- ---------------------------------------------------------------------------
-- Policies by tier
-- ---------------------------------------------------------------------------
drop policy farms_update on public.farms;
create policy farms_update on public.farms for update to authenticated
  using (public.has_farm_role(id, '{owner}')) with check (public.has_farm_role(id, '{owner}'));

drop policy farm_images_write on public.farm_images;
create policy farm_images_write on public.farm_images for all to authenticated
  using (public.has_farm_role(farm_id, '{owner}')) with check (public.has_farm_role(farm_id, '{owner}'));

drop policy farm_certs_insert on public.farm_certifications;
create policy farm_certs_insert on public.farm_certifications for insert to authenticated
  with check (public.has_farm_role(farm_id, '{owner}') and status = 'unverified');
drop policy farm_certs_delete on public.farm_certifications;
create policy farm_certs_delete on public.farm_certifications for delete to authenticated
  using (public.has_farm_role(farm_id, '{owner}'));

drop policy products_insert on public.products;
create policy products_insert on public.products for insert to authenticated
  with check (public.has_farm_role(farm_id, '{owner,worker}') and is_demo = false);
drop policy products_update on public.products;
create policy products_update on public.products for update to authenticated
  using (public.has_farm_role(farm_id, '{owner,worker}'))
  with check (public.has_farm_role(farm_id, '{owner,worker}'));

drop policy product_images_write on public.product_images;
create policy product_images_write on public.product_images for all to authenticated
  using (exists (select 1 from public.products p where p.id = product_id and public.has_farm_role(p.farm_id, '{owner,worker}')))
  with check (exists (select 1 from public.products p where p.id = product_id and public.has_farm_role(p.farm_id, '{owner,worker}')));

drop policy surplus_insert on public.surplus_listings;
create policy surplus_insert on public.surplus_listings for insert to authenticated
  with check (public.has_farm_role(farm_id, '{owner,worker}'));
drop policy surplus_update on public.surplus_listings;
create policy surplus_update on public.surplus_listings for update to authenticated
  using (public.has_farm_role(farm_id, '{owner,worker}')) with check (public.has_farm_role(farm_id, '{owner,worker}'));

-- Drivers see only delivery orders the farm has accepted.
drop policy reservations_select on public.reservations;
create policy reservations_select on public.reservations for select to authenticated
  using (
    customer_id = auth.uid()
    or public.has_farm_role(farm_id, '{owner,worker}')
    or (public.has_farm_role(farm_id, '{driver}') and fulfilment = 'delivery'
        and status in ('accepted', 'preparing', 'ready', 'completed'))
  );

-- ---------------------------------------------------------------------------
-- Functions updated for tiers
-- ---------------------------------------------------------------------------
create or replace function public.submit_farm_for_verification(
  p_farm_id uuid, p_licence_number text default null, p_note text default null, p_document_paths text[] default '{}'
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_status public.farm_status; v_id uuid;
begin
  if not public.has_farm_role(p_farm_id, '{owner}') then raise exception 'forbidden' using errcode = '42501'; end if;
  select status into v_status from public.farms where id = p_farm_id and deleted_at is null for update;
  if v_status is null then raise exception 'farm_not_found'; end if;
  if v_status not in ('draft', 'rejected') then raise exception 'farm_not_submittable'; end if;
  update public.farms set status = 'pending' where id = p_farm_id;
  insert into public.farm_verification_requests (farm_id, submitted_by, licence_number, farmer_note, document_paths)
  values (p_farm_id, auth.uid(), nullif(trim(p_licence_number), ''), nullif(trim(p_note), ''), coalesce(p_document_paths, '{}'))
  returning id into v_id;
  return v_id;
end $$;

-- Owner and worker: pending -> accepted | rejected; accepted -> preparing | ready;
--                   preparing -> ready; ready -> completed.
-- Driver: ready -> completed, for delivery orders only.
-- Customer: pending | accepted -> cancelled.
create or replace function public.update_reservation_status(
  p_reservation_id uuid, p_status public.reservation_status, p_note text default null
) returns public.reservations language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_res public.reservations;
  v_role text;
  v_allowed boolean := false;
  v_member record;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into v_res from public.reservations where id = p_reservation_id for update;
  if not found then raise exception 'reservation_not_found'; end if;
  v_role := public.farm_role(v_res.farm_id);
  if v_role is null and v_res.customer_id <> v_uid then raise exception 'forbidden' using errcode = '42501'; end if;

  if v_role in ('owner', 'worker') then
    v_allowed := (v_res.status = 'pending' and p_status in ('accepted', 'rejected'))
              or (v_res.status = 'accepted' and p_status in ('preparing', 'ready'))
              or (v_res.status = 'preparing' and p_status = 'ready')
              or (v_res.status = 'ready' and p_status = 'completed');
  elsif v_role = 'driver' then
    v_allowed := v_res.fulfilment = 'delivery' and v_res.status = 'ready' and p_status = 'completed';
  else
    v_allowed := v_res.status in ('pending', 'accepted') and p_status = 'cancelled';
  end if;
  if not v_allowed then raise exception 'invalid_transition'; end if;

  if p_status in ('rejected', 'cancelled') then
    perform public.restore_reservation_stock(v_res.id);
  end if;
  update public.reservations set status = p_status where id = v_res.id returning * into v_res;
  insert into public.order_status_history (reservation_id, status, changed_by, note)
  values (v_res.id, p_status, v_uid, nullif(trim(p_note), ''));

  if v_role is not null then
    perform public.notify_user(v_res.customer_id, 'reservation_status', jsonb_build_object(
      'reservation_id', v_res.id, 'reference', v_res.reference, 'status', p_status));
    if p_status = 'ready' and v_res.fulfilment = 'delivery' then
      for v_member in select user_id from public.farm_members where farm_id = v_res.farm_id and member_role = 'driver' loop
        perform public.notify_user(v_member.user_id, 'delivery_ready', jsonb_build_object(
          'reservation_id', v_res.id, 'reference', v_res.reference, 'customer_name', v_res.customer_name));
      end loop;
    end if;
  else
    for v_member in select user_id from public.farm_members
                    where farm_id = v_res.farm_id and member_role in ('owner', 'worker') loop
      perform public.notify_user(v_member.user_id, 'reservation_cancelled', jsonb_build_object(
        'reservation_id', v_res.id, 'reference', v_res.reference, 'customer_name', v_res.customer_name));
    end loop;
  end if;
  return v_res;
end $$;

-- ---------------------------------------------------------------------------
-- Team management (owner only)
-- ---------------------------------------------------------------------------
create or replace function public.farm_team(p_farm_id uuid)
returns table (user_id uuid, full_name text, email text, member_role text, joined_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_farm_role(p_farm_id, '{owner}') then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select m.user_id, p.full_name, u.email::text, m.member_role, m.created_at
    from public.farm_members m
    join public.profiles p on p.id = m.user_id
    join auth.users u on u.id = m.user_id
    where m.farm_id = p_farm_id
    order by case m.member_role when 'owner' then 0 when 'worker' then 1 else 2 end, m.created_at;
end $$;

-- The person must already have an Athar account. A customer account becomes a
-- farmer account so that it can open the farmer portal.
create or replace function public.add_farm_member(p_farm_id uuid, p_email text, p_role text)
returns void language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_profile public.profiles; v_farm public.farms;
begin
  if not public.has_farm_role(p_farm_id, '{owner}') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_role not in ('worker', 'driver') then raise exception 'invalid_role'; end if;
  select id into v_user from auth.users where lower(email) = lower(trim(p_email));
  if v_user is null then raise exception 'user_not_found'; end if;
  select * into v_profile from public.profiles where id = v_user;
  if v_profile.role = 'gov_admin' then raise exception 'user_not_found'; end if;
  if exists (select 1 from public.farm_members where farm_id = p_farm_id and user_id = v_user and member_role = 'owner') then
    raise exception 'cannot_change_owner';
  end if;
  insert into public.farm_members (farm_id, user_id, member_role) values (p_farm_id, v_user, p_role)
  on conflict (farm_id, user_id) do update set member_role = excluded.member_role;
  update public.profiles set role = 'farmer' where id = v_user and role = 'customer';
  select * into v_farm from public.farms where id = p_farm_id;
  perform public.notify_user(v_user, 'team_added', jsonb_build_object(
    'farm_id', v_farm.id, 'farm_name_en', v_farm.name_en, 'farm_name_ar', v_farm.name_ar, 'member_role', p_role));
end $$;

create or replace function public.remove_farm_member(p_farm_id uuid, p_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_farm_role(p_farm_id, '{owner}') then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.farm_members where farm_id = p_farm_id and user_id = p_user_id and member_role <> 'owner';
end $$;

-- New reservations notify the owner and workers, not drivers. This rewrites one
-- line of create_reservation in place so the rest of the function stays as defined.
do $$
declare v_src text;
begin
  select pg_get_functiondef(p.oid) into v_src from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'create_reservation';
  if position('where farm_id = p_farm_id loop' in v_src) > 0 then
    execute replace(v_src, 'where farm_id = p_farm_id loop',
                    'where farm_id = p_farm_id and member_role in (''owner'', ''worker'') loop');
  end if;
end $$;
