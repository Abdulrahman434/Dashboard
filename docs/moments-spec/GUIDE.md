# CareInn Moments — Developer Guideline v1

Moments are short cards shown on patient screens at the right time: a welcome with the
care team after admission, the next prayer, lunch, a visiting-hours change, "discharge
tomorrow". This guide is the target design for building Moments properly in the
dashboard, the Central Administration portal, the backend and the screen apps.

> The current dashboard and bedside apps are a **proof of concept** running on demo tablets.
> Do not build on their code or copy their data shapes. Build to this guide.
> Nothing here may change or break the running demo.

## 0. Files in this folder

| File | For | What it is |
|---|---|---|
| `GUIDE.md` | People | This guide: concepts, rules, screen design, flows, phases |
| `moments.schema.json` | Machines | JSON Schema 2020-12. **The single source of every data shape.** Generate types from it |
| `openapi.yaml` | Machines | OpenAPI 3.1: every HTTP endpoint (central, hospital, device, HIS) |
| `asyncapi.yaml` | Machines | AsyncAPI 3.1: messages pushed to screens and dashboards |
| `tables.sql` | Machines | PostgreSQL tables, constraints and access rules |
| `api.html` | People | The API rendered as a browsable page (generated from `openapi.yaml`) |
| `guide.html` | People | This guide as one page with drawn screens and diagrams (generated; shown in admin → Documentation) |
| `updates.json` | Both | What changed in each version of this guide, newest first |

When this guide and a machine file disagree, the machine file wins and the guide is fixed.
Change a shape in `moments.schema.json` first, then regenerate types (section 13).
Every change to this guide adds an entry at the top of `updates.json` and rebuilds the page
with `node scripts/build-moments-guide.mjs`.

---

## 1. Words we use

| Word | Meaning |
|---|---|
| **Organization** | A hospital. Every hospital-owned record has `organization_id`. |
| **Screen type** | `careinn15` (bedside tablet) or `tv` (patient-room TV). |
| **Format** | The card's shape: `card_16x9` or `banner_3x1`. |
| **Card layout** | How a card looks (photo, people, countdown, journey, designed). Made by CareInn central. |
| **Card type** | A kind of moment: behaviour + defaults (Care team, Discharge tomorrow, Prayer, Announcement). Made by CareInn central. |
| **Moment** | One card a hospital runs: its text, schedule, priority. Based on one card type. |
| **Placement** | Where a moment shows: one row per (screen type, format), each with its own image and on/off switch. |
| **Audience** | Who sees it: everyone, device groups, single devices or bed locations; include or exclude. |
| **Day plan** | Everything one device shows on one day, built by the server. The device only plays it. |
| **HIS event** | One HL7 ADT event (admit, transfer, discharge…) pushed by the HL7 middleware. |
| **Visit** | One patient stay in one bed, built from HIS events. |

---

## 2. Who does what

```mermaid
flowchart TB
  subgraph Central["CareInn central (Super Admin)"]
    L[Card layouts] --> T[Card types]
    T --> E[Enable per hospital]
  end
  subgraph Hospital["Hospital dashboard"]
    M[Moments<br/>CareInn15 tab · TV tab] --> P[Placements]
    M --> A[Audiences]
    DM[Device Manager<br/>bulk: Add moments] --> A
    PV[Full-day preview]
  end
  subgraph Server["Moments backend"]
    R[Resolver<br/>builds day plans]
    V[Visits from HIS]
  end
  HIS[HL7 middleware] -- POST /his/events --> V
  E --> M
  P & A --> R
  V --> R
  R -- plan.updated --> D[CareInn15 / TV]
  D -- GET plan --> R
  D -- ack + log --> Server
  PV -- POST /preview/day-plan --> R
```

- **Central** owns layouts and card types and decides which hospitals get which card types.
- **Hospitals** create moments from the card types they have, choose screens, formats,
  images, schedule and audience. They never edit layouts or card behaviour beyond the
  card type's `editable_fields`.
