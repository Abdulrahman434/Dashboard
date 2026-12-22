/**
 * Data APIs CareInn calls (Third-Party Integrations → APIs), e.g. prayer times from Aladhan.
 *
 * One API is called once per site per day ahead: placeholders in its URL are filled from that site's city
 * ({site.city}, {site.country}, {site.lat}, {site.lng}, {site.tz}) and {date} (DD-MM-YYYY), {year}, {month}.
 * Only the chosen variables are kept, by site and date, and published with the moments; terminals read
 * today's value. The dashboard refreshes them when it opens (once a day) and when it publishes.
 * TODO(backend): supabase/functions/refresh-apis does the same at 00:05 every night without a browser.
 */
import { useSyncExternalStore } from 'react';
import { getDb as getAdminDb } from '../admin/store/adminStore';
import { cityByName } from '../admin/store/cities';
import type { CardType, DataApi } from './types';
import { PRAYERS } from './catalog';
import { schedulePublish } from './publish';
import { getMomentsDb } from './store';

/** values[apiId][site][YYYY-MM-DD][variable] = value */
export type ApiValues = Record<string, Record<string, Record<string, Record<string, string>>>>;
interface ApiState {
  values: ApiValues;
  ran: Record<string, { at: string; error: string | null }>;
  /** cities[apiId][site]: the city its values were fetched for, to notice a site that moved. */
  cities?: Record<string, Record<string, string>>;
}

const KEY = 'careinn_api_values';
const read = (): ApiState => { try { return { values: {}, ran: {}, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { values: {}, ran: {} }; } };
let state = read();
const listeners = new Set<() => void>();
const save = (next: ApiState) => { state = next; try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* full */ } listeners.forEach(l => l()); };
export const useApiState = () => useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, () => state);
export const getApiValues = () => state.values;

const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** The site's details an API URL can use. Null when the site's city isn't one we know. */
export function siteVars(site: string): Record<string, string> | null {
  const org = getAdminDb().organizations.find(o => o.id === site);
  const c = cityByName(org?.city);
  if (!c) return null;
  return { 'site.city': c.name, 'site.country': c.country, 'site.lat': String(c.lat), 'site.lng': String(c.lng), 'site.tz': c.tz };
}

export function fillUrl(url: string, vars: Record<string, string>, day: Date): string {
  const all: Record<string, string> = { ...vars, date: `${pad(day.getDate())}-${pad(day.getMonth() + 1)}-${day.getFullYear()}`, year: String(day.getFullYear()), month: String(day.getMonth() + 1) };
  return url.replace(/\{([\w.]+)\}/g, (m, k) => (k in all ? encodeURIComponent(all[k]) : m));
}

/** The value at a path such as data.timings.Fajr (array items by number: data.0.timings.Fajr). */
export function valueAt(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((o, k) => (o != null && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), obj);
}

