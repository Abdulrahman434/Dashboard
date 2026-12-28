/**
 * Device command channel — proof of concept on Supabase Realtime.
 *
 * One Realtime channel per site ("careinn-devices:<orgId>"):
 *  - presence  : each device tracks { serial, app, version, volume, brightness, ip, mode, at } → Online / Last seen
 *  - broadcast : "command" (admin → device, { id, serial, type, params })
 *                "result"  (device → admin, { id, serial, ok, data?, error? })
 * No tables are needed. Configure with VITE_POC_SUPABASE_URL and VITE_POC_SUPABASE_ANON_KEY in .env.local.
 * Demo devices only — never route real patient screens through the POC.
 */
import { useEffect, useState } from 'react';
import type { AdminDb } from '../store/types';
import { createClient, type RealtimeChannel, type SupabaseClient } from '@jsr/supabase__supabase-js';
import { noteHeard } from '../../usage/deviceStatus';

const URL_ = (import.meta as unknown as { env: Record<string, string | undefined> }).env.VITE_POC_SUPABASE_URL as string | undefined;
const KEY = (import.meta as unknown as { env: Record<string, string | undefined> }).env.VITE_POC_SUPABASE_ANON_KEY as string | undefined;
export const deviceLinkConfigured = !!(URL_ && KEY);

let client: SupabaseClient | null = null;
const sb = () => (client ??= createClient(URL_!, KEY!));

export interface DeviceState { serial: string; app?: string; version?: string; volume?: number; brightness?: number; ip?: string; mode?: string; /** CareInn TV 2.4.0 and newer. */ android?: string; storageFreeMb?: number; storageTotalMb?: number; memoryFreeMb?: number; memoryTotalMb?: number; at: string; /** When this dashboard heard the report (its own clock). */ heardAt: number; /** Site channel the device is connected on. */ site?: string }
export interface CommandResult { id: string; serial: string; ok: boolean; data?: string; error?: string }
export type CommandType = 'screenshot' | 'refresh' | 'restart-app' | 'clear-cache' | 'reboot' | 'set-volume' | 'set-brightness' | 'open-url' | 'open-app' | 'go-home' | 'live-start' | 'live-stop';

export type Signal = { serial: string; session: string; from: 'admin' | 'device'; kind: string; [k: string]: unknown };
const channels = new Map<string, { ch: RealtimeChannel; ready: Promise<void>; listeners: Set<(r: CommandResult) => void>; presence: Set<() => void>; signals: Set<(s: Signal) => void>; heard: Map<string, number> }>();

export const channelName = (orgId: string) => `careinn-devices:${orgId}`;

function site(orgId: string) {
  let s = channels.get(orgId);
  if (s) return s;
  const ch = sb().channel(channelName(orgId), { config: { broadcast: { self: false } } });
  const listeners = new Set<(r: CommandResult) => void>();
  const presence = new Set<() => void>();
  const signals = new Set<(s: Signal) => void>();
  ch.on('broadcast', { event: 'rtc' }, m => signals.forEach(l => l(m.payload as Signal)));
  ch.on('broadcast', { event: 'result' }, m => listeners.forEach(l => l(m.payload as CommandResult)));
  ch.on('presence', { event: 'sync' }, () => presence.forEach(p => p()));
  const ready = new Promise<void>((res, rej) => ch.subscribe(st => {
    if (st === 'SUBSCRIBED') res();
    else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') rej(new Error(`Realtime ${st}`));
  }));
  s = { ch, ready, listeners, presence, signals, heard: new Map() };
  channels.set(orgId, s);
  return s;
}

/** What the devices on a site's channel last sent, keyed by serial, with when it was heard. */
function liveStates(s: ReturnType<typeof site>): Record<string, DeviceState> {
  const r = noteHeard(Object.values(s.ch.presenceState<Omit<DeviceState, 'heardAt'>>()).flat(), s.heard);
  s.heard = r.heard;
  return r.states;
}

/** Live device states of a site, keyed by serial. Empty when the POC is not configured. */
export function useLiveDevices(orgId: string) {
  const [map, setMap] = useState<Record<string, DeviceState>>({});
  useEffect(() => {
    if (!deviceLinkConfigured) return;
    const s = site(orgId);
    const read = () => setMap(liveStates(s));
    s.presence.add(read); read();
    return () => { s.presence.delete(read); };
  }, [orgId]);
  return map;
}

