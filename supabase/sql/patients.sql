-- The real patient on the TVs: who is in each bed, read from O-sense by the server, and handed only to that bed's own TV.
-- Run after service_requests.sql; safe to run again. patients_cron.sql then switches the reading on.
--
-- Privacy: names are never in a table the public key can read. A TV's serial is no secret (the device list is public),
-- so each TV makes a secret of its own. The first secret shown for a registered TV is taken as that TV's (it asks within
-- a minute of being registered); from then on any other one gets no name until staff allow it in the dashboard (Device
-- Manager → CareTV), which shuts the one before out: a TV that was reset or replaced, or somebody else asking.
--
-- A new patient is welcomed on the TV and agrees to the hospital's terms, once only: by the MRN (patient_agreements).

-- ── Who is in each bed ───────────────────────────────────────────────────────
create table if not exists public.bed_patients (
  site text not null,
  mrn text not null,
  place text,                               -- room and bed (service_place); null once the patient has left it
  last_place text not null default '',      -- the bed they left: known to be empty, not "never heard of"
  gone boolean not null default false,      -- discharged, or the admission was cancelled
  info jsonb not null default '{}'::jsonb,  -- name, name_ar, sex, dob, doctor, admitted, allergies; emptied when the patient leaves
  msg bigint not null,                      -- the last O-sense message about this patient
  changed_at timestamptz not null default now(),
  primary key (site, mrn)
);
create unique index if not exists bed_patients_place on public.bed_patients (site, place);
create index if not exists bed_patients_last on public.bed_patients (site, last_place);

-- How far each site's O-sense messages have been read.
create table if not exists public.patient_reader (
  site text primary key,
  feed text not null,                       -- which address and key the numbers belong to (a fingerprint, not the key)
  last_id bigint not null,
  ready boolean not null default false,     -- has caught up once: before that the beds are not to be believed
  asked jsonb not null default '[]'::jsonb, -- what is on its way: [{ id: message number, req: pg_net request }]
  asked_at timestamptz,
  checked_at timestamptz,
  error text
);

-- Who was welcomed on the TV and agreed to the hospital's terms. Once for a patient (MRN) at a hospital, also when they
-- come back later. Kept as the record of it; no screen can read it.
create table if not exists public.patient_agreements (
  site text not null,
  mrn text not null,
  serial text not null,                     -- the TV it was done on
  lang text not null,                       -- the language it was read in
  terms text not null default '',           -- the address of the terms then ('' = the hospital had none in the dashboard)
  agreed_at timestamptz not null default now(),
  primary key (site, mrn)
);

-- The secrets of the TVs. A secret itself is never kept, only its fingerprint. allowed_by: the staff who allowed it, or
-- null for a TV's first secret. stopped_at: staff took it back, so it is not taken again by itself. code: points the
-- dashboard's Allow at the right request; no screen shows it.
create table if not exists public.screen_keys (
  serial text not null,
  hash text not null,
  code text not null,
  site text not null,
  asked_at timestamptz not null default now(),
  allowed_at timestamptz,
  allowed_by text,
  stopped_at timestamptz,
  primary key (serial, hash)
);
alter table public.screen_keys add column if not exists stopped_at timestamptz;

alter table public.bed_patients enable row level security;
alter table public.patient_reader enable row level security;
alter table public.screen_keys enable row level security;
alter table public.patient_agreements enable row level security;
revoke all on public.bed_patients, public.patient_reader, public.screen_keys, public.patient_agreements from public, anon, authenticated;
grant select (serial, code, site, asked_at, allowed_at, allowed_by, stopped_at) on public.screen_keys to authenticated;
drop policy if exists "screen keys read" on public.screen_keys;
create policy "screen keys read" on public.screen_keys for select to authenticated
  using (public.dashboard_role() = 'super-admin' or site = public.dashboard_org());

