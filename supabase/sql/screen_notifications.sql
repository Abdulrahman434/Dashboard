-- CareInn notifications to the screens — run once in the Supabase SQL editor, after service_requests.sql.
-- Safe to run again: it only adds what is missing and replaces the functions.
--
-- What staff write on the dashboard's Notifications page, for all rooms, some device groups or some rooms; now, at a
-- date and time, or repeating. Dates and times are the hospital's (Riyadh). A screen asks for what is due from 2 hours
-- ago until tomorrow and shows each one at its time, so a short loss of the network does not lose one.
--
-- Devices (anon key) cannot touch the tables: they call two functions with their site key and serial, and only a device
-- marked Registered in admin → Device Inventory is answered.

create table if not exists public.screen_notifications (
  id uuid primary key default gen_random_uuid(),
  site text not null,
  title_en text not null,
  title_ar text not null default '',
  body_en text not null default '',
  body_ar text not null default '',
  -- 'card': shown for a few seconds. 'popup': stays until the patient presses OK.
  show_as text not null default 'card' check (show_as in ('card', 'popup')),
  groups text[] not null default '{}',  -- device group ids; with rooms, either is enough. Both empty: every room.
  rooms jsonb not null default '[]'::jsonb,  -- [{ room, bed }]; bed '' = every bed of the room
  on_date date not null,
  at_time time not null,
  repeat text check (repeat in ('daily', 'weekly', 'monthly', 'yearly')),
  days text[] not null default '{}',    -- weekly: Sun … Sat
  day int check (day between 1 and 31), -- monthly
  until date,
  shown int not null default 0,         -- on how many screens, all times together
  shown_at timestamptz,
  created_at timestamptz not null default now(),
  created_by text
);
create index if not exists screen_notifications_site on public.screen_notifications (site, on_date);
alter table public.screen_notifications enable row level security;
revoke all on public.screen_notifications from anon, authenticated;
grant select, delete,
  insert (id, site, title_en, title_ar, body_en, body_ar, show_as, groups, rooms, on_date, at_time, repeat, days, day, until),
  update (title_en, title_ar, body_en, body_ar, show_as, groups, rooms, on_date, at_time, repeat, days, day, until)
  on public.screen_notifications to authenticated;
drop policy if exists "notifications all" on public.screen_notifications;
create policy "notifications all" on public.screen_notifications for all to authenticated
  using (public.dashboard_role() = 'super-admin' or site = public.dashboard_org())
  with check (public.dashboard_role() = 'super-admin' or site = public.dashboard_org());

-- Each time one appeared on a screen, told by the screen itself.
create table if not exists public.screen_notification_views (
  notification_id uuid not null references public.screen_notifications (id) on delete cascade,
  due timestamptz not null,
  serial text not null,
  shown_at timestamptz not null default now(),
  primary key (notification_id, due, serial)
);
alter table public.screen_notification_views enable row level security;
revoke all on public.screen_notification_views from anon, authenticated;

create or replace function public.screen_notification_saved() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then new.created_at := now(); new.created_by := auth.jwt() ->> 'email'; end if;
  return new;
end $$;
drop trigger if exists screen_notification_saved on public.screen_notifications;
create trigger screen_notification_saved before insert on public.screen_notifications
  for each row execute function public.screen_notification_saved();

/** The times a notification is due between two moments. */
create or replace function public.notification_times(n public.screen_notifications, p_from timestamptz, p_to timestamptz)
returns setof timestamptz language sql stable as $$
  select x.due from (
    select (d::date + n.at_time) at time zone 'Asia/Riyadh' as due, d::date as d
    from generate_series((p_from at time zone 'Asia/Riyadh')::date, (p_to at time zone 'Asia/Riyadh')::date, interval '1 day') d) x
  where x.due between p_from and p_to and x.d >= n.on_date and (n.until is null or n.repeat is null or x.d <= n.until)
    and case n.repeat
      when 'daily' then true
      when 'weekly' then to_char(x.d, 'Dy') = any (n.days)
      -- the 31st of a shorter month: its last day
      when 'monthly' then extract(day from x.d) = least(coalesce(n.day, extract(day from n.on_date)::int), extract(day from (date_trunc('month', x.d) + interval '1 month - 1 day'))::int)
      when 'yearly' then to_char(x.d, 'MM-DD') = to_char(n.on_date, 'MM-DD')
      else x.d = n.on_date end
