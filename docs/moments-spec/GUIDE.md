# CareInn Moments — Developer Guideline v1.7

Moments are short cards shown on patient screens at the right time: a welcome with the
care team after admission, the next prayer, lunch, a visiting-hours change, "discharge
tomorrow". This guide is the target design for building Moments properly in the
dashboard, the Central Administration portal, the backend and the screen apps.

> The current dashboard and bedside apps are a **proof of concept** running on demo tablets.
> Do not build on their code or copy their data shapes. Build to this guide.
> Nothing here may change or break the running demo.
>
> **The pictures in this guide are drawn by the dashboard's own code** (its card and screen
> components and its card types), so they look exactly like the app. Names follow the app:
> CareInn15, TV, Signage; Automatic and Schedule moments; Card colour. Anything the app does
> not have yet is marked **Planned**.

## 0. Files in this folder

| File | For | What it is |
|---|---|---|
| `GUIDE.md` | People | This guide: concepts, rules, screen design, flows, phases |
| `moments.schema.json` | Machines | JSON Schema 2020-12. **The single source of every data shape.** Generate types from it |
| `openapi.yaml` | Machines | OpenAPI 3.1: every HTTP endpoint (central, hospital, device, HIS) |
| `asyncapi.yaml` | Machines | AsyncAPI 3.1: messages pushed to screens and dashboards |
| `tables.mysql.sql` | Machines | MySQL 8 tables and constraints: **the backend database** (section 15) |
| `tables.sql` | Machines | The same tables for PostgreSQL, with row-level security |
| `seed.json` | Machines | Built-in card layouts, card types and the prayer-times Data API, loaded at setup (generated from the dashboard) |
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
| **Screen type** | `bedside` (CareInn15 bedside tablet), `tv` (patient-room TV) or `signage` (corridor and lobby screens). |
| **Format** | The card's shape: `card_16x9` or `banner_3x1`. |
| **Card layout** | How a card looks (photo, people, countdown, journey, designed). Made by CareInn central. |
| **Card type** | A kind of moment: behaviour + defaults (Care team, Discharge tomorrow, Dhuhr prayer, Announcement). Made in admin → Moments Creator. |
| **Moment** | One card a hospital runs: its text, schedule, priority. Based on one card type. |
| **Placement** | Where a moment shows: one row per (screen type, format), each with its own image and on/off switch. |
| **Audience** | Who sees it: everyone, device groups, single devices or bed locations; include or exclude. |
| **Day plan** | Everything one device shows on one day, built by the server. The device only plays it. |
| **HIS event** | One HL7 ADT event (admit, transfer, discharge…) pushed by the HL7 middleware. |
| **Visit** | One patient stay in one bed, built from HIS events. |
| **Data API** | An outside API CareInn calls once a night per site, e.g. prayer times (admin → Third-Party Services → APIs). Its kept values are stored per day; screens never call it. |
| **Condition** | *Only when* in a moment's Schedule: a rule on values, e.g. `{gender} = M`. The moment shows only while it is true, inside its own time, days and dates. |
| **Version** | Planned. Another wording, colour or picture of the same moment for some patients (e.g. the feminine Arabic welcome). |
| **Image set** | Full-screen images through the day: **Backgrounds**, **Wallpapers** or **Screen saver** (6.9). A moment in the dashboard's list, never a card. |
| **Card colour** | Brand or Accent from the hospital's Identity settings, one of the preset colours, or Custom. |

---

## 2. Who does what

```mermaid
flowchart TB
  subgraph Central["CareInn central (Super Admin)"]
    L[Card layouts] --> T[Card types]
    T --> E[Enable per hospital]
  end
  subgraph Hospital["Hospital dashboard"]
    M[Moments<br/>Automatic · Schedule · Preview] --> P[Placements]
    M --> A[Audiences]
    DM[Device Manager<br/>bulk: Add moments] --> A
    PV[Preview tab]
  end
  subgraph Server["Moments backend"]
    R[Resolver<br/>builds day plans]
    V[Visits from HIS]
  end
  HIS[HL7 middleware] -- POST /his/events --> V
  E --> M
  P & A --> R
  V --> R
  R -- plan.updated --> D[CareInn15 / TV / Signage]
  D -- GET plan --> R
  D -- ack + log --> Server
  PV -- POST /preview/day-plan --> R
```

- **Central** owns layouts and card types and decides which hospitals get which card types.
  A hospital may create its own card types only when its agreement allows it; central turns
  that on per hospital (section 8.6).
- **Hospitals** create moments from the card types they have, choose screens, formats,
  images, schedule and audience. They never edit layouts or card behaviour beyond the
  card type's `editable_fields`.
- **The server** owns every rule. It builds each device's day plan with **one resolver**.
  The Preview tab calls the same resolver, so the preview and the screen never disagree.
