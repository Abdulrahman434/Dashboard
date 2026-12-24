/**
 * Real service requests, live: the Supabase table "service_requests" (supabase/sql/service_requests.sql), written by the
 * site's registered tablets and TVs. This keeps the site's newest ones in memory, follows every change as it happens,
 * and saves what staff change. The screens hear about it from the database itself.
 */
import { toast } from 'sonner@2.0.3';
import { backendOn, currentSiteId, getAccess, supabase } from '../backend/sync';
import { CARESUITE_EVENT, connectRequests, placeLabel, type CSRequest, type DeliveryRating, type Priority, type RequestType, type ScreenPlatform } from './careSuiteService';

const TABLE = 'service_requests';
const KEEP = 1000;

/** live = connected and up to date; off = this dashboard has no server. */
export type LiveStatus = 'off' | 'connecting' | 'live' | 'error';
let status: LiveStatus = backendOn ? 'connecting' : 'off';
let error: string | null = null;
let rows: CSRequest[] = [];
export const liveRequests = () => rows;
export const liveStatus = () => ({ status, error });

const emit = () => window.dispatchEvent(new CustomEvent(CARESUITE_EVENT, { detail: 'requests' }));
const setStatus = (s: LiveStatus, e: string | null = null) => { if (s !== status || e !== error) { status = s; error = e; emit(); } };

interface Row {
  id: string; place: string; room: string; bed: string; mrn: string; source: ScreenPlatform; serial: string; note: string;
  items: { id: string; name_en: string; name_ar: string; category_id: string; type: RequestType; priority: Priority }[];
  priority: Priority; status: string; status_at: string; created_at: string; team_id: string | null; user_id: string | null;
  history: { status: string; at: string; by?: string }[]; rating: DeliveryRating | null;
}
export function fromRow(r: Row): CSRequest {
  const items = (r.items ?? []).map((i) => ({ id: i.id, nameEn: i.name_en, nameAr: i.name_ar, categoryId: i.category_id, type: i.type, priority: i.priority }));
  return {
    id: r.id, items, room: placeLabel(r.room, r.bed), place: r.place, mrn: r.mrn, source: r.source, serial: r.serial, comment: r.note || undefined,
    status: r.status, type: items[0]?.type ?? 'Service', priority: r.priority, createdAt: Date.parse(r.created_at), lastStatusChangeAt: Date.parse(r.status_at),
    assignedTeamId: r.team_id, assignedUserId: r.user_id, rating: r.rating, history: (r.history ?? []).map((h) => ({ status: h.status, timestamp: Date.parse(h.at), by: h.by })),
  };
}
const put = (r: CSRequest) => {
  rows = [r, ...rows.filter((x) => x.id !== r.id)].sort((a, b) => b.createdAt - a.createdAt).slice(0, KEEP);
  emit();
};

async function load() {
  const { data, error: e } = await supabase().from(TABLE).select('*').eq('site', currentSiteId()).order('created_at', { ascending: false }).limit(KEEP);
  // The table is made by a script CareInn runs once in Supabase; until then, say so instead of showing an empty list as if it were live.
  if (e) return setStatus('error', /service_requests/.test(e.message) ? 'The requests table is not set up on the server yet.' : e.message);
  rows = (data as Row[]).map(fromRow);
  status = 'live'; error = null;
  emit();
}

let started = false;
/** Starts following the site's requests (once; the site only changes with a page load). */
export function startServiceRequests() {
  if (started || !backendOn || !getAccess()) return;
  started = true;
  void load();
  supabase().channel(`service-requests-${currentSiteId()}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: TABLE, filter: `site=eq.${currentSiteId()}` }, (p: { new?: Record<string, unknown> }) => { const r = p.new as unknown as Row | undefined; if (r?.id) put(fromRow(r)); })
    // Every (re)connection reads the list again, so nothing sent while offline is missed.
    .subscribe((s: string) => { if (s === 'SUBSCRIBED') void load(); else if (s !== 'CLOSED') setStatus('error', 'The live connection was lost. Trying again.'); });
}

/** Saves a change and shows it at once; a change the server refuses is taken back. */
export async function updateRequest(id: string, patch: { status?: string; team_id?: string | null; user_id?: string | null }) {
  const before = rows.find((r) => r.id === id);
  if (!before) return;
  put({
    ...before,
    ...(patch.status ? { status: patch.status, lastStatusChangeAt: Date.now(), history: [...before.history, { status: patch.status, timestamp: Date.now() }] } : {}),
    ...(patch.team_id !== undefined ? { assignedTeamId: patch.team_id } : {}),
    ...(patch.user_id !== undefined ? { assignedUserId: patch.user_id } : {}),
  });
  let q = supabase().from(TABLE).update(patch).eq('id', id);
  if (patch.status) q = q.eq('status', before.status); // a colleague may have moved it meanwhile: never step back
  const { data, error: e } = await q.select().maybeSingle();
  if (data) return put(fromRow(data as Row));
  put(before);
  if (e) toast.error(`Not saved: ${e.message}`);
  else { toast.error('Someone else changed this request. Showing its current status.'); void load(); }
}

/** A workflow status got a new name: the requests in it follow. */
export async function renameStatus(from: string, to: string) {
  if (!backendOn) return;
  const { error: e } = await supabase().from(TABLE).update({ status: to }).eq('site', currentSiteId()).eq('status', from);
  if (e && status === 'live') toast.error(`Open requests still say "${from}": ${e.message}`);
}

connectRequests({ list: liveRequests, update: (id, patch) => void updateRequest(id, patch), renameStatus: (from, to) => void renameStatus(from, to) });
