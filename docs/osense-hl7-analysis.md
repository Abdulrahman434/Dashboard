# O-Sense HL7 intake: architecture analysis (Phase 1, read-only)

Source: `o-sense-api-main/hl7_sdk` (reference copy, not modified). All paths below are relative to `hl7_sdk/`.
"VERIFIED" = seen in code. Anything inside terminal-api is EXTERNAL and not assumed.

## 1. Message lifecycle

| Step | Where | What happens |
|---|---|---|
| Receive | MLLP (PMSLink TCP servers), PMS FIAS, `POST /hl7/json_to_hl7/`, `POST /hl7/hl7_message/` | All entry points call `Accept_Inbound_HL7_Message` (docstring, `HL7_Message/domain/application/usecases/accept_inbound_hl7_message.py`). |
| Dedupe + store | `accept_inbound_hl7_message.py: _accept_hl7_message` | Under `intake_lock`, looks up same content hash within `INTAKE_DEDUPE_SECONDS = 120`; if found, returns existing row, `created=False`, not queued. Else `Create_HL7_Message._inbound_hl7_message(source)` stores it. Storage failure raises, so the entry point answers with an error and the sender resends. |
| ACK to sender | entry point (MLLP ACK builder `commonMiddleware/manager/hl7_ack.py`; MSH-10 via `hl7_parser.extract_msh10_message_control_id`, MSH-3..6 via `extract_msh_field`) | ACK is given after storage, before processing. Rejection ACKs (AR) are written later by the worker as log rows (`Process_Inbound_HL7_Message._reject_hl7_message`). |
| Queue | `HL7_Message/manager/inbound_queue.py: enqueue` | `WORKERS = 4` daemon threads, one `queue.Queue` each. Queue chosen by `zlib.crc32(MRN) % 4` (`queue_of`). MRN from `terminal_location.extract_patient_id`. |
| Worker | `inbound_queue._worker -> _run_item -> _process` | `close_old_connections()`, builds `Process_Inbound_HL7_Message`, calls `_location_answer()`, then `_fanout(...)` (CareConnect, CareSuite, optional PMSLink, each in its own thread), then `_send_to_careinn()` in the worker. Resends (`enqueue_resend`) go to the same queue and only to CareInn (`Resend_HL7_Message.deliver`). |
| Parse type | `process_inbound_hl7_message.py: __init__` | `terminal_location.message_type` (MSH-9.1/9.2 via hl7apy) and `location_query` (PV1-3 + MRN). |
| Location check | `Process_Inbound_HL7_Message._location_answer` -> `terminal_location.ask_organizations` / `combine` | Only for ADT, not A03/A08/A31 (`UNASKED_EVENTS`), and only when `VERIFY_DEVICE_LOCATION` (+ a vendor integration flag or the CareInn gate). EXTERNAL call to terminal-api `GET .../location_exists/`. |
| Full parse | `Get_HL7_Message_Payload._payload` (`get_hl7_message_payload.py`) | `HL7Parser().parse` (hl7apy, `\n`->`\r`, `find_groups=True`; raises `ValueError("invalid hl7 message")`) then `SegmentManager(...).segments_manager(ALL_SEGMENT_ATTRIBUTES)`. |
| Event resolve | `commonMiddleware/vendors/adt_event_resolver.py` | Used by CareConnect/CareSuite only (not CareInn). See section 6. |
| CareInn delivery | `careinn.plan_careinn` + `careinn.send_to_careinn` | Per-organization POST of a JSON envelope (section 3) to `TERMINAL_API` + org apikey. Not retried on failure; unreachable -> "failed" answer row (`_careinn_unreachable`). Unparseable -> AR "Message could not be parsed: ..." (outcome failed). No org has location -> AR "Location not found ..." (outcome skipped). |

Gating flags seen: `CAREINN_INTEGRATION`, `CARECONNECT_INTEGRATION`, `CARESUITE_INTEGRATION`, `VERIFY_DEVICE_LOCATION`, `VERIFY_DEVICE_LOCATION_URL`, `TERMINAL_API`, `TERMINAL_API_CONNECT_TIMEOUT` (5), `TERMINAL_API_READ_TIMEOUT` (30).

