-- CareInn remote-control / visitors POC — run once in the Supabase SQL editor.
-- Demo only: the anon key is public, so device rows are readable/updatable by anyone with it.
-- Visitor rows are insert-only for anon; the admin portal reads aggregates via visit_summary(),
-- and full rows (IP, network) are visible only in the Supabase dashboard.

create table if not exists public.devices (
  serial text primary key,
  site text,
  status text not null default 'detected' check (status in ('detected', 'registered', 'ignored')),
  info jsonb not null default '{}'::jsonb,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
alter table public.devices enable row level security;
drop policy if exists "poc devices read" on public.devices;
drop policy if exists "poc devices insert" on public.devices;
drop policy if exists "poc devices update" on public.devices;
create policy "poc devices read" on public.devices for select to anon using (true);
create policy "poc devices insert" on public.devices for insert to anon with check (status = 'detected');
create policy "poc devices update" on public.devices for update to anon using (true) with check (true);

create table if not exists public.visits (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  session text,
  source text,
  path text,
  referrer text,
  ua text,
  lang text,
  tz text,
  screen text,
  ip text,
  country text,
  city text,
  org text
);
alter table public.visits enable row level security;
drop policy if exists "poc visits insert" on public.visits;
create policy "poc visits insert" on public.visits for insert to anon with check (true);

create or replace function public.visit_summary(days int default 30)
returns json language sql security definer set search_path = public as $$
  select json_build_object(
    'total', (select count(*) from visits where at > now() - make_interval(days => days)),
    'visitors', (select count(distinct coalesce(ip, session)) from visits where at > now() - make_interval(days => days)),
    'places', (select coalesce(json_agg(r), '[]'::json) from (
      select coalesce(country, 'Unknown') as country, coalesce(city, '') as city, coalesce(org, '') as network,
             count(*) as visits, count(distinct coalesce(ip, session)) as visitors, max(at) as last_visit
      from visits where at > now() - make_interval(days => days)
      group by 1, 2, 3 order by 4 desc limit 100) r),
    'by_day', (select coalesce(json_agg(d), '[]'::json) from (
      select to_char(date_trunc('day', at), 'YYYY-MM-DD') as day, count(*) as visits
      from visits where at > now() - make_interval(days => days) group by 1 order by 1) d)
  )
$$;
grant execute on function public.visit_summary(int) to anon;

-- The project was created without automatic API grants, so grant table access explicitly.
grant select, insert, update on public.devices to anon;
grant insert on public.visits to anon;

-- Moments: what each site's screens show, published by the dashboard (one row per site).
create table if not exists public.moments_published (
  site text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.moments_published enable row level security;
drop policy if exists "poc moments read" on public.moments_published;
drop policy if exists "poc moments insert" on public.moments_published;
drop policy if exists "poc moments update" on public.moments_published;
create policy "poc moments read" on public.moments_published for select to anon using (true);
create policy "poc moments insert" on public.moments_published for insert to anon with check (true);
create policy "poc moments update" on public.moments_published for update to anon using (true) with check (true);
grant select, insert, update on public.moments_published to anon;
