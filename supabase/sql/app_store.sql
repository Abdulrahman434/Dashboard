-- CareInn app store: the APK files of admin → Store Manager, and updates for the set-top boxes.
-- Run once in the Supabase SQL editor, after tablet_api.sql. Safe to run again.
--
-- A file is kept in the public bucket "app-releases" in parts of at most 45 MB (the plan's limit is 50 MB per file), and
-- its size and SHA-256 in app_releases. Only a full-access account can add, release or delete one.
-- A box asks app_updates for what is released, compares version codes, joins the parts, checks the SHA-256 and that the
-- app is signed by CareInn, and installs it.

create table if not exists public.app_releases (
  id uuid primary key,
  product text not null,
  app_name text not null,
  package text not null,
  version_name text not null,
  version_code int not null,
  file_name text not null,
  size bigint not null,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  parts int not null check (parts between 1 and 40),
  released boolean not null default false,
  released_at timestamptz,
  created_at timestamptz not null default now(),
  created_by text,
  unique (package, version_code)
);
alter table public.app_releases enable row level security;
revoke all on public.app_releases from anon, authenticated;
grant select, delete, insert (id, product, app_name, package, version_name, version_code, file_name, size, sha256, parts, released), update (released)
  on public.app_releases to authenticated;
drop policy if exists "app releases read" on public.app_releases;
drop policy if exists "app releases insert" on public.app_releases;
drop policy if exists "app releases update" on public.app_releases;
drop policy if exists "app releases delete" on public.app_releases;
create policy "app releases read" on public.app_releases for select to authenticated using (public.dashboard_role() = 'super-admin');
create policy "app releases insert" on public.app_releases for insert to authenticated with check (public.dashboard_role() = 'super-admin');
create policy "app releases update" on public.app_releases for update to authenticated
  using (public.dashboard_role() = 'super-admin') with check (public.dashboard_role() = 'super-admin');
create policy "app releases delete" on public.app_releases for delete to authenticated using (public.dashboard_role() = 'super-admin');

create or replace function public.app_release_saved() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then new.created_at := now(); new.created_by := auth.jwt() ->> 'email'; end if;
  if new.released and (tg_op = 'INSERT' or not old.released) then new.released_at := now(); end if;
  return new;
end $$;
drop trigger if exists app_release_saved on public.app_releases;
create trigger app_release_saved before insert or update on public.app_releases
  for each row execute function public.app_release_saved();

/** The newest released version of each app of the set-top boxes, for a registered device. */
create or replace function public.app_updates(p_serial text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if public.device_place(p_serial) ->> 'status' <> 'registered' then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.app_name, 'package', a.package, 'version', a.version_name,
      'code', a.version_code, 'size', a.size, 'sha256', a.sha256, 'parts', a.parts) order by a.package)
    from (select distinct on (package) * from public.app_releases where released and product = 'caretv' order by package, version_code desc) a), '[]'::jsonb);
end $$;
revoke all on function public.app_release_saved() from public, anon, authenticated;
revoke all on function public.app_updates(text) from public;
grant execute on function public.app_updates(text) to anon, authenticated;

/** Released or taken back: the boxes that are on ask at once; the others when they start. */
create or replace function public.app_release_signal() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform realtime.send(jsonb_build_object('apps', true), 'sync', 'careinn-apps', false);
  return null;
exception when others then return null;
end $$;
drop trigger if exists app_release_signal on public.app_releases;
create trigger app_release_signal after insert or update of released on public.app_releases
  for each row when (new.released) execute function public.app_release_signal();
revoke all on function public.app_release_signal() from public, anon, authenticated;

-- ── The files ────────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit) values ('app-releases', 'app-releases', true, 50 * 1024 * 1024)
  on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit;
drop policy if exists "app files read" on storage.objects;
drop policy if exists "app files insert" on storage.objects;
drop policy if exists "app files delete" on storage.objects;
create policy "app files read" on storage.objects for select to authenticated using (bucket_id = 'app-releases' and public.dashboard_role() = 'super-admin');
create policy "app files insert" on storage.objects for insert to authenticated with check (bucket_id = 'app-releases' and public.dashboard_role() = 'super-admin');
create policy "app files delete" on storage.objects for delete to authenticated using (bucket_id = 'app-releases' and public.dashboard_role() = 'super-admin');
