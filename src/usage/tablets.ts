/**
 * Real tablet data for the dashboard (server side: supabase/sql/tablet_api.sql).
 * - Live (pushed by the tablets every 30 s and on change): online/offline, active/standby, admitted, first patient login.
 * - Usage (exact open/close times): uploaded by the tablets every day at 14:00, and when someone presses Sync here.
 * - Site keys: one per site, made in admin → Sites; the key itself is shown once.
 * - Hospital logins without tablets get sample terminals instead (sample.tsx).
 * Needs the dashboard backend (VITE_DASHBOARD_BACKEND=supabase); without it every hook returns nothing.
 */
import { useEffect, useMemo, useState } from 'react';
import { backendOn, getAccess, supabase } from '../backend/sync';
import { useAdminDb } from '../admin/store/adminStore';
import { isOnlineAt } from './deviceStatus';
import { placedElsewhere } from './siteDevices';
import { sampleSite, sampleSync, sampleUsage, useSampleDevices } from './sample';

export interface LiveDevice {
  serial: string; site: string; state: 'active' | 'standby'; admitted: boolean; admitted_at: string | null;
  first_login_at: string | null; room: string | null; app_version: string | null; last_seen: string; last_usage_upload: string | null;
}
export interface UsageRow {
  serial: string; kind: 'app' | 'module' | 'channel' | 'pdf'; source: 'system' | 'third-party' | 'careinn';
  name: string; package: string; started_at: string; ended_at: string; seconds: number;
}

export const isOnline = (d: LiveDevice, now = Date.now()) => isOnlineAt([d.last_seen], now);
const currentSite = () => getAccess()?.orgId ?? 'org-demo';

/** Live status of the site's tablets, kept up to date. */
export function useLiveDevices(): { devices: LiveDevice[]; now: number; ready: boolean } {
  const [devices, setDevices] = useState<LiveDevice[]>([]);
  const [now, setNow] = useState(Date.now());
  const [ready, setReady] = useState(false);
  const sample = sampleSite();
  const samples = useSampleDevices(sample);
  useEffect(() => {
    if (!backendOn || sample) return;
    const sb = supabase();
    const site = currentSite();
    let alive = true;
    const load = async () => {
      const { data } = await sb.from('device_live').select('*').eq('site', site).order('serial');
      if (alive) { setDevices((data ?? []) as LiveDevice[]); setReady(true); }
    };
    void load();
    const ch = sb.channel(`device-live-${site}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'device_live', filter: `site=eq.${site}` }, () => void load())
      .subscribe();
    const tick = setInterval(() => setNow(Date.now()), 15_000); // online turns offline when the reports stop (deviceStatus.ts)
    return () => { alive = false; clearInterval(tick); void sb.removeChannel(ch); };
  }, []);
  // A tablet moved to another site in admin reports for its old one until it picks up the change: not this site's any more.
  const db = useAdminDb();
  const mine = useMemo(() => devices.filter(d => !placedElsewhere(db, d.serial, currentSite())), [devices, db]);
  return sample ? samples : { devices: mine, now, ready };
}

const PAGE = 1000; // the server returns at most this many rows per request

/** Every usage row of one tablet (or the whole site) since a date, newest first. */
export async function fetchUsage(since: Date, serial?: string): Promise<UsageRow[]> {
  const sample = sampleSite();
  if (sample) return sampleUsage(sample, since, serial);
  if (!backendOn) return [];
  const page = async (n: number) => {
    let q = supabase().from('device_usage').select('serial,kind,source,name,package,started_at,ended_at,seconds', n ? undefined : { count: 'exact' })
      .eq('site', currentSite()).gte('started_at', since.toISOString());
    if (serial) q = q.eq('serial', serial);
    const { data, error, count } = await q.order('started_at', { ascending: false }).order('id', { ascending: false }).range(n * PAGE, (n + 1) * PAGE - 1);
    if (error) throw new Error(error.message);
    return { rows: (data ?? []) as UsageRow[], count: count ?? 0 };
  };
  const first = await page(0);
  const rows = first.rows;
  const pages = Math.ceil(first.count / PAGE);
  for (let n = 1; n < pages; n += 6) {
    const batch = await Promise.all(Array.from({ length: Math.min(6, pages - n) }, (_, k) => page(n + k)));
    batch.forEach(b => rows.push(...b.rows));
  }
  return rows;
}

/**
 * Asks the site's tablets (or one) to upload their usage now. Resolves when every asked tablet has uploaded,
 * or after the timeout with the ones that did not answer (offline tablets upload once they are back, at the latest after the next daily sync).
 */
export async function requestSync(serials: string[], timeoutMs = 20_000): Promise<{ answered: string[]; missing: string[] }> {
  const sample = sampleSite();
  if (sample) return sampleSync(sample, serials);
  const sb = supabase();
  const site = currentSite();
  const askedAt = Date.now();
  const answered = new Set<string>();
  const done = new Promise<void>(resolve => {
    const ch = sb.channel(`usage-wait-${askedAt}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'device_live', filter: `site=eq.${site}` }, (p: { new: Record<string, unknown> }) => {
        const d = p.new as unknown as LiveDevice;
        if (d.last_usage_upload && new Date(d.last_usage_upload).getTime() >= askedAt - 1000 && serials.includes(d.serial)) answered.add(d.serial);
        if (serials.every(s => answered.has(s))) { void sb.removeChannel(ch); resolve(); }
      })
      .subscribe();
    setTimeout(() => { void sb.removeChannel(ch); resolve(); }, timeoutMs);
  });
  const topic = sb.channel(`careinn-usage:${site}`);
  await new Promise<void>(res => topic.subscribe(s => { if (s === 'SUBSCRIBED') res(); }));
  await topic.send({ type: 'broadcast', event: 'sync', payload: serials.length === 1 ? { serial: serials[0] } : {} });
  await done;
  void sb.removeChannel(topic);
  return { answered: [...answered], missing: serials.filter(s => !answered.has(s)) };
}

// ── Site keys (admin) ────────────────────────────────────────────────────────
export interface SiteKey { site: string; last4: string; created_at: string; created_by: string | null }
export async function fetchSiteKeys(): Promise<SiteKey[]> {
  if (!backendOn) return [];
  const { data } = await supabase().from('site_keys').select('site,last4,created_at,created_by');
  return (data ?? []) as SiteKey[];
}
/** The site's key (made if the site has none). Only admins of the site get it. */
export async function getSiteKey(site: string): Promise<string> {
  const { data, error } = await supabase().rpc('site_key_get', { p_site: site });
  if (error) throw new Error(error.message);
  return data as string;
}
/** Makes a new key for the site (the old one stops working) and returns it, once. */
export async function rotateSiteKey(site: string): Promise<string> {
  const { data, error } = await supabase().rpc('site_key_rotate', { p_site: site });
  if (error) throw new Error(error.message);
  return data as string;
}

/** "2 h 05 min", "12 min", "40 s". */
export function duration(sec: number): string {
  if (sec < 60) return `${Math.round(sec)} s`;
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}
