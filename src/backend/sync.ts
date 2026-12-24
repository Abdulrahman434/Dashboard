/**
 * Dashboard backend: everything the dashboard and admin portal save in localStorage is mirrored to the
 * Supabase table "dashboard_state" (supabase/sql/dashboard_backend.sql), so it is kept and shared.
 *
 * - On sign-in, the saved rows are loaded into localStorage before the app starts, so every store reads them.
 *   A key with no saved row yet is uploaded from this browser (first-time move of existing data), unless this
 *   browser's data belongs to another site: that is removed first, so one site never gets another's identity.
 * - Every later localStorage write of a synced key is uploaded (debounced, last write wins per key).
 * - Changes saved by someone else arrive live; the app offers a reload when they are this site's own content (announce.ts).
 *
 * Shared keys (CENTRAL) are one copy for everyone; all other keys belong to the signed-in user's site.
 * Session, UI and upload-cache keys stay in the browser (LOCAL_ONLY).
 */
import { createClient, type Session, type SupabaseClient } from '@jsr/supabase__supabase-js';
import { announced } from './announce';
import { mergeSettings } from './mergeSettings';

const env = (import.meta as unknown as { env: Record<string, string | undefined> }).env;
const URL_ = env.VITE_POC_SUPABASE_URL, KEY = env.VITE_POC_SUPABASE_ANON_KEY;
/** The backend is on when the Supabase keys are set and VITE_DASHBOARD_BACKEND=supabase. Otherwise the app keeps its local demo login. */
export const backendOn = !!(URL_ && KEY && env.VITE_DASHBOARD_BACKEND === 'supabase');

let client: SupabaseClient | null = null;
export const supabase = () => (client ??= createClient(URL_!, KEY!, { auth: { persistSession: true, storageKey: 'careinn-auth' } }));

const TABLE = 'dashboard_state';
/** One copy for everyone: the admin portal and the Moments catalog. */
const CENTRAL = new Set([
  'careinn_admin_db_v1', 'careinn_admin_user_roles',
  'careinn_card_layouts', 'careinn_card_types', 'careinn_hospital_integrations', 'careinn_external_feeds',
  'careinn_moments', 'careinn_moment_settings', 'careinn_moment_staff', 'careinn_data_apis', 'careinn_api_values', 'careinn-moments-brand',
]);
/** Never leave the browser: who is signed in, where they are, filters and history. */
const LOCAL_ONLY = new Set([
  'careinn-logged-in', 'careinn-user-info', 'careinn-active-page', 'careinn-hospital-id', 'careinn_admin_session',
  'careinn-pending-filter', 'careinn-pending-device', 'content-library-pending-filter', 'app-input-history',
  'careinn-leaving-site', 'careinn-data-site',
]);
const isLocal = (k: string) => LOCAL_ONLY.has(k) || k.startsWith('careinn-auth') || k.startsWith('sb-') || k.startsWith('careinn_file');

export interface Access { email: string; name?: string; role: 'super-admin' | 'site-admin'; orgId: string | null }
let access: Access | null = null;
export const getAccess = () => access;
/** The site this dashboard is showing. */
export const currentSiteId = () => access?.orgId ?? (localStorage.getItem('careinn-hospital-id') || 'org-demo');

const scopeOf = (k: string) => (CENTRAL.has(k) ? 'central' : access?.orgId ?? 'central');

export function accessFrom(s: Session): Access {
  const m = (s.user.app_metadata ?? {}) as { role?: string; org_id?: string };
  const role = m.role === 'super-admin' ? 'super-admin' : 'site-admin';
  // A super admin works on the dashboard of the site last chosen in this browser (the demo site at first).
  return { email: s.user.email ?? '', name: s.user.user_metadata?.name, role, orgId: m.org_id ?? (role === 'super-admin' ? localStorage.getItem('careinn-hospital-id') || 'org-demo' : null) };
}

const rawSet = Storage.prototype.setItem, rawRemove = Storage.prototype.removeItem;
const pending = new Map<string, string | null>();
let timer: ReturnType<typeof setTimeout> | undefined;
let failed = false;
/** Another tab opened a different site or signed out: this browser's saved data is no longer this tab's. */
let detached = false;
const LEAVING = 'careinn-leaving-site';
/** The site whose saved data this browser holds. */
const DATA_SITE = 'careinn-data-site';

const SETTINGS = 'careinn_moment_settings';
/** The settings as last read from or saved to the server, to tell what changed here. */
let settingsBase: string | null = null;

async function flush() {
  timer = undefined;
  const batch = [...pending]; pending.clear();
  const at = new Date().toISOString(), by = access?.email ?? null;
  const ups = batch.filter(([, v]) => v !== null).map(([k, v]) => ({ scope: scopeOf(k), key: k, value: v, updated_at: at, updated_by: by }));
  const dels = batch.filter(([, v]) => v === null).map(([k]) => k);
  const sb = supabase();
  const errs: string[] = [];
  const mine = ups.find(u => u.key === SETTINGS);
  if (mine) {
    const { data, error } = await sb.from(TABLE).select('value').eq('scope', 'central').eq('key', SETTINGS).maybeSingle();
    if (error) { ups.splice(ups.indexOf(mine), 1); errs.push(error.message); }
    else {
      const local = mine.value as string;
      mine.value = mergeSettings(settingsBase, local, data?.value as string | null);
      settingsBase = mine.value;
      // Others' changes came in with it: show them here too, unless something newer is waiting to be saved.
      if (mine.value !== local && !detached && !pending.has(SETTINGS)) {
        rawSet.call(localStorage, SETTINGS, mine.value);
        window.dispatchEvent(new CustomEvent('careinn-settings-merged'));
      }
    }
  }
  if (ups.length) { const { error } = await sb.from(TABLE).upsert(ups); if (error) errs.push(error.message); }
  for (const k of dels) { const { error } = await sb.from(TABLE).delete().eq('scope', scopeOf(k)).eq('key', k); if (error) errs.push(error.message); }
  if (errs.length) {
    batch.forEach(([k, v]) => { if (!pending.has(k)) pending.set(k, v); }); // keep for the next try
    if (!failed) { failed = true; window.dispatchEvent(new CustomEvent('careinn-backend', { detail: { ok: false, error: errs[0] } })); }
    timer = setTimeout(flush, 10_000);
  } else if (failed) { failed = false; window.dispatchEvent(new CustomEvent('careinn-backend', { detail: { ok: true } })); }
}
/** Saves what is waiting now, so what follows (a publish) uses the merged data. */
export async function saveNow(): Promise<void> {
  if (pending.size) { clearTimeout(timer); await flush(); }
}
const queue = (k: string, v: string | null) => { pending.set(k, v); clearTimeout(timer); timer = setTimeout(flush, 600); };

