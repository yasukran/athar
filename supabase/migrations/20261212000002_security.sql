-- Athar: helper functions, guard triggers and Row Level Security.
-- Every table has RLS enabled. Privileged changes (roles, farm status,
-- reservations, inventory) go through SECURITY DEFINER functions only.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.current_user_role()
returns public.user_role language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.is_gov()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'gov_admin')
$$;

create or replace function public.gov_can(p_permission text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    join public.gov_permissions g on g.user_id = p.id
    where p.id = auth.uid() and p.role = 'gov_admin'
      and case p_permission
            when 'review_farms' then g.can_review_farms
            when 'suspend' then g.can_suspend
            when 'export' then g.can_export
            else false
          end
  )
$$;

create or replace function public.gov_in_scope(p_emirate public.emirate_code)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.gov_permissions g
    where g.user_id = auth.uid()
      and (g.emirate_scope is null or p_emirate = any (g.emirate_scope))
  )
$$;

create or replace function public.is_farm_member(p_farm_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.farm_members where farm_id = p_farm_id and user_id = auth.uid()
  )
$$;

create or replace function public.farm_is_public(p_farm_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.farms where id = p_farm_id and status = 'verified' and deleted_at is null
  )
$$;

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_updated before update on public.profiles for each row execute function public.set_updated_at();
create trigger farms_updated before update on public.farms for each row execute function public.set_updated_at();
create trigger products_updated before update on public.products for each row execute function public.set_updated_at();
create trigger surplus_updated before update on public.surplus_listings for each row execute function public.set_updated_at();
create trigger reservations_updated before update on public.reservations for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- New users: create the profile. Only 'customer' or 'farmer' can be chosen at
-- sign-up; government accounts are provisioned by an administrator.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, role, language)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120),
    case when new.raw_user_meta_data ->> 'role' = 'farmer' then 'farmer'::public.user_role
         else 'customer'::public.user_role end,
    case when new.raw_user_meta_data ->> 'language' = 'ar' then 'ar' else 'en' end
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Guards: client roles cannot change protected columns directly.
-- SECURITY DEFINER functions run as the function owner and pass these checks.
-- ---------------------------------------------------------------------------
create or replace function public.guard_profile()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') and new.role is distinct from old.role then
    raise exception 'role_change_forbidden' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles for each row execute function public.guard_profile();

create or replace function public.guard_farm()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.status := 'draft';
      new.is_demo := false;
    elsif new.status is distinct from old.status
       or new.is_demo is distinct from old.is_demo
       or new.owner_id is distinct from old.owner_id then
      raise exception 'protected_farm_field' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger farms_guard before insert or update on public.farms for each row execute function public.guard_farm();

create or replace function public.add_farm_owner()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.farm_members (farm_id, user_id, member_role)
  values (new.id, new.owner_id, 'owner') on conflict do nothing;
  return new;
end $$;
create trigger farms_add_owner after insert on public.farms for each row execute function public.add_farm_owner();

-- Surplus rows must belong to the product's farm, and clients cannot edit stock
-- counters after creation (reservations own that).
create or replace function public.guard_surplus()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_farm uuid;
begin
  select farm_id into v_farm from public.products where id = new.product_id;
  if v_farm is null or v_farm <> new.farm_id then
    raise exception 'surplus_farm_mismatch' using errcode = '23514';
  end if;
  new.quantity_remaining := new.quantity_declared;
  new.status := 'active';
  return new;
end $$;
create trigger surplus_guard before insert on public.surplus_listings for each row execute function public.guard_surplus();

create or replace function public.guard_surplus_update()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.quantity_remaining is distinct from old.quantity_remaining
       or new.quantity_declared is distinct from old.quantity_declared
       or new.product_id is distinct from old.product_id
       or new.farm_id is distinct from old.farm_id then
      raise exception 'protected_surplus_field' using errcode = '42501';
    end if;
    if new.status not in ('active', 'withdrawn') and new.status is distinct from old.status then
      raise exception 'protected_surplus_field' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger surplus_guard_update before update on public.surplus_listings for each row execute function public.guard_surplus_update();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.gov_permissions enable row level security;
alter table public.regions enable row level security;
alter table public.product_categories enable row level security;
alter table public.farms enable row level security;
alter table public.farm_members enable row level security;
alter table public.farm_images enable row level security;
alter table public.farm_certifications enable row level security;
alter table public.farm_verification_requests enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.surplus_listings enable row level security;
alter table public.reservations enable row level security;
alter table public.reservation_items enable row level security;
alter table public.order_status_history enable row level security;
alter table public.saved_farms enable row level security;
alter table public.saved_products enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

