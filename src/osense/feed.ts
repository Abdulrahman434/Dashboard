/**
 * O-sense patient feed (HL7 middleware at control.careinn.com). POC: the dashboard reads it
 * directly; there is no direct HIS connection.
 *
 * GET <url>?apikey=<site key>&reference_id=<n> returns HL7 message n as JSON (n counts up from 1).
 * The dashboard remembers the last message it read, asks for the next ones every 30 s, keeps a
 * log, and works out who is in each room and bed: the newest admit / transfer / update for a
 * location wins, a discharge or cancelled admission empties it.
 *
 * The API key and URL are set per site in Site Configuration → HIS Integration.
 * The TVs, services and meals do not depend on this page being open: the server reads the same messages by itself, from
 * where this log starts (supabase/sql/patients.sql). This log is for the dashboard's own pages.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { servicePlace as locKey } from '../services/careSuiteService';

export const OSENSE_DEFAULT_URL = 'https://control.careinn.com/api/hl7/httpreceiver/';
const CONFIG = 'careinn-osense';
const LOG = 'careinn-osense-log';
const KEEP = 300;          // messages kept in the log
const FIRST_LOAD = 40;     // messages read back the first time

export interface OsenseConfig { url: string; apiKey: string }
export interface HL7Event {
  id: number;
  event: string;          // A01, A02, A03 …
  at: string;             // ISO time of the message
  mrn: string;
  name: string;
  sex: string;
  dob: string;
  room: string;
  bed: string;
  ward: string;
  doctor: string;
  admittedAt: string;
  visit: string;
  source: string;         // sending application
}
interface LogState { lastId: number; events: HL7Event[]; checkedAt: string | null; error: string | null }

export const EVENT_LABEL: Record<string, string> = {
  A01: 'Admitted', A02: 'Transferred', A03: 'Discharged', A04: 'Registered', A05: 'Pre-admitted',
  A06: 'Changed to inpatient', A07: 'Changed to outpatient', A08: 'Updated', A11: 'Admission cancelled',
  A12: 'Transfer cancelled', A13: 'Discharge cancelled',
};
const ENDS_STAY = new Set(['A03', 'A11']);

const read = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) as T : d; } catch { return d; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full */ } };

export const getConfig = (): OsenseConfig => ({ url: OSENSE_DEFAULT_URL, apiKey: '', ...read<Partial<OsenseConfig>>(CONFIG, {}) });
export function saveConfig(c: OsenseConfig) { write(CONFIG, c); emit(); }

let log: LogState = read<LogState>(LOG, { lastId: 0, events: [], checkedAt: null, error: null });
const listeners = new Set<() => void>();
function emit() { listeners.forEach(l => l()); }
function setLog(next: LogState) { log = next; write(LOG, next); emit(); }
const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
window.addEventListener('storage', e => { if (e.key === LOG) { log = read<LogState>(LOG, log); emit(); } if (e.key === CONFIG) emit(); });

/** "20260806111738" → ISO. */
const hl7Time = (t?: string) => {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})?(\d{2})?(\d{2})?/.exec(t ?? '');
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0)).toISOString() : '';
};
/** "19900510…" → "1990-05-10": the date as written, whatever the time zone of this computer. */
const hl7Day = (t?: string) => (/^(\d{4})(\d{2})(\d{2})/.exec(t ?? '') ?? []).slice(1, 4).join('-');
const str = (v: unknown) => (typeof v === 'string' && !v.startsWith('<hl7apy') ? v : '');

/** One O-sense message → the fields the dashboard uses. */
export function parse(id: number, j: any): HL7Event {
  const pid = j?.patient_identification ?? {};
  const pv = j?.patient_visit ?? {};
  const loc = pv.pv_assigned_patient_location ?? {};
  const name = pid.pid_patient_name ?? {};
  const doc = pv.pv_attending_doctor ?? pv.pv_admitting_doctor ?? {};
  return {
    id,
    event: str(j?.event_type?.et_event_type_code) || str(j?.message_header?.mh_message_type?.trigger_event),
    at: hl7Time(j?.message_header?.mh_date_time_message?.time) || hl7Time(j?.event_type?.et_recorded_date_time?.time),
    // The MRN O-sense chose for the hospital; without it PID-2, then PID-3, as O-sense does (the same in patients.sql).
    mrn: str(pid.pid_mrn) || str(pid.pid_patient_id?.id_number) || str(pid.pid_patient_identifier_list?.id_number),
    name: [str(name.given_name), str(name.family_name)].filter(Boolean).join(' '),
    sex: str(pid.pid_administrative_sex),
    dob: hl7Day(pid.pid_date_time_of_birth?.time),
    room: str(loc.room),
    bed: str(loc.bed),
    ward: str(loc.point_of_care),
    doctor: [str(doc.given_name), str(doc.family_name)].filter(Boolean).join(' '),
    admittedAt: hl7Time(pv.pv_admit_date_time?.time),
    visit: str(pv.pv_visit_number?.id_number) || str(pid.pid_patient_account_number?.id_number),
    source: str(j?.message_header?.mh_sending_application?.namespace_id),
  };
}

