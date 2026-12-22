-- CareInn Moments — tables v1.7 (PostgreSQL 15+). MySQL 8: tables.mysql.sql (same tables).
-- Target design. Field names and shapes match moments.schema.json one to one.
-- Every hospital-owned table carries organization_id; access is limited by it (see the end).
-- JSONB holds only nested values that are always read with their row (texts, schedule, design).

-- ── Shared types ───────────────────────────────────────────

create type screen_type      as enum ('bedside', 'tv', 'signage');
create type card_format      as enum ('card_16x9', 'banner_3x1');
create type moment_priority  as enum ('critical', 'high', 'normal', 'low');
create type moment_source    as enum ('his', 'third_party', 'external_feed', 'recurrence', 'manual_schedule');
create type catalog_status   as enum ('draft', 'published', 'retired');
create type moment_status    as enum ('draft', 'active', 'paused', 'archived');
create type audience_target  as enum ('all', 'device_group', 'device', 'location');
create type audience_mode    as enum ('include', 'exclude');

-- ── CareInn central (Super Admin) ──────────────────────────

create table card_layouts (
  id          bigint generated always as identity primary key,
  key         text not null unique check (key ~ '^[a-z0-9_]+$'),
  name        jsonb not null,                      -- LocalizedText
  formats     card_format[] not null check (cardinality(formats) > 0),
  design      jsonb not null default '{}',
  status      catalog_status not null default 'draft',
  version     int not null default 1,
  updated_at  timestamptz not null default now()
);

create table card_types (
  id                   bigint generated always as identity primary key,
  key                  text not null unique check (key ~ '^[a-z0-9_]+$'),
  name                 jsonb not null,             -- LocalizedText
  category             text not null,
  source               moment_source not null,
  layout_id            bigint not null references card_layouts(id),
  screen_types         screen_type[] not null check (cardinality(screen_types) > 0),
  his_trigger          jsonb,                      -- HisTrigger
  api_trigger          jsonb,                      -- ApiTrigger {api_id, time_var, offset_min, show_for_min}
  tokens               text[] not null default '{}',
  editable_fields      text[] not null default '{}',
  defaults             jsonb not null default '{}', -- MomentContent
  default_variants     jsonb not null default '[]', -- MomentVariant[] copied into new moments
  default_priority     moment_priority not null default 'normal',
  status               catalog_status not null default 'draft',
  version              int not null default 1,
  updated_at           timestamptz not null default now(),
  check (source <> 'his' or his_trigger is not null),
  check (source <> 'third_party' or api_trigger is not null)
);

-- Published versions are kept, so a moment always renders against the version it was saved with.
create table card_type_versions (
  card_type_id  bigint not null references card_types(id),
  version       int not null,
  snapshot      jsonb not null,                    -- full CardType as published
  published_at  timestamptz not null default now(),
  primary key (card_type_id, version)
);

create table organization_card_types (
  organization_id  bigint not null,               -- references organizations(id) in the main backend
  card_type_id     bigint not null references card_types(id),
  enabled          boolean not null default true,
  updated_at       timestamptz not null default now(),
  primary key (organization_id, card_type_id)
);

-- ── Hospital: places and devices ───────────────────────────

create table locations (
  id                 bigint generated always as identity primary key,
  organization_id    bigint not null,
  ward               text not null,
  room               text not null,
  bed                text,
  his_location_code  text,
  unique (organization_id, his_location_code)
);

create table device_groups (
  id               bigint generated always as identity primary key,
  organization_id  bigint not null,
  name             text not null,
  kind             text not null default 'custom' check (kind in ('ward', 'floor', 'building', 'custom')),
  unique (organization_id, name)
);

create table devices (
  id                  bigint generated always as identity primary key,
  organization_id     bigint not null,
  serial              text not null unique,
  screen_type         screen_type not null,
  name                text,
  location_id         bigint references locations(id),
  status              text not null default 'registered' check (status in ('registered', 'online', 'offline', 'retired')),
  app_version         text,
  plan_version_acked  int,
  plan_date_acked     date,
  last_seen_at        timestamptz
);