$$;

revoke all on function public.screen_notification_saved(), public.notification_times(public.screen_notifications, timestamptz, timestamptz)
  from public, anon, authenticated;

-- ── Device calls ─────────────────────────────────────────────────────────────
/** What this screen shows from 2 hours ago until tomorrow, each with its time. */
create or replace function public.notifications_list(p_key text, p_serial text, p_room text default null, p_bed text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d record; grp text; rows jsonb;
begin
  select * into d from public.service_device(p_key, p_serial, p_room, p_bed);
  select payload -> 'settings' -> 'device_groups' -> p_serial ->> 'id' into grp from public.moments_published where site = d.site;
  select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'at', t.due, 'title', jsonb_build_object('en', n.title_en, 'ar', n.title_ar),
      'body', jsonb_build_object('en', n.body_en, 'ar', n.body_ar), 'show', n.show_as) order by t.due), '[]'::jsonb) into rows
  from public.screen_notifications n
    cross join lateral public.notification_times(n, now() - interval '2 hours', now() + interval '26 hours') t(due)
  where n.site = d.site
    -- written after its own time ("send now" is saved with the current minute): due from when it was written
    and t.due >= n.created_at - interval '2 minutes'
    and ((n.groups = '{}' and n.rooms = '[]'::jsonb) or grp = any (n.groups)
      or exists (select 1 from jsonb_array_elements(n.rooms) r where public.service_part(r ->> 'room') = public.service_part(d.room)
        and (coalesce(r ->> 'bed', '') = '' or public.service_part(r ->> 'bed') = public.service_part(d.bed)) and d.room <> ''));
  return jsonb_build_object('site', d.site, 'now', now(), 'notifications', rows);
end $$;

/** One of them is on this screen now. */
create or replace function public.notification_shown(p_key text, p_serial text, p_id uuid, p_at timestamptz) returns void
language plpgsql security definer set search_path = public as $$
declare d record; n int;
begin
  select * into d from public.service_device(p_key, p_serial, null, null);
  if not exists (select 1 from public.screen_notifications where id = p_id and site = d.site) then return; end if;
  insert into public.screen_notification_views (notification_id, due, serial) values (p_id, p_at, p_serial) on conflict do nothing;
  get diagnostics n = row_count;
  if n > 0 then update public.screen_notifications set shown = shown + 1, shown_at = now() where id = p_id; end if;
end $$;

revoke all on function public.notifications_list(text, text, text, text), public.notification_shown(text, text, uuid, timestamptz) from public;
grant execute on function public.notifications_list(text, text, text, text), public.notification_shown(text, text, uuid, timestamptz) to anon, authenticated;

/** A new, changed or deleted notification: the site's screens fetch the list again (on the connection they already
 *  keep for the requests). Counting where it was shown says nothing. */
create or replace function public.screen_notification_signal() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.shown is distinct from old.shown then return null; end if;
  perform realtime.send(jsonb_build_object('notifications', true), 'sync', 'careinn-requests:' || coalesce(new.site, old.site), false);
  return null;
exception when others then return null;
end $$;
drop trigger if exists screen_notification_signal on public.screen_notifications;
create trigger screen_notification_signal after insert or update or delete on public.screen_notifications
  for each row execute function public.screen_notification_signal();
revoke all on function public.screen_notification_signal() from public, anon, authenticated;

do $$ begin alter publication supabase_realtime add table public.screen_notifications; exception when duplicate_object then null; end $$;
