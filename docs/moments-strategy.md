# Moments — strategy

Moments are the cards that appear on the patient's home screen at the right point of the stay, for example
"Meet your care team" on admission or "Your discharge is tomorrow" the day before discharge. They run on the
bedside terminal and the patient TV, and selected ones on signage.

This document is the plan for the full cycle. The data model is the one in `docs/moments-schema.html`;
this file explains how the pieces work together and what each screen and device does.

## 1. The cycle

```
CareInn (admin portal)                      Hospital (dashboard.careinn.com)             Screens (bedside, TV, signage)
─────────────────────                      ────────────────────────────────             ──────────────────────────────
1. Design a card type  ──publish──▶        3. Sees it under Automatic or Scheduled       5. Ask for the moments of this
   (layout, fields, trigger,                  moments                                       device, patient and time
    platforms, editable fields)            4. Switches it on, sets wards, screens,        6. Show one card at a time,
2. Map it per hospital                        priority, own wording; or creates a            highest priority first
   (available, HIS event codes,               scheduled moment                            7. Log shown / tapped / dismissed
    ward rules, nurse fallback)                                                           8. Logs flow back as performance
```

- **CareInn owns the logic.** HIS events, HL7 codes, trigger rules, layouts and the list of fields a hospital may
  change are set in the admin portal under **Moments Creator**. A hospital never sees an HL7 code.
- **The hospital owns the switch and the words.** In **Content Manager → Moments** it turns automatic moments on or
  off, limits them to wards and screens, sets priority and edits the text it is allowed to edit. It creates its own
  scheduled moments (meals, visiting hours, announcements) from the scheduled card types CareInn published for it.
- **Screens only render.** A device never decides business rules on its own beyond the time window and
  dismissals; it renders what the resolver returns.

## 2. Admin portal — Moments Creator

Three tabs:

| Tab | Table | What it does |
|---|---|---|
| Card types | `card_types` | Design the card: names (EN/AR/UR), category (automatic / scheduled), source (HIS, Adhan, external feed, schedule, recurrence), layout, default text, image, call to action, trigger or default timing, journey steps, allowed platforms, fields the hospital may edit. Draft → Publish (version goes up on every publish). Live preview on TV and bedside, in each language. |
| Hospital mapping | `hospital_integrations` | Per hospital and card type: available or not, HIS event mapping overrides (e.g. `recovery → A10:PACU`), ward codes and patient classes, nurse fallback when the HIS does not send the event, integration notes. Only available rows reach the hospital. |
| External feeds | `external_feeds` | Outside sources (e.g. tourism events) that create items for a card type. The webhook secret is write-only. |

Rules enforced in the creator:
- Personal cards (source HIS) cannot be allowed on signage.
- A card type that hospitals use cannot be deleted; it can be unpublished.
- Unpublishing removes it from every hospital CMS immediately; moments keep their settings and come back on republish.

## 3. Hospital dashboard — Moments

Under **Content Manager → Moments**, four tabs:

1. **Automatic moments**: ready-made cards (HIS, Adhan, feeds). One row per available card type. On/off,
   priority, wards, screens and the wording the card type allows. The "When it shows" column is plain words
   ("The day before a planned discharge, until the patient leaves").
2. **Scheduled moments**: created by the hospital from scheduled card types. Time, days of the week, date range,
   minutes before / after, max per day, wards, screens, priority, wording.
3. **Settings** (`moment_settings`): Adhan city and method, quiet hours, default display time, signage master switch.
4. **Preview**: a simulator. Pick screen, language, time, ward and patient situation (admitted, discharge planned,
   in surgery, …) and see exactly which card each screen would show, which ones queue behind it and why every other
   moment is not showing (switched off, other ward, quiet hours, waiting for the HIS event, …). Pressing OK on the
   preview dismisses the card and shows the next one, as on the TV.

## 4. Card layouts

All cards are designed on the 1920 × 1080 home screen in a **675 × 380 slot** (the left card area on the TV home
screen; mirrored to the right in English). The same component draws them in the admin, the dashboard and later the
devices.