create table device_group_members (
  device_group_id  bigint not null references device_groups(id) on delete cascade,
  device_id        bigint not null references devices(id) on delete cascade,
  primary key (device_group_id, device_id)
);

-- ── Hospital: media and settings ───────────────────────────

create table media_assets (
  id               bigint generated always as identity primary key,
  organization_id  bigint,                          -- null = CareInn central asset
  kind             text not null check (kind in ('image', 'video')),
  url              text not null check (url like 'https://%'),
  width            int not null,
  height           int not null,
  ratio            text not null check (ratio in ('16:9', '3:1', '1:1', 'other')),
  mime_type        text not null,
  bytes            bigint not null,
  duration_sec     numeric,
  checksum_sha256  text,
  created_at       timestamptz not null default now()
);

create table moment_settings (
  organization_id         bigint primary key,
  timezone                text not null default 'Asia/Riyadh',
  quiet_hours             jsonb,                    -- TimeWindow; null = off (Rotation)
  rotation                jsonb not null default '{"critical":"always","high":120,"normal":60,"low":60}',
  default_duration_min    int not null default 20,
  patient_name_on_screen  boolean not null default true,
  can_create_card_types   boolean not null default false, -- set by central when the agreement allows
  updated_at              timestamptz not null default now()
);

-- Data APIs (admin → Third-Party Services → APIs), e.g. prayer times from Aladhan. Central.
create table data_apis (
  id          text primary key,                     -- 'api-aladhan'
  name        text not null,
  url         text not null,                        -- with {site.lat} {site.lng} {date} … placeholders
  days        int not null default 7 check (days between 1 and 31),
  variables   text[] not null check (cardinality(variables) > 0),
  updated_at  timestamptz not null default now()
);

-- One day of a Data API's kept variables per site. Written by the nightly job (00:05); read by the resolver.
create table api_values (
  api_id           text not null references data_apis(id),
  organization_id  bigint not null,
  date             date not null,                   -- site local date
  values           jsonb not null,                  -- {"data.timings.Dhuhr": "11:37", …}
  fetched_at       timestamptz not null default now(),
  primary key (api_id, organization_id, date)
);

-- ── Hospital: moments ──────────────────────────────────────

create table moments (
  id                    bigint generated always as identity primary key,
  organization_id       bigint not null,
  card_type_id          bigint not null references card_types(id),
  card_type_version     int not null,
  name                  text not null check (length(name) <= 80),
  status                moment_status not null default 'draft',
  priority              moment_priority not null,
  content               jsonb not null,             -- MomentContent
  schedule              jsonb not null default '{}',-- Schedule
  his_trigger_override  jsonb,
  color                 text not null default 'brand', -- 'brand' | 'accent' | '#RRGGBB'
  condition             varchar(500),               -- Only when, e.g. '{gender} = M & {age} >= 40'; null = always
  variants              jsonb not null default '[]',-- MomentVariant[], checked in order (planned)
  revision              int not null default 1,
  created_by            bigint not null,
  created_at            timestamptz not null default now(),
  updated_by            bigint not null,
  updated_at            timestamptz not null default now()
);
create index moments_org_status on moments (organization_id, status);

create table moment_placements (
  id                bigint generated always as identity primary key,
  moment_id         bigint not null references moments(id) on delete cascade,
  screen_type       screen_type not null,
  format            card_format not null,
  enabled           boolean not null default true,
  image_asset_id    bigint references media_assets(id),
  video_asset_id    bigint references media_assets(id),
  content_override  jsonb,
  unique (moment_id, screen_type, format),
  check (screen_type = 'bedside' or format = 'card_16x9'),    -- TV and signage: 16:9 only
  check (format <> 'banner_3x1' or video_asset_id is null)    -- no video in 3:1
);