/** Fetch an API once, for a site and day: the raw response, for Test. */
export async function fetchOnce(api: Pick<DataApi, 'url'>, site: string, day = new Date()): Promise<unknown> {
  const vars = siteVars(site);
  if (!vars && /\{site\./.test(api.url)) throw new Error('This site has no city picked in Sites');
  const r = await fetch(fillUrl(api.url, vars ?? {}, day));
  if (!r.ok) throw new Error(`The API answered ${r.status}`);
  return r.json();
}

/** Sites that have a city we know and aren't hidden. */
export const sitesWithCity = () => getAdminDb().organizations.filter(o => !o.hidden && cityByName(o.city)).map(o => o.id);

/** Fetch every API for the given sites, today and the days ahead. Keeps only the API's variables. */
export async function refreshApis(apis: DataApi[], sites = sitesWithCity()): Promise<void> {
  const values: ApiValues = structuredClone(state.values);
  const ran = { ...state.ran };
  const cities = structuredClone(state.cities ?? {});
  const today = ymd(new Date());
  for (const api of apis) {
    let error: string | null = null;
    for (const site of sites) {
      const vars = siteVars(site); if (!vars) continue;
      const per = (values[api.id] ??= {})[site] ??= {};
      // The site moved: the days kept from its old city are wrong here, even if the new ones can't be fetched.
      const from = cities[api.id] ??= {};
      if (from[site] && from[site] !== vars['site.city']) for (const d of Object.keys(per)) delete per[d];
      from[site] = vars['site.city'];
      for (let i = 0; i < Math.max(1, api.days); i++) {
        const day = new Date(); day.setDate(day.getDate() + i);
        try {
          const r = await fetch(fillUrl(api.url, vars, day));
          if (!r.ok) throw new Error(`answered ${r.status}`);
          const json = await r.json();
          per[ymd(day)] = Object.fromEntries(api.variables.map(v => [v, String(valueAt(json, v) ?? '')]));
        } catch (e) {
          error = `${getAdminDb().organizations.find(o => o.id === site)?.name ?? site}: ${(e as Error).message || 'could not reach the API'}`;
          break;
        }
      }
      // Drop days that have passed.
      for (const d of Object.keys(per)) if (d < today) delete per[d];
    }
    ran[api.id] = { at: new Date().toISOString(), error };
  }
  save({ values, ran, cities });
  schedulePublish(getMomentsDb);
}

/** Sites without today's values, or with another city's: added, shown again or moved since the last refresh. */
export function sitesToFetch(values: ApiValues[string] | undefined, sites: { id: string; city: string }[], cities: Record<string, string> | undefined, today: string): string[] {
  return sites.filter(s => !values?.[s.id]?.[today] || (cities?.[s.id] && cities[s.id] !== s.city)).map(s => s.id);
}

let refreshing = false;
/** Refresh once a day while the dashboard is open (the server job does it at night), when a variable was added since,
 *  and at once for a site that has none of today's values yet or changed city. */
export async function refreshIfStale(apis: DataApi[]): Promise<void> {
  if (refreshing) return;
  refreshing = true;
  try {
    const today = ymd(new Date());
    const added = (a: DataApi) => Object.values(state.values[a.id] ?? {}).some(days => days[today] && a.variables.some(v => !(v in days[today])));
    const isStale = (a: DataApi) => { const r = state.ran[a.id]; return !r || ymd(new Date(r.at)) !== today || !!r.error || added(a); };
    const stale = apis.filter(isStale), rest = apis.filter(a => !isStale(a));
    if (stale.length) await refreshApis(stale);
    const places = sitesWithCity().map(id => ({ id, city: siteVars(id)!['site.city'] }));
    for (const a of rest) {
      const missing = sitesToFetch(state.values[a.id], places, state.cities?.[a.id], today);
      if (missing.length) await refreshApis([a], missing);
    }
  } finally { refreshing = false; }
}

/** A third-party card's time on a date: from the fetched values, else (for prayers) the sample time, marked not live. */
export function apiTime(t: CardType, site: string, date: string): { at: string; live: boolean } | null {
  const a = t.definition.api; if (!a) return null;
  if (/^\d{1,2}:\d{2}$/.test(a.time_var)) return { at: a.time_var.padStart(5, '0'), live: true }; // a fixed time typed in
  const v = timeOf(state.values[a.api_id]?.[site]?.[date]?.[a.time_var]);
  if (v) return { at: v.padStart(5, '0'), live: true };
  const key = a.time_var.split('.').pop()?.toLowerCase();
  const p = PRAYERS.find(x => x.key === key);
  return p ? { at: p.at, live: false } : null;
}

/** A prayer's or sunrise's time at a site on a date ("sunrise" → data.timings.Sunrise), or null when it wasn't fetched. */
export function dayTime(key: string, site: string, date: string): string | null {
  for (const sites of Object.values(state.values)) {
    const hit = Object.entries(sites[site]?.[date] ?? {}).find(([k]) => k.toLowerCase().endsWith(`.${key}`));
    const v = timeOf(hit?.[1]);
    if (v) return v.padStart(5, '0');
  }
  return null;
}

/** A time variable's value, read as HH:MM ("05:12 (+03)" → "05:12"). */
export const timeOf = (v: string | undefined) => (v ?? '').match(/(\d{1,2}):(\d{2})/)?.[0] ?? '';