| Layout | Use | Seen on the TV |
|---|---|---|
| `people` | Care team: brand panel with up to 2 photos, name and role from the HIS; text side with title, subtitle, action | "تعرّف على فريق رعايتك" |
| `image-full-dark` | Full photo with dark gradient and a badge: event date, today, prayer time (moon + "2:43 العصر") or scheduled time | "موعد خروجك غدًا بإذن الله", "صلاة العصر بعد 13 دقيقة", lunch |
| `image-left-gradient` | Photo on the left fading into the dark panel, text on the right | Events from feeds |
| `countdown` | Brand panel with a large countdown | Available, not used by the default cards |
| `journey-stepper` | Steps with the current one highlighted | Surgery journey for the family |

Common parts: title (≤ 2 lines), subtitle (≤ 2 lines), call to action. On the TV the action is the **OK** key
chip with a label ("OK إقامتي"); on the bedside it is a touch button. Arabic and Urdu cards are right-to-left.
Brand colour comes from the hospital theme; text sizes and spacing are fixed by the layout so every hospital's cards
look the same.

**Tokens** keep patient data out of the CMS: `{patientName}`, `{doctorName}`, `{nurseName}`, `{room}`,
`{dischargeDate}`, `{prayer}`, `{minutes}`. They are filled on the device from live HIS data.

## 5. When a card shows (resolver)

The same rules run in the dashboard preview today and on the server / device later:

1. Card type published, available for the hospital, moment switched on.
2. Screen is in the moment's platforms (and in the card type's allowed platforms; signage needs the master switch).
3. Ward matches (empty = all wards); patient class matches the trigger conditions.
4. Not inside quiet hours.
5. By source:
   - **HIS**: the trigger event is active for this patient (after the delay), no cancel event since, period not over
     (`until_event`, `duration` or `once`). Journey cards follow `journey_status`; without HIS events the nurse sets
     the step (fallback `nurse`).
   - **Adhan**: from *show before* minutes until *show for* minutes after the prayer time (from the Aladhan API,
     cached daily).
   - **Scheduled**: date range, day of the week, and the window *time − before … time + for*; *max per day*.
6. Not dismissed (OK / tapped) by this patient in this period.

Order: priority (high → normal → low), then the most specific trigger (HIS before schedule), then the newest.
**One card on screen at a time.** Others queue and rotate every 15 s; a high-priority card interrupts the rotation.

## 6. Delivery to devices (next phase)

```
GET  /moments/v1/device/{serial}?lang=ar&platform=tv        → resolved cards, tokens already filled, valid_until
POST /moments/v1/log   { moment_id, device_id, platform, action: shown|tapped|dismissed, at }
WS   careinn-devices:<site>  event "moments-changed"         → device refetches
```

- The server resolves (it has HIS events and patient data). The device caches the last answer and, offline, keeps
  showing cached cards until `valid_until`, and keeps its own time-window checks (prayer, meals).
- Images are delivered through the existing image proxy (`proxyImageUrl` / Android bridge base64).
- Bedside (`Redesign Bedside Screen UI`) and TV app each add one `MomentCard` renderer that follows section 4.
  Nothing else on the device needs to know about card types.

## 7. Privacy

- The CMS stores no patient data: names and care team come from the HIS at display time through tokens.
- `journey_status` keeps the encounter reference only, never the name.
- `moment_log` keeps moment, device, platform, action and time; reporting is aggregated per moment.
- Personal cards are blocked on signage at card-type level and again by the signage master switch.

## 8. Measuring

From `moment_log`: shown, tapped (OK / touch), dismissed, per moment, ward and screen. The dashboard shows them as
columns once devices report; until then it shows nothing rather than invented numbers.

## 9. Delivery plan

| Phase | Scope | Status |
|---|---|---|
| 1 | Admin Moments Creator (card types, hospital mapping, feeds), hospital Moments (automatic, scheduled, settings, preview), shared card renderer and resolver — localStorage, `TODO(backend)` | Built in this release |
| 2 | Backend tables (schema doc), API above, HIS listener writing events / `journey_status`, Aladhan cache | Next |
| 3 | Bedside and TV renderers, fetch + cache + rotation, OK / touch actions, logging | Next |
| 4 | Performance columns in the dashboard from `moment_log`, external feeds sync | Later |

## 10. Open questions

- Which HIS events each pilot hospital actually sends (fills `hospital_integrations`).
- Who approves hospital wording before it goes live (currently: whoever can edit Moments).
- Rotation time and whether a card may show on top of video playback on the TV.