/** Load the saved data into localStorage, upload what isn't saved yet, then start mirroring writes. */
export async function startSync(a: Access): Promise<void> {
  access = a;
  const sb = supabase();
  const { data, error } = await sb.from(TABLE).select('scope,key,value').in('scope', ['central', a.orgId ?? 'org-demo']);
  if (error) throw new Error(error.message);
  const remote = new Map((data ?? []).map(r => [r.key as string, r.value as string | null]));
  settingsBase = remote.get(SETTINGS) ?? null;
  const site = a.orgId ?? 'central', holds = localStorage.getItem(DATA_SITE);
  if (holds !== null && holds !== site) {
    const left = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!).filter(k => !isLocal(k) && !CENTRAL.has(k));
    left.forEach(k => rawRemove.call(localStorage, k));
  }
  rawSet.call(localStorage, DATA_SITE, site);
  remote.forEach((v, k) => { if (v === null) rawRemove.call(localStorage, k); else rawSet.call(localStorage, k, v); });
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (!isLocal(k) && !remote.has(k)) queue(k, localStorage.getItem(k));
  }

  // Before every store's own listener: when another tab leaves this site, its cleared data must not be read here as
  // "nothing saved yet" (stores would start again from the samples and save those). Save what is waiting, then reload.
  window.addEventListener('storage', e => {
    if (detached) { e.stopImmediatePropagation(); return; }
    if (e.key !== LEAVING || !e.newValue) return;
    e.stopImmediatePropagation();
    clearTimeout(timer);
    const last = pending.size ? flush() : Promise.resolve();
    detached = true;
    void last.finally(() => setTimeout(() => location.replace('/'), 500));
  });

  Storage.prototype.setItem = function (k: string, v: string) {
    if (detached && this === localStorage) return;
    const same = this === localStorage && localStorage.getItem(k) === String(v); // pages save what they just read, on opening
    rawSet.call(this, k, v);
    if (this === localStorage && !isLocal(k) && !same) queue(k, String(v));
  };
  Storage.prototype.removeItem = function (k: string) {
    if (detached && this === localStorage) return;
    rawRemove.call(this, k);
    if (this === localStorage && !isLocal(k)) queue(k, null);
  };
  window.addEventListener('beforeunload', () => { if (pending.size) void flush(); });

  sb.channel('dashboard-state').on('postgres_changes', { event: '*', schema: 'public', table: TABLE }, (p: { new?: Record<string, unknown>; old?: Record<string, unknown> }) => {
    const row = (p.new && 'key' in p.new ? p.new : p.old) as { scope?: string; key?: string; value?: string | null; updated_by?: string } | undefined;
    if (!row?.key || row.updated_by === access?.email) return;
    if (row.scope !== 'central' && row.scope !== access?.orgId) return;
    const value = !p.new || !('key' in p.new) ? null : row.value ?? null;
    if (row.key === SETTINGS) settingsBase = value;
    if (localStorage.getItem(row.key) === value) return; // saved again, nothing changed
    if (value === null) rawRemove.call(localStorage, row.key); else rawSet.call(localStorage, row.key, value);
    window.dispatchEvent(new CustomEvent('careinn-backend-remote', { detail: {
      key: row.key, by: row.updated_by, tell: announced(row.scope!, row.key, location.pathname.startsWith('/admin')),
    } }));
  }).subscribe();
}

export async function signOut() {
  if (!backendOn) return;
  if (pending.size) await flush();
  await supabase().auth.signOut();
  clearSiteData();
}

/** Opens another site's dashboard (full-access account only). The site on screen is saved and cleared from this
 *  browser first, so nothing of it is copied to the other one. */
export async function openSiteDashboard(site: string) {
  if (backendOn) {
    if (access?.role !== 'super-admin') throw new Error('Only the full-access account can open another site.');
    if (pending.size) await flush();
    if (pending.size) throw new Error('The last changes are not saved to the server yet. Try again in a moment.');
    clearSiteData();
  }
  rawSet.call(localStorage, 'careinn-hospital-id', site);
  window.location.href = '/';
}

/** Removes the saved data of the account that was signed in, so the next account loads only its own. */
export function clearSiteData() {
  // Other open tabs stop first, and this one stops saving: it is about to leave too.
  rawSet.call(localStorage, LEAVING, String(Date.now()));
  detached = access !== null;
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (!isLocal(k)) keys.push(k); }
  keys.forEach(k => rawRemove.call(localStorage, k));
  // The next account starts on its own site, not the one this account was on.
  rawRemove.call(localStorage, 'careinn-hospital-id');
  rawRemove.call(localStorage, 'careinn_admin_session');
}