- **The server** owns every rule. It builds each device's day plan with **one resolver**.
  The full-day preview calls the same resolver, so the preview and the screen never disagree.
- **Screens** play their plan, rotate cards by a fixed rule (section 6.5), confirm what they
  applied and report what they showed. They do not decide which moments apply.

---

## 3. Screens and formats

| Screen type | Formats | Where it shows |
|---|---|---|
| `careinn15` | `banner_3x1` | Home screen banner |
| `careinn15` | `card_16x9` | Screen-saver card (next to the clock) |
| `tv` | `card_16x9` | TV moment card / full-screen slot |

Both screens are 1920 × 1080. The ratio is the **card's** shape, not the screen's.

<!-- specimen:formats -->

### 3.1 Media

| Format | Recommended | Minimum | Types | Max size |
|---|---|---|---|---|
| `card_16x9` image | 1920 × 1080 | 1280 × 720 | WebP, JPEG, PNG | 1.5 MB |
| `card_16x9` video | 1920 × 1080, H.264, ≤ 30 s, no sound | 1280 × 720 | MP4 | 20 MB |
| `banner_3x1` image | 1800 × 600 | 1200 × 400 | WebP, JPEG, PNG | 800 KB |
| People photo | 600 × 600 | 300 × 300 | WebP, JPEG | 300 KB |

- One upload per ratio. The dashboard crops to the exact ratio in the editor; the server
  rejects images whose ratio is off by more than 1 %.
- No video in `banner_3x1`.
- All media is served from https URLs. A screen never shows a broken image: if media fails
  it shows the card's layout without the picture and logs `media_failed`.

### 3.2 Text

| Field | Limit | Lines |
|---|---|---|
| Title | 40 characters (en / ar / ur each) | 2 in 16:9, 1 in 3:1 |
| Subtitle | 90 characters | 2 in 16:9, 1 in 3:1 |
| Button label | 18 characters | 1 |

- `en` and `ar` are required; `ur` falls back to `en`.
- Arabic and Urdu cards are mirrored (RTL): image focus, text block and button flip sides.
- Text is drawn over the image's lower start corner with the layout's gradient. Keep faces
  and important parts of photos out of the lower 40 % on the start side.
- A 3:1 banner can carry a shorter text in its placement (`content_override`).

---

## 4. Data model

Every shape is in `moments.schema.json`; every table in `tables.sql`.

```mermaid
erDiagram
  card_layouts ||--o{ card_types : "layout_id"
  card_types ||--o{ organization_card_types : "enabled per hospital"
  card_types ||--o{ moments : "card_type_id"
  moments ||--o{ moment_placements : "1 per screen_type+format"
  moments ||--o{ moment_audiences : "who sees it"
  moment_placements }o--o| media_assets : "image / video"
  devices }o--o| locations : "location_id"
  devices ||--o{ device_group_members : ""
  device_groups ||--o{ device_group_members : ""
  locations ||--o| patient_visits : "one open visit per bed"
  patient_visits ||--o{ visit_milestones : "event times"
  his_events }o--|| patient_visits : "builds"
  devices ||--o{ device_plans : "1 per day"
  devices ||--o{ moment_log : "shown / tapped"
```

Rules that matter:

1. **Ids are server-owned numbers.** Clients never invent ids.
2. **One name per thing.** The hospital is always `organization_id`, a device is always
   `serial` (to the outside) / `id` (inside), a group is always `device_groups.id`.
3. **One moment, many placements.** The same moment on CareInn15 and TV is *one* record.
   It shows in both dashboard tabs with an "Also on TV" / "Also on CareInn15" tag. Never copy
   a moment to put it on another screen.
4. **Audiences, not copies.** "Special moment for these 12 devices" is a moment with 12
   `device` audience rows, not 12 moments.
