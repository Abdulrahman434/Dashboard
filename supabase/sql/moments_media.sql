-- Public storage for Moments images. When the dashboard publishes an image that only exists
-- in its own build or on the editor's computer, it uploads it here and sends this public link.
insert into storage.buckets (id, name, public) values ('moments-media', 'moments-media', true)
on conflict (id) do update set public = true;

drop policy if exists "moments media upload" on storage.objects;
create policy "moments media upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'moments-media');
drop policy if exists "moments media replace" on storage.objects;
create policy "moments media replace" on storage.objects for update to authenticated
  using (bucket_id = 'moments-media') with check (bucket_id = 'moments-media');
-- Replacing a file (upsert) also needs read access to the folder.
drop policy if exists "moments media read" on storage.objects;
create policy "moments media read" on storage.objects for select to authenticated
  using (bucket_id = 'moments-media');
