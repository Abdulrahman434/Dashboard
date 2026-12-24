-- CareInn live service requests — run once in the Supabase SQL editor, after dashboard_backend.sql and tablet_api.sql.
-- Safe to run again: it only adds what is missing and replaces the functions.
--
-- One list of services per site, made in the dashboard (CareSuite Manager), shown on the tablet and the TV.
-- A request sent from either one is saved here with its room, bed and patient (MRN); the dashboard and every screen
-- of the same patient or bed see it, and its status, live.
--
-- Devices (anon key) cannot touch the tables. They call two functions with their site key and serial, and only a device
-- marked Registered in admin → Device Inventory is answered; any other one keeps its demo.
-- Dashboard users read their own site's requests and may change only the status, the team and the user.
-- A screen never receives an MRN, a patient name or the patient's note.

-- ── The services and workflow each site shows on its screens ─────────────────
create table if not exists public.services_published (
  site text primary key,
  menu jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table public.services_published enable row level security;
revoke all on public.services_published from anon, authenticated;
grant select on public.services_published to anon;
grant select, insert, update on public.services_published to authenticated;
drop policy if exists "services read" on public.services_published;
drop policy if exists "services insert" on public.services_published;
drop policy if exists "services update" on public.services_published;
create policy "services read" on public.services_published for select to anon, authenticated using (true);
create policy "services insert" on public.services_published for insert to authenticated
  with check (public.dashboard_role() = 'super-admin' or site = public.dashboard_org());
create policy "services update" on public.services_published for update to authenticated
  using (public.dashboard_role() = 'super-admin' or site = public.dashboard_org())
  with check (public.dashboard_role() = 'super-admin' or site = public.dashboard_org());

-- ── Requests ─────────────────────────────────────────────────────────────────
-- items: what was asked for, as it was named then: [{ id, name_en, name_ar, category_id, type, priority }].
-- place: the room and bed in one key, or the device's serial while it has neither (so nobody else shares it).
create table if not exists public.service_requests (
  id uuid primary key,
  site text not null,
  place text not null,
  room text not null default '',
  bed text not null default '',
  mrn text not null default '',
  source text not null check (source in ('bedside', 'tv')),
  serial text not null,
  items jsonb not null,
  note text not null default '',
  priority text not null default 'Low',
  status text not null,
  status_at timestamptz not null default now(),
  history jsonb not null default '[]'::jsonb,
  team_id text,
  user_id text,
  created_at timestamptz not null default now()
);
-- What the patient said once it was delivered (delivery_rate, feedback.sql): { received, score 1-5, at, source }.
alter table public.service_requests add column if not exists rating jsonb;
create index if not exists service_requests_site_time on public.service_requests (site, created_at desc);
create index if not exists service_requests_site_mrn on public.service_requests (site, mrn, created_at desc);
alter table public.service_requests enable row level security;
revoke all on public.service_requests from anon, authenticated;
grant select, update (status, team_id, user_id) on public.service_requests to authenticated;
drop policy if exists "service requests read" on public.service_requests;
drop policy if exists "service requests update" on public.service_requests;
create policy "service requests read" on public.service_requests for select to authenticated
  using (public.dashboard_role() = 'super-admin' or site = public.dashboard_org());
create policy "service requests update" on public.service_requests for update to authenticated
  using (public.dashboard_role() = 'super-admin' or site = public.dashboard_org())
  with check (public.dashboard_role() = 'super-admin' or site = public.dashboard_org());

-- Who is in each bed, and since when: a new patient never sees the requests of the one before.
create table if not exists public.service_beds (
  site text not null,
  place text not null,
  mrn text not null default '',
  since timestamptz not null default now(),
  tablet_at timestamptz,             -- the last time a tablet told us the patient (the hospital system's answer)
  primary key (site, place)
);
-- false until anyone told us who is in this bed: "not known yet" is not "empty" (known, with no mrn).
alter table public.service_beds add column if not exists known boolean not null default false;
update public.service_beds set known = true where not known and (tablet_at is not null or mrn <> '');
create index if not exists service_beds_mrn on public.service_beds (site, mrn);
alter table public.service_beds enable row level security;
revoke all on public.service_beds from anon, authenticated;

-- ── Helpers (server only) ────────────────────────────────────────────────────
/** "01" and "1", "ICU " and "icu" are the same room or bed. */
create or replace function public.service_part(p text) returns text language sql immutable as
$$ select regexp_replace(lower(btrim(coalesce(p, ''))), '^0+(?=[0-9])', '') $$;

create or replace function public.service_place(p_room text, p_bed text) returns text language sql immutable as
$$ select public.service_part(p_room) || '|' || public.service_part(p_bed) $$;

/** The patient in a room and bed: as the server read it from O-sense (patients.sql) or, where it does not read a site,
 *  from the messages the dashboard read (O-sense log, HIS Integration). null = nothing said about this bed; '' = the last
 *  patient left. */
create or replace function public.service_patient(p_site text, p_place text) returns text
language plpgsql stable security definer set search_path = public as $$
declare e jsonb; h record; gone boolean;
begin
  if to_regclass('public.patient_reader') is not null then
    if exists (select 1 from public.patient_reader where site = p_site and ready) then return public.bed_mrn(p_site, p_place); end if;
  end if;
  select (s.value::jsonb) -> 'events' into e from public.dashboard_state s where s.scope = p_site and s.key = 'careinn-osense-log';
  if e is null then return null; end if;
  select (x ->> 'id')::bigint as id, x ->> 'mrn' as mrn into h from jsonb_array_elements(e) x
    where coalesce(x ->> 'mrn', '') <> '' and x ->> 'event' not in ('A03', 'A11')
      and coalesce(x ->> 'room', '') || coalesce(x ->> 'bed', '') <> ''
      and public.service_place(x ->> 'room', x ->> 'bed') = p_place
    order by 1 desc limit 1;
  if h.mrn is null then return null; end if;
  select exists (select 1 from jsonb_array_elements(e) x
    where x ->> 'mrn' = h.mrn and (x ->> 'id')::bigint > h.id
      and (x ->> 'event' in ('A03', 'A11')
        or (coalesce(x ->> 'room', '') || coalesce(x ->> 'bed', '') <> '' and public.service_place(x ->> 'room', x ->> 'bed') <> p_place))) into gone;
  return case when gone then '' else h.mrn end;
exception when others then return null;
end $$;

/** Keeps the bed's patient up to date and returns it. p_mrn: null = this device doesn't know, '' = the bed is empty. */
create or replace function public.service_bed(p_site text, p_place text, p_mrn text) returns public.service_beds
language plpgsql security definer set search_path = public as $$
declare b public.service_beds; m text;
begin
  insert into public.service_beds (site, place) values (p_site, p_place) on conflict do nothing;
  select * into b from public.service_beds where site = p_site and place = p_place for update;
  if p_mrn is not null then m := btrim(p_mrn);
  elsif b.tablet_at > now() - interval '1 day' then m := b.mrn; -- the bed's tablet knows best
  else m := public.service_patient(p_site, p_place);
  end if;
  if m is null then return b; end if; -- nobody knows (yet)
  if not b.known and m <> '' then
    -- Not a new patient: we only learn now who was there (a tablet that has just started asks the hospital system for
    -- some seconds). What this bed asked for meanwhile is theirs; never what is older than an hour.
    update public.service_requests set mrn = m where site = p_site and place = p_place and mrn = ''
      and created_at >= greatest(b.since, now() - interval '1 hour');
  end if;
  if m <> b.mrn or not b.known or (p_mrn is not null and (b.tablet_at is null or b.tablet_at < now() - interval '10 minutes')) then
    update public.service_beds set mrn = m, known = true, since = case when m <> b.mrn then now() else since end,
      tablet_at = case when p_mrn is not null then now() else tablet_at end
      where site = p_site and place = p_place returning * into b;
  end if;
  return b;
end $$;

/** Checks the device and finds its place: the room and bed staff set in the dashboard, else the ones the tablet has
 *  from the hospital system, else the device on its own. */
create or replace function public.service_device(p_key text, p_serial text, p_room text, p_bed text,
  out site text, out place text, out room text, out bed text)
language plpgsql security definer set search_path = public as $$
declare p jsonb;
begin
  site := public.site_for_key(p_key);
  if site is null then raise exception 'Unknown tablet key' using errcode = '28000'; end if;
  p := public.device_place(p_serial);
  if p ->> 'status' <> 'registered' or p ->> 'site' <> site then
    raise exception 'This device is not registered' using errcode = '28000';
  end if;
  room := btrim(p ->> 'room'); bed := btrim(p ->> 'bed');
  if room = '' and bed = '' then room := left(btrim(coalesce(p_room, '')), 60); bed := left(btrim(coalesce(p_bed, '')), 60); end if;
  place := case when room = '' and bed = '' then 'serial:' || p_serial else public.service_place(room, bed) end;
end $$;

/** What one screen shows: the patient's requests of the last 3 days (or, with no patient known, this bed's). */
create or replace function public.service_screen(p_site text, p_place text, p_room text, p_bed text, p_mrn text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b public.service_beds := public.service_bed(p_site, p_place, p_mrn); m record; steps jsonb; done text; rows jsonb;
begin
  select menu, updated_at into m from public.services_published where site = p_site;
  steps := coalesce(m.menu -> 'workflow', '[]'::jsonb);
  done := steps -> -1 ->> 'status';
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id, 'items', r.items, 'source', r.source, 'status', r.status,
      -- where it has got to: its step in the workflow; a step that was removed since keeps the count of its changes
      'step', coalesce((select w.n - 1 from jsonb_array_elements(steps) with ordinality w(s, n) where w.s ->> 'status' = r.status limit 1),
                       least(jsonb_array_length(r.history), greatest(jsonb_array_length(steps), 1)) - 1),
      'steps', greatest(jsonb_array_length(steps), 1),
      'created_at', r.created_at, 'status_at', r.status_at, 'rated', r.rating is not null) order by r.created_at desc), '[]'::jsonb) into rows
  from (select * from public.service_requests q
    where q.site = p_site and q.created_at > now() - interval '3 days'
      and ((b.mrn <> '' and q.mrn = b.mrn)
        or (q.mrn = '' and q.place = p_place and q.created_at >= b.since
          and (q.status is distinct from done or q.status_at > now() - interval '1 day')))
    order by q.created_at desc limit 30) r;
  return jsonb_build_object('site', p_site, 'room', p_room, 'bed', p_bed, 'ref', md5(p_site || '|' || p_place),
    'menu_at', m.updated_at, 'requests', rows);
