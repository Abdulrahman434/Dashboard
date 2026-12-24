-- CareInn food list and live meal orders — run once in the Supabase SQL editor, after service_requests.sql.
-- Safe to run again: it only adds what is missing and replaces the functions.
--
-- One food list for all sites (food_library, row '*'), made in admin → Food Management. Only a full-access account can
-- change it. A row for one site, if there ever is one, is used by that site instead.
-- An order placed on a registered TV or tablet (or on a phone linked to a TV: the TV sends it), or typed by staff in
-- the dashboard, is saved in meal_orders with its room and bed. The site's Kitchen and that bed's screens follow it live.
--
-- Devices (anon key) read only the menu made for the screens, and call two functions with their site key and serial.
-- A screen never receives an MRN or a patient's name.

-- ── The food list ────────────────────────────────────────────────────────────
-- data: the whole list, for the dashboard. menu: the published menu as the screens read it, saved in the same write.
create table if not exists public.food_library (
  site text primary key,
  data jsonb not null,
  menu jsonb not null,
  version int not null default 1,
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table public.food_library enable row level security;
revoke all on public.food_library from anon, authenticated;
grant select (site, menu, version, updated_at) on public.food_library to anon;
grant select, insert, update on public.food_library to authenticated;
drop policy if exists "food screens" on public.food_library;
drop policy if exists "food read" on public.food_library;
drop policy if exists "food insert" on public.food_library;
drop policy if exists "food update" on public.food_library;
create policy "food screens" on public.food_library for select to anon using (true);
create policy "food read" on public.food_library for select to authenticated
  using (site = '*' or site = public.dashboard_org() or public.dashboard_role() = 'super-admin');
create policy "food insert" on public.food_library for insert to authenticated with check (public.dashboard_role() = 'super-admin');
create policy "food update" on public.food_library for update to authenticated
  using (public.dashboard_role() = 'super-admin') with check (public.dashboard_role() = 'super-admin');

/** Each save is the next version of the one it started from, so two open dashboards never overwrite each other. */
create or replace function public.food_library_saved() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.version <> old.version + 1 then
    raise exception 'The food list was changed by someone else' using errcode = '40001';
  end if;
  new.updated_at := now(); new.updated_by := auth.jwt() ->> 'email';
  return new;
end $$;
drop trigger if exists food_library_saved on public.food_library;
create trigger food_library_saved before insert or update on public.food_library
  for each row execute function public.food_library_saved();

-- ── Orders ───────────────────────────────────────────────────────────────────
-- One row per person, meal and day. lines: what was chosen, as it was named then:
-- [{ id, name_en, name_ar, section, section_en, section_ar }]. diet, meal: ids of the food list.
-- place: the room and bed in one key, as in service_requests.
create table if not exists public.meal_orders (
  id uuid primary key,
  no bigint generated always as identity (start with 1001),
  site text not null,
  place text not null default '',
  room text not null default '',
  bed text not null default '',
  mrn text not null default '',
  name text not null default '',      -- typed by staff; never sent to a screen
  source text not null check (source in ('bedside', 'tv', 'dashboard')),
  by_phone boolean not null default false,
  serial text not null default '',
  eater text not null check (eater in ('patient', 'companion')),
  diet text not null,
  meal text not null,
  service_date date not null,
  lines jsonb not null,
  status text not null default 'Submitted' check (status in ('Submitted', 'Printed', 'Delivered', 'Cancelled')),
  status_at timestamptz not null default now(),
  history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
-- What the patient said once it was delivered (delivery_rate, feedback.sql): { received, score 1-5, at, source }.
alter table public.meal_orders add column if not exists rating jsonb;
create index if not exists meal_orders_site_date on public.meal_orders (site, service_date);
create unique index if not exists meal_orders_open on public.meal_orders (site, place, service_date, meal, eater) where status = 'Submitted';
alter table public.meal_orders enable row level security;
revoke all on public.meal_orders from anon, authenticated;
grant select, insert (id, site, room, bed, mrn, name, source, eater, diet, meal, service_date, lines), update (status, lines)
  on public.meal_orders to authenticated;
drop policy if exists "meal orders read" on public.meal_orders;
drop policy if exists "meal orders insert" on public.meal_orders;
drop policy if exists "meal orders update" on public.meal_orders;
create policy "meal orders read" on public.meal_orders for select to authenticated
  using (public.dashboard_role() = 'super-admin' or site = public.dashboard_org());
create policy "meal orders insert" on public.meal_orders for insert to authenticated
  with check (source = 'dashboard' and (public.dashboard_role() = 'super-admin' or site = public.dashboard_org()));
create policy "meal orders update" on public.meal_orders for update to authenticated
  using (public.dashboard_role() = 'super-admin' or site = public.dashboard_org())
  with check (public.dashboard_role() = 'super-admin' or site = public.dashboard_org());

/** The place, the times and who did it are written here, not by the browser. */
create or replace function public.meal_order_saved() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text := auth.jwt() ->> 'email'; b public.service_beds;
begin
  if tg_op = 'INSERT' then
    if new.source = 'dashboard' then -- typed by staff: the bed may not have been used by a screen yet
      new.place := public.service_place(new.room, new.bed);
      b := public.service_bed(new.site, new.place, null);
      if new.mrn = '' then new.mrn := b.mrn; end if;
    end if;
    new.history := jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('status', new.status, 'at', now(), 'by', who)));
  elsif new.status is distinct from old.status then
    new.status_at := now();
    new.history := old.history || jsonb_strip_nulls(jsonb_build_object('status', new.status, 'at', now(), 'by', who));
    new.rating := null; -- brought again: the patient is asked again
  elsif new.lines is distinct from old.lines then
    new.history := old.history || jsonb_strip_nulls(jsonb_build_object('status', 'Changed', 'at', now(), 'by', who));
  end if;
  return new;
