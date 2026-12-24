-- CareInn tablet API — run once in the Supabase SQL editor, after dashboard_backend.sql.
--
-- Each site has its own tablet key. A tablet sends the key with every call; the server finds the site from it
-- (the "handshake"), so a tablet can only report for its own site. Keys are stored only as SHA-256 hashes;
-- the key itself is shown once, when it is made, in the admin portal (Sites → Tablet key).
--
-- Tablets (anon key) cannot touch the tables; they can only call the three tablet_* functions.
-- Dashboard users (signed in) read their own site's rows; CareInn's full-access account reads all.
--
-- These functions are the API contract: the same names and fields can later move to a REST service.

create extension if not exists pgcrypto with schema extensions;

-- ── Site keys ────────────────────────────────────────────────────────────────
create table if not exists public.site_keys (
  site text primary key,
  key_hash text not null,
  last4 text not null,
  created_at timestamptz not null default now(),
  created_by text
);
alter table public.site_keys enable row level security;
grant select on public.site_keys to authenticated;
drop policy if exists "site keys read" on public.site_keys;
create policy "site keys read" on public.site_keys for select to authenticated
  using (public.dashboard_role() = 'super-admin' or site = public.dashboard_org());

/** Makes a new key for a site (replacing the old one) and returns it. Full-access accounts only. */
create or replace function public.site_key_rotate(p_site text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare k text;
begin
  if public.dashboard_role() <> 'super-admin' then raise exception 'Only CareInn administrators can make tablet keys.'; end if;
  k := 'ck_' || p_site || '_' || encode(gen_random_bytes(18), 'hex');
  insert into public.site_keys (site, key_hash, last4, created_at, created_by)
  values (p_site, encode(digest(k, 'sha256'), 'hex'), right(k, 4), now(), auth.jwt() ->> 'email')
  on conflict (site) do update set key_hash = excluded.key_hash, last4 = excluded.last4, created_at = now(), created_by = excluded.created_by;
  return k;
end $$;
revoke all on function public.site_key_rotate(text) from public, anon;
grant execute on function public.site_key_rotate(text) to authenticated;

create or replace function public.site_for_key(p_key text) returns text
language sql stable security definer set search_path = public, extensions as $$
  select site from public.site_keys where key_hash = encode(digest(coalesce(p_key, ''), 'sha256'), 'hex')
$$;
revoke all on function public.site_for_key(text) from public, anon, authenticated;

-- ── Live device status ───────────────────────────────────────────────────────
-- Online = heard from within the last 2.5 minutes (tablets report every 30 s and on every change); the rule is in src/usage/deviceStatus.ts.
create table if not exists public.device_live (
  serial text primary key,
  site text not null,
  state text not null default 'active' check (state in ('active', 'standby')),
  admitted boolean not null default false,
  admitted_at timestamptz,
  first_login_at timestamptz,
  room text,
  app_version text,
  last_seen timestamptz not null default now(),
  last_usage_upload timestamptz
);
alter table public.device_live enable row level security;
grant select on public.device_live to authenticated;
drop policy if exists "device live read" on public.device_live;
create policy "device live read" on public.device_live for select to authenticated
  using (public.dashboard_role() = 'super-admin' or site = public.dashboard_org());

-- ── Usage (exact open/close times) ───────────────────────────────────────────
-- kind: app (Android app), module (CareInn screen), channel (TV), pdf (document).
-- source: system | third-party | careinn  (where the app comes from on the tablet).
create table if not exists public.device_usage (
  id bigint generated always as identity primary key,
  site text not null,
  serial text not null,
  kind text not null check (kind in ('app', 'module', 'channel', 'pdf')),
  source text not null default 'careinn' check (source in ('system', 'third-party', 'careinn')),
  name text not null,
  package text not null default '',
  started_at timestamptz not null,
  ended_at timestamptz not null,
  seconds integer generated always as (greatest(0, extract(epoch from (ended_at - started_at)))::integer) stored,
  uploaded_at timestamptz not null default now(),
  unique (serial, kind, package, name, started_at)
);
create index if not exists device_usage_site_time on public.device_usage (site, started_at desc);
alter table public.device_usage enable row level security;
grant select on public.device_usage to authenticated;
drop policy if exists "device usage read" on public.device_usage;
create policy "device usage read" on public.device_usage for select to authenticated
  using (public.dashboard_role() = 'super-admin' or site = public.dashboard_org());

-- ── Tablet calls ─────────────────────────────────────────────────────────────
/** Handshake: returns the site for a key, or raises an error for an unknown key. */
create or replace function public.tablet_handshake(p_key text, p_serial text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s text := public.site_for_key(p_key);
begin
  if s is null then raise exception 'Unknown tablet key' using errcode = '28000'; end if;
  return jsonb_build_object('site', s, 'serial', p_serial, 'at', now());
end $$;

/** Live status: called every 30 s and whenever state, admission or login changes. */
create or replace function public.tablet_heartbeat(p_key text, p_serial text, p_state text, p_admitted boolean,
  p_first_login_at timestamptz default null, p_room text default null, p_app_version text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s text := public.site_for_key(p_key);
begin
  if s is null then raise exception 'Unknown tablet key' using errcode = '28000'; end if;
  if coalesce(p_serial, '') = '' then raise exception 'Missing serial'; end if;
  insert into public.device_live as d (serial, site, state, admitted, admitted_at, first_login_at, room, app_version, last_seen)
  values (p_serial, s, coalesce(p_state, 'active'), coalesce(p_admitted, false), case when p_admitted then now() end, p_first_login_at, p_room, p_app_version, now())
  on conflict (serial) do update set
    site = s,
    state = coalesce(p_state, d.state),
    admitted = coalesce(p_admitted, false),
    -- admitted_at marks when this admission started; cleared on discharge
    admitted_at = case when coalesce(p_admitted, false) then coalesce(d.admitted_at, now()) else null end,
    first_login_at = case when coalesce(p_admitted, false) then coalesce(p_first_login_at, d.first_login_at) else null end,
    room = coalesce(p_room, d.room),
    app_version = coalesce(p_app_version, d.app_version),
    last_seen = now();
  return jsonb_build_object('site', s, 'at', now());
end $$;

/** Usage upload (on Sync): rows of {kind, source, name, package, started_at, ended_at}. Re-sending the same row is ignored. */
create or replace function public.tablet_upload_usage(p_key text, p_serial text, p_rows jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare s text := public.site_for_key(p_key); n integer;
begin
  if s is null then raise exception 'Unknown tablet key' using errcode = '28000'; end if;
  insert into public.device_usage (site, serial, kind, source, name, package, started_at, ended_at)
  select s, p_serial, r.kind, coalesce(r.source, 'careinn'), r.name, coalesce(r.package, ''), r.started_at, r.ended_at
  from jsonb_to_recordset(coalesce(p_rows, '[]'::jsonb)) as r(kind text, source text, name text, package text, started_at timestamptz, ended_at timestamptz)
  where r.ended_at >= r.started_at and r.name is not null
  on conflict (serial, kind, package, name, started_at) do update set ended_at = greatest(public.device_usage.ended_at, excluded.ended_at);
  get diagnostics n = row_count;
  update public.device_live set last_usage_upload = now() where serial = p_serial;
  return n;
end $$;

grant execute on function public.tablet_handshake(text, text) to anon, authenticated;
grant execute on function public.tablet_heartbeat(text, text, text, boolean, timestamptz, text, text) to anon, authenticated;
grant execute on function public.tablet_upload_usage(text, text, jsonb) to anon, authenticated;

-- Live updates for the dashboard (status changes and finished uploads).
do $$ begin alter publication supabase_realtime add table public.device_live; exception when duplicate_object then null; end $$;

-- ── Automatic registration ────────────────────────────────────────────────────
-- A tablet reports itself to the device registry on first open (status 'detected').
-- Once an admin marks it Registered in Device Inventory, tablet_claim hands it that
-- site's key, the same key shown on the dashboard's API Key page. Nothing is typed on
-- the tablet, and the hospital chosen on the tablet does not matter.
alter table public.site_keys add column if not exists key text;

create or replace function public.site_key_new(p_site text, p_by text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare k text := 'ck_' || p_site || '_' || encode(gen_random_bytes(18), 'hex');
begin
  insert into public.site_keys (site, key, key_hash, last4, created_at, created_by)
  values (p_site, k, encode(digest(k, 'sha256'), 'hex'), right(k, 4), now(), p_by)
  on conflict (site) do update set key = excluded.key, key_hash = excluded.key_hash, last4 = excluded.last4,
    created_at = now(), created_by = excluded.created_by;
  return k;
end $$;
revoke all on function public.site_key_new(text, text) from public, anon, authenticated;

-- Admins of CareInn, or of that site, can replace its key.
create or replace function public.site_key_rotate(p_site text) returns text
language plpgsql security definer set search_path = public, extensions as $$
begin
  if public.dashboard_role() <> 'super-admin' and coalesce(public.dashboard_org(), '') <> p_site then
    raise exception 'Only admins of this site can change its API key.';
  end if;
  return public.site_key_new(p_site, auth.jwt() ->> 'email');
end $$;
revoke all on function public.site_key_rotate(text) from public, anon;
grant execute on function public.site_key_rotate(text) to authenticated;

-- The site's key for its own admins (makes one if the site has none).
create or replace function public.site_key_get(p_site text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare k text;
begin
  if public.dashboard_role() <> 'super-admin' and coalesce(public.dashboard_org(), '') <> p_site then
    raise exception 'Only admins of this site can see its API key.';
  end if;
  select key into k from public.site_keys where site = p_site;
  return coalesce(k, public.site_key_new(p_site, auth.jwt() ->> 'email'));
end $$;
revoke all on function public.site_key_get(text) from public, anon;
grant execute on function public.site_key_get(text) to authenticated;

-- Tablet: "am I registered yet?" Returns the site and its key once registered.
create or replace function public.tablet_claim(p_serial text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare d record; k text;
begin
  select status, site into d from public.devices where serial = p_serial;
  if not found then return jsonb_build_object('status', 'unknown'); end if;
  if d.status <> 'registered' or d.site is null then return jsonb_build_object('status', d.status); end if;
  select key into k from public.site_keys where site = d.site;
  if k is null then k := public.site_key_new(d.site, 'auto: ' || p_serial); end if;
  return jsonb_build_object('status', 'registered', 'site', d.site, 'key', k);
end $$;
revoke all on function public.tablet_claim(text) from public;
grant execute on function public.tablet_claim(text) to anon, authenticated;

-- TV / set-top box (CareInn TV app): its room and bed as staff set them in the dashboard (CareInn15 devices list,
-- saved per site under 'careinn-device-overrides'), falling back to admin → Device Inventory (central admin data).
-- Answers only for a registered device, and only with its own place.
create or replace function public.device_place(p_serial text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d record; f jsonb; a jsonb;
begin
  select status, site into d from public.devices where serial = p_serial;
  if not found then return jsonb_build_object('status', 'unknown'); end if;
  if d.status <> 'registered' or d.site is null then return jsonb_build_object('status', d.status); end if;
  begin
    select (s.value::jsonb) -> p_serial into f from public.dashboard_state s
      where s.scope = d.site and s.key = 'careinn-device-overrides';
  exception when others then f := null;
  end;
  begin
    select x into a from public.dashboard_state s, jsonb_array_elements((s.value::jsonb) -> 'devices') x
      where s.scope = 'central' and s.key = 'careinn_admin_db_v1' and lower(x ->> 'serial') = lower(p_serial) limit 1;
  exception when others then a := null;
  end;
  return jsonb_build_object('status', 'registered', 'site', d.site,
    'room', coalesce(nullif(f ->> 'roomNo', ''), a ->> 'room', ''),
    'bed', coalesce(nullif(f ->> 'bedNo', ''), a ->> 'bed', ''),
    'building', coalesce(nullif(f ->> 'building', ''), a ->> 'building', ''),
    'floor', coalesce(nullif(f ->> 'floor', ''), a ->> 'floor', ''));
end $$;
revoke all on function public.device_place(text) from public;
grant execute on function public.device_place(text) to anon, authenticated;
