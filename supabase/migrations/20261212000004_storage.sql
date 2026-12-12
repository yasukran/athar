-- Athar: storage buckets and policies.
-- Object paths start with the farm id: "<farm_id>/<file name>".
-- Images are public to read; verification documents are private.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('farm-images', 'farm-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('product-images', 'product-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('farm-documents', 'farm-documents', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png']),
  ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create or replace function public.storage_farm_id(p_name text)
returns uuid language plpgsql immutable as $$
begin
  return split_part(p_name, '/', 1)::uuid;
exception when others then
  return null;
end $$;

create policy "public read farm and product images" on storage.objects for select to anon, authenticated
  using (bucket_id in ('farm-images', 'product-images', 'avatars'));

create policy "farm members upload images" on storage.objects for insert to authenticated
  with check (bucket_id in ('farm-images', 'product-images') and public.is_farm_member(public.storage_farm_id(name)));
create policy "farm members delete images" on storage.objects for delete to authenticated
  using (bucket_id in ('farm-images', 'product-images') and public.is_farm_member(public.storage_farm_id(name)));

create policy "farm members upload documents" on storage.objects for insert to authenticated
  with check (bucket_id = 'farm-documents' and public.is_farm_member(public.storage_farm_id(name)));
create policy "members and reviewers read documents" on storage.objects for select to authenticated
  using (bucket_id = 'farm-documents'
         and (public.is_farm_member(public.storage_farm_id(name)) or public.gov_can('review_farms')));

-- Avatars live at "<user_id>/<file name>".
create policy "users upload own avatar" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and split_part(name, '/', 1) = auth.uid()::text);
create policy "users replace own avatar" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and split_part(name, '/', 1) = auth.uid()::text);
