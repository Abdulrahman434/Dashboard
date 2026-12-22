-- CareInn Moments — tables v1.7 (MySQL 8.0.16 or later, InnoDB, utf8mb4)
-- The same tables, columns and rules as tables.sql (PostgreSQL). Names match moments.schema.json.
-- What differs from PostgreSQL, and why:
--   * enum types        → ENUM(...) on each column.
--   * jsonb, arrays     → JSON (checked with JSON_TYPE / JSON_LENGTH).
--   * timestamptz       → DATETIME(3), always UTC. Convert to the hospital's timezone in the API.
--   * partial unique index (one open visit per bed) → a generated column with a UNIQUE key.
--   * row-level security does not exist in MySQL → every query is limited by the caller's
--     organization_id in the API layer (section 15.2 of the guide). There is no other guard.
--   * `key`, `values`, `date`, `at` are reserved or keyword-like words: always quote them with backticks.

SET NAMES utf8mb4;

-- ── CareInn central (Super Admin) ──────────────────────────

CREATE TABLE card_layouts (
  id          BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `key`       VARCHAR(64) NOT NULL UNIQUE,
  name        JSON NOT NULL,                                   -- LocalizedText
  formats     JSON NOT NULL,                                   -- ["card_16x9", "banner_3x1"]
  design      JSON NOT NULL DEFAULT (JSON_OBJECT()),
  status      ENUM('draft','published','retired') NOT NULL DEFAULT 'draft',
  version     INT NOT NULL DEFAULT 1,
  updated_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CHECK (`key` REGEXP '^[a-z0-9_]+$'),
  CHECK (JSON_TYPE(formats) = 'ARRAY' AND JSON_LENGTH(formats) > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE card_types (
  id                BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `key`             VARCHAR(64) NOT NULL UNIQUE,
  name              JSON NOT NULL,                             -- LocalizedText
  category          ENUM('automatic','scheduled') NOT NULL,
  source            ENUM('his','third_party','external_feed','recurrence','manual_schedule') NOT NULL,
  layout_id         BIGINT NOT NULL,
  screen_types      JSON NOT NULL,                             -- ["bedside","tv","signage"]
  his_trigger       JSON NULL,                                 -- HisTrigger
  api_trigger       JSON NULL,                                 -- ApiTrigger {api_id, time_var, offset_min, show_for_min}
  default_schedule  JSON NULL,                                 -- Schedule, for recurrence card types
  tokens            JSON NOT NULL DEFAULT (JSON_ARRAY()),
  editable_fields   JSON NOT NULL DEFAULT (JSON_ARRAY()),
  defaults          JSON NOT NULL DEFAULT (JSON_OBJECT()),     -- MomentContent
  default_variants  JSON NOT NULL DEFAULT (JSON_ARRAY()),      -- MomentVariant[] (planned)
  default_priority  ENUM('critical','high','normal','low') NOT NULL DEFAULT 'normal',
  status            ENUM('draft','published','retired') NOT NULL DEFAULT 'draft',
  version           INT NOT NULL DEFAULT 1,
  updated_at        DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_card_types_layout FOREIGN KEY (layout_id) REFERENCES card_layouts(id),
  CHECK (`key` REGEXP '^[a-z0-9_]+$'),
  CHECK (JSON_TYPE(screen_types) = 'ARRAY' AND JSON_LENGTH(screen_types) > 0),
  CHECK (source <> 'his' OR his_trigger IS NOT NULL),
  CHECK (source <> 'third_party' OR api_trigger IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Published versions are kept, so a moment always renders against the version it was saved with.
CREATE TABLE card_type_versions (
  card_type_id  BIGINT NOT NULL,
  version       INT NOT NULL,
  snapshot      JSON NOT NULL,                                 -- full CardType as published
  published_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (card_type_id, version),
  CONSTRAINT fk_ctv_card_type FOREIGN KEY (card_type_id) REFERENCES card_types(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE organization_card_types (
  organization_id  BIGINT NOT NULL,                            -- the main backend's organization id
  card_type_id     BIGINT NOT NULL,
  enabled          BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (organization_id, card_type_id),
  CONSTRAINT fk_oct_card_type FOREIGN KEY (card_type_id) REFERENCES card_types(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ── Hospital: places and devices ───────────────────────────

CREATE TABLE locations (
  id                 BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  organization_id    BIGINT NOT NULL,
  ward               VARCHAR(80) NOT NULL,
  room               VARCHAR(40) NOT NULL,
  bed                VARCHAR(20) NULL,
  his_location_code  VARCHAR(80) NULL,
  UNIQUE KEY uq_locations_code (organization_id, his_location_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE device_groups (
  id               BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  organization_id  BIGINT NOT NULL,
  name             VARCHAR(120) NOT NULL,
  kind             ENUM('ward','floor','building','custom') NOT NULL DEFAULT 'custom',
  UNIQUE KEY uq_device_groups_name (organization_id, name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE devices (
  id                  BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  organization_id     BIGINT NOT NULL,
  serial              VARCHAR(80) NOT NULL UNIQUE,
  screen_type         ENUM('bedside','tv','signage') NOT NULL,
  name                VARCHAR(120) NULL,
  location_id         BIGINT NULL,
  status              ENUM('registered','online','offline','retired') NOT NULL DEFAULT 'registered',
  app_version         VARCHAR(40) NULL,
  plan_version_acked  INT NULL,
  plan_date_acked     DATE NULL,
  last_seen_at        DATETIME(3) NULL,
  KEY ix_devices_org (organization_id),
  CONSTRAINT fk_devices_location FOREIGN KEY (location_id) REFERENCES locations(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE device_group_members (
  device_group_id  BIGINT NOT NULL,
  device_id        BIGINT NOT NULL,
  PRIMARY KEY (device_group_id, device_id),
  CONSTRAINT fk_dgm_group  FOREIGN KEY (device_group_id) REFERENCES device_groups(id) ON DELETE CASCADE,
  CONSTRAINT fk_dgm_device FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ── Hospital: media and settings ───────────────────────────

CREATE TABLE media_assets (
  id               BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  organization_id  BIGINT NULL,                                -- NULL = CareInn central asset
  kind             ENUM('image','video') NOT NULL,
  url              VARCHAR(1000) NOT NULL,
  width            INT NOT NULL,
  height           INT NOT NULL,
  ratio            ENUM('16:9','3:1','1:1','other') NOT NULL,
  mime_type        VARCHAR(80) NOT NULL,
  bytes            BIGINT NOT NULL,
  duration_sec     DECIMAL(8,2) NULL,
  checksum_sha256  CHAR(64) NULL,
  created_at       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CHECK (url LIKE 'https://%')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE moment_settings (
  organization_id         BIGINT NOT NULL PRIMARY KEY,
  timezone                VARCHAR(64) NOT NULL DEFAULT 'Asia/Riyadh',
  quiet_hours             JSON NULL,                           -- TimeWindow; NULL = off (Rotation)
  rotation                JSON NOT NULL DEFAULT (JSON_OBJECT('critical','always','high',120,'normal',60,'low',60)),
  default_duration_min    INT NOT NULL DEFAULT 20,
  patient_name_on_screen  BOOLEAN NOT NULL DEFAULT TRUE,
  can_create_card_types   BOOLEAN NOT NULL DEFAULT FALSE,      -- set by central when the agreement allows
  updated_at              DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Data APIs (admin → Third-Party Services → APIs), e.g. prayer times from Aladhan. Central.
CREATE TABLE data_apis (
  id          VARCHAR(64) NOT NULL PRIMARY KEY,                -- 'api-aladhan'
  name        VARCHAR(120) NOT NULL,
  url         VARCHAR(1000) NOT NULL,                          -- with {site.lat} {site.lng} {date} … placeholders
  days        INT NOT NULL DEFAULT 7,
  variables   JSON NOT NULL,                                   -- ["data.timings.Fajr", …]
  updated_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CHECK (days BETWEEN 1 AND 31),
  CHECK (JSON_TYPE(variables) = 'ARRAY' AND JSON_LENGTH(variables) > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- One day of a Data API's kept variables per site. Written by the nightly job (00:05); read by the resolver.
CREATE TABLE api_values (
  api_id           VARCHAR(64) NOT NULL,
  organization_id  BIGINT NOT NULL,
  `date`           DATE NOT NULL,                              -- site local date
  `values`         JSON NOT NULL,                              -- {"data.timings.Dhuhr": "11:37", …}
  fetched_at       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (api_id, organization_id, `date`),
  CONSTRAINT fk_api_values_api FOREIGN KEY (api_id) REFERENCES data_apis(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ── Hospital: moments ──────────────────────────────────────

CREATE TABLE moments (
  id                    BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  organization_id       BIGINT NOT NULL,
  card_type_id          BIGINT NOT NULL,
  card_type_version     INT NOT NULL,
  name                  VARCHAR(80) NOT NULL,
  status                ENUM('draft','active','paused','archived') NOT NULL DEFAULT 'draft',
  priority              ENUM('critical','high','normal','low') NOT NULL,
  content               JSON NOT NULL,                         -- MomentContent
  schedule              JSON NOT NULL DEFAULT (JSON_OBJECT()), -- Schedule
  his_trigger_override  JSON NULL,
  color                 VARCHAR(7) NOT NULL DEFAULT 'brand',   -- 'brand' | 'accent' | '#RRGGBB'
  `condition`           VARCHAR(500) NULL,                     -- Only when, e.g. '{gender} = M & {age} >= 40'; NULL = always
  variants              JSON NOT NULL DEFAULT (JSON_ARRAY()),  -- MomentVariant[], checked in order (planned)
  revision              INT NOT NULL DEFAULT 1,
  created_by            BIGINT NOT NULL,
  created_at            DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_by            BIGINT NOT NULL,
  updated_at            DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY moments_org_status (organization_id, status),
  CONSTRAINT fk_moments_card_type FOREIGN KEY (card_type_id) REFERENCES card_types(id),
  CHECK (color IN ('brand','accent') OR color REGEXP '^#[0-9A-Fa-f]{6}$')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE moment_placements (
  id                BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  moment_id         BIGINT NOT NULL,
  screen_type       ENUM('bedside','tv','signage') NOT NULL,
  format            ENUM('card_16x9','banner_3x1') NOT NULL,
  enabled           BOOLEAN NOT NULL DEFAULT TRUE,
  image_asset_id    BIGINT NULL,
  video_asset_id    BIGINT NULL,
  content_override  JSON NULL,
  UNIQUE KEY uq_placement (moment_id, screen_type, format),
  CONSTRAINT fk_mp_moment FOREIGN KEY (moment_id) REFERENCES moments(id) ON DELETE CASCADE,
  CONSTRAINT fk_mp_image  FOREIGN KEY (image_asset_id) REFERENCES media_assets(id),
  CONSTRAINT fk_mp_video  FOREIGN KEY (video_asset_id) REFERENCES media_assets(id),
  CHECK (screen_type = 'bedside' OR format = 'card_16x9'),     -- TV and signage: 16:9 only
  CHECK (format <> 'banner_3x1' OR video_asset_id IS NULL)     -- no video in 3:1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE moment_audiences (
  id           BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  moment_id    BIGINT NOT NULL,
  target_type  ENUM('all','device_group','device','location') NOT NULL,
  target_id    BIGINT NULL,
  mode         ENUM('include','exclude') NOT NULL DEFAULT 'include',
  UNIQUE KEY uq_audience (moment_id, target_type, target_id, mode),
  KEY moment_audiences_target (target_type, target_id),
  CONSTRAINT fk_ma_moment FOREIGN KEY (moment_id) REFERENCES moments(id) ON DELETE CASCADE,
  CHECK ((target_type = 'all') = (target_id IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Backgrounds, Wallpapers and Screen saver: full-screen images through the day (GUIDE.md 6.9). Never cards.
CREATE TABLE image_sets (
  id               BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  organization_id  BIGINT NOT NULL,
  name             VARCHAR(80) NOT NULL,
  kind             ENUM('background','wallpaper','screen_saver') NOT NULL,
  status           ENUM('active','paused','archived') NOT NULL DEFAULT 'active',
  screen_types     JSON NOT NULL,                              -- ["bedside","tv","signage"]
  start_date       DATE NULL,                                  -- on its dates a set shows instead of one with none
  end_date         DATE NULL,
  fade_min         INT NOT NULL DEFAULT 5,                     -- 0 = no transition
  as_screen_saver  BOOLEAN NOT NULL DEFAULT FALSE,
  revision         INT NOT NULL DEFAULT 1,
  updated_by       BIGINT NOT NULL,
  updated_at       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY image_sets_org (organization_id, status, kind),
  CHECK (JSON_TYPE(screen_types) = 'ARRAY' AND JSON_LENGTH(screen_types) > 0),
  CHECK (fade_min BETWEEN 0 AND 60),
  CHECK (start_date IS NULL OR end_date IS NULL OR start_date <= end_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE image_set_groups (                                -- no rows = every screen
  image_set_id     BIGINT NOT NULL,
  device_group_id  BIGINT NOT NULL,
  PRIMARY KEY (image_set_id, device_group_id),
  CONSTRAINT fk_isg_set   FOREIGN KEY (image_set_id) REFERENCES image_sets(id) ON DELETE CASCADE,
  CONSTRAINT fk_isg_group FOREIGN KEY (device_group_id) REFERENCES device_groups(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE image_set_images (
  id              BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  image_set_id    BIGINT NOT NULL,
  image_asset_id  BIGINT NOT NULL,
  start_time      VARCHAR(8) NOT NULL,                         -- DayTime: 'HH:MM', a prayer key or 'sunrise'
  end_time        VARCHAR(8) NOT NULL,
  title           JSON NULL,                                   -- LocalizedText; NULL = the usual greeting
  subtitle        JSON NULL,
  sort_order      INT NOT NULL DEFAULT 0,
  KEY ix_image_set_images (image_set_id, sort_order),
  CONSTRAINT fk_isi_set   FOREIGN KEY (image_set_id) REFERENCES image_sets(id) ON DELETE CASCADE,
  CONSTRAINT fk_isi_asset FOREIGN KEY (image_asset_id) REFERENCES media_assets(id),
  CHECK (start_time <> end_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ── Runtime: HIS and visits ────────────────────────────────

CREATE TABLE his_events (
  id                 BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  organization_id    BIGINT NOT NULL,
  message_id         VARCHAR(120) NOT NULL,
  event_code         VARCHAR(8) NOT NULL,
  occurred_at        DATETIME(3) NOT NULL,
  received_at        DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  visit_number       VARCHAR(80) NOT NULL,
  his_location_code  VARCHAR(80) NULL,
  payload            JSON NOT NULL,                            -- HisEvent; patient fields purged after 7 days
  status             ENUM('received','applied','ignored','failed') NOT NULL DEFAULT 'received',
  error              TEXT NULL,
  UNIQUE KEY uq_his_message (organization_id, message_id),     -- idempotency
  KEY his_events_visit (organization_id, visit_number, occurred_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- The current state of each visit, built from its events. One open visit per bed.
CREATE TABLE patient_visits (
  id                     BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  organization_id        BIGINT NOT NULL,
  visit_number           VARCHAR(80) NOT NULL,
  location_id            BIGINT NULL,
  status                 ENUM('admitted','pending_discharge','discharged','cancelled') NOT NULL,
  patient_class          ENUM('IP','OP','ER') NULL,
  patient_first_name     VARCHAR(120) NULL,                    -- shown on that bed's screen only
  patient_display_name   VARCHAR(200) NULL,
  patient_sex            ENUM('M','F','O','U') NULL,           -- PID-8; the {gender} value
  patient_birth_date     DATE NULL,                            -- PID-7; gives the {age} value
  patient_mrn_hash       CHAR(64) NULL,                        -- sha256 + per-hospital salt; never sent to screens
  preferred_language     VARCHAR(8) NULL,
  admitted_at            DATETIME(3) NULL,
  expected_discharge_at  DATETIME(3) NULL,
  discharged_at          DATETIME(3) NULL,
  care_team              JSON NOT NULL DEFAULT (JSON_ARRAY()), -- [{role, name, staff_code}]
  last_event_at          DATETIME(3) NOT NULL,
  updated_at             DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  -- MySQL has no partial index: this column holds the bed only while the visit is open,
  -- and NULLs do not clash in a UNIQUE key, so only one open visit per bed is allowed.
  open_location_id       BIGINT GENERATED ALWAYS AS
                           (IF(status IN ('admitted','pending_discharge'), location_id, NULL)) STORED,
  UNIQUE KEY uq_visit (organization_id, visit_number),
  UNIQUE KEY one_open_visit_per_bed (open_location_id),
  CONSTRAINT fk_visits_location FOREIGN KEY (location_id) REFERENCES locations(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Event times per visit, used for HIS triggers (start = event + offset).
CREATE TABLE visit_milestones (
  visit_id       BIGINT NOT NULL,
  event_code     VARCHAR(8) NOT NULL,
  location_code  VARCHAR(80) NULL,
  occurred_at    DATETIME(3) NOT NULL,
  cancelled      BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (visit_id, event_code, occurred_at),
  CONSTRAINT fk_vm_visit FOREIGN KEY (visit_id) REFERENCES patient_visits(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ── Runtime: plans, delivery, logs ─────────────────────────

-- Cache of built plans. Rebuilt on change; safe to delete (it is rebuilt on the next request).
CREATE TABLE device_plans (
  device_id     BIGINT NOT NULL,
  plan_date     DATE NOT NULL,
  plan_version  INT NOT NULL,
  plan          JSON NOT NULL,                                 -- DayPlan
  generated_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (device_id, plan_date),
  CONSTRAINT fk_dp_device FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Which moments (and revisions) each plan version contained: answers "has device X got moment Y?"
CREATE TABLE device_plan_moments (
  device_id        BIGINT NOT NULL,
  plan_date        DATE NOT NULL,
  plan_version     INT NOT NULL,
  moment_id        BIGINT NOT NULL,
  moment_revision  INT NOT NULL,
  PRIMARY KEY (device_id, plan_date, plan_version, moment_id),
  CONSTRAINT fk_dpm_device FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE,
  CONSTRAINT fk_dpm_moment FOREIGN KEY (moment_id) REFERENCES moments(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE moment_log (
  id               BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  organization_id  BIGINT NOT NULL,
  device_id        BIGINT NOT NULL,
  moment_id        BIGINT NOT NULL,
  format           ENUM('card_16x9','banner_3x1') NOT NULL,
  plan_version     INT NULL,
  action           ENUM('shown','tapped','cta_opened','skipped_quiet_hours','media_failed') NOT NULL,
  `at`             DATETIME(3) NOT NULL,
  duration_ms      INT NULL,
  KEY moment_log_moment_time (moment_id, `at`),
  CONSTRAINT fk_ml_device FOREIGN KEY (device_id) REFERENCES devices(id),
  CONSTRAINT fk_ml_moment FOREIGN KEY (moment_id) REFERENCES moments(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE alerts (
  id               BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  organization_id  BIGINT NOT NULL,
  level            ENUM('info','warning','urgent') NOT NULL,
  title            JSON NOT NULL,
  body             JSON NOT NULL,
  send_at          DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expires_at       DATETIME(3) NULL,
  created_by       BIGINT NOT NULL,
  created_at       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE alert_audiences (
  alert_id     BIGINT NOT NULL,
  target_type  ENUM('all','device_group','device','location') NOT NULL,
  target_id    BIGINT NULL,
  mode         ENUM('include','exclude') NOT NULL DEFAULT 'include',
  KEY ix_alert_audiences (alert_id),
  CONSTRAINT fk_aa_alert FOREIGN KEY (alert_id) REFERENCES alerts(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ── Access rules (enforced by the API; MySQL has no row-level security) ──
-- Give the API its own MySQL user with only SELECT, INSERT, UPDATE, DELETE on these tables.
-- No dashboard, screen or middleware ever connects to MySQL directly.
-- The full rule table is in GUIDE.md section 15.2.

-- ── Retention (run by the nightly jobs, GUIDE.md section 15.3) ──
-- patient_visits: clear patient_* fields 24 h after discharged_at.
-- his_events.payload: strip the patient object after 7 days (keep codes and times).
-- moment_log: delete rows older than 13 months.
