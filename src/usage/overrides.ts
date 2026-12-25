/**
 * What staff set on a real tablet in CareInn15 (room, bed, building, floor, point of contact,
 * group, tag, active; the home layout of a TV). Saved per site (synced with the backend like other dashboard data),
 * keyed by serial. The room and bed are also how an O-sense patient is matched to a tablet.
 */
import { useMemo, useSyncExternalStore } from 'react';
import { sampleFields, sampleSite } from './sample';

export interface TabletFields { roomNo?: string; bedNo?: string; building?: string; floor?: string; poc?: string; group?: string; tag?: string; isActive?: boolean; /** CareTV: this TV's own home layout; empty = its group's (services/tvLayouts.ts) */ layout?: string }
const KEY = 'careinn-device-overrides';

const read = (): Record<string, TabletFields> => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
let cache = read();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());
window.addEventListener('storage', e => { if (e.key === KEY) { cache = read(); emit(); } });
window.addEventListener('careinn-backend-remote', () => { cache = read(); emit(); });

export function setTabletField(serial: string, patch: TabletFields) {
  cache = { ...cache, [serial]: { ...cache[serial], ...patch } };
  localStorage.setItem(KEY, JSON.stringify(cache));
  emit();
  if ('group' in patch || 'layout' in patch) window.dispatchEvent(new Event('careinn-tablet-group'));
}
/** Puts tablets in a group ('' = none), saved once. The same value CareInn15 shows and edits. */
export function setTabletGroups(groups: Record<string, string>) {
  const entries = Object.entries(groups);
  if (!entries.length) return;
  cache = { ...cache, ...Object.fromEntries(entries.map(([serial, group]) => [serial, { ...cache[serial], group }])) };
  localStorage.setItem(KEY, JSON.stringify(cache));
  emit();
  window.dispatchEvent(new Event('careinn-tablet-group'));
}
export const getTabletFields = () => cache;
/** What staff saved, real tablets only. */
export const useSavedTabletFields = () =>
  useSyncExternalStore(cb => { listeners.add(cb); return () => { listeners.delete(cb); }; }, () => cache);

/** For pages that list terminals: also the rooms and groups of the sample terminals, on logins that show those. */
export function useTabletFields(): Record<string, TabletFields> {
  const saved = useSavedTabletFields();
  return useMemo(() => {
    const site = sampleSite();
    if (!site) return saved;
    const all = { ...sampleFields(site) };
    (Object.entries(saved) as [string, TabletFields][]).forEach(([serial, f]) => { all[serial] = { ...all[serial], ...f }; });
    return all;
  }, [saved]);
}