5. **Card type versions.** A moment stores the `card_type_version` it was saved with.
   Publishing a new card type version rebuilds plans; a hospital must re-save a moment
   only if the new version removed a field it used (the dashboard flags it).
6. **Patient data lives only in `patient_visits`** and in the plan of that bed's device.
   Never in a feed shared by many devices, never in logs, never in the dashboard preview.

---

## 5. Field conventions

- snake_case everywhere: JSON, tables, query parameters.
- Times: UTC `Timestamp` (`2027-01-01T07:12:00Z`) for moments in time; `LocalTime` (`09:00`)
  and `LocalDate` (`2027-01-01`) in the hospital's `timezone` for schedules.
- Texts are `LocalizedText` objects (`{ "en": "...", "ar": "..." }`), never separate
  `title_en` / `title_ar` columns.
- Enums are closed lists in the schema. Adding a value = schema change + version bump.
- Lists are paginated: `?page=&page_size=` → `{ count, next, previous, results }`.
- Concurrency: every moment has `revision`; writes send `If-Match`; a stale write gets 409.

---

## 6. Rules

### 6.1 When a moment is a candidate for a device on a date

A moment is a candidate if **all** hold:

1. `status = active`.
2. Its card type is published and enabled for the hospital.
3. It has an `enabled` placement for the device's `screen_type`.
4. The date is within `schedule.start_date … end_date` (open ends allowed) and its weekday
   is in `days_of_week` (empty = every day).
5. The audience matches (6.2).

### 6.2 Audience matching

For device *d* (with its groups and location):

```
matches(row) =
  row.target_type = all
  or (row.target_type = device       and row.target_id = d.id)
  or (row.target_type = device_group and row.target_id in d.group_ids)
  or (row.target_type = location     and row.target_id = d.location_id)

visible = any(include rows match) and not any(exclude rows match)
```

A moment with no audience rows is visible nowhere (the dashboard will not activate it).

### 6.3 Time windows by source

| Source | Window on the day |
|---|---|
| `manual` | All day (or `schedule.time_windows`) |
| `schedule` | Each `schedule.time_windows` entry; a window whose end is before its start runs past midnight |
| `integration` | Each value of the integration for that day, from `before_min` before to `after_min` after (e.g. Dhuhr 12:06 → 12:06–12:26) |
| `his` | From `event + start_offset_min` for `duration_min`, ended early by any `end_events`; only for visits whose `patient_class` is allowed and, if set, events at `location_codes`. `repeat.time_windows` repeat it daily while the visit is open |

All windows are then clipped to the schedule's dates/days, and **quiet hours remove every
window except `critical` ones**.

### 6.4 Building a day plan (server)

```
build_plan(device, date):
  settings   = moment_settings[device.organization_id]
  visit      = open visit at device.location_id (if any)
  items      = []
  for moment in candidates(device, date):
      for placement in moment.placements where screen_type = device.screen_type and enabled:
          for window in windows(moment, date, visit, settings):
              content = fill_tokens(merge(moment.content, placement.content_override), device, visit, settings)
              if content has an unfilled token: skip          # never show {raw_tokens}
              items.append(PlanItem(moment, placement, window, content))
  plan_version = previous + 1 if items differ from the stored plan, else unchanged
  return DayPlan(items sorted by start_at, rotation = settings.rotation, quiet_hours)
```

Rebuild a device's plan when any of these change: a moment it could see, its placements or
audiences, a card type version, the device's location or groups, the hospital's settings,
the visit at its bed, the day (at local midnight). After a rebuild with a new
`plan_version`, send `plan.updated` on the device channel.

### 6.5 Rotation on the screen (the only rule screens apply)

At any moment the screen shows, per format, the items whose window contains *now*:

1. If any `critical` item is active, show only critical items.
2. Otherwise order by: priority (high → normal → low), then **most recently started first**
   (a moment that has just started shows first), then `moment_id`.