end $$;
drop trigger if exists meal_order_saved on public.meal_orders;
create trigger meal_order_saved before insert or update on public.meal_orders
  for each row execute function public.meal_order_saved();

/** Learning only now who was in the bed (service_bed, service_requests.sql) is not a new patient: the meals ordered from
 *  it meanwhile are theirs; never what is older than an hour. */
create or replace function public.meal_bed_known() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.meal_orders set mrn = new.mrn where site = new.site and place = new.place and mrn = ''
    and created_at >= greatest(old.since, now() - interval '1 hour');
  return null;
end $$;
drop trigger if exists meal_bed_known on public.service_beds;
create trigger meal_bed_known after update on public.service_beds for each row
  when (not old.known and new.known and new.mrn <> '') execute function public.meal_bed_known();

-- ── Helpers (server only) ────────────────────────────────────────────────────
/** The site's own menu, else the one for all sites. */
create or replace function public.meal_menu(p_site text) returns jsonb
language sql stable security definer set search_path = public as
$$ select menu from public.food_library where site in (p_site, '*') order by site = '*' limit 1 $$;

/** Whether a meal of that day can be ordered now. The hospitals' clock is Riyadh's.
 *  service "tomorrow": only the next day. "week": the next day until the end of its week, which begins on week_start.
 *  The same opening and closing time every day; opening = closing means all day. Closing after midnight (10 AM to 1 AM):
 *  in that last hour it is still the day that began at the opening time, so "the next day" is today's date. */
create or replace function public.meal_window_open(w jsonb, p_date date, p_now timestamptz default now()) returns boolean
language plpgsql stable as $$
declare t timestamp := p_now at time zone 'Asia/Riyadh'; n time := t::time;
  o time := coalesce(w ->> 'open', '00:00')::time; c time := coalesce(w ->> 'close', '00:00')::time;
  next date := t::date + case when c < o and n < c then 0 else 1 end; last date := next;
begin
  if w ->> 'service' = 'week' then
    while to_char(last + 1, 'Dy') <> coalesce(w ->> 'week_start', 'Sun') and last < next + 6 loop last := last + 1; end loop;
  end if;
  if p_date < next or p_date > last then return false; end if;
  return case when o = c then true when o < c then n >= o and n < c else n >= o or n < c end;
end $$;