/** Send a command and wait for the device's result (or time out). */
export async function sendCommand(orgId: string, serial: string, type: CommandType, params: Record<string, unknown> = {}, timeoutMs = 20_000): Promise<CommandResult> {
  const s = site(orgId);
  // The channel reconnects by itself after a lost connection; `ready` only knows the first try, so ask the channel.
  for (let i = 0; i < 40 && s.ch.state !== 'joined'; i++) await new Promise(r => setTimeout(r, 250));
  if (s.ch.state !== 'joined') return { id: '', serial, ok: false, error: 'This dashboard is not connected to the devices. Check the internet and try again' };
  const id = crypto.randomUUID();
  return new Promise((resolve) => {
    // An older bedside page may answer "Unknown command" for commands the app itself handles: wait for the app.
    const done = (r: CommandResult) => { if (r.id !== id || (!r.ok && r.error?.startsWith('Unknown command'))) return; clearTimeout(t); s.listeners.delete(done); resolve(r); };
    const t = setTimeout(() => { s.listeners.delete(done); resolve({ id, serial, ok: false, error: 'No answer from the device (timed out)' }); }, timeoutMs);
    s.listeners.add(done);
    s.ch.send({ type: 'broadcast', event: 'command', payload: { id, serial, type, params } });
  });
}

/** Device side: join the site channel, publish state, and run commands addressed to this serial. */
export function connectDevice(orgId: string, state: () => Omit<DeviceState, 'heardAt'>, run: (type: CommandType, params: Record<string, unknown>) => Promise<string | void>) {
  const ch = sb().channel(channelName(orgId), { config: { presence: { key: state().serial } } });
  ch.on('broadcast', { event: 'command' }, async m => {
    const c = m.payload as { id: string; serial: string; type: CommandType; params: Record<string, unknown> };
    if (c.serial !== state().serial) return;
    try {
      const data = await run(c.type, c.params ?? {});
      ch.send({ type: 'broadcast', event: 'result', payload: { id: c.id, serial: c.serial, ok: true, data: data || undefined } });
    } catch (e) {
      ch.send({ type: 'broadcast', event: 'result', payload: { id: c.id, serial: c.serial, ok: false, error: String((e as Error)?.message ?? e) } });
    }
    ch.track({ ...state(), at: new Date().toISOString() });
  });
  ch.subscribe(st => { if (st === 'SUBSCRIBED') ch.track({ ...state(), at: new Date().toISOString() }); });
  const beat = setInterval(() => ch.track({ ...state(), at: new Date().toISOString() }), 15_000);
  return () => { clearInterval(beat); ch.unsubscribe(); };
}

/* ─── Shared registry (Supabase "devices" table) and visitor totals ─── */

/** What a device is, from the app it runs: CareInn TV on a set-top box, CareInn TV for Samsung on the TV itself, CareInn on a bedside terminal. */
export const APP_TYPES: Record<string, 'bedside' | 'set-top-box' | 'tv'> = { 'com.careinn.bedside': 'bedside', 'com.careinn.tv': 'set-top-box', 'com.careinn.tv.samsung': 'tv' };
export const typeOfApp = (app?: string) => APP_TYPES[app ?? ''] ?? 'bedside';

export interface RegistryDevice {
  serial: string; site: string | null; status: 'detected' | 'registered' | 'ignored';
  info: { model?: string; manufacturer?: string; androidId?: string; ip?: string; app?: string; appVersion?: string; uiVersion?: string; screen?: string; language?: string; tizen?: string; update?: string; android?: string; storageFreeMb?: number; storageTotalMb?: number; memoryFreeMb?: number; memoryTotalMb?: number };
  first_seen: string; last_seen: string;
}

const rest = (path: string, init: RequestInit = {}) => fetch(`${URL_}/rest/v1/${path}`, {
  ...init,
  headers: { apikey: KEY!, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
});

/** Devices that reported from the APK for this site, newest first. */
export async function fetchRegistry(site: string): Promise<RegistryDevice[]> {
  if (!deviceLinkConfigured) return [];
  // '*' = every site (Device Inventory).
  const r = await rest(`devices?${site === '*' ? '' : `site=eq.${encodeURIComponent(site)}&`}order=last_seen.desc`);
  return r.ok ? r.json() : [];
}

/** Mark a reported device registered / ignored in the shared registry (no-op if it never reported). */
export async function setRegistryStatus(serial: string, status: RegistryDevice['status']): Promise<boolean> {
  if (!deviceLinkConfigured) return false;
  const r = await rest(`devices?serial=eq.${encodeURIComponent(serial)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status }) });
  return r.ok;
}

/** Puts a device at a site in the shared registry, which the hospital's pages, the tablets and the TVs read.
 *  Leaving a site also ends its registration. A device that never reported has no row yet: nothing to change. */
export async function placeInRegistry(serial: string, siteId: string | null, status?: 'registered' | 'detected'): Promise<boolean> {
  if (!deviceLinkConfigured) return true;
  const st = siteId ? status : 'detected';
  try {
    const r = await rest(`devices?serial=eq.${encodeURIComponent(serial)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ site: siteId, ...(st ? { status: st } : {}) }) });
    return r.ok;
  } catch { return false; }
}