create table moment_audiences (
  id           bigint generated always as identity primary key,
  moment_id    bigint not null references moments(id) on delete cascade,
  target_type  audience_target not null,
  target_id    bigint,
  mode         audience_mode not null default 'include',
  check ((target_type = 'all') = (target_id is null)),
  unique (moment_id, target_type, target_id, mode)
);
create index moment_audiences_target on moment_audiences (target_type, target_id);

-- Backgrounds, Wallpapers and Screen saver: full-screen images through the day (GUIDE.md 6.9). Never cards.
create table image_sets (
  id               bigint generated always as identity primary key,
  organization_id  bigint not null,
  name             text not null check (length(name) <= 80),
  kind             text not null check (kind in ('background', 'wallpaper', 'screen_saver')),
  status           text not null default 'active' check (status in ('active', 'paused', 'archived')),
  screen_types     screen_type[] not null check (cardinality(screen_types) > 0),
  start_date       date,                            -- on its dates a set shows instead of one with none
  end_date         date,
  fade_min         int not null default 5 check (fade_min between 0 and 60), -- 0 = no transition
  as_screen_saver  boolean not null default false,
  revision         int not null default 1,
  updated_by       bigint not null,
  updated_at       timestamptz not null default now(),
  check (start_date is null or end_date is null or start_date <= end_date)
);
create index image_sets_org on image_sets (organization_id, status, kind);

create table image_set_groups (                     -- no rows = every screen
  image_set_id     bigint not null references image_sets(id) on delete cascade,
  device_group_id  bigint not null references device_groups(id) on delete cascade,
  primary key (image_set_id, device_group_id)
);

create table image_set_images (
  id              bigint generated always as identity primary key,
  image_set_id    bigint not null references image_sets(id) on delete cascade,
  image_asset_id  bigint not null references media_assets(id),
  start_time      text not null,                    -- DayTime: 'HH:MM', a prayer key or 'sunrise'
  end_time        text not null,
  title           jsonb,                            -- LocalizedText; null = the usual greeting
  subtitle        jsonb,
  sort_order      int not null default 0,
  check (start_time <> end_time)
);
create index image_set_images_set on image_set_images (image_set_id, sort_order);

-- ── Runtime: HIS and visits ────────────────────────────────

create table his_events (
  id                bigint generated always as identity primary key,
  organization_id   bigint not null,
  message_id        text not null,
  event_code        text not null,
  occurred_at       timestamptz not null,
  received_at       timestamptz not null default now(),
  visit_number      text not null,
  his_location_code text,
  payload           jsonb not null,                 -- HisEvent; patient fields purged after 7 days
  status            text not null default 'received' check (status in ('received', 'applied', 'ignored', 'failed')),
  error             text,
  unique (organization_id, message_id)              -- idempotency
);
create index his_events_visit on his_events (organization_id, visit_number, occurred_at);

-- The current state of each visit, built from its events. One open visit per bed.
create table patient_visits (
  id                     bigint generated always as identity primary key,
  organization_id        bigint not null,
  visit_number           text not null,
  location_id            bigint references locations(id),
  status                 text not null check (status in ('admitted', 'pending_discharge', 'discharged', 'cancelled')),
  patient_class          text,
  patient_first_name     text,                       -- shown on that bed's screen only
  patient_display_name   text,
  patient_sex            text check (patient_sex in ('M', 'F', 'O', 'U')), -- PID-8; the {gender} value
  patient_birth_date     date,                       -- PID-7; gives the {age} value
  patient_mrn_hash       text,                       -- sha256 + per-hospital salt; never sent to screens
  preferred_language     text,
  admitted_at            timestamptz,
  expected_discharge_at  timestamptz,
  discharged_at          timestamptz,
  care_team              jsonb not null default '[]', -- [{role, name, staff_code}]
  last_event_at          timestamptz not null,
  updated_at             timestamptz not null default now(),
  unique (organization_id, visit_number)
);
create unique index one_open_visit_per_bed on patient_visits (location_id)
  where status in ('admitted', 'pending_discharge');