/** What one screen shows: the meals of today and later ordered from this bed, for the patient in it now. */
create or replace function public.meal_screen(p_site text, p_place text, p_room text, p_bed text, p_mrn text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b public.service_beds := public.service_bed(p_site, p_place, p_mrn); rows jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'no', q.no, 'date', q.service_date, 'meal', q.meal, 'eater', q.eater,
      'diet', q.diet, 'items', q.lines, 'status', q.status, 'by_phone', q.by_phone, 'created_at', q.created_at, 'status_at', q.status_at,
      'rated', q.rating is not null)
      order by q.service_date, q.created_at), '[]'::jsonb) into rows
  from public.meal_orders q
  where q.site = p_site and q.place = p_place and q.status <> 'Cancelled'
    and q.service_date >= (now() at time zone 'Asia/Riyadh')::date
    and case when q.mrn <> '' and b.mrn <> '' then q.mrn = b.mrn else q.created_at >= b.since end;
  return jsonb_build_object('site', p_site, 'room', p_room, 'bed', p_bed, 'ref', md5(p_site || '|' || p_place), 'orders', rows);
end $$;

revoke all on function public.food_library_saved(), public.meal_order_saved(), public.meal_bed_known(), public.meal_menu(text),
  public.meal_window_open(jsonb, date, timestamptz), public.meal_screen(text, text, text, text, text) from public, anon, authenticated;