-- profiles: a user sees and edits only their own row; reviewers can read.
create policy profiles_select_own on public.profiles for select to authenticated
  using (id = auth.uid() or public.gov_can('review_farms'));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy gov_permissions_select_own on public.gov_permissions for select to authenticated
  using (user_id = auth.uid());

create policy regions_read on public.regions for select to anon, authenticated using (true);
create policy categories_read on public.product_categories for select to anon, authenticated using (true);

-- farms: the public sees verified farms; members and government see their own scope.
-- The owner check lets INSERT ... RETURNING see the new row before the membership row is visible.
create policy farms_select on public.farms for select to anon, authenticated
  using ((status = 'verified' and deleted_at is null) or owner_id = auth.uid()
         or public.is_farm_member(id) or public.is_gov());
create policy farms_insert on public.farms for insert to authenticated
  with check (owner_id = auth.uid() and public.current_user_role() = 'farmer');
create policy farms_update on public.farms for update to authenticated
  using (public.is_farm_member(id)) with check (public.is_farm_member(id));

create policy farm_members_select on public.farm_members for select to authenticated
  using (user_id = auth.uid() or public.is_farm_member(farm_id) or public.is_gov());

create policy farm_images_select on public.farm_images for select to anon, authenticated
  using (public.farm_is_public(farm_id) or public.is_farm_member(farm_id) or public.is_gov());
create policy farm_images_write on public.farm_images for all to authenticated
  using (public.is_farm_member(farm_id)) with check (public.is_farm_member(farm_id));

create policy farm_certs_select on public.farm_certifications for select to anon, authenticated
  using (public.farm_is_public(farm_id) or public.is_farm_member(farm_id) or public.is_gov());
create policy farm_certs_insert on public.farm_certifications for insert to authenticated
  with check (public.is_farm_member(farm_id) and status = 'unverified');
create policy farm_certs_delete on public.farm_certifications for delete to authenticated
  using (public.is_farm_member(farm_id));

create policy verification_select on public.farm_verification_requests for select to authenticated
  using (public.is_farm_member(farm_id) or public.gov_can('review_farms'));

-- products: public sees live listings of verified farms.
create policy products_select on public.products for select to anon, authenticated
  using (
    (status in ('active', 'sold_out') and deleted_at is null and public.farm_is_public(farm_id))
    or public.is_farm_member(farm_id) or public.is_gov()
  );
create policy products_insert on public.products for insert to authenticated
  with check (public.is_farm_member(farm_id) and is_demo = false);
create policy products_update on public.products for update to authenticated
  using (public.is_farm_member(farm_id)) with check (public.is_farm_member(farm_id) and is_demo = false);

create policy product_images_select on public.product_images for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_id));
create policy product_images_write on public.product_images for all to authenticated
  using (exists (select 1 from public.products p where p.id = product_id and public.is_farm_member(p.farm_id)))
  with check (exists (select 1 from public.products p where p.id = product_id and public.is_farm_member(p.farm_id)));

create policy surplus_select on public.surplus_listings for select to anon, authenticated
  using (
    (status in ('active', 'sold_out') and public.farm_is_public(farm_id))
    or public.is_farm_member(farm_id) or public.is_gov()
  );
create policy surplus_insert on public.surplus_listings for insert to authenticated
  with check (public.is_farm_member(farm_id));
create policy surplus_update on public.surplus_listings for update to authenticated
  using (public.is_farm_member(farm_id)) with check (public.is_farm_member(farm_id));

-- reservations: readable by the customer and the farm. Written only by functions.
create policy reservations_select on public.reservations for select to authenticated
  using (customer_id = auth.uid() or public.is_farm_member(farm_id));
create policy reservation_items_select on public.reservation_items for select to authenticated
  using (exists (select 1 from public.reservations r where r.id = reservation_id));
create policy order_history_select on public.order_status_history for select to authenticated
  using (exists (select 1 from public.reservations r where r.id = reservation_id));

create policy saved_farms_own on public.saved_farms for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy saved_products_own on public.saved_products for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy notifications_select_own on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy notifications_update_own on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy audit_select_gov on public.audit_logs for select to authenticated
  using (public.is_gov());

-- ---------------------------------------------------------------------------
-- Grants. RLS decides which rows; these decide which verbs are possible at all.
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select on public.regions, public.product_categories, public.farms, public.farm_images,
  public.farm_certifications, public.products, public.product_images, public.surplus_listings
  to anon;
grant select on all tables in schema public to authenticated;
grant update (full_name, phone, avatar_path, language, theme, notify_in_app, notify_email, notify_push)
  on public.profiles to authenticated;
grant insert, update on public.farms, public.products, public.surplus_listings to authenticated;
grant insert, update, delete on public.farm_images, public.product_images to authenticated;
grant insert, delete on public.farm_certifications, public.saved_farms, public.saved_products to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant usage on all sequences in schema public to authenticated;
