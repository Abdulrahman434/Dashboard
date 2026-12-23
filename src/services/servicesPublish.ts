/**
 * Sends the services made in CareSuite Manager to the site's tablets and TVs: one row per site in the Supabase table
 * "services_published" (supabase/sql/service_requests.sql). Saved when a category, an item or the workflow changes, and
 * when the dashboard opens with something not sent yet; the database then tells the screens to fetch.
 */
import { createElement, useSyncExternalStore } from 'react';
import { backendOn, currentSiteId, getAccess, supabase } from '../backend/sync';
import { CARESUITE_EVENT, careSuiteService } from './careSuiteService';
import { TV_ICONS } from '../components/caresuite/tvIcons';
import { CARESUITE_ICONS, loadAllIcons } from '../components/caresuite/careSuiteIcons';
import { uploadFile } from '../moments/publish';

const TABLE = 'services_published';
/** Built-in photos (public/services) are served by the live dashboard, also when published from a local copy. */
const PUBLIC_DASHBOARD = (import.meta as unknown as { env: Record<string, string | undefined> }).env.VITE_PUBLIC_DASHBOARD_URL || 'https://dashboard.careinn.com';

export interface ServicesPublishState { at: string | null; error: string | null }
let state: ServicesPublishState = { at: null, error: null };
const listeners = new Set<() => void>();
const set = (s: ServicesPublishState) => { state = s; listeners.forEach((l) => l()); };
export const useServicesPublishState = () => useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => state);

const svgUrl = (inner: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'>${inner}</svg>`)}`;
const drawn = new Map<string, string>();
/** Any chosen icon as one single-colour SVG picture, so a screen can show it without knowing the icon library. */
async function iconSvg(name?: string, uploaded?: string): Promise<string> {
  if (uploaded) return uploaded;
  if (!name) return '';
  if (drawn.has(name)) return drawn.get(name)!;
  let url = '';
  if (name.startsWith('tv:')) url = svgUrl((TV_ICONS[name.slice(3)] ?? []).map((d) => `<path d='${d}'/>`).join(''));
  else {
    const Icon = CARESUITE_ICONS[name] ?? (await loadAllIcons())[name];
    if (Icon) {
      const { renderToStaticMarkup } = await import('react-dom/server');
      url = svgUrl(renderToStaticMarkup(createElement(Icon)).replace(/^<svg[^>]*>|<\/svg>$/g, ''));
    }
  }
  drawn.set(name, url);
  return url;
}

const photos = new Map<string, string>();
/** An uploaded photo goes to public storage; the same photo always gets the same link. */
async function photo(src?: string): Promise<string> {
  if (!src) return '';
  if (src.startsWith('/')) return PUBLIC_DASHBOARD + src;
  if (!src.startsWith('data:')) return /^https:/.test(src) ? src : '';
  if (!photos.has(src)) {
    const blob = await (await fetch(src)).blob();
    photos.set(src, await uploadFile(new File([blob], 'photo', { type: blob.type })));
  }
  return photos.get(src)!;
}

/** What the screens read. Field names follow the CareInn API style (snake_case). */
export async function buildMenu() {
  const categories = await Promise.all(careSuiteService.listPatientMenu().map(async (c) => ({
    id: c.id, name_en: c.displayNameEn, name_ar: c.displayNameAr, subheading_en: c.subheadingEn, subheading_ar: c.subheadingAr,
    tone: c.tone, card_style: c.cardStyle, allow_multiple: c.allowMultiple, icon: c.iconSvg ? '' : c.icon, icon_svg: await iconSvg(c.icon, c.iconSvg),
    items: await Promise.all(c.items.map(async (i) => ({
      id: i.id, name_en: i.nameEn, name_ar: i.nameAr, image: await photo(i.image), icon: i.iconSvg ? '' : i.icon ?? '', icon_svg: await iconSvg(i.icon, i.iconSvg),
      type: i.type, priority: i.priority, groups: i.groups, platforms: i.platforms ?? ['bedside', 'tv'],
    }))),
  })));
  const workflow = careSuiteService.listWorkflow().map((s) => ({ id: s.id, status: s.status, status_ar: s.statusAr ?? '' }));
  return { version: 1, categories, workflow };
}
async function hash(v: unknown) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(v))));
  return [...h.slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The version on the server: undefined = not read yet, null = nothing sent so far. */
let sent: string | null | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let busy = false, again = false;

async function publish() {
  if (busy) { again = true; return; }
  busy = true;
  try {
    const site = currentSiteId(), table = supabase().from(TABLE);
    if (sent === undefined) {
      const { data, error } = await table.select('menu->>hash, updated_at').eq('site', site).maybeSingle();
      if (error) throw new Error(error.message);
      sent = (data?.hash as string | undefined) ?? null;
      if (data) set({ at: data.updated_at as string, error: null });
    }
    const menu = await buildMenu(), h = await hash(menu);
    if (h !== sent) {
      const at = new Date().toISOString();
      const { error } = await supabase().from(TABLE).upsert({ site, menu: { ...menu, hash: h }, updated_at: at, updated_by: getAccess()?.email ?? null });
      if (error) throw new Error(error.message);
      sent = h;
      set({ at, error: null });
    } else if (state.error) set({ ...state, error: null });
  } catch (e) {
    const m = (e as Error).message || 'Offline';
    set({ ...state, error: /services_published/.test(m) ? 'the services table is not set up on the server yet' : m });
    clearTimeout(timer); timer = setTimeout(publish, 60_000);
  } finally {
    busy = false;
    if (again) { again = false; void publish(); }
  }
}

let started = false;
export function startServicesPublish() {
  if (started || !backendOn || !getAccess()) return;
  started = true;
  const soon = () => { clearTimeout(timer); timer = setTimeout(publish, 1200); };
  window.addEventListener(CARESUITE_EVENT, (e) => { if ((e as CustomEvent).detail !== 'requests') soon(); });
  soon();
}