/** null = no message with that number (yet). Throws on a refused key or no connection. */
async function fetchOne(c: OsenseConfig, id: number): Promise<HL7Event | null> {
  const u = new URL(c.url);
  u.searchParams.set('apikey', c.apiKey);
  u.searchParams.set('reference_id', String(id));
  const r = await fetch(u.toString());
  if (r.status === 404) return null;
  if (!r.ok) {
    let msg = `O-sense answered ${r.status}`;
    try { const b = await r.json(); msg = b.detail ?? msg; } catch { /* not json */ }
    throw new Error(r.status === 401 || r.status === 403 ? 'The API key was refused.' : msg);
  }
  return parse(id, await r.json());
}

/** Newest message number, found by doubling then halving (assumes numbers have no gaps). */
async function findLatest(c: OsenseConfig, from: number): Promise<number> {
  let lo = from, hi = Math.max(from * 2, 64);
  if (from > 0 && !(await fetchOne(c, from))) lo = 0;
  while (await fetchOne(c, hi)) { lo = hi; hi *= 2; }
  while (hi - lo > 1) { const m = Math.floor((lo + hi) / 2); if (await fetchOne(c, m)) lo = m; else hi = m; }
  return lo;
}

let busy = false;
/** Reads new messages. Returns how many arrived. */
export async function pull(): Promise<number> {
  const c = getConfig();
  if (!c.apiKey || busy) return 0;
  busy = true;
  try {
    const events = [...log.events];
    let last = log.lastId;
    if (!last) {
      const latest = await findLatest(c, 0);
      last = Math.max(0, latest - FIRST_LOAD);
    }
    let added = 0;
    for (let id = last + 1; ; id++) {
      const e = await fetchOne(c, id);
      if (!e) break;
      events.push(e); last = id; added++;
      if (added >= 200) break; // the rest next round
    }
    setLog({ lastId: last, events: events.slice(-KEEP), checkedAt: new Date().toISOString(), error: null });
    return added;
  } catch (e) {
    setLog({ ...log, checkedAt: new Date().toISOString(), error: (e as Error).message || 'No connection to O-sense' });
    throw e;
  } finally { busy = false; }
}

/** Checks a key without saving it: the newest message number. */
export async function testConfig(c: OsenseConfig): Promise<number> {
  const latest = await findLatest(c, 0);
  if (!latest) throw new Error('Connected, but O-sense has no messages for this key.');
  return latest;
}

/** Forget the log, e.g. after the key changes. */
export function resetLog() { setLog({ lastId: 0, events: [], checkedAt: null, error: null }); }

export const useOsenseLog = () => useSyncExternalStore(subscribe, () => log);
export const useOsenseConfig = () => useSyncExternalStore(subscribe, () => localStorage.getItem(CONFIG) ?? '');

/** Polls every 30 s while mounted (when a key is set). */
export function useOsensePolling() {
  const cfg = useOsenseConfig();
  useEffect(() => {
    if (!getConfig().apiKey) return;
    void pull().catch(() => {});
    const t = window.setInterval(() => void pull().catch(() => {}), 30_000);
    return () => clearInterval(t);
  }, [cfg]);
}

/** Who is in each room and bed now, from the log ("01" and "1" are the same bed, as on the server). */
export function currentPatients(events: HL7Event[]): Map<string, HL7Event> {
  const byLoc = new Map<string, HL7Event>();
  const whereIs = new Map<string, string>(); // MRN → location
  for (const e of [...events].sort((a, b) => a.id - b.id)) {
    if (!e.mrn) continue;
    const prev = whereIs.get(e.mrn);
    if (ENDS_STAY.has(e.event)) {
      if (prev && byLoc.get(prev)?.mrn === e.mrn) byLoc.delete(prev);
      whereIs.delete(e.mrn);
      continue;
    }
    if (!e.room && !e.bed) continue;
    const k = locKey(e.room, e.bed);
    if (prev && prev !== k && byLoc.get(prev)?.mrn === e.mrn) byLoc.delete(prev); // moved
    byLoc.set(k, e); whereIs.set(e.mrn, k);
  }
  return byLoc;
}
export const patientAt = (patients: Map<string, HL7Event>, room: string, bed: string) =>
  room || bed ? patients.get(locKey(room, bed)) : undefined;

/** Hook: the current patients map, recomputed as messages arrive. */
export function useCurrentPatients() {
  const l = useOsenseLog();
  const [m, setM] = useState(() => currentPatients(l.events));
  useEffect(() => setM(currentPatients(l.events)), [l]);
  return m;
}