3. Show each item for its priority's `rotation` seconds, then the next; loop.
4. A tap pauses rotation while the user is on the card; rotation resumes 30 s after the last touch.
5. A `chime` item plays the chime once, when its window starts, not on every rotation.

The dashboard's full-day preview runs this same rule (it is ~40 lines; ship it in the shared
package, section 13) so preview and screen match second for second.

### 6.6 Tokens and the patient's name

- Text may contain tokens such as `{patient.first_name}` (full list: `TokenKey` in the schema).
- The **server** fills them when it builds a plan. Screens never see raw tokens.
- Patient tokens are filled only for the device at that patient's bed, only while the visit
  is open, and only when `moment_settings.patient_name_on_screen = true`. The hospital has
  accepted showing the name; it still reaches that one screen and nowhere else.
- If a token cannot be filled (no patient in the bed, no nurse assigned), the moment is left
  out of that device's plan. Card types that use patient tokens should also offer a variant
  without them if they must show on empty beds.

---

## 7. HIS messages (the proper way)

### 7.1 Flow

```mermaid
sequenceDiagram
  participant HIS as Hospital HIS
  participant MW as HL7 middleware
  participant API as Moments backend
  participant DB as visits / plans
  participant S as Screen at that bed
  HIS->>MW: HL7 v2 ADT (A01…)
  MW->>MW: parse, map to HisEvent (UTC times, location code)
  MW->>API: POST /his/events (service key, message_id)
  API->>DB: store event (idempotent), update visit + milestones
  API->>DB: rebuild plans of devices at the old and new location
  API-->>MW: 202 accepted
  API->>S: plan.updated (urgent)
  S->>API: GET /devices/{serial}/plan
  S->>API: POST plan-ack
```

- **Push, not polling.** Screens and dashboards never call the HIS or the middleware.
  No HIS key is ever inside an app.
- **Idempotent.** `message_id` repeats are accepted once (unique per hospital).
- **Out of order.** Events are applied in `occurred_at` order per `visit_number`. A late
  event re-applies the visit from its milestones.
- **Unknown location.** A `his_location_code` not in `locations` → 422, logged, visible in
  the admin portal's integration log. The middleware does not retry it.
- **Outage.** The middleware queues and sends `/his/events/batch` when the backend is back.

### 7.2 What each event does

| Event | Visit change | Typical moments affected |
|---|---|---|
| A01 admit / A04 register | Opens a visit at the location | Welcome, Care team (start +2 h) |
| A02 transfer | Moves the visit to the new location (old bed is freed) | Moments follow the patient's new screen; old screen loses patient moments |
| A08 update | Updates names, care team, expected discharge | Re-fills tokens |
| A16 pending discharge | `pending_discharge`, sets expected discharge | Discharge tomorrow / today |
| A25 cancel pending discharge | Back to `admitted` | Ends discharge moments |
| A03 discharge | Closes the visit; bed free | Ends all patient moments on that screen |
| A11 / A12 / A13 cancel admit / transfer / discharge | Reverts the matching change | Undoes the effect above |
| A09 / A10 departing / arriving (with location code, e.g. OR, PACU) | Adds a milestone | Surgery journey steps |

Orders and results (ORM / ORU) are out of v1; they will add milestones the same way.

### 7.3 Other messages to screens

Everything a screen receives goes through **one private channel per device**
(`asyncapi.yaml`): `plan.updated`, `alert` (hospital broadcast pop-up), `message`
(care team → this bed) and `command` (remote control). Messages only announce a change;
content is fetched over HTTPS. A missed message is harmless because the screen also
refetches on start-up, reconnect and local midnight.

---

## 8. Dashboard design

Follow the dashboard's existing design system: reuse its screens and the shared table
pattern; **edits happen inline or in centred pop-ups, never side drawers**; no note banners;
**honest status** — never show success the system did not confirm.

### 8.1 Navigation

