import { PACKAGE_PREFIX, localPackages } from './packages';
import { builtIn } from './builtin';
/**
 * Publishes each hospital's moments to its screens: one row per site in the Supabase
 * "moments_published" table (docs/supabase-poc.sql), read by the bedside app.
 * TODO(backend): becomes GET /moments/v1/device/{serial} (docs/moments-strategy.md).
 *
 * After each publish the site's screens get a "sync" broadcast and fetch at once.
 * Only what a screen may show goes out: published card types the hospital has available,
 * and that hospital's moments and settings. Bundled images become absolute URLs.
 */
import { isTimed, normalizeCta } from './catalog';
import type { ImageSet, Cta, Platform } from './types';
import { useSyncExternalStore } from 'react';
import { getApiValues, siteVars } from './apis';
import type { MomentsDb } from './types';
import { backendOn, getAccess, saveNow, supabase } from '../backend/sync';
import { HOSPITAL_PROFILES, withScreenDefaults } from '../services/screenDefaults';

const env = (import.meta as unknown as { env: Record<string, string | undefined> }).env;
const URL_ = env.VITE_POC_SUPABASE_URL;
const KEY = env.VITE_POC_SUPABASE_ANON_KEY;
export const publishConfigured = !!(URL_ && KEY);

export interface PublishState { at: string | null; error: string | null }
let state: PublishState = { at: null, error: null };
const listeners = new Set<() => void>();
const set = (s: PublishState) => { state = s; listeners.forEach(l => l()); };
export const usePublishState = () =>
  useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, () => state);