## 2. Field mapping matrix (Segments parser + serializers)

Parsers: `Segments/domain/application/usecases/segments/*.py`. Serializers: `Segments/serializers/**`. Payload key = serializer field name.

### PID (`PID_patient_identification.py`, `PIDPatientIdentificationSerializer`)
| HL7 | Payload property | Status |
|---|---|---|
| PID-2 / PID-3.1 (per MRN_SOURCE) | `pid_mrn` (string); also `pid_patient_id.id_number` = MRN | VERIFIED |
| PID-3 | `pid_patient_identifier_list` (IDSerializer, single, not a list) | VERIFIED |
| PID-5.1 / 5.2 / 5.3 | `pid_patient_name.family_name` / `.given_name` / `.second_and_further_given_names_or_initials_thereof` (+ suffix, preffix, degree, name_type_code, name_representation_code) | VERIFIED |
| PID-7.1 | `pid_date_time_of_birth.time` (raw HL7 TS string) | VERIFIED |
| PID-8 | `pid_administrative_sex` (raw string) | VERIFIED |
| PID-15.1..6 | `pid_primary_language.identifier` / `.text` / ... | VERIFIED |
| PID-11, 13, 14, 16, 17, 18, 19, 26, 28, 29 | `pid_patient_address`, `pid_phone_number_home`, `pid_phone_number_business`, `pid_marital_status`, `pid_religion`, `pid_patient_account_number`, `pid_SSN_number_patient`, `pid_citizenship`, `pid_nationality`, `pid_patient_death_date_and_time` | VERIFIED |

### PV1 (`PV1_patient_visit.py`, `PV1PatientVisitSerializer`)
| HL7 | Payload property | Status |
|---|---|---|
| PV1-2 | `pv_patient_class` (raw string) | VERIFIED |
| PV1-3.1/.2/.3/.4/.5/.6/.7/.8/.9 | `pv_assigned_patient_location.point_of_care` / `.room` / `.bed` / `.facility` / `.location_status` / `.person_location_type` / `.building` / `.floor` / `.location_description` | VERIFIED |
| PV1-6 | `pv_prior_patient_location` | VERIFIED |
| **PV1-7** | `pv_attending_doctor` (OperatorSerializer): `id_number` (7.1), `family_name` (7.2), `given_name` (7.3), `second_and_further_given_names_or_initials_thereof` (7.4), `suffix` (7.5), `preffix` (7.6), `degree` (7.7), `source_table` (7.8), `assigning_authority` (7.9) | VERIFIED |
| PV1-8 | `pv_referring_doctor` (same Operator shape) | VERIFIED |
| PV1-9 | `pv_consulting_doctor` (same shape) | VERIFIED (parser body not fully read) |
| PV1-17 | `pv_admitting_doctor` (same shape) | VERIFIED |
| PV1-10 | `pv_hospital_service` | VERIFIED |
| PV1-19 | `pv_visit_number` (IDSerializer) | VERIFIED |
| PV1-44 | `pv_admit_date_time.time` | VERIFIED |
| PV1-45 | `pv_discharge_date_time.time` | VERIFIED |
| PV1-52 | `pv_other_healthcare_provider` (Operator) | VERIFIED (serializer) |

### PV2 (`PV2_patient_visit.py`, `PV2PatientVisitSerializer`)
`pv2_expected_admit_date_time.time`, `pv2_expected_discharge_date_time.time`, `pv2_expected_surgery_date_time.time`, `pv2_admit_reason`, `pv2_estimated_length_of_inpatient_stay`, `pv2_actual_length_of_inpatient_stay`, `pv2_visit_description`, `pv2_patient_status_code` etc. VERIFIED in serializer.