```
Sidebar
└─ Moments                         ← its own section
   ├─ CareInn15                    ← tab: moments with a careinn15 placement
   ├─ TV                           ← tab: moments with a tv placement
   └─ Settings                     ← rotation, quiet hours, patient name consent
```

A moment placed on both screens appears in both tabs, tagged "Also on TV" / "Also on
CareInn15". Turning a screen off for a moment (its placement switch) removes it from that tab.

### 8.2 Moments list (each tab)

Shared table pattern: search, column filters, bulk-select checkbox column, row actions.

| Column | Content |
|---|---|
| ☐ | Bulk select |
| Moment | Internal name + card type icon |
| Shows | Schedule in words: "Every day 09:00–21:00", "2 h after admission, 48 h", "At each prayer" |
| Audience | "All screens", "Ward 3A", "12 devices", "Ward 3A except 2 devices" |
| Formats | CareInn15 tab: `3:1` `16:9` chips (filled = on). TV tab: `16:9` |
| Priority | Critical / High / Normal / Low |
| Status | Active switch; Draft / Paused / Archived as a label |
| Delivered | "118 of 120 screens" from `/moments/{id}/delivery`; never "Delivered" before devices confirm |
| ⋯ | Edit, Duplicate, Preview day, Pause, Archive |

Bulk actions: Activate, Pause, Archive, Set priority.

### 8.3 Moment editor (centred pop-up)

<!-- specimen:editor -->
```
┌──────────────────────────── New moment · Announcement ─────────────────────────────┐
│  Content     Schedule     Audience     Screens & images                            │
│ ─────────────────────────────────────────────────────────────────────────────────  │
│  [form for the selected step]            │  Live preview                            │
│                                          │  CareInn15:  ┌───── 3:1 ─────┐          │
│                                          │              └───────────────┘          │
│                                          │              ┌── 16:9 ──┐               │
│                                          │              └──────────┘               │
│                                          │  TV:         ┌── 16:9 ──┐               │
│                                          │              └──────────┘               │
│                                          │  [EN | AR | UR]   [Preview day ▸]       │
│                                  [Cancel]  [Save as draft]  [Save and activate]     │
└────────────────────────────────────────────────────────────────────────────────────┘
```

- **Content:** title, subtitle, button, people: only fields in the card type's
  `editable_fields` are editable; the rest show the card type's value, read-only.
- **Schedule:** dates, days, time windows (or the card type's HIS / integration timing,
  editable only if `trigger_timing` is in `editable_fields`).
- **Audience:** All screens · Device groups · Devices · Beds, each with include / exclude.
- **Screens & images:** a switch per placement. Opened from the CareInn15 tab, the 3:1 and
  16:9 placements are on by default and the TV one off; opened from the TV tab, the reverse.
  Each placement gets its upload + crop at the exact ratio.
- **Live preview:** CareInn15 shows **both 3:1 and 16:9**, TV shows **16:9 only**, rendered
  with the real layout, the hospital's fonts and colours, in the chosen language. Tokens show
  sample values ("Sara").

### 8.4 Full-day preview

Opened from the list (row action), the editor, or a device. A full-width centred pop-up.

<!-- specimen:preview -->
```
┌──────────────────────────────── Preview a day ────────────────────────────────────┐
│ For: (•) Device [R58N12…  ▾]  ( ) Group [Ward 3A ▾]  ( ) All CareInn15            │
│ Date: [Thu 1 Jan 2027 ▾]   Sample patient: [on] admitted yesterday 10:00          │
│                                                                                    │
│   ┌──────── 3:1 ────────┐   ┌──── 16:9 ────┐        (TV: one 16:9 frame)          │
│   │  card at 12:06      │   │              │                                      │
│   └─────────────────────┘   └──────────────┘                                      │
│                                                                                    │
│ ▶ ❚❚   Speed [1 h = 1 s ▾]            12:06                                         │
│ 00 ──── 06 ──── 09 ────── 12 ─|──── 15 ──── 18 ──── 21 ──── 24   ← scrubber        │
│ Care team     ███████████████████████████████████████████                         │
│ Prayer            █      █          █        █      █                              │
│ Visiting hrs            ██████████████████████████                                 │
│ Quiet hours ░░░░░                                               ░░░░░              │
│                                                                                    │
│ ⚠ 15:30–16:00 nothing to show   ⚠ 18:00–18:20 five moments at once                 │
└────────────────────────────────────────────────────────────────────────────────────┘
```