/** A copy running on this computer can't serve images to terminals. */
const isLocal = (url: string) => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/.test(url);
// Images that only exist on this computer or inside this build, uploaded to public storage at publish.
const uploaded = new Map<string, string>();
/** A file kept as text may travel inside the payload only when tiny; bigger ones make the save time out (500). */
const MAX_INLINE = 60_000;
const tooBig = (src: string) => src.startsWith('data:') && src.length > MAX_INLINE;
const abs = (src: string | null | undefined) => {
  if (!src) return null;
  if (uploaded.has(src)) return uploaded.get(src)!;
  if (tooBig(src)) return null;
  const own = builtIn(src)?.src ?? src;
  const url = /^(https?:|data:)/.test(own) ? own : new URL(own, location.origin).href;
  return isLocal(url) ? null : url;
};
const MEDIA_BUCKET = 'moments-media';
const PUBLIC_DASHBOARD = env.VITE_PUBLIC_DASHBOARD_URL || 'https://dashboard.careinn.com';
/** The same file always gets the same name, so publishing again doesn't store a second copy. */
async function hashName(blob: Blob) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
  const ext = (blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace(/[^\w]/g, '');
  return `media-${[...h.slice(0, 12)].map(b => b.toString(16).padStart(2, '0')).join('')}.${ext}`;
}
/** Uploads every local image the payload uses, so screens get a public link instead of nothing. Returns how many files stayed behind. */
async function uploadLocalImages(db: MomentsDb): Promise<number> {
  const srcs = new Set<string>();
  const add = (v?: string | null) => { if (v && !v.startsWith('blob:') && !uploaded.has(v)) { if (v.startsWith('data:')) { if (tooBig(v)) srcs.add(v); return; } if (builtIn(v)) { srcs.add(v); return; } const u = /^https?:/.test(v) ? v : new URL(v, location.origin).href; if (isLocal(u)) srcs.add(v); } };
  db.moments.forEach(m => { add(m.image_url); Object.values(m.images ?? {}).forEach(add); add(m.video_url); });
  db.cardTypes.forEach(t => { add(t.definition.defaults.image); Object.values(t.definition.defaults.images ?? {}).forEach(add); add(t.definition.defaults.video); });
  db.moments.forEach(m => add(m.cta?.target.startsWith('data:') ? m.cta.target : null));
  db.cardTypes.forEach(t => add(t.definition.defaults.cta?.target?.startsWith('data:') ? t.definition.defaults.cta.target : null));
  (db.staff ?? []).forEach(m => add(m.photo));
  if (!backendOn) return [...srcs].filter(tooBig).length;
  for (const src of srcs) {
    try {
      // Built-in pictures are uploaded too: a link into this build dies with the next release.
      const own = builtIn(src);
      let blob = await (await fetch(own?.src ?? src)).blob();
      // A path from the live dashboard's build (/assets/name-hash.jpg) isn't on a local copy: take it from the live site.
      if (!/^(image|video)\//.test(blob.type) && src.startsWith('/')) blob = await (await fetch(PUBLIC_DASHBOARD + src)).blob();
      if (!/^(image|video)\//.test(blob.type)) continue;
      const name = own ? own.file : src.startsWith('data:') ? await hashName(blob) : src.split('?')[0].split('/').pop()!.replace(/[^\w.-]/g, '_') || `image-${Date.now()}`;
      const store = supabase().storage.from(MEDIA_BUCKET);
      const { error } = await store.upload(name, blob, { upsert: true, contentType: blob.type || undefined });
      if (!error) uploaded.set(src, store.getPublicUrl(name).data.publicUrl);
    } catch { /* stays local: left out as before */ }
  }
  return [...srcs].filter(s => tooBig(s) && !uploaded.has(s)).length;
}
/** Puts a picked file (e.g. a Hospital Profile video) in public storage and returns its link. Needs the backend. */
export async function uploadFile(file: File): Promise<string> {
  if (!backendOn) throw new Error('backend off');
  const name = await hashName(file);
  const store = supabase().storage.from(MEDIA_BUCKET);
  const { error } = await store.upload(name, file, { upsert: true, contentType: file.type || undefined });
  if (error) throw error;
  return store.getPublicUrl(name).data.publicUrl;
}
/** Puts a picked image (data URL) in public storage and returns its link. Without the backend it stays a data URL. */
export async function uploadMedia(data: string): Promise<string> {
  if (!backendOn) return data;
  const blob = await (await fetch(data)).blob();
  const name = `screen-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}.${blob.type.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg'}`;
  const store = supabase().storage.from(MEDIA_BUCKET);
  const { error } = await store.upload(name, blob, { contentType: blob.type || undefined });
  if (error) throw error;
  return store.getPublicUrl(name).data.publicUrl;
}
const fixCta = (raw?: Cta | null): Cta | null | undefined => {
  if (!raw) return raw;
  const c = normalizeCta(raw);
  // Files and links must be public; apps, UDP and screens pass as they are.
  if (c.target.startsWith(PACKAGE_PREFIX) || c.target.startsWith('service:')) return c; // a hospital service, opened by its package_id
  if (c.kind === 'url' || c.kind === 'pdf' || c.kind === 'image' || c.kind === 'video') {
    const u = abs(c.target);
    return u ? { ...c, target: u } : { type: 'none', target: '', label: c.label };
  }
  return c;
};

/** Services in the production portal's package shape; links must be public. */
/** Each shape's image as a public link; shapes without one are left out. */
const absSet = (set?: ImageSet) => set ? Object.fromEntries(Object.entries(set).map(([k, v]) => [k, abs(v)]).filter(([, v]) => v)) : undefined;
const packagesForScreens = () => localPackages().map(p => ({ ...p, url: p.url ? abs(p.url) ?? null : null }));

export function payloadFor(db: MomentsDb, site: string) {
  const timed = new Map(db.cardTypes.filter(t => isTimed(t.layout) && t.status === 'published').map(t => [t.id, t]));
  const cardTypes = db.cardTypes
    .filter(t => !isTimed(t.layout) && t.status === 'published' && (!t.hospital_id || t.hospital_id === site))
    .map(t => ({ ...t, definition: { ...t.definition, defaults: { ...t.definition.defaults, image: abs(t.definition.defaults.image) ?? '', images: absSet(t.definition.defaults.images), video: abs(t.definition.defaults.video) ?? '', cta: fixCta(t.definition.defaults.cta)! } } }));
  const ids = new Set(cardTypes.map(t => t.id));
  const timedImages = (screen: Platform) => {
    const on = db.moments
      .filter(m => m.hospital_id === site && m.active && timed.has(m.card_type_id) && m.platforms.includes(screen))
      .map(m => ({ m, row: {
        kind: timed.get(m.card_type_id)!.layout, groups: m.groups ?? [], updated_at: m.updated_at, fade_min: m.fade_min, as_screen_saver: !!m.as_screen_saver,
        start_date: m.start_date ?? null, end_date: m.end_date ?? null, // on its dates it shows instead of a set with none
        slots: (m.slots ?? []).map(s => ({ ...s, image: abs(s.image) ?? '' })).filter(s => s.image),
      } }))
      .filter(x => x.row.slots.length);
    // "Also use as the screen saver": sent as one too, unless every screen has a Screen saver moment every day.
    const own = on.some(x => x.row.kind === 'screen-saver' && !x.row.groups.length && !x.row.start_date && !x.row.end_date);
    const savers = own ? [] : on.filter(x => x.row.kind === 'wallpapers' && x.m.as_screen_saver)
      .map(x => ({ ...x.row, kind: 'screen-saver' as const, updated_at: '' })); // a Screen saver moment wins
    return [...on.map(x => x.row), ...savers];
  };
  return {
    version: 1,
    site,
    published_at: new Date().toISOString(),
    settings: withScreenDefaults(site, db.settings.find(s => s.hospital_id === site)),
    // Photos by staff ID; a photo that only works on this computer is dropped (initials show instead).
    staff: (db.staff ?? []).filter(m => m.hospital_id === site).map(m => ({ staff_id: m.staff_id, role: m.role, name: m.name, photo: abs(m.photo) ?? '' })),
    // Saved hospital services an action can point to (service:<id>). The terminal matches them to its own app list by name.
    packages: packagesForScreens(),
    cardTypes,
    // Data API values for this site (e.g. prayer times by day), and what the night job needs to refresh them.
    api_values: Object.fromEntries((db.apis ?? []).filter(a => cardTypes.some(t => t.definition.api?.api_id === a.id)).map(a => [a.id, getApiValues()[a.id]?.[site] ?? {}])),
    apis: (db.apis ?? []).filter(a => cardTypes.some(t => t.definition.api?.api_id === a.id)).map(a => ({ id: a.id, url: a.url, days: a.days, variables: a.variables })),
    site_vars: siteVars(site),
    // Wallpapers and Screen saver moments: apart from the cards, so a screen never shows one as a card.
    timed_images: timedImages('bedside'),
    // One list per device type, so each takes only what was picked for it.
    timed_images_tv: timedImages('tv'),
    timed_images_sign: timedImages('signage'),
    moments: db.moments.filter(m => m.hospital_id === site && ids.has(m.card_type_id)).map(m => ({ ...m, image_url: abs(m.image_url), images: absSet(m.images), video_url: abs(m.video_url ?? undefined) ?? null, cta: fixCta(m.cta) })),
  };
}

let timer: ReturnType<typeof setTimeout> | undefined;

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
/** Saves one site's row. A busy database (5xx) gets a second try. Returns null, or why it failed. */
async function saveRow(row: { site: string; payload: unknown; updated_at: string }): Promise<string | null> {
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(`${URL_}/rest/v1/moments_published?on_conflict=site`, {
      method: 'POST',
      headers: { apikey: KEY!, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(row),
    });
    if (r.ok) return null;
    if (r.status === 404) return 'Screens table missing';
    if (r.status >= 500 && attempt === 0) { await wait(2000); continue; }
    const why = await r.json().then((b: { message?: string }) => b?.message, () => undefined);
    return `Publish failed (${r.status}${why ? `: ${why}` : ''})`;
  }
}

/** Publish every hospital that has moments, a moment after the last change. */
export function schedulePublish(current: () => MomentsDb) {
  if (!publishConfigured) return;
  // Signed out, the store only holds the built-in samples: publishing them would replace the hospital's own moments.
  if (backendOn && !getAccess()) return;
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (backendOn) await saveNow();
    const db = current();
    const left = await uploadLocalImages(db);
    // Sites with moments, integrations, or something else for their screens: a Hospital Profile (About us), a section switched off, a survey, a TV layout.
    const sites = [...new Set([...db.moments.map(m => m.hospital_id), ...db.integrations.map(i => i.hospital_id),
      ...db.settings.filter(s => s.profile?.categories?.length || Object.keys(s.sections_hidden ?? {}).length || s.feedback || s.tv_layouts || Object.keys(s.device_layouts ?? {}).length).map(s => s.hospital_id), ...Object.keys(HOSPITAL_PROFILES)])];
    const rows = sites.map(site => ({ site, payload: payloadFor(db, site), updated_at: new Date().toISOString() }));
    try {
      // One row at a time, so one site's problem doesn't hold back the others.
      const saved: string[] = [];
      let error: string | null = null;
      for (const row of rows) {
        const why = await saveRow(row);
        if (why) error = why; else saved.push(row.site);
      }
      if (saved.length) {
        // Tell each site's screens to fetch now (Realtime broadcast, topic "careinn-moments:<site>").
        await fetch(`${URL_}/realtime/v1/api/broadcast`, {
          method: 'POST',
          headers: { apikey: KEY!, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages: saved.map(site => ({ topic: `careinn-moments:${site}`, event: 'sync', payload: { at: new Date().toISOString() }, private: false })) }),
        }).catch(() => { /* screens still fetch on start and reconnect */ });
      }
      if (!error && left) error = `${left} image or video could not be uploaded`;
      set(error ? { at: state.at, error } : { at: new Date().toISOString(), error: null });
    } catch {
      set({ at: state.at, error: 'Offline' });
    }
  }, 800);
}