/** What to do when a change could not reach the registry: registered devices are sent again on the next load (alignRegistry). */
export const retryHint = (resent: boolean) => resent ? 'Saved here only. Reload this page to send it again.' : 'Saved here only: the device still follows its old place. Undo the change, then make it again.';

/** Places several devices; returns the serials that could not be saved. */
export async function placeAll(list: { serial: string; site: string | null; status?: 'registered' | 'detected' }[]): Promise<string[]> {
  const ok = await Promise.all(list.map(d => placeInRegistry(d.serial, d.site, d.status)));
  return list.filter((_, i) => !ok[i]).map(d => d.serial);
}

/** Once per page load, registered devices whose registry row says otherwise are put at their site: devices assigned
 *  before the registry followed, and ones registered by serial before they first reported. Only on load, while the
 *  inventory is fresh, so a page left open never undoes a later move. */
let checkedRegistry = false;
export async function alignRegistry(db: AdminDb): Promise<string[]> {
  if (checkedRegistry || !deviceLinkConfigured) return [];
  checkedRegistry = true;
  const rows = await fetchRegistry('*').catch(() => []);
  const wrong = db.devices.filter(d => d.orgId && d.registered).flatMap(d => {
    const r = rows.find(x => x.serial.toLowerCase() === d.serial.toLowerCase());
    return r && r.status !== 'ignored' && (r.site !== d.orgId || r.status !== 'registered') ? [{ serial: r.serial, site: d.orgId, status: 'registered' as const }] : [];
  });
  const failed = await placeAll(wrong);
  return wrong.map(w => w.serial).filter(s => !failed.includes(s));
}

/** Re-reads the registry every 20 s. */
export function useRegistry(site: string) {
  const [rows, setRows] = useState<RegistryDevice[]>([]);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!deviceLinkConfigured) return;
    let alive = true;
    const load = () => fetchRegistry(site).then(r => { if (alive) setRows(r); }).catch(() => {});
    load();
    const t = setInterval(load, 20_000);
    return () => { alive = false; clearInterval(t); };
  }, [site, tick]);
  return { rows, reload: () => setTick(n => n + 1) };
}

export interface VisitSummary {
  total: number; visitors: number;
  places: { country: string; city: string; network: string; visits: number; visitors: number; last_visit: string }[];
  by_day: { day: string; visits: number }[];
}

/** Visitor totals for the last `days` days (aggregates only — no IPs reach the portal). */
export async function fetchVisitSummary(days = 30): Promise<VisitSummary | null> {
  if (!deviceLinkConfigured) return null;
  const r = await rest('rpc/visit_summary', { method: 'POST', body: JSON.stringify({ days }) });
  return r.ok ? r.json() : null;
}

/** Live control: listen to a device's WebRTC signalling (offer, ICE, status). Returns unsubscribe. */
export function onSignal(orgId: string, cb: (s: Signal) => void) {
  const s = site(orgId);
  s.signals.add(cb);
  return () => { s.signals.delete(cb); };
}

/** Live control: send signalling (answer, ICE, stop) to a device. */
export async function sendSignal(orgId: string, body: Omit<Signal, 'from'>) {
  const s = site(orgId);
  await s.ready;
  s.ch.send({ type: 'broadcast', event: 'rtc', payload: { ...body, from: 'admin' } });
}

export interface VisitRow {
  at: string; source: string | null; path: string | null; referrer: string | null; ua: string | null;
  lang: string | null; tz: string | null; screen: string | null;
  country: string; city: string; network: string; ip_masked: string | null;
}

/** Latest visits with details (IP masked). Null when the visit_recent function is not installed. */
export async function fetchVisits(days = 30, limit = 200): Promise<VisitRow[] | null> {
  if (!deviceLinkConfigured) return null;
  const r = await rest('rpc/visit_recent', { method: 'POST', body: JSON.stringify({ days, lim: limit }) });
  return r.ok ? r.json() : null;
}

/** Live device states across several sites, keyed by serial (Device Inventory). */
export function useLiveAcross(orgIds: string[]) {
  const [map, setMap] = useState<Record<string, DeviceState>>({});
  const key = orgIds.join('|');
  useEffect(() => {
    if (!deviceLinkConfigured || !orgIds.length) return;
    const sites = orgIds.map(site);
    const read = () => {
      const next: Record<string, DeviceState> = {};
      sites.forEach((s, i) => Object.values(liveStates(s)).forEach(p => { if (!next[p.serial] || p.heardAt >= next[p.serial].heardAt) next[p.serial] = { ...p, site: orgIds[i] }; }));
      setMap(next);
    };
    sites.forEach(s => s.presence.add(read)); read();
    return () => { sites.forEach(s => s.presence.delete(read)); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return map;
}