- Calls `POST /preview/day-plan` (same resolver as devices) and runs the rotation rule
  (6.5) on the client to animate.
- Play the whole day fast: speeds 1 h = 1 s (whole day in 24 s), 1 h = 5 s, real time.
  Drag the scrubber to jump. The frames show exactly what the screen would show then.
- One timeline row per moment; quiet hours shaded; the current preview time is a line.
- Warnings from the API: empty periods, crowded periods, quiet-hour overlaps, missing
  media, unfilled tokens.
- Unsaved edits in the editor are previewed through `draft_moments`.
- HIS moments use the **sample patient**, never a real one.

### 8.5 Device Manager: moments per device

<!-- specimen:bulk -->
```
☑ 12 selected   [Add moments ▾]  [Remove moments]  [Move to group]  …
```

- The bulk bar appears as soon as one device is selected (tablets and TVs alike).
- **Add moments** opens a centred pop-up with two choices:
  1. *Add existing moments* — pick from the hospital's active moments (filtered to the
     selected devices' screen types) → `POST /moments/bulk-audience`.
  2. *New moment for these devices* — opens the moment editor with the audience already
     set to the selected devices → `POST /moments`.
- **Remove moments** lists only moments that target those devices individually (device
  audience rows). Moments that reach them through a group or "All screens" are shown
  greyed with "Reaches these devices through Ward 3A"; change those in the moment itself.
- Each device row shows "Moments: 14" (from its current plan) and opens the full-day
  preview for that device.
- Prefer **beds** over devices for patient-room content: a swapped tablet keeps the bed's
  moments. The pop-up offers "Target their beds instead" when all selected devices have a bed.

### 8.6 Central Administration (CareInn Super Admin)

- **Card layouts:** list + editor, formats supported, design tokens, preview in each format.
- **Card types:** list + editor: source and trigger, tokens, editable fields, defaults,
  screens allowed; Draft → Publish (new version) → Retire.
- **Hospitals:** per hospital, a switch per card type (`organization_card_types`).
- **Integration log:** HIS events received per hospital, status (applied / ignored / failed)
  and unknown location codes to fix.

---

## 9. Screen apps (CareInn15 and TV)

1. On start: register/handshake with the device token, subscribe to `devices/{serial}`,
   `GET /devices/{serial}/plan`.
2. On `plan.updated`: fetch now if `urgent`, else within 60 s (spread load); apply; `POST plan-ack`.
3. At 23:00 fetch tomorrow's plan; at local midnight switch to it.
4. Keep the last plan on disk. Offline, keep playing it; never invent content.
5. Pre-load the media of items starting in the next 30 minutes.
6. Batch `moment_log` entries; send every 5 minutes or 50 entries.
7. Render only `layout_key`s the app knows; an unknown layout falls back to `photo` and logs it.

---

## 10. Security and privacy

- No anonymous reads or writes anywhere.
- Four tokens: central, hospital (with `organization_id` and permissions), device (one
  serial), HIS service key (header, never URL).
- Plans are private (`Cache-Control: private, no-store`) and only the device itself can read
  its plan.
- Patient fields: only first name / display name, language, care-team names, admission and
  discharge dates. No MRN on screens (stored hashed), no diagnosis, no results.
- Retention: patient fields cleared 24 h after discharge; HIS payload patient data after
  7 days; logs 13 months.
