-- CareInn dashboard backend — run once in the Supabase SQL editor.
-- Everything the dashboard and the admin portal save is stored here, so every user sees the same data.
--
-- One row per saved item (the same keys the app used to keep in the browser):
--   scope 'central'  → shared by everyone: the admin portal (sites, devices, users …) and the Moments catalog.
--   scope '<site id>' → one hospital's dashboard data (burjeel, dallah, slh, caremed, dsfh, imc, org-demo …).
--
-- Who may do what comes from each account's app_metadata, set only with the service key
-- (scripts/create-site-accounts.mjs):  { "org_id": "dallah", "role": "site-admin" }  or  { "role": "super-admin" }.

create table if not exists public.dashboard_state (
  scope text not null,
  key text not null,
  value text,
  updated_at timestamptz not null default now(),
  updated_by text,
  primary key (scope, key)
);

create or replace function public.dashboard_role() returns text language sql stable as
$$ select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') $$;
create or replace function public.dashboard_org() returns text language sql stable as
$$ select coalesce(auth.jwt() -> 'app_metadata' ->> 'org_id', '') $$;

-- Signed-in users may use the table; the policies below decide which rows.
grant select, insert, update, delete on public.dashboard_state to authenticated;
grant execute on function public.dashboard_role(), public.dashboard_org() to authenticated;
alter table public.dashboard_state enable row level security;
drop policy if exists "dashboard read" on public.dashboard_state;
drop policy if exists "dashboard write" on public.dashboard_state;
drop policy if exists "dashboard update" on public.dashboard_state;
drop policy if exists "dashboard delete" on public.dashboard_state;

-- Read: super admins everything; a site account its own site plus the shared central data.
create policy "dashboard read" on public.dashboard_state for select to authenticated
  using (public.dashboard_role() = 'super-admin' or scope = public.dashboard_org() or scope = 'central');

-- Write: super admins everything; a site account its own site, and central
-- (the hospital Moments page saves into the shared Moments data).
-- TODO: split the hospital's own moments out of central so site accounts can't change the catalog.
create policy "dashboard write" on public.dashboard_state for insert to authenticated
  with check (public.dashboard_role() = 'super-admin' or scope = public.dashboard_org() or scope = 'central');
create policy "dashboard update" on public.dashboard_state for update to authenticated
  using (public.dashboard_role() = 'super-admin' or scope = public.dashboard_org() or scope = 'central')
  with check (public.dashboard_role() = 'super-admin' or scope = public.dashboard_org() or scope = 'central');
create policy "dashboard delete" on public.dashboard_state for delete to authenticated
  using (public.dashboard_role() = 'super-admin' or scope = public.dashboard_org());

-- Live updates to other open dashboards.
do $$ begin
  alter publication supabase_realtime add table public.dashboard_state;
exception when duplicate_object then null; end $$;