end $$;

revoke all on function public.service_part(text), public.service_place(text, text), public.service_patient(text, text),
  public.service_bed(text, text, text), public.service_device(text, text, text, text),
  public.service_screen(text, text, text, text, text) from public, anon, authenticated;

-- ── Device calls ─────────────────────────────────────────────────────────────
/** The requests this screen shows. Tablets add what the hospital system told them: p_mrn null = not connected,
 *  '' = connected and the bed is empty. */
create or replace function public.service_requests_list(p_key text, p_serial text, p_mrn text default null,
  p_room text default null, p_bed text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d record;
begin
  select * into d from public.service_device(p_key, p_serial, p_room, p_bed);
  return public.service_screen(d.site, d.place, d.room, d.bed, p_mrn);
end $$;

/** Sends one request: p_items = the ids of what was chosen. p_id is made on the device, so sending again after a lost
 *  answer never makes a second request. Returns the screen's list, the new request included. */
create or replace function public.service_request_create(p_key text, p_serial text, p_id uuid, p_items text[], p_source text,
  p_note text default '', p_mrn text default null, p_room text default null, p_bed text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d record; m jsonb; chosen jsonb; first text; b public.service_beds;
begin
  select * into d from public.service_device(p_key, p_serial, p_room, p_bed);
  if exists (select 1 from public.service_requests where id = p_id) then
    return public.service_screen(d.site, d.place, d.room, d.bed, p_mrn);
  end if;
  if (select count(*) from public.service_requests where serial = p_serial and created_at > now() - interval '10 minutes') >= 20 then
    raise exception 'Too many requests from this device' using errcode = '54000';
  end if;
  select menu into m from public.services_published where site = d.site;
  -- Names, type and priority come from the site's own list, never from the device.
  select jsonb_agg(jsonb_build_object('id', i ->> 'id', 'name_en', i ->> 'name_en', 'name_ar', i ->> 'name_ar',
      'category_id', c ->> 'id', 'type', i ->> 'type', 'priority', i ->> 'priority') order by w.n) into chosen
  from unnest(p_items[1:40]) with ordinality w(id, n)
    join lateral jsonb_array_elements(m -> 'categories') c on true
    join lateral jsonb_array_elements(c -> 'items') i on i ->> 'id' = w.id;
  if chosen is null then raise exception 'This service is no longer available' using errcode = 'P0002'; end if;
  first := coalesce(m -> 'workflow' -> 0 ->> 'status', 'Sent');
  b := public.service_bed(d.site, d.place, p_mrn);
  insert into public.service_requests (id, site, place, room, bed, mrn, source, serial, items, note, priority, status, history)
  values (p_id, d.site, d.place, d.room, d.bed, b.mrn, p_source, p_serial, chosen, left(btrim(coalesce(p_note, '')), 1000),
    case when chosen @> '[{"priority":"High"}]' then 'High' when chosen @> '[{"priority":"Medium"}]' then 'Medium' else 'Low' end,
    first, jsonb_build_array(jsonb_build_object('status', first, 'at', now())))
  on conflict (id) do nothing;
  return public.service_screen(d.site, d.place, d.room, d.bed, p_mrn);
end $$;

revoke all on function public.service_requests_list(text, text, text, text, text),
  public.service_request_create(text, text, uuid, text[], text, text, text, text, text) from public;
grant execute on function public.service_requests_list(text, text, text, text, text),
  public.service_request_create(text, text, uuid, text[], text, text, text, text, text) to anon, authenticated;

-- ── Status changes and live updates ──────────────────────────────────────────
/** A new status from the dashboard: its time and who set it are written here, not by the browser. */
create or replace function public.service_request_changed() returns trigger language plpgsql as $$
begin
  if new.status is distinct from old.status then
    new.status_at := now();
    new.history := old.history || jsonb_build_object('status', new.status, 'at', now(), 'by', auth.jwt() ->> 'email');
    new.rating := null; -- brought again: the patient is asked again
  end if;
  return new;
end $$;
drop trigger if exists service_request_changed on public.service_requests;
create trigger service_request_changed before update on public.service_requests
  for each row execute function public.service_request_changed();

/** Tells the screens of this bed (and of the bed its patient is in now) to fetch again. The message carries no data,
 *  and a problem with it never stops the request from being saved: screens also ask every minute. */
create or replace function public.service_request_signal() returns trigger
language plpgsql security definer set search_path = public as $$
declare p text;
begin
  for p in select new.place union select place from public.service_beds where site = new.site and new.mrn <> '' and mrn = new.mrn loop
    perform realtime.send(jsonb_build_object('ref', md5(new.site || '|' || p)), 'sync', 'careinn-requests:' || new.site, false);
  end loop;
  return null;
exception when others then return null;
end $$;
drop trigger if exists service_request_signal on public.service_requests;
create trigger service_request_signal after insert or update on public.service_requests
  for each row execute function public.service_request_signal();

create or replace function public.services_signal() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform realtime.send(jsonb_build_object('menu', true), 'sync', 'careinn-requests:' || new.site, false);
  return null;
exception when others then return null;
end $$;
drop trigger if exists services_signal on public.services_published;
create trigger services_signal after insert or update on public.services_published
  for each row execute function public.services_signal();
revoke all on function public.service_request_changed(), public.service_request_signal(), public.services_signal() from public, anon, authenticated;

-- Live updates for the dashboard.
do $$ begin alter publication supabase_realtime add table public.service_requests; exception when duplicate_object then null; end $$;