- Every change in the dashboard is audited (`created_by`, `updated_by`, revision).

---

## 11. Phases and "done" checks

| # | Phase | Done when |
|---|---|---|
| 1 | **Backend core**: tables, central + hospital endpoints, media upload, settings | Every `openapi.yaml` hospital/central operation passes contract tests generated from the spec |
| 2 | **Resolver + day plans**: candidates, audiences, windows, tokens, rotation package, device endpoints, `plan.updated` | Same input → same plan in tests; preview and device plans byte-identical for one device |
| 3 | **Dashboard Moments section**: CareInn15 / TV tabs, editor, live 3:1 + 16:9 previews | A moment on both screens is one record shown in both tabs; TV never offers 3:1 |
| 4 | **Full-day preview** | Whole day plays in 24 s; scrubbing shows the same card the device shows at that time |
| 5 | **Device Manager bulk action** | 12 selected devices → one call → their plans change, delivery count reaches 12 of 12 |
| 6 | **HIS**: `/his/events`, visits, milestones, urgent push | A01 for bed 301-B: within 10 s only that screen shows "Welcome, Sara" two hours later; A03 removes it |
| 7 | **Screen apps** play plans, ack, log, offline | Pull the network: the screen keeps playing; reconnect: it catches up without restart |
| 8 | **Central admin + integration log** | A new card type goes Draft → Published → visible to enabled hospitals only |

---

## 12. Mistakes the proof of concept taught us (do not repeat)

1. **Two rule engines.** The dashboard and the tablet each decided what to show, and they
   disagreed. → One resolver on the server; screens only rotate.
2. **Patient-agnostic HIS.** Screens polled patient data and never saw event codes, so
   "2 h after admission" or "cancel on discharge" could not work. → Push events; keep visits.
3. **Shared feeds.** One feed per hospital, writable from any browser, would leak patient data
   if names were added. → Private per-device plans; no anonymous access.
4. **Many names for one thing.** The hospital and the device group each had several ids and
   names. → One id per thing (section 4).
5. **Copies instead of references.** Designs copied from layout to card type drifted. →
   Card types reference layouts; versions are snapshots.
6. **Status the system had not confirmed.** → Delivery counts come from device acks only.
7. **Secrets in apps and URLs.** → Tokens per device, service keys in headers, nothing in builds.

---

## 13. Using the machine files

- **Types:** generate from `moments.schema.json`
  (e.g. `npx json-schema-to-typescript moments.schema.json` for the React apps,
  `datamodel-codegen` for Python/Django). Do not hand-write the same shapes again.
- **Shared package:** `@careinn/moments-core` = generated types + `rotation()` (6.5) +
  `formatSpec` (3.1, 3.2). Used by the dashboard preview and both screen apps.
- **API docs:** `npx @redocly/cli build-docs openapi.yaml -o api.html`.
- **Guide page:** `node scripts/build-moments-guide.mjs` turns `GUIDE.md` + `updates.json` into `guide.html`.
- **Lint:** `npx @redocly/cli lint openapi.yaml` and `npx @asyncapi/cli validate asyncapi.yaml`.
- **Contract tests:** generate from `openapi.yaml` (e.g. Schemathesis) and run them in CI.
- **Versioning:** URL `/api/moments/v1`. Adding optional fields is allowed in v1; renaming,
  removing or changing meaning needs v2.

---

## 14. Open questions

1. TV moment placement on the TV screen: a corner card over live TV, or a full-screen slot
   between channels? (Affects the TV layout only; the data model is the same.)
2. Bed vs device targeting as the default in Device Manager (section 8.5 recommends beds).
3. Which hospitals send A16 / A09 / A10, and their location codes for OR and PACU.
4. Should hospitals be allowed to create their own card types, or only central? (v1: central only.)
5. Approval step before a moment goes live (editor → approver) — needed in v1?
