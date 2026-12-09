/**
 * Publishes each hospital's moments to its screens: one row per site in the Supabase
 * "moments_published" table (docs/supabase-poc.sql), read by the bedside app.
 * TODO(backend): becomes GET /moments/v1/device/{serial} (docs/moments-strategy.md).
 *
 * After each publish the site's screens get a "sync" broadcast and fetch at once.
 * Only what a screen may show goes out: published card types the hospital has available,
 * and that hospital's moments and settings. Bundled images become absolute URLs.
 */
import { useSyncExternalStore } from 'react';
import type { MomentsDb } from './types';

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
const abs = (src: string | null | undefined) => {
  if (!src) return null;
  const url = /^(https?:|data:)/.test(src) ? src : new URL(src, location.origin).href;
  return isLocal(url) ? null : url;
};

export function payloadFor(db: MomentsDb, site: string) {
  const available = new Set(db.integrations.filter(i => i.hospital_id === site && i.available).map(i => i.card_type_id));
  const cardTypes = db.cardTypes
    .filter(t => t.status === 'published' && available.has(t.id))
    .map(t => ({ ...t, definition: { ...t.definition, defaults: { ...t.definition.defaults, image: abs(t.definition.defaults.image) ?? '' } } }));
  const ids = new Set(cardTypes.map(t => t.id));
  return {
    version: 1,
    site,
    published_at: new Date().toISOString(),
    settings: db.settings.find(s => s.hospital_id === site) ?? null,
    cardTypes,
    moments: db.moments.filter(m => m.hospital_id === site && ids.has(m.card_type_id)).map(m => ({ ...m, image_url: abs(m.image_url) })),
  };
}

let timer: ReturnType<typeof setTimeout> | undefined;

/** Publish every hospital that has moments, a moment after the last change. */
export function schedulePublish(db: MomentsDb) {
  if (!publishConfigured) return;
  clearTimeout(timer);
  timer = setTimeout(async () => {
    const sites = [...new Set([...db.moments.map(m => m.hospital_id), ...db.integrations.map(i => i.hospital_id)])];
    const rows = sites.map(site => ({ site, payload: payloadFor(db, site), updated_at: new Date().toISOString() }));
    try {
      const r = await fetch(`${URL_}/rest/v1/moments_published?on_conflict=site`, {
        method: 'POST',
        headers: { apikey: KEY!, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(rows),
      });
      if (r.ok) {
        // Tell each site's screens to fetch now (Realtime broadcast, topic "careinn-moments:<site>").
        await fetch(`${URL_}/realtime/v1/api/broadcast`, {
          method: 'POST',
          headers: { apikey: KEY!, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages: sites.map(site => ({ topic: `careinn-moments:${site}`, event: 'sync', payload: { at: new Date().toISOString() }, private: false })) }),
        }).catch(() => { /* screens still fetch on start and reconnect */ });
      }
      set(r.ok ? { at: new Date().toISOString(), error: null } : { at: state.at, error: r.status === 404 ? 'Screens table missing' : `Publish failed (${r.status})` });
    } catch {
      set({ at: state.at, error: 'Offline' });
    }
  }, 800);
}