-- ── Reading a message ────────────────────────────────────────────────────────
/** A text of the message, or '' (O-sense writes "<hl7apy …>" where a field has parts it did not open). */
create or replace function public.hl7_text(j jsonb, variadic p text[]) returns text language sql immutable as
$$ select case when jsonb_typeof(j #> p) = 'string' and j #>> p not like '<hl7apy%' then btrim(j #>> p) else '' end $$;

/** "19900510…" → "1990-05-10", as written in the message (no time zones); '' when it is not a date. */
create or replace function public.hl7_date(t text) returns text language plpgsql immutable as $$
begin
  if t !~ '^[0-9]{8}' then return ''; end if;
  return to_char(make_date(substr(t, 1, 4)::int, substr(t, 5, 2)::int, substr(t, 7, 2)::int), 'YYYY-MM-DD');
exception when others then return '';
end $$;

/** The allergies of a message, in its order. A hospital that writes "no known allergies" as one says none. */
create or replace function public.patient_allergies(j jsonb) returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(left(a, 60) order by n), '[]'::jsonb) from (
    select a, min(n) as n from (
      select coalesce(nullif(regexp_replace(k, '\D', '', 'g'), ''), '0')::numeric as n,
        coalesce(nullif(public.hl7_text(v, 'al1_allergen_code_mnemonic_description', 'text'), ''), public.hl7_text(v, 'al1_allergen_code_mnemonic_description', 'identifier')) as a
      from jsonb_each(case when jsonb_typeof(j) = 'object' then j else '{}'::jsonb end) x(k, v) where k like 'patient_allergy%' and jsonb_typeof(v) = 'object') y
    where a <> '' and a !~* '^(nka|nkda|none|nil|no( known)?( drug| food)? allerg.*)$' group by a order by min(n) limit 20) z
$$;

/** One O-sense message → what the screens need of it. The same fields as src/osense/feed.ts, and two for the TV: an
 *  Arabic name sent beside the English one (the alias field), and the allergies. */
create or replace function public.patient_fields(j jsonb) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'event', coalesce(nullif(public.hl7_text(j, 'event_type', 'et_event_type_code'), ''), public.hl7_text(j, 'message_header', 'mh_message_type', 'trigger_event')),
    -- The MRN O-sense chose for the hospital; without it PID-2, then PID-3, as O-sense does.
    'mrn', coalesce(nullif(public.hl7_text(j, 'patient_identification', 'pid_mrn'), ''), nullif(public.hl7_text(j, 'patient_identification', 'pid_patient_id', 'id_number'), ''),
      public.hl7_text(j, 'patient_identification', 'pid_patient_identifier_list', 'id_number')),
    'room', public.hl7_text(j, 'patient_visit', 'pv_assigned_patient_location', 'room'),
    'bed', public.hl7_text(j, 'patient_visit', 'pv_assigned_patient_location', 'bed'),
    'name', btrim(public.hl7_text(j, 'patient_identification', 'pid_patient_name', 'given_name') || ' ' || public.hl7_text(j, 'patient_identification', 'pid_patient_name', 'family_name')),
    'sex', upper(left(public.hl7_text(j, 'patient_identification', 'pid_administrative_sex'), 1)),
    'dob', public.hl7_date(public.hl7_text(j, 'patient_identification', 'pid_date_time_of_birth', 'time')),
    'doctor', coalesce(
      nullif(btrim(public.hl7_text(j, 'patient_visit', 'pv_attending_doctor', 'given_name') || ' ' || public.hl7_text(j, 'patient_visit', 'pv_attending_doctor', 'family_name')), ''),
      btrim(public.hl7_text(j, 'patient_visit', 'pv_admitting_doctor', 'given_name') || ' ' || public.hl7_text(j, 'patient_visit', 'pv_admitting_doctor', 'family_name'))),
    'admitted', public.hl7_date(public.hl7_text(j, 'patient_visit', 'pv_admit_date_time', 'time')),
    'name_ar', (select case when a ~ '[\u0600-\u06FF]' then a else '' end from (select btrim(public.hl7_text(j, 'patient_identification', 'pid_patient_alias', 'given_name') || ' ' || public.hl7_text(j, 'patient_identification', 'pid_patient_alias', 'family_name')) as a) x),
    'allergies', public.patient_allergies(j))
$$;