-- Event times per visit, used for HIS triggers (start = event + offset).
create table visit_milestones (
  visit_id      bigint not null references patient_visits(id) on delete cascade,
  event_code    text not null,
  location_code text,
  occurred_at   timestamptz not null,
  cancelled     boolean not null default false,
  primary key (visit_id, event_code, occurred_at)
);

-- ── Runtime: plans, delivery, logs ─────────────────────────

-- Cache of built plans. Rebuilt on change; safe to delete (it is rebuilt on the next request).
create table device_plans (
  device_id     bigint not null references devices(id) on delete cascade,
  plan_date     date not null,
  plan_version  int not null,
  plan          jsonb not null,                      -- DayPlan
  generated_at  timestamptz not null default now(),
  primary key (device_id, plan_date)
);

-- Which moments (and revisions) each plan version contained: answers "has device X got moment Y?"
create table device_plan_moments (
  device_id        bigint not null references devices(id) on delete cascade,
  plan_date        date not null,
  plan_version     int not null,
  moment_id        bigint not null references moments(id),
  moment_revision  int not null,
  primary key (device_id, plan_date, plan_version, moment_id)
);

create table moment_log (
  id            bigint generated always as identity primary key,
  organization_id bigint not null,
  device_id     bigint not null references devices(id),
  moment_id     bigint not null references moments(id),
  format        card_format not null,
  plan_version  int,
  action        text not null check (action in ('shown', 'tapped', 'cta_opened', 'skipped_quiet_hours', 'media_failed')),
  at            timestamptz not null,
  duration_ms   int
);
create index moment_log_moment_time on moment_log (moment_id, at);

create table alerts (
  id               bigint generated always as identity primary key,
  organization_id  bigint not null,
  level            text not null check (level in ('info', 'warning', 'urgent')),
  title            jsonb not null,
  body             jsonb not null,
  send_at          timestamptz not null default now(),
  expires_at       timestamptz,
  created_by       bigint not null,
  created_at       timestamptz not null default now()
);

create table alert_audiences (
  alert_id     bigint not null references alerts(id) on delete cascade,
  target_type  audience_target not null,
  target_id    bigint,
  mode         audience_mode not null default 'include'
);

-- ── Access rules (Postgres row-level security sketch) ──────
-- Hospital users: rows where organization_id = their token's organization_id.
-- Central admins: card_layouts, card_types, card_type_versions, organization_card_types.
-- Devices: only GET their own plan and POST their own ack/log (through the API, not tables).
-- HL7 middleware: only inserts into his_events (through POST /his/events).
-- No anonymous access to any table.

alter table moments            enable row level security;
alter table moment_placements  enable row level security;
alter table moment_audiences   enable row level security;
alter table devices            enable row level security;
alter table patient_visits     enable row level security;
alter table his_events         enable row level security;
alter table device_plans       enable row level security;
alter table api_values         enable row level security;
alter table image_sets         enable row level security;
alter table image_set_groups   enable row level security;
alter table image_set_images   enable row level security;

-- Example for one table; repeat the pattern for every hospital-owned table.
create policy hospital_reads_own_moments on moments
  for select using (organization_id = (auth.jwt() ->> 'organization_id')::bigint);
create policy hospital_edits_own_moments on moments
  for all using (organization_id = (auth.jwt() ->> 'organization_id')::bigint
                 and (auth.jwt() -> 'permissions') ? 'moments.edit')
  with check (organization_id = (auth.jwt() ->> 'organization_id')::bigint);

-- patient_visits and his_events: no policy for hospital users at all; only the server reads them.
-- api_values: hospital users read their own rows (select only); the server writes. data_apis: central only.

-- ── Retention ──────────────────────────────────────────────
-- patient_visits: clear patient_* fields 24 h after discharged_at.
-- his_events.payload: strip the patient object after 7 days (keep codes and times).
-- moment_log: 13 months.