### ROL (`ROL_role.py`, `ROLRoleSerializer`) — repeating
Fields: `rol_role_instance_id` (ROL-1), `rol_action_code` (ROL-2), `rol_role` (ROL-3 Identifier: `identifier`, `text`, ...), `rol_role_person` (ROL-4 XCN -> Operator: `id_number` 4.1, `family_name` 4.2, `given_name` 4.3, `suffix`, `preffix`, `degree`; 4.4 and source_table set to ""). VERIFIED.

Repeating segments (ROL, OBX, AL1, DG1, GT1, PR1, IN2) are emitted as **flat indexed keys** `role_0`, `role_1`, ... (`observation_result_0`, ...), or `role: []` when absent (`Segments/manager/segment_manager.py`).

### Answers
- **Attending doctor (PV1-7): YES**, full XCN: ID (7.1), family (7.2), given (7.3), plus middle/suffix/prefix/degree/source_table/assigning authority. No image.
- **Nurse: NOT a named field in the CareInn payload.** No dedicated nurse property exists. A nurse can only arrive as a generic `role_N` (ROL segment) whose `rol_role.identifier` the receiver must interpret. PV1-8/9/17 are referring/consulting/admitting doctors, not nurses. No custom/Z-segment nurse field. Only the CareConnect vendor (`careconnect.py`, ~line 155-240) classifies ROL as nurse, by substring match of `rol_role.identifier` on "RN"/"NURSE"/"NUR" (first one wins); and `_detect_provider_type` checks `source_table` for "NUR".
- Gender PID-8: VERIFIED (`pid_administrative_sex`). DOB: VERIFIED (`pid_date_time_of_birth.time`). Admit/discharge datetimes: VERIFIED (PV1-44/45). PV1-2 class: VERIFIED (`pv_patient_class`).
- Not computed anywhere in the payload: age, length of stay, days to discharge, display names. Date values are raw HL7 TS strings.

## 3. CareInn envelope (exact, `commonMiddleware/vendors/careinn.py: send_to_careinn`)

```python
request = {
    "hl7_message_id": hl7_message_id,
    "location_verified": delivery.location_verified,
    "message_code": message_code,      # MSH-9.1
    "trigger_event": trigger_event,    # MSH-9.2
    "payload": payload,                # Get_HL7_Message_Payload()._payload()
}
if resend:
    request["resend"] = True
```
POST `Content-Type: application/json` to `base_url + apikey` per organization. Raw HL7 is never sent.

`payload` top-level keys (from `ALL_SEGMENT_ATTRIBUTES` / `segment_manager`): `event_type`, `message_header`, `patient_identification`, `patient_visit`, `patient_visit2`, `patient_allergy_N`, `insurance`, `next_kin`, `observation_request`, `observation_result_N`, `role_N`, `diagnosis_N`, `guarantor_N`, `procedure_N`, `insurance2_N` (list segments: indexed keys, or `<name>: []` when none).

Nested shapes used:
- Name (`NameSerializer`): `family_name, given_name, second_and_further_given_names_or_initials_thereof, suffix, preffix, degree, name_type_code, name_representation_code`
- Operator (`OperatorSerializer`): `id_number, family_name, given_name, second_and_further_given_names_or_initials_thereof, suffix, preffix, degree, source_table, assigning_authority`
- Location (`LocationSerializer`): `point_of_care, room, bed, facility, location_status, person_location_type, building, floor, location_description`
- DateTime: `{ "time": "<HL7 TS>" }`
- ID (`IDSerializer`): `id_number, check_digit, check_digit_scheme, assigning_authority, identifier_type_code, assigning_facility`
- Identifier: `identifier, text, name_of_coding_system, alternate_identifier, alternate_text, name_of_alternate_coding_system`

Example paths: `payload.patient_identification.pid_patient_name.given_name`, `payload.patient_visit.pv_attending_doctor.id_number`, `payload.patient_visit.pv_assigned_patient_location.room`, `payload.role_0.rol_role_person.given_name`.

(Note the spelling `preffix` is real.) The same payload is served at `GET /hl7/hl7_message_payload/` and is what the bedside app reads via `getPatientData` (docstring of `get_hl7_message_payload.py`).