/** Tells the screens of a bed to ask again. The message carries no data. */
create or replace function public.patient_signal(p_site text, p_place text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_place is null or not exists (select 1 from public.patient_reader where site = p_site and ready) then return; end if;
  perform realtime.send(jsonb_build_object('ref', md5(p_site || '|' || p_place)), 'sync', 'careinn-requests:' || p_site, false);
exception when others then return; -- screens also ask every minute
end $$;

/** Applies one message to the beds. An admission or a transfer takes the bed; an update never does when someone else is
 *  in it (updates still come for patients who have left), and never brings back a discharged patient. A pre-admission
 *  (A05) is not in the bed yet. */
create or replace function public.patient_message(p_site text, p_msg bigint, e jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare ev text := e ->> 'event'; m text := e ->> 'mrn'; r public.bed_patients; o record; p text; new_info jsonb;
begin
  if coalesce(m, '') = '' then return; end if;
  select * into r from public.bed_patients where site = p_site and mrn = m for update;
  if r.msg >= p_msg then return; end if;
  if ev in ('A03', 'A11') then
    update public.bed_patients set place = null, last_place = coalesce(place, last_place), gone = true, info = '{}', msg = p_msg, changed_at = now()
      where site = p_site and mrn = m;
    perform public.patient_signal(p_site, r.place);
    return;
  end if;
  if ev not in ('A01', 'A02', 'A04', 'A06', 'A07', 'A08', 'A12', 'A13') then return; end if;
  if r.gone and ev in ('A07', 'A08') then return; end if;
  p := case when coalesce(e ->> 'room', '') || coalesce(e ->> 'bed', '') = '' then r.place else public.service_place(e ->> 'room', e ->> 'bed') end;
  if p is null then return; end if;
  select mrn into o from public.bed_patients where site = p_site and place = p and mrn <> m;
  if found then
    if ev in ('A07', 'A08') then return; end if;
    update public.bed_patients set place = null, last_place = p, info = '{}', changed_at = now() where site = p_site and mrn = o.mrn;
  end if;
  -- An empty field in a later message of the same stay means "not said", not "none".
  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) into new_info from jsonb_each(e) x(k, v)
    where k in ('name', 'name_ar', 'sex', 'dob', 'doctor', 'admitted', 'allergies') and v not in ('""', '[]', 'null');
  if r.place is not null and ev <> 'A01' then new_info := r.info || new_info; end if;
  insert into public.bed_patients as b (site, mrn, place, info, msg) values (p_site, m, p, new_info, p_msg)
  on conflict (site, mrn) do update set place = excluded.place, gone = false, info = excluded.info, msg = excluded.msg, changed_at = now(),
    last_place = case when b.place is distinct from excluded.place then coalesce(b.place, b.last_place) else b.last_place end;
  if r.place is distinct from p then perform public.patient_signal(p_site, r.place); end if;
  perform public.patient_signal(p_site, p);
end $$;

/** The patient of a bed: null = nothing was ever said about it, '' = known to be empty. */
create or replace function public.bed_mrn(p_site text, p_place text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select mrn from public.bed_patients where site = p_site and place = p_place),
    (select '' from public.bed_patients where site = p_site and last_place = p_place limit 1))
$$;

-- ── Reading O-sense ──────────────────────────────────────────────────────────
/** The O-sense key a site has set in HIS Integration ('' when none). */
create or replace function public.patient_feed_key(p_value text) returns text language plpgsql immutable as $$
begin return btrim(coalesce(p_value::jsonb ->> 'apiKey', '')); exception when others then return ''; end $$;

/** Runs every 20 seconds (patients_cron.sql). pg_net sends requests after this function ends, so each run first takes in
 *  the answers of the run before, then asks for the next message: one at a time when up to date, 20 while catching up.
 *  A site's reading starts where its dashboard's log starts (HIS Integration reads the feed when the key is saved). */
