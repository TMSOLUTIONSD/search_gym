-- Private bucket for camera reference images. Never public: only admins can
-- read or write (the server uses the service role to create signed URLs).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('camera-references', 'camera-references', false, 5242880,
        array['image/jpeg','image/png','image/webp','image/svg+xml'])
on conflict (id) do update set public = false;

create policy "admins read camera references" on storage.objects
  for select to authenticated
  using (bucket_id = 'camera-references' and (select public.is_admin()));
create policy "admins write camera references" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'camera-references' and (select public.is_admin()));
create policy "admins update camera references" on storage.objects
  for update to authenticated
  using (bucket_id = 'camera-references' and (select public.is_admin()));
create policy "admins delete camera references" on storage.objects
  for delete to authenticated
  using (bucket_id = 'camera-references' and (select public.is_admin()));