## 4. MRN, duplicates, ordering

- **MRN_SOURCE** (`hl7_sdk/settings.py: mrn_source_setting`, `commonMiddleware/utils/patient_mrn.py: resolve_mrn`): `PID2` (default, also unset/empty) or `PID3`; case, `-`, `_`, spaces ignored; any other value raises `ImproperlyConfigured` at startup. PID2 = PID-2.1; PID3 = component 1 of the first PID-3 repetition that has one. If the chosen one is empty the other is used. Values stripped, HL7 null `""` = empty. `split_pid` reads the first PID segment on raw text (splits on `|`, `^`, `~`; assumes default delimiters).
- **Duplicate detection**: key = `hl7_content_hash` (`commonMiddleware/utils/stringutils.py`): SHA-256 of segments trimmed, blank lines dropped, joined by `\r` (line-ending independent). Window = 120 s (`INTAKE_DEDUPE_SECONDS`), source = intake, any entry point. In-process `intake_lock` covers simultaneous MLLP+HTTP arrival (single-process only). A message with different MSH-7/MSH-10 is NOT a duplicate.
- **Ordering**: per-MRN FIFO by hashing MRN to one of 4 queues; different patients in parallel. Messages with no MRN all share the `""` queue. CareConnect/CareSuite/PMSLink fan-out threads are not awaited, so their order across messages is not guaranteed by the queue; they use `mrn_lock(vendor, mrn)` in `adt_event_resolver` for state reads. CareInn send is synchronous in the worker, so CareInn order per patient is preserved.
- Stored row derived fields (`HL7_Message/models/hl7_message_model.py`): `content_hash, message_code, trigger_event, mrn, poc, room_no, bed_no, answer_done/skipped/retrying/failed`, `source`, `notify`.

## 5. terminal_location.py

- PV1-3 raw text: `adt_event_resolver.extract_pv1_location` (first `PV1|` segment, field 3, stripped).
- `location_params`: `_LOCATION_COMPONENTS = {"poc": 0, "room_no": 1, "bed_no": 2, "building": 6, "floor": 7}` (PV1-3.1, .2, .3, .7, .8), each stripped, "" if missing. No other validation (no format/emptiness check).
- `location_query`: adds `patient_id` (MRN) for A02/A12/A06/A07 and A08/A31.
- **EXTERNAL**: `ask_organizations` -> `_ask_organization` does `GET {VERIFY_DEVICE_LOCATION_URL or TERMINAL_API with httpreceiver->location_exists}{apikey}&{query}` via `safe_fetch`, timeout (3, 5), up to 8 orgs in parallel. Reads response keys `exists`, `patient_allocated`, `patient_pv1_3`, `organization_name`. Any error/non-200/missing `exists` = not answered (fail open).
- `combine`: any-org OR of `exists`/`patient_allocated`, first non-empty `patient_pv1_3`, names list; None if nobody answered.
- `location_decision` (CareConnect/CareSuite): off unless `VERIFY_DEVICE_LOCATION`; non-ADT and A03 -> SEND; exists -> SEND; A08/A31 not found but patient has room -> SEND with that room's PV1-3; transfer to unknown location with patient allocated -> CHECKOUT_ONLY; else SKIP with "Location not found ..." reason. 5 s answer cache.
- `deferred_to_patient_update`: with `VERIFY_DEVICE_LOCATION`, A08/A31 are not forwarded raw; terminal-api (EXTERNAL) merges and asks the SDK to send them (`patient_update`).
- CareInn gate (`careinn.plan_careinn`): only A01/A13/A02/A12/A06/A07 gated; org gets it with `location_verified: true` if it has the location (or, for transfers, the patient is allocated there); orgs that didn't answer get it unverified; if nobody answered, everyone gets it.

## 6. adt_event_resolver (CareConnect + CareSuite only)