- **Screens** play their plan, rotate cards by a fixed rule (section 6.5), confirm what they
  applied and report what they showed. They do not decide which moments apply.

---

## 3. Screens and formats

| Screen type | Formats | Where it shows |
|---|---|---|
| `bedside` | `card_16x9` | Screen saver: the card next to the clock |
| `bedside` | `banner_3x1` | Home screen card (Layout 5). With no moment due it shows the hospital's background photo and message (6.9) |
| `tv` | `card_16x9` | Home screen card slot, as on tv.careinn.com |
| `signage` | `card_16x9` | Home screen card slot; no patient, so no patient moments |

Every screen is 1920 × 1080 and every card is drawn at 675 × 380 (16:9). The ratio is the
**card's** shape, not the screen's.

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
- With only one of the two shapes uploaded, the other format uses it, cropped.
- Image sets (6.9): full-screen 1920 × 1080 images, WebP, JPEG or PNG.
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
  image_sets ||--o{ image_set_images : "photos through the day"
  image_sets ||--o{ image_set_groups : "none = every screen"
  media_assets ||--o{ image_set_images : "photo"
  devices ||--o{ device_plans : "1 per day"
  devices ||--o{ moment_log : "shown / tapped"
```

Rules that matter:

1. **Ids are server-owned numbers.** Clients never invent ids.
2. **One name per thing.** The hospital is always `organization_id`, a device is always
   `serial` (to the outside) / `id` (inside), a group is always `device_groups.id`.
3. **One moment, many placements.** The same moment on Bedside, TV and Signage is *one*
   record: one row in the Moments list, its Screens column lists them. Never copy a moment to
   put it on another screen.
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
| `manual_schedule` | One date, from start to end time |
| `recurrence` | Each `schedule.time_windows` entry on the chosen days; a window whose end is before its start runs past midnight |
| `third_party` | The card type's `api_trigger`: the time in `time_var` for that site and day, moved by `offset_min`, for `show_for_min` (Dhuhr 11:37, −10, 20 → 11:27–11:47). Values come from the Data API (6.7) |
| `external_feed` | While the item is in the feed the external API pushes |
| `his` | From `event + start_offset_min` for `duration_min`, ended early by any `end_events`; only for visits whose `patient_class` is allowed and, if set, events at `location_codes`. `repeat.time_windows` repeat it daily while the visit is open |

All windows are then clipped to the schedule's dates/days, and **quiet hours remove every
window except `critical` ones**. Quiet hours are edited in Moments → **Rotation** (start, end,
and an on/off switch); switched off (`quiet_hours: null`), moments show all night.

### 6.4 Building a day plan (server)

```
build_plan(device, date):
  settings   = moment_settings[device.organization_id]
  visit      = open visit at device.location_id (if any)
  items      = []
  for moment in candidates(device, date):
      values  = values_for(device, visit, api_values)                      # {gender}, {age}, {dischargeInDays}, API times…
      if not condition_true(moment.condition, values): continue            # 6.8
      version = first v in moment.variants where condition_true(v.condition, values)
      for placement in moment.placements where screen_type = device.screen_type and enabled:
          for window in windows(moment, date, visit, settings):           # prayer times: 6.7
              content = merge(moment.content, placement.content_override, version.content_override)
              content = fill_tokens(content, device, visit, settings, window)
              if content has an unfilled token: skip          # never show {raw_tokens}
              color   = resolve(version.color or moment.color, hospital identity)   # brand / accent / #hex
              items.append(PlanItem(moment, placement, window, content, color, version.key, moment.chime))
  plan_version = previous + 1 if items differ from the stored plan, else unchanged
  return DayPlan(items sorted by start_at, rotation = settings.rotation, quiet_hours,
                 backgrounds, screen_saver)                           # 6.9
```

Rebuild a device's plan when any of these change: a moment it could see, its placements or
audiences, an image set, a card type version, the device's location or groups, the hospital's settings or
identity colours, the Data API values it uses, the visit at its bed, the day (at local midnight). After a rebuild with a new
`plan_version`, send `plan.updated` on the device channel.

### 6.5 Rotation on the screen (the only rule screens apply)

At any moment the screen shows, per format, the items whose window contains *now*:

1. **A moment that has just started shows first**, at once and for its own turn, whatever the
   priority of the others (Always on included). If two start together, the higher priority goes
   first. After its turn the rotation carries on. Moments already due when the app starts are not new.
2. If any active item's priority is set to **Always on** (`rotation = "always"`; Critical is by
   default), only those items show; the others wait until they end. Several take 60 s each.
3. Otherwise order by priority (critical → high → normal → low), then the latest saved. Show each
   item for its priority's `rotation` seconds, then the next; loop.
4. A tap pauses rotation while the user is on the card; rotation resumes 30 s after the last touch.
5. A `chime` item plays the chime once, when its window starts, not on every rotation.

The dashboard's Preview and Screen schedule tabs run this same rule (it is ~40 lines; ship it in the shared
package, section 13) so preview and screen match second for second.

### 6.6 Tokens and the patient's name

- Text may contain tokens such as `{patientName}`: the same list the editor offers when you
  type `{` (`TokenKey` in the schema).
- The **server** fills them when it builds a plan. The one exception is `{countdown}` ("in 8
  minutes", then "now"), which the screen fills each minute from the item's `countdown_to`.
- Patient tokens are filled only for the device at that patient's bed, only while the visit
  is open, and only when `moment_settings.patient_name_on_screen = true`. The hospital has
  accepted showing the name; it still reaches that one screen and nowhere else.
- If a token cannot be filled (no patient in the bed, no nurse assigned), the moment is left
  out of that device's plan. Card types that use patient tokens should also offer a variant
  without them if they must show on empty beds.
- Prayer cards need no prayer token: each prayer is its own card type, so "Dhuhr prayer" is
  in its text and `{countdown}` counts down to that card's time.

### 6.7 Prayer times (how the data arrives)

The **server** gets the times through a Data API. Screens and the dashboard never call it.

```mermaid
sequenceDiagram
  participant A as api.aladhan.com
  participant J as Server, nightly 00:05
  participant DB as api_values
  participant R as Resolver
  participant S as Screens
  J->>A: per site: its city's coordinates, 7 days ahead
  A-->>J: Fajr 05:10, Sunrise 06:31, Dhuhr 11:37, Asr 14:43 …
  J->>DB: one row per site and day, only the API's variables
  J->>R: values changed? rebuild the plans that use them
  R->>DB: read today's row
  R->>S: plan.updated
  S->>R: GET plan: Dhuhr prayer item with countdown_to 11:37
```

1. **Where the place comes from.** Each site has its default city and country (set when the
   site is made). The city gives `{site.lat}`, `{site.lng}` and `{site.tz}`, so two sites in
   different cities get different times from the same API.
2. **The Data API** (admin → Third-Party Services → APIs, shape `DataApi`): *Prayer times
   (Aladhan)*, `https://api.aladhan.com/v1/timings/{date}?latitude={site.lat}&longitude={site.lng}&method=4`
   (method 4 = Umm al-Qura), 7 days ahead, variables `data.timings.Fajr`, `.Sunrise`, `.Dhuhr`,
   `.Asr`, `.Maghrib`, `.Isha`. **Test** shows the real answer for a chosen site.
3. **Storage.** Every night at 00:05 the server calls each API once per site and keeps only its
   variables (`api_values`, one row per site and day). If the API fails, the stored days keep
   working and the API's *Last fetched* shows the failure; the server never guesses a time.
4. **Card types.** Each prayer is one card type (Fajr prayer … Isha prayer; source *Third party*,
   layout *Full image*, badge *Time*) with `api_trigger` {`api_id` api-aladhan, `time_var`
   `data.timings.Dhuhr`, `offset_min` −10, `show_for_min` 20}. Title "Dhuhr prayer {countdown}".
5. **Any API with a time.** A card type can use any Data API variable whose value is a time
   (`HH:mm`): Sunrise from the same API, or a time from another API. Nothing in the resolver is
   special to prayers.
6. **No athan from Moments.** The athan is played by the screens' own notification code, not by
   a moment. A card may only have the soft chime ("Play a soft chime once when it starts").
7. **Quiet hours** still apply: Fajr at 05:10 inside quiet hours 22:00–06:00 is hidden unless the
   moment is `critical` or the hospital shortens its quiet hours. The Preview tab shows it.

<!-- specimen:data_api -->

**Worked example: one day at the demo hospital (Riyadh).** The stored row and the Dhuhr item
the server puts in each screen's plan (plan times are UTC; Riyadh is UTC+3):

```json
{ "api_id": "api-aladhan", "organization_id": 4, "date": "2027-01-03",
  "values": { "data.timings.Fajr": "05:10", "data.timings.Sunrise": "06:31",
              "data.timings.Dhuhr": "11:37", "data.timings.Asr": "14:43",
              "data.timings.Maghrib": "17:05", "data.timings.Isha": "18:35" } }

{ "moment_id": 8, "format": "card_16x9", "priority": "high",
  "start_at": "2027-01-03T08:27:00Z", "end_at": "2027-01-03T08:47:00Z",
  "countdown_to": "2027-01-03T08:37:00Z", "layout_key": "image_full_dark",
  "color": "#16274D", "chime": true,
  "content": { "title": { "en": "Dhuhr prayer {countdown}", "ar": "صلاة الظهر {countdown}" },
               "subtitle": { "en": "Pray as you are able", "ar": "صلِّ على قدر استطاعتك" } } }
```

<!-- specimen:prayer_day -->

### 6.8 Conditions, versions and colours

**In the dashboard today:** *Only when* on the hospital's scheduled moments, and Card colour.
The bedside screen checks it too. **Planned:** versions, and the server leaving a moment out of a device's plan when its condition is false (points 4–5).

**Every moment has a time.** Start and end time, days, and start and end dates are always set.
A **condition** is added on top, under *Only when* in Schedule, for example `{gender} = M`. It
is not a target: the moment still goes to the screens in Where; the condition decides whether it
shows on each of them **during its time**.

1. **Time and condition, both.** A moment shows only inside its time, days and dates **and**
   while its condition is true. To cover a whole year, set the dates (e.g. 1 Jan – 31 Dec 2027),
   the days (all) and the hours you want (e.g. 00:00 – 11:59); the condition does the rest.
2. **One line, the same everywhere.** Written exactly like the card conditions in
   admin → Moments Creator, and checked by the same rules:
   - values `{name}`: type `{` to pick one (hospital values `{gender}` M / F, `{age}`,
     `{language}`, `{patientClass}`, `{admittedDays}`, `{dischargeInDays}`, `{surgeryToday}`,
     `{room}`…, or a Data API value such as `{data.timings.Dhuhr}`);
   - compare `=` `!=` `>` `<` `>=` `<=`, join `&` (and) `|` (or), group with `( )`;
   - e.g. `{gender} = F & {age} >= 40`, `({dischargeInDays} = 1 | {surgeryToday} = yes) & {language} = ar`.
3. **Missing value = false.** A value the screen doesn't have (no patient, not sent) is empty, so
   a rule on it is false and the moment does not show. A condition that can't be read is false
   too: a broken rule never shows a card by mistake. The editor refuses to save one.
4. **The server decides per device.** A moment with a condition on patient values (`{gender}`,
   `{age}`, `{dischargeInDays}`…) is checked **for each device** against the patient in that
   device's location (its room and bed). If the condition is false, the server **leaves the
   moment out of that device's plan**: it is never sent to that bedside. Moments without a
   condition, or with one that needs no patient value, go to every device in Where as usual.
5. **When the server checks again.** Each time, it re-checks every moment with a condition for
   every device in the patient's location, rebuilds those plans and pushes `plan.updated`:
   - **on admission** (A01, and A02 transfer to the new bed): the patient's values are known;
   - **on any other trigger from o-sense** (A08 update, A03 discharge, A13 cancel, A16, A25…):
     a value may have changed;
   - **nightly** in Tomorrow's plans (15.3), which also turns a new day's `{dischargeInDays}`;
   - **on a manual sync** from the hospital, sent from the dashboard after adding or changing a
     moment.
   Example: Pink October has `{gender} = F`. A male patient is admitted to 301-B: the server
   re-checks and 301-B's plan has no Pink October. He is discharged and a female patient is
   admitted: on her A01 the plan for 301-B gets it.
6. **The bedside checks too.** The screen runs the same condition again with its own patient
   (`{gender}`, `{age}`, `{dischargeInDays}`…) before showing a card or ringing its chime, so a
   moment that reached it before an update never shows to the wrong patient. Values never leave
   the server in logs or the dashboard; religion, nationality and diagnosis are not values, so
   they can never be conditions.
7. **Versions** (planned) use the same one-line condition: the **first** version whose condition
   is true is used, otherwise the moment's own content. A version holds only what differs
   (title, subtitle, button, colour, picture). At most 5 per moment.
8. **Card colour** (`color`): `brand` or `accent` take the hospital's colours from its Identity
   settings; a preset or Custom colour is a fixed `#RRGGBB`. The plan item carries the final
   colour, so screens never look up identity themselves. Changing identity rebuilds plans.

```mermaid
flowchart TB
  A[Moment goes to this screen: Where] --> T{Inside its time,<br/>days and dates?}
  T -- no --> X[Not shown now]
  T -- yes --> B{Only when set?}
  B -- no --> E
  B -- yes --> C{Condition true?<br/>missing value = false}
  C -- no --> X
  C -- yes --> E[First version whose condition is true, else the moment's own content]
  E --> G[Fill values, set colour]
  G --> H[Shown on this screen]
  V[Admission · o-sense trigger · nightly · manual sync] -. re-check per device .-> C
```

<!-- specimen:cond_example -->

### 6.9 Image sets: Backgrounds, Wallpapers and Screen saver

An image set holds full-screen images, each from a **start** to an **end**. Either end is a clock
time, a prayer or **sunrise**; prayers and sunrise follow that day's times for the site (6.7). It
never joins the card rotation, and quiet hours do not hide it.

| Kind | Where it shows |
|---|---|
| Backgrounds | Behind the TV home screen. On CareInn15: in the Layout 5 card when no moment is due, and darkened behind the screen saver clock when no other screen saver is set |
| Wallpapers | The CareInn15 home background |
| Screen saver | Behind the screen saver clock |

<!-- specimen:image_set -->

1. **Which set:** of the active sets for the screen's type and today's date, one for the screen's
   device group wins over one for every screen, then one **with dates** over one with none (so
   National Day replaces the usual photos on its days), then the latest saved.
2. **Which image:** where two overlap, the one that started last. In Backgrounds, a time with no
   image keeps the one before it.
3. **Transition:** Fade (`fade_min`, 5 at first) from the next image's start, or None (`0`). TV.
4. **Message** (Backgrounds): an optional message and second line in English and Arabic. They may
   use `{patientName}`, `{firstName}` and `{room}`, filled by the server under the rules of 6.6.
   With no name to show, screens say "valued guest" / "ضيفنا العزيز". Left empty, screens show the usual greeting (table below).
5. **Screen saver order:** a Screen saver set, then the screen saver uploaded in Wallpaper →
   Configure, then the background photo. *Also use as the screen saver* shows a set's images there
   too, unless a Screen saver set is on.
6. The server works all this out: the day plan carries `backgrounds` and `screen_saver` as ready
   times, images and text. The screen only shows the entry whose time contains *now*.

Usual greetings, when an image has no message:

| From | English | Arabic |
|---|---|---|
| Fajr | Good morning | صباح الخير |
| 12:00 | Have a good day | طاب يومك |
| Maghrib | Good evening | مساء الخير |
| 22:00 | Good night | ليلة سعيدة |
| 00:00 | Sleep well | نومًا هنيئًا |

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
| A08 update | Updates names, sex, birth date, care team, expected discharge | Re-fills tokens; re-checks conditions and versions |
| A16 pending discharge * | `pending_discharge`, sets expected discharge | Discharge tomorrow / today |
| A25 cancel pending discharge | Back to `admitted` | Ends discharge moments |
| A03 discharge | Closes the visit; bed free | Ends all patient moments on that screen |
| A11 / A12 / A13 cancel admit / transfer / discharge | Reverts the matching change | Undoes the effect above |
| A09 / A10 departing / arriving * (with location code, e.g. OR, PACU) | Adds a milestone | Surgery journey steps |

\* No hospital sends A16, A09 or A10 today. Build and test them anyway; they stay in the
code for when a hospital does. OR and PACU codes are set per hospital in its location mapping.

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
Content Manager
└─ Moments                         ← its own page
   ├─ Automatic moments            ← tab: HIS, Data API and feed moments
   ├─ Schedule moments             ← tab: recurring and one-time moments
   ├─ Screen schedule              ← tab: what one screen shows, minute by minute, on one day
   ├─ Preview                      ← tab: the real screen at any time, with why each moment shows
   └─ Rotation                     ← button: rotation, quiet hours, patient name consent
```

One moment on several screens is **one row**; its Screens column lists them and the Screen
filter narrows the list.

### 8.2 Moments list (each tab)

Shared table pattern: search, filters (Source, Screen, Status), bulk-select checkbox column.

<!-- specimen:list -->

| Column | Content |
|---|---|
| ☐ | Bulk select |
| Preview | The real card, small |
| Moment | Name in English and Arabic |
| When it shows | In words: "Every day 10:00–22:00", "The day before a planned discharge, for 24 h", "10 min before Dhuhr, for 20 min" |
| Groups | "All screens", "Ward 4A" |
| Screens | CareInn15, TV, Signage |
| Priority | Low / Medium / High / Critical, changed in the row |
| On | Switch |

When it shows ends with the condition, e.g. "Daily, 09:00 – 20:00 · only when {gender} = M".
Planned: a Delivered column ("118 of 120 screens", from device acks only).

### 8.3 Moment editor (centred pop-up)

<!-- specimen:editor -->

The real editor: left, the **On** switch and four sections that open and close; right, the
**Card colour** picker and the live preview.

- **Content:** Title and Subtitle in English and Arabic (type `{` to add a value), Badge (None,
  Card name, Today, Event date, Time) and Action. Only fields in the card type's
  `editable_fields` can be changed.
- **Images:** two shapes, 16:9 (screen saver and TV) and 3:1 (Layout 5 home card), one or both; an
  image of another shape opens a crop step.
- **Image sets** (Backgrounds, Wallpapers, Screen saver) open the same editor with a strip of the
  day's coverage, then one row per image: picture, Start, End and, for Backgrounds and Wallpapers,
  Message and Second line; then the transition and *Also use as the screen saver* (6.9).
- **Schedule:** time range, "Play a soft chime once when it starts", days, start and end date,
  and **Only when** (a checkbox; ticked, an outlined box opens with the Condition line, typed like
  the card conditions in Moments Creator). For automatic moments the card type's timing shows
  instead.
- **Where:** Screens (CareInn15, TV, Signage), Groups (none selected = all screens), Priority.
- **Rotation** (button on the page): how long each priority stays on screen (minutes, or Always on), and **Quiet hours**
  (on/off switch, start and end time). While on, no moments and no chime from start to end.
- **Card colour:** Brand · Accent · four preset colours · Custom.
- **Preview:** EN / AR, CareInn15 / TV / Signage, Screen / Card, drawn with the real layout and the
  hospital's colours.

<!-- specimen:conditions -->

**Planned addition to the same editor**

- **Versions** (in Content): tabs **Everyone · Female patients · + Add version**. A version
  starts with *Applies when* (a condition line), then only the fields that differ; empty fields
  show the Everyone text in grey. Each version can have its own Card colour.

<!-- specimen:variants -->

### 8.4 Preview tab

<!-- specimen:preview -->

- **Screen:** CareInn15 / TV / Signage, English / Arabic, time, day and ward.
- **Patient:** a sample situation (Admitted, Discharge planned, Discharge cancelled,
  Discharged), sample **Gender** (M / F) and **Age**, and surgery journey; never a real patient.
  A moment whose condition is false says so in Why ("Only when {gender} = M: not true for this
  patient"); one outside its dates says "Outside its dates".
- The real screen at that time, and a table of every moment: **On screen** (Showing, Queued,
  Not shown) and **Why**.
- Target design: the server's `POST /preview/day-plan` gives this answer (same resolver as the
  devices), and a timeline plays the whole day fast (1 h = 1 s) with a scrubber.

**Screen schedule tab.** Pick one CareInn15 screen (or the web version, which shows every moment)
and a date. It shows a 24-hour bar coloured by priority, the periods with the reason (new, taking
turns, Always on, quiet hours, nothing due) and chimes, then the moments that are not on a
timetable and why: waiting for a HIS event, for other device groups, or depending on the patient.
Target design: `POST /preview/day-plan` answers it, so it is the plan the device really gets.

### 8.5 Device Manager: moments per device (planned)

<!-- specimen:bulk -->

- The bulk bar appears as soon as one device is selected (tablets, TVs and signage alike).
- **Add moments** opens a centred pop-up with two choices:
  1. *Add existing moments* — pick from the hospital's moments for the selected screens
     → `POST /moments/bulk-audience`.
  2. *New moment for these devices* — opens the moment editor with Where already set to the
     selected devices → `POST /moments`.
- **Remove moments** lists only moments that target those devices individually. Moments that
  reach them through a group or "All screens" show greyed with "Reaches these devices through
  Ward 4A"; change those in the moment itself.
- **Devices are the default target.** A device keeps its location, so targeting the device is
  enough; there is no separate bed targeting in this pop-up.

### 8.6 Central Administration (CareInn Super Admin)

- **Card layouts:** list + editor, formats supported, design tokens, preview in each format.
- **Card types:** list + editor: source and trigger, tokens, editable fields, defaults,
  screens allowed; Draft → Publish (new version) → Retire.
- **Hospitals:** per hospital, a switch per card type (`organization_card_types`), and a switch
  that lets the hospital create its own card types when its agreement allows it (off by default).
- **APIs** (Third-Party Services → APIs): the Data APIs, their variables and *Last fetched*.
- **Integration log:** HIS events received per hospital, status (applied / ignored / failed)
  and unknown location codes to fix.
- **No approval step.** A moment goes live when it is saved and switched on; the audit log
  (who changed what, when) is enough.

---

## 9. Screen apps (Bedside, TV and Signage)

1. On start: register/handshake with the device token, subscribe to `devices/{serial}`,
   `GET /devices/{serial}/plan`.
2. On `plan.updated`: fetch now if `urgent`, else within 60 s (spread load); apply; `POST plan-ack`.
3. At 23:00 fetch tomorrow's plan; at local midnight switch to it.
4. Keep the last plan on disk. Offline, keep playing it; never invent content.
5. Show `backgrounds` and `screen_saver` from the plan (6.9); empty = the app's built-in photo.
   Pre-load the media of items and images starting in the next 30 minutes.
6. Batch `moment_log` entries; send every 5 minutes or 50 entries.
7. Render only `layout_key`s the app knows; an unknown layout falls back to `image_full_dark` and logs it.
8. Play no athan for a moment. The athan belongs to the screen's notification code.

---

## 10. Security and privacy

- No anonymous reads or writes anywhere.
- Four tokens: central, hospital (with `organization_id` and permissions), device (one
  serial), HIS service key (header, never URL).
- Plans are private (`Cache-Control: private, no-store`) and only the device itself can read
  its plan.
- Patient fields: only first name / display name, language, care-team names, admission and
  discharge dates. No MRN on screens (stored hashed), no diagnosis, no results.
- `{gender}` and `{age}` (from sex and birth date) are read by the server for conditions and
  versions only. They never reach a screen, the dashboard, a preview or a log; screens do not
  log which version they showed.
- Retention: patient fields cleared 24 h after discharge; HIS payload patient data after
  7 days; logs 13 months.
- Every change in the dashboard is audited (`created_by`, `updated_by`, revision).

---

## 11. Phases and "done" checks

| # | Phase | Done when |
|---|---|---|
| 1 | **Backend core**: tables, central + hospital endpoints, media upload, settings | Every `openapi.yaml` hospital/central operation passes contract tests generated from the spec |
| 2 | **Resolver + day plans**: candidates, audiences, windows, tokens, rotation package, device endpoints, `plan.updated` | Same input → same plan in tests; preview and device plans byte-identical for one device |
| 3 | **Dashboard Moments page**: Automatic / Schedule / Preview tabs, editor, live preview | A moment on two screens is one row; TV and Signage never offer 3:1 |
| 4 | **Preview tab on the server's resolver** | Whole day plays in 24 s; scrubbing shows the same card the device shows at that time |
| 5 | **Device Manager bulk action** | 12 selected devices → one call → their plans change, delivery count reaches 12 of 12 |
| 6 | **HIS**: `/his/events`, visits, milestones, urgent push | A01 for bed 301-B: within 10 s only that screen shows "Welcome, Sara" two hours later; A03 removes it |
| 7 | **Screen apps** play plans, ack, log, offline | Pull the network: the screen keeps playing; reconnect: it catches up without restart |
| 8 | **Central admin + integration log** | A new card type goes Draft → Published → visible to enabled hospitals only |
| 9 | **Data APIs and prayer times** | Two sites in different cities get their own times; changing an API's URL refetches its 7 days and moves the windows on every screen; a card type on Sunrise works like one on Dhuhr |
| 10 | **Conditions and versions** | A moment with `{gender} = M` shows only where the value is M and only inside its time, days and dates; an A08 changing the value shows or hides it within 10 s; a missing value or a broken condition never shows it |
| 11 | **Image sets** | Sunrise and prayer times move the photos each day; a set with dates replaces the usual one on its days only; a TV-only set never becomes the CareInn15 wallpaper |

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

## 14. Decisions (were open questions)

| # | Question | Decision |
|---|---|---|
| 1 | TV moment placement | Follow tv.careinn.com: the home screen card slot (section 3). |
| 2 | Bed or device targeting by default | Devices. A device keeps its location (8.5). |
| 3 | Which hospitals send A16 / A09 / A10 | None yet. Keep them in the code and tests (7.2). |
| 4 | Hospital-made card types | Central makes them; a hospital may when its agreement allows (8.6). |
| 5 | Approval step before going live | Not needed; the audit log is enough (8.6). |
| 6 | Athan on TV or Bedside | No athan from Moments on any screen; the notification code plays it (6.7). |
| 7 | Prayer times source | Each site's city and country, through the Aladhan Data API; Sunrise added; any API time can drive a card (6.7). |

---

## 15. Backend

What the backend team builds, in order. The database is **MySQL 8**; the same tables exist for
PostgreSQL. Setup is assisted by Claude through the `moments-backend-setup` skill (15.4).

### 15.1 Database

Use `tables.mysql.sql` (MySQL 8.0.16 or later, InnoDB, utf8mb4). `tables.sql` holds the same 23
tables for PostgreSQL. Table and column names are the same in both and match `moments.schema.json`.

| Topic | MySQL 8 (`tables.mysql.sql`) | PostgreSQL (`tables.sql`) |
|---|---|---|
| Fixed lists (screen type, priority…) | `ENUM(...)` on the column | Shared `create type` enums |
| Texts, schedules, triggers, lists | `JSON`, checked with `JSON_TYPE` / `JSON_LENGTH` | `jsonb`, arrays |
| Times | `DATETIME(3)`, always UTC; the API converts to the hospital's timezone | `timestamptz` |
| One open visit per bed | Generated column `open_location_id` + `UNIQUE` | Partial unique index |
| Who can see which rows | **The API only** (15.2); MySQL has no row-level security | Row-level security as well as the API |
| Words to quote | `` `key` ``, `` `values` ``, `` `date` ``, `` `at` `` | none |

If the backend uses an ORM, generate its models and first migration from `tables.mysql.sql`
with the same names; do not hand-design new ones.

### 15.2 Who reads and writes each table

Every query a hospital user makes is filtered by the `organization_id` in their token. No
dashboard, screen or middleware connects to the database directly; only the API does, with its
own database user.

| Tables | Hospital users | CareInn central | Devices | HL7 middleware | Server jobs |
|---|---|---|---|---|---|
| `card_layouts`, `card_types`, `card_type_versions` | Read (published, enabled) | Read and write | — | — | Read |
| `organization_card_types` | Read own | Read and write | — | — | Read |
| `data_apis` | — | Read and write | — | — | Read |
| `api_values` | Read own | Read | — | — | Write |
| `moment_settings` | Read and write own (not `can_create_card_types`) | Read and write | — | — | Read |
| `moments`, `moment_placements`, `moment_audiences` | Read and write own (`moments.edit`) | Read | — | — | Read |
| `locations`, `devices`, `device_groups`, `device_group_members` | Read and write own | Read | Own row: `last_seen_at`, acks | — | Read |
| `image_sets`, `image_set_groups`, `image_set_images` | Read and write own (`moments.edit`) | Read | — | — | Read |
| `media_assets` | Read and write own; read central | Read and write | — | — | Read |
| `his_events` | — | Read (integration log) | — | Insert only, through `POST /his/events` | Read and write |
| `patient_visits`, `visit_milestones` | — | — | — | — | Read and write |
| `device_plans`, `device_plan_moments` | Read counts only (delivery) | Read counts | Own plan only, through `GET plan` | — | Write |
| `moment_log` | Read own (reports) | Read | Insert own, through `POST log` | — | Delete old rows |
| `alerts`, `alert_audiences` | Read and write own | Read | Through their plan channel | — | Read |

Patient tables are server-only: no hospital user, preview or report reads `patient_visits`.

### 15.3 Scheduled jobs

All times are the site's local time. Each job logs its run; a failed run shows in admin.

| Job | When | What it does | If it fails |
|---|---|---|---|
| Data API fetch | 00:05 | For each Data API and each site: fill the URL from the site (`{site.lat}`, `{site.lng}`, `{date}`…), call it for the API's `days` ahead, keep only its variables, upsert `api_values`; rebuild plans that use a changed value | Stored days keep working; *Last fetched* shows the error; retry at 01:05 and 02:05 |
| Tomorrow's plans | 22:30 | Build every device's plan for tomorrow (6.4), so screens can fetch it at 23:00 (section 9). Re-checks every moment's condition per device against the patient in that location (6.8) | Screens keep today's plan and fetch again after midnight |
| Retention | 03:00 | Clear `patient_*` fields 24 h after discharge; strip patient data from `his_events.payload` after 7 days; delete `moment_log` rows older than 13 months | Runs again next night; nothing is shown on screens meanwhile |

Everything else is event-driven, not a job: a saved moment, a changed setting or an HIS event
rebuilds the affected plans at once and sends `plan.updated`. For conditions (6.8):

| Trigger | Devices re-checked |
|---|---|
| Admission (A01) or transfer (A02) from o-sense | Every device in the patient's new location |
| Any other o-sense message for an open visit (A08, A03, A13, A16, A25…) | Every device in that patient's location |
| Tomorrow's plans, 22:30 | Every device |
| Manual sync from the hospital (dashboard, after adding or changing a moment) | Every device the moment's Where reaches |

### 15.4 Setup, assisted by Claude

Do the first setup with Claude Code, from the dashboard repository:

```
claude
/moments-backend-setup
```

The skill asks which database and environment, then walks through each step, shows every
command before it runs and checks the result:

1. Creates the 23 tables (`tables.mysql.sql`, or a migration generated from it).
2. Loads `seed.json`: the card layouts and the 11 built-in card types (Care team, Discharge
   tomorrow, Surgery journey, Meal, Announcement, City events, and the five prayer cards), and
   the **Prayer times (Aladhan)** Data API with Fajr, Sunrise, Dhuhr, Asr, Maghrib and Isha.
3. Enables the card types for each hospital and sets each site's city and country.
4. Creates the **prayer moments, on by default**: five active moments per hospital, on Bedside,
   TV and Signage, for all screens. Other card types are enabled but have no moment until the
   hospital switches them on.
5. Runs the first prayer-times fetch for one site and shows the times to compare.

The skill never asks for a password in the chat and asks before every write.
`seed.json` is rebuilt from the dashboard's card types each time the guide is built, so the
backend starts with exactly what the dashboard shows.

### 15.5 Build order

| # | Build | Done when |
|---|---|---|
| 1 | Tables and seed (15.4) | The skill's checks all pass |
| 2 | Central and hospital endpoints (`openapi.yaml`), with the access rules in 15.2 | Contract tests pass; a hospital token never sees another hospital's rows |
| 3 | Data API job (15.3) | Two sites in different cities have different times for 7 days |
| 4 | Resolver and day plans (6.1–6.6), shared rotation package (13) | Same input → same plan; preview and device plan identical |
| 5 | Device endpoints and `plan.updated` (`asyncapi.yaml`) | A saved moment reaches its screens within 60 s, urgent ones within 10 s |
| 6 | HIS intake (section 7), visits and milestones | A01 at bed 301-B gives that screen the Care team card 2 h later; A03 removes it |
| 7 | Retention job and logs | Rows past their age are gone the next morning |