create or replace function public.patients_read() returns void
language plpgsql security definer set search_path = public as $$
declare s record; c jsonb; l jsonb; u text; k text; f text; r public.patient_reader; a record; h record; got int; waiting boolean; bad text;
begin
  -- A site whose key was taken out is no longer read, and its patients are forgotten.
  delete from public.patient_reader x where not exists (select 1 from public.dashboard_state d
    where d.scope = x.site and d.key = 'careinn-osense' and public.patient_feed_key(d.value) <> '');
  delete from public.bed_patients x where not exists (select 1 from public.patient_reader q where q.site = x.site);

  for s in select scope as site, value from public.dashboard_state where key = 'careinn-osense' and public.patient_feed_key(value) <> '' loop
  begin
    c := s.value::jsonb;
    k := public.patient_feed_key(s.value); u := coalesce(nullif(btrim(c ->> 'url'), ''), 'https://control.careinn.com/api/hl7/httpreceiver/');
    -- The server only ever calls CareInn's own addresses, whatever is typed in the dashboard.
    if u !~* '^https://([a-z0-9-]+\.)*careinn\.com/' then continue; end if;
    f := md5(u || '|' || k);
    select * into r from public.patient_reader where site = s.site for update skip locked;
    if not found then
      if exists (select 1 from public.patient_reader where site = s.site) then continue; end if; -- another run has it
      r := null;
    end if;
    if r.site is null or r.feed <> f then
      select value::jsonb into l from public.dashboard_state where scope = s.site and key = 'careinn-osense-log';
      if coalesce((l ->> 'lastId')::bigint, 0) = 0 then continue; end if;
      delete from public.bed_patients where site = s.site;
      insert into public.patient_reader (site, feed, last_id) values (s.site, f,
        coalesce((select min((x ->> 'id')::bigint) - 1 from jsonb_array_elements(l -> 'events') x), (l ->> 'lastId')::bigint))
      on conflict (site) do update set feed = excluded.feed, last_id = excluded.last_id, ready = false, asked = '[]', error = null
      returning * into r;
    end if;

    got := 0; waiting := false; bad := null;
    for a in select (x ->> 'id')::bigint as id, (x ->> 'req')::bigint as req from jsonb_array_elements(r.asked) x order by 1 loop
      select status_code, content into h from net._http_response where id = a.req;
      if not found then
        if r.asked_at > now() - interval '1 minute' then waiting := true; else bad := 'No answer from O-sense'; end if;
        exit;
      end if;
      if h.status_code = 404 then r.ready := true; exit; end if; -- no message with that number yet: up to date
      if h.status_code is distinct from 200 then
        bad := case when h.status_code in (401, 403) then 'The API key was refused' when h.status_code is null then 'No connection to O-sense' else 'O-sense answered ' || h.status_code end;
        exit;
      end if;
      begin
        perform public.patient_message(s.site, a.id, public.patient_fields(h.content::jsonb));
      exception when others then bad := 'Message ' || a.id || ' could not be read'; -- one broken message never stops the rest
      end;
      r.last_id := a.id; got := got + 1;
    end loop;
    if waiting then
      update public.patient_reader set last_id = r.last_id,
        asked = (select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements(r.asked) x where (x ->> 'id')::bigint > r.last_id) where site = s.site;
      continue;
    end if;
    -- The answers hold whole hospital messages: they are not left lying around.
    begin
      delete from net._http_response where id in (select (x ->> 'req')::bigint from jsonb_array_elements(r.asked) x);
    exception when insufficient_privilege then null; -- pg_net clears them itself after 6 hours
    end;
    update public.patient_reader set last_id = r.last_id, ready = r.ready, asked_at = now(), error = bad,
      checked_at = case when bad is null and jsonb_array_length(r.asked) > 0 then now() else checked_at end,
      asked = (select jsonb_agg(jsonb_build_object('id', r.last_id + i,
          'req', net.http_get(u, jsonb_build_object('apikey', k, 'reference_id', (r.last_id + i)::text), '{}'::jsonb, 8000)))
        from generate_series(1, case when r.ready and got < 2 then 1 else 20 end) i)
      where site = s.site;
  exception when others then
    update public.patient_reader set error = left(sqlerrm, 200) where site = s.site;
  end;
  end loop;
end $$;

-- ── The TVs ──────────────────────────────────────────────────────────────────
/** Is this the TV's own secret? The first one a registered TV shows is taken; after that only staff change it. */
create or replace function public.screen_known(p_site text, p_serial text, p_hash text) returns boolean
language plpgsql security definer set search_path = public as $$
declare k public.screen_keys;
begin
  select * into k from public.screen_keys where serial = p_serial and hash = p_hash;
  if k.allowed_at is null and k.stopped_at is null then
    perform pg_advisory_xact_lock(hashtext('screen:' || p_serial)); -- two asking at the same moment: one of them is first
    if not exists (select 1 from public.screen_keys where serial = p_serial and (allowed_at is not null or stopped_at is not null)) then
      delete from public.screen_keys where serial = p_serial;
      insert into public.screen_keys (serial, hash, code, site, allowed_at) values (p_serial, p_hash, '', p_site, now());
      return true;
    end if;
  end if;
  if k.allowed_at is null then return false; end if;
  -- Moved to another hospital by CareInn (the device list): the same TV, with that bed's patient.
  if k.site <> p_site then update public.screen_keys set site = p_site where serial = p_serial and hash = p_hash; end if;
  return true;
end $$;

/** The patient of this TV's own bed. state: none = no patient was ever sent for this bed (the TV shows its sample),
 *  wait = this is not the secret the TV had: staff must allow it, empty = no patient now, patient = with the details
 *  that are known, and whether they were welcomed and agreed to the terms before. */