| Incoming | Sent to vendor |
|---|---|
| A01, A13 | A01 (nothing if already at that location) |
| A02, A12, A06, A07 | A03 (prior location, `ward_code` = prior POC) then A01 (new); only A01 if no prior; nothing if prior == new; only A03 if new location unknown to terminal-api. Logged as one row under the real event; A02/A12 that only check out are logged as A03; A06/A07 keep their event, ACK prefixed "Outpatient to inpatient" / "Inpatient to outpatient". |
| A03 | A03 for prior location; nothing if not checked in |
| A08 | passed through |
| A31 | sent as A08, logged as A31 |
| other | nothing |

Prior location = PV1-3 of latest A01/A02/A12/A06/A07/A03 row sent to that vendor for the MRN (`prior_location_of`). CareInn receives the original trigger event unchanged; terminal-api (EXTERNAL) does its own handling.

Vendor payloads (for reference, NOT the CareInn payload): CareConnect `event_type, mrn, first_name_en, first_name_ar, last_name_en, last_name_ar, date_of_birth, mobile_number, gender, language, admit_timestamp, ward_code, discharge_timestamp, episode_resources[{resource_code, resource_role DOC|NUR|PHR, firstname_en, surname_en, firstname_ar, surname_ar, title_en, title_ar}]`; CareSuite same minus `date_of_birth` and `episode_resources`. Discharge timestamp falls back to PV2 expected discharge.

## 7. Gaps vs bedside Moments card fields

All paths below are under the CareInn envelope `payload.`.

| Moments field | O-Sense source | Status |
|---|---|---|
| patientName | `patient_identification.pid_patient_name.given_name` + `.family_name` (compose) | Available, needs composing |
| firstName | `patient_identification.pid_patient_name.given_name` | Available |
| gender | `patient_identification.pid_administrative_sex` (raw code, e.g. M/F) | Available, needs mapping |
| age | `patient_identification.pid_date_time_of_birth.time` | Derive (no age field) |
| language | `patient_identification.pid_primary_language.identifier` (or `.text`) | Available, code mapping needed |
| room | `patient_visit.pv_assigned_patient_location.room` | Available |
| bed | `patient_visit.pv_assigned_patient_location.bed` | Available |
| doctorName | `patient_visit.pv_attending_doctor.given_name` / `.family_name` (+ `.preffix`, `.degree`) | Available, compose |
| doctorId | `patient_visit.pv_attending_doctor.id_number` | Available |
| doctorImage | none | MISSING (needs our own staff directory keyed by doctorId) |
| nurseName | only `role_N.rol_role_person.given_name`/`.family_name` where `role_N.rol_role.identifier` means nurse (hospital-specific code) | NO dedicated field; depends on HIS sending ROL; must classify ourselves |
| nurseId | `role_N.rol_role_person.id_number` (same caveat) | Same as above |
| nurseImage | none | MISSING |
| admitDate | `patient_visit.pv_admit_date_time.time` (PV1-44, raw HL7 TS) | Available, parse |
| admittedDays | from admitDate | Derive |
| dischargeDate | `patient_visit.pv_discharge_date_time.time` (PV1-45, actual) or `patient_visit2.pv2_expected_discharge_date_time.time` (expected) | Available; use PV2 for a planned date |
| dischargeInDays | from expected discharge | Derive |
| surgeryToday | `patient_visit2.pv2_expected_surgery_date_time.time` (PV2-33) compared to today | Derive; only if HIS sends PV2-33. Procedures (`procedure_N`, PR1) also parsed |
| event | envelope `trigger_event` (also `payload.event_type`, `payload.message_header`) | Available |

Key gaps: no nurse field (only generic ROL), no staff images, no derived values (age/days), dates are raw HL7 strings, list segments are flattened to `role_0..N` rather than arrays, and A08/A31 under `VERIFY_DEVICE_LOCATION` go through terminal-api's merge (EXTERNAL) rather than directly.

## Tests present (`commonMiddleware/tests`)
`test_careinn_gate, test_careinn_unreachable, test_change_of_status, test_hl7_ack, test_hl7_parser, test_log_fields, test_log_filter, test_mrn_source_setting, test_patient_mrn, test_terminal_location, test_vendor_mrn` (not run).