-- ── Device calls ─────────────────────────────────────────────────────────────
/** The meals ordered from this screen's bed. p_mrn: as in service_requests_list. */
create or replace function public.meal_orders_list(p_key text, p_serial text, p_mrn text default null,
  p_room text default null, p_bed text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d record;
begin
  select * into d from public.service_device(p_key, p_serial, p_room, p_bed);
  return public.meal_screen(d.site, d.place, d.room, d.bed, p_mrn);
end $$;

/** Orders one meal. p_items: the ids of the chosen dishes; what is served to everyone is added here. p_id is made on
 *  the device, so sending again after a lost answer never makes a second order. Ordering the same meal again replaces it,
 *  until the kitchen has printed it. Returns the bed's meals, this one included. */
create or replace function public.meal_order_place(p_key text, p_serial text, p_id uuid, p_date date, p_meal text, p_eater text,
  p_diet text, p_items text[], p_source text, p_by_phone boolean default false, p_mrn text default null,
  p_room text default null, p_bed text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d record; m jsonb; plan jsonb; day text := to_char(p_date, 'Dy'); chosen jsonb; b public.service_beds; had public.meal_orders;
begin
  select * into d from public.service_device(p_key, p_serial, p_room, p_bed);
  if exists (select 1 from public.meal_orders where id = p_id) then
    return public.meal_screen(d.site, d.place, d.room, d.bed, p_mrn);
  end if;
  if (select count(*) from public.meal_orders where serial = p_serial and created_at > now() - interval '10 minutes') >= 60 then
    raise exception 'Too many orders from this device' using errcode = '54000';
  end if;
  m := public.meal_menu(d.site);
  if m is null then raise exception 'There is no menu yet' using errcode = 'P0002'; end if;
  if not public.meal_window_open(m -> 'window', p_date) then
    raise exception 'Ordering is closed for this day' using errcode = 'P0001', hint = 'closed';
  end if;
  plan := m -> 'plan' -> p_diet -> p_meal;
  if plan is null then raise exception 'This meal is not on the menu' using errcode = 'P0002'; end if;
  -- Names and sections come from the menu, never from the device.
  if exists (select 1 from unnest(p_items) i where not exists (
      select 1 from jsonb_array_elements(plan) s where s -> 'days' -> day ? i)) then
    raise exception 'A dish is no longer on the menu' using errcode = 'P0002', hint = 'menu';
  end if;
  if exists (select 1 from jsonb_array_elements(plan) s where not (s ->> 'all')::boolean
      and (select count(distinct i) from unnest(p_items) i where s -> 'days' -> day ? i) > (s ->> 'max')::int) then
    raise exception 'Too many dishes in one section' using errcode = 'P0001', hint = 'max';
  end if;
  select jsonb_agg(jsonb_build_object('id', x.id, 'name_en', x.dish ->> 'name_en', 'name_ar', x.dish ->> 'name_ar',
      'section', x.sid, 'section_en', x.sec ->> 'name_en', 'section_ar', x.sec ->> 'name_ar') order by x.n, x.k) into chosen
  from (select s.v ->> 'id' as sid, s.n, i.id, i.k, m -> 'dishes' -> i.id as dish, m -> 'sections' -> (s.v ->> 'id') as sec
    from jsonb_array_elements(plan) with ordinality s(v, n)
      join lateral jsonb_array_elements_text(s.v -> 'days' -> day) with ordinality i(id, k) on true
    where (s.v ->> 'all')::boolean or i.id = any (p_items)) x;
  if chosen is null or coalesce(array_length(p_items, 1), 0) = 0 then raise exception 'Nothing was chosen' using errcode = 'P0002'; end if;

  b := public.service_bed(d.site, d.place, p_mrn); -- also keeps two screens of one bed from ordering at the same moment
  select * into had from public.meal_orders q where q.site = d.site and q.place = d.place and q.service_date = p_date and q.meal = p_meal
    and q.eater = p_eater and q.status <> 'Cancelled'
    and case when q.mrn <> '' and b.mrn <> '' then q.mrn = b.mrn else q.created_at >= b.since end order by q.created_at desc limit 1;
  if had.id is not null and (had.status <> 'Submitted' or not coalesce((m -> 'window' ->> 'allow_edit')::boolean, true)) then
    raise exception 'This meal can no longer be changed' using errcode = 'P0001', hint = 'locked';
  end if;
  if had.id is not null and had.diet = p_diet and had.lines = chosen then
    return public.meal_screen(d.site, d.place, d.room, d.bed, p_mrn);
  end if;
  -- What is replaced: this person's earlier choice, or a meal of the patient who was in this bed before.
  update public.meal_orders set status = 'Cancelled' where site = d.site and place = d.place and service_date = p_date
    and meal = p_meal and eater = p_eater and status = 'Submitted';
  insert into public.meal_orders (id, site, place, room, bed, mrn, source, by_phone, serial, eater, diet, meal, service_date, lines)
  values (p_id, d.site, d.place, d.room, d.bed, b.mrn, p_source, coalesce(p_by_phone, false), p_serial, p_eater, p_diet, p_meal, p_date, chosen)
  on conflict (id) do nothing;
  return public.meal_screen(d.site, d.place, d.room, d.bed, p_mrn);
end $$;

revoke all on function public.meal_orders_list(text, text, text, text, text),
  public.meal_order_place(text, text, uuid, date, text, text, text, text[], text, boolean, text, text, text) from public;
grant execute on function public.meal_orders_list(text, text, text, text, text),
  public.meal_order_place(text, text, uuid, date, text, text, text, text[], text, boolean, text, text, text) to anon, authenticated;

-- ── Live updates ─────────────────────────────────────────────────────────────
/** Tells the screens of this bed to fetch again. No data in the message, and a problem with it never stops an order. */
create or replace function public.meal_order_signal() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform realtime.send(jsonb_build_object('ref', md5(new.site || '|' || new.place)), 'sync', 'careinn-meals:' || new.site, false);
  return null;
exception when others then return null;
end $$;
drop trigger if exists meal_order_signal on public.meal_orders;
create trigger meal_order_signal after insert or update on public.meal_orders
  for each row execute function public.meal_order_signal();

/** A new food list: every open dashboard and screen fetches it. The one for all sites is told on 'careinn-meals:all'. */
create or replace function public.food_library_signal() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform realtime.send(jsonb_build_object('menu', true, 'version', new.version), 'sync',
    'careinn-meals:' || case new.site when '*' then 'all' else new.site end, false);
  return null;
exception when others then return null;
end $$;
drop trigger if exists food_library_signal on public.food_library;
create trigger food_library_signal after insert or update on public.food_library
  for each row execute function public.food_library_signal();
revoke all on function public.meal_order_signal(), public.food_library_signal() from public, anon, authenticated;

-- Live orders for the dashboard.
do $$ begin alter publication supabase_realtime add table public.meal_orders; exception when duplicate_object then null; end $$;