create or replace function public.screen_patient(p_key text, p_serial text, p_secret text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare d record; m text; h text; b public.bed_patients; known boolean;
begin
  select * into d from public.service_device(p_key, p_serial, null, null);
  if length(coalesce(p_secret, '')) not between 32 and 128 then raise exception 'This screen has no secret' using errcode = '22023'; end if;
  h := encode(digest(p_secret, 'sha256'), 'hex');
  known := public.screen_known(d.site, p_serial, h);
  if exists (select 1 from public.patient_reader where site = d.site and ready) then m := public.bed_mrn(d.site, d.place); end if;
  if m is null then return jsonb_build_object('state', 'none', 'site', d.site); end if;
  if not known then
    insert into public.screen_keys (serial, hash, code, site) values (p_serial, h, lpad((('x' || substr(h, 1, 7))::bit(28)::int % 10000)::text, 4, '0'), d.site)
    on conflict (serial, hash) do update set site = excluded.site, code = excluded.code, asked_at = now();
    delete from public.screen_keys x where x.serial = p_serial and x.allowed_at is null and x.stopped_at is null and x.hash not in
      (select y.hash from public.screen_keys y where y.serial = p_serial and y.allowed_at is null and y.stopped_at is null order by y.asked_at desc limit 5);
    return jsonb_build_object('state', 'wait', 'site', d.site);
  end if;
  if m = '' then return jsonb_build_object('state', 'empty', 'site', d.site); end if;
  select * into b from public.bed_patients where site = d.site and mrn = m;
  return jsonb_build_object('state', 'patient', 'site', d.site, 'mrn', m,
    'agreed', exists (select 1 from public.patient_agreements where site = d.site and mrn = m)) || coalesce(b.info, '{}'::jsonb);
end $$;

/** The patient in this TV's bed agreed to the terms. false: they are not in the bed (any more). */
create or replace function public.screen_agree(p_key text, p_serial text, p_secret text, p_mrn text, p_lang text, p_terms text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare d record; b public.bed_patients;
begin
  select * into d from public.service_device(p_key, p_serial, null, null);
  if not exists (select 1 from public.screen_keys where serial = p_serial and hash = encode(digest(coalesce(p_secret, ''), 'sha256'), 'hex') and allowed_at is not null) then
    raise exception 'This TV is not allowed' using errcode = '42501';
  end if;
  select * into b from public.bed_patients where site = d.site and place = d.place and mrn = p_mrn;
  if not found then return false; end if;
  insert into public.patient_agreements (site, mrn, serial, lang, terms)
    values (b.site, b.mrn, p_serial, case when p_lang in ('en', 'ar', 'ur') then p_lang else 'en' end, left(coalesce(p_terms, ''), 500)) on conflict do nothing;
  return true;
end $$;

/** Staff allow a TV that was reset, replaced or stopped. Any other screen that used the serial before is shut out. */
create or replace function public.screen_allow(p_serial text, p_code text) returns void
language plpgsql security definer set search_path = public as $$
declare k public.screen_keys; n int; p jsonb;
begin
  select count(*) into n from public.screen_keys where serial = p_serial and code = p_code and allowed_at is null
    and asked_at > now() - interval '10 minutes' and (public.dashboard_role() = 'super-admin' or site = public.dashboard_org());
  if n = 0 then raise exception 'This TV is not asking any more. Check that it is on.' using errcode = 'P0002'; end if;
  if n > 1 then raise exception 'Two screens are asking as this TV. Restart the TV and try again.' using errcode = '23505'; end if;
  update public.screen_keys set allowed_at = now(), allowed_by = auth.jwt() ->> 'email', stopped_at = null
    where serial = p_serial and code = p_code and allowed_at is null and asked_at > now() - interval '10 minutes' returning * into k;
  delete from public.screen_keys where serial = p_serial and hash <> k.hash;
  p := public.device_place(p_serial);
  perform public.patient_signal(k.site, public.service_place(p ->> 'room', p ->> 'bed'));
end $$;

/** Staff take it back: the TV gets no patient from now on, until staff allow it again. */
create or replace function public.screen_stop(p_serial text) returns void
language plpgsql security definer set search_path = public as $$
declare k record; p jsonb := public.device_place(p_serial);
begin
  update public.screen_keys set allowed_at = null, allowed_by = null, stopped_at = now()
    where serial = p_serial and allowed_at is not null and (public.dashboard_role() = 'super-admin' or site = public.dashboard_org()) returning site into k;
  if not found then raise exception 'This TV is not allowed' using errcode = 'P0002'; end if;
  perform public.patient_signal(k.site, public.service_place(p ->> 'room', p ->> 'bed'));
end $$;

revoke all on function public.hl7_text(jsonb, text[]), public.hl7_date(text), public.patient_allergies(jsonb), public.patient_fields(jsonb), public.patient_signal(text, text),
  public.patient_message(text, bigint, jsonb), public.bed_mrn(text, text), public.patient_feed_key(text), public.patients_read(), public.screen_known(text, text, text) from public, anon, authenticated;
revoke all on function public.screen_patient(text, text, text), public.screen_agree(text, text, text, text, text, text), public.screen_allow(text, text), public.screen_stop(text) from public, anon, authenticated;
grant execute on function public.screen_patient(text, text, text), public.screen_agree(text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.screen_allow(text, text), public.screen_stop(text) to authenticated;
