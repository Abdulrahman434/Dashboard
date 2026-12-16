/**
 * Sample terminals and usage for the hospital logins that have no tablets yet (admin@fakeeh.com, admin@dallah.com …).
 * Made in the browser only: nothing here is written to the server. The CareInn login always shows real data.
 * When a hospital goes live, take its site out of SAMPLE_SITES and its login shows real data too.
 */
import { useEffect, useState } from 'react';
import { getAccess } from '../backend/sync';
import { getDb as getAdminDb } from '../admin/store/adminStore';
import type { LiveDevice, UsageRow } from './tablets';
import type { TabletFields } from './overrides';

/** Terminals per site. */
const SAMPLE_SITES: Record<string, number> = { burjeel: 22, dallah: 26, slh: 16, caremed: 18, dsfh: 28, imc: 24 };

/** The site to show sample data for, or null when the login shows real data. */
export const sampleSite = (): string | null => {
  const a = getAccess();
  return a?.role === 'site-admin' && a.orgId && a.orgId in SAMPLE_SITES ? a.orgId : null;
};

/** Small label next to a page title, so nobody takes these numbers for the hospital's own. */
export const SampleTag = () => sampleSite()
  ? <span className="ml-2 inline-block align-middle whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-medium bg-[#4EBEE3]/10 text-[#16274D] border border-[#4EBEE3]/30 font-['Poppins',sans-serif]">Sample data</span>
  : null;

/** Repeatable random numbers: the same day of the same terminal always gives the same usage. */
function random(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WARDS = [
  { poc: 'Medical Ward', group: 'Adults', floor: '2' }, { poc: 'Surgical Ward', group: 'Adults', floor: '3' },
  { poc: 'Maternity Ward', group: 'Adults', floor: '4' }, { poc: 'Pediatric Ward', group: 'Kids', floor: '5' },
  { poc: 'VIP Wing', group: 'VIP', floor: '6' },
];
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;

interface Terminal { serial: string; online: boolean; live: LiveDevice; fields: TabletFields }
const bySite = new Map<string, Terminal[]>();
const listeners = new Set<() => void>();

function terminals(site: string): Terminal[] {
  const made = bySite.get(site);
  if (made) return made;
  const now = Date.now();
  const iso = (t: number) => new Date(t).toISOString();
  const list = Array.from({ length: SAMPLE_SITES[site] }, (_, i): Terminal => {
    const r = random(`${site}-${i}`);
    const ward = WARDS[i % WARDS.length];
    const serial = `SAMPLE-${site.toUpperCase()}-${String(i + 1).padStart(3, '0')}`;
    const online = r() > 0.12, admitted = r() > 0.2;
    const admittedAt = now - (0.1 + r() * 5) * DAY;
    const seen = online ? now : now - (1 + r() * 40) * HOUR;
    const roomNo = `${ward.floor}${String(Math.floor(i / WARDS.length) + 1).padStart(2, '0')}`;
    return {
      serial, online,
      fields: { roomNo, bedNo: 'A', building: 'Main', floor: ward.floor, poc: ward.poc, group: ward.group, isActive: r() > 0.05 },
      live: {
        serial, site, state: r() > 0.4 ? 'active' : 'standby', admitted, admitted_at: admitted ? iso(admittedAt) : null,
        first_login_at: admitted ? iso(Math.min(seen, admittedAt + (10 + r() * 80) * MIN)) : null,
        room: roomNo, app_version: '1.39.0', last_seen: iso(seen), last_usage_upload: iso(seen - (3 + r() * 20) * MIN),
      },
    };
  });
  bySite.set(site, list);
  return list;
}

/** Live status of the sample terminals; the online ones keep reporting. */
export function useSampleDevices(site: string | null) {
  const [now, setNow] = useState(Date.now());
  const read = (t: number) => site ? terminals(site).map(x => x.online ? { ...x.live, last_seen: new Date(t).toISOString() } : x.live) : [];
  const [devices, setDevices] = useState<LiveDevice[]>(() => read(now));
  useEffect(() => {
    if (!site) return;
    const tick = () => { const t = Date.now(); setNow(t); setDevices(read(t)); };
    listeners.add(tick);
    const timer = setInterval(tick, 15_000);
    return () => { listeners.delete(tick); clearInterval(timer); };
  }, [site]);
  return { devices, now, ready: true };
}

/** A sample terminal's group, taken from the hospital's own list (Site Configuration → Groupings). */
function groupName(site: string, wanted?: string): string {
  const own = getAdminDb().groups.filter(g => g.orgId === site);
  const standard = wanted === 'VIP' ? 'vip' : wanted === 'Kids' ? 'general' : 'inpatient';
  return (own.find(g => g.name === wanted) ?? own.find(g => g.id === `${site}-g-${standard}`))?.name ?? '';
}
export const sampleFields = (site: string): Record<string, TabletFields> =>
  Object.fromEntries(terminals(site).map(t => [t.serial, { ...t.fields, group: groupName(site, t.fields.group) }]));

/** What patients open: kind, source, name, package, how often, and the usual minutes. */
type Thing = [UsageRow['kind'], UsageRow['source'], string, string, number, number];
const CHANNELS: Thing[] = [
  ['channel', 'careinn', 'Saudi TV', '', 8, 45], ['channel', 'careinn', 'MBC 1', '', 10, 55], ['channel', 'careinn', 'Al Arabiya', '', 7, 35],
  ['channel', 'careinn', 'Quran TV', '', 9, 50], ['channel', 'careinn', 'SSC Sport 1', '', 5, 60], ['channel', 'careinn', 'National Geographic', '', 4, 40],
];
const KIDS: Thing[] = [['channel', 'careinn', 'Spacetoon', '', 14, 60], ['channel', 'careinn', 'MBC 3', '', 12, 55], ['module', 'careinn', 'memory', '', 6, 12], ['module', 'careinn', 'colormatch', '', 5, 10]];
const OTHER: Thing[] = [
  ['module', 'careinn', 'Food order', '', 9, 4], ['module', 'careinn', 'Need something', '', 6, 2], ['module', 'careinn', 'Call nurse', '', 6, 1],
  ['module', 'careinn', 'roomcontrol', '', 5, 2], ['module', 'careinn', 'Patient feedback', '', 2, 4], ['module', 'careinn', 'Preferences', '', 2, 3],
  ['module', 'careinn', 'patientguide', '', 4, 7], ['module', 'careinn', 'triviaquiz', '', 3, 11], ['module', 'careinn', 'wordsearch', '', 3, 14],
  ['app', 'third-party', 'YouTube', 'com.google.android.youtube', 9, 32], ['app', 'third-party', 'Netflix', 'com.netflix.mediaclient', 4, 48],
  ['app', 'third-party', 'Quran', 'com.quran.labs.androidquran', 6, 22], ['app', 'system', 'Chrome', 'com.android.chrome', 4, 12],
  ['pdf', 'careinn', 'Patient rights', '', 3, 5], ['pdf', 'careinn', 'Discharge instructions', '', 2, 6],
];
/** Hours patients start something, busier in the evening. */
const START_HOURS = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 16, 17, 17, 18, 18, 19, 19, 19, 20, 20, 20, 21, 21, 22];

function dayOf(t: Terminal, day: Date): UsageRow[] {
  const r = random(`${t.serial}-${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`);
  if (r() < 0.15) return []; // empty bed that day
  const things = t.fields.group === 'Kids' ? [...KIDS, ...OTHER] : [...CHANNELS, ...OTHER];
  const weight = things.reduce((n, x) => n + x[4], 0);
  const hours = Array.from({ length: 3 + Math.floor(r() * 5) }, () => START_HOURS[Math.floor(r() * START_HOURS.length)]).sort((a, b) => a - b);
  const out: UsageRow[] = [];
  let free = 0;
  for (const h of hours) {
    let pick = r() * weight;
    const [kind, source, name, pkg, , minutes] = things.find(x => (pick -= x[4]) < 0) ?? things[0];
    const start = Math.max(free, new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, Math.floor(r() * 60)).getTime());
    const seconds = Math.round(minutes * 60 * (0.4 + r() * 1.2));
    free = start + seconds * 1000 + MIN;
    const span = { serial: t.serial, source, started_at: new Date(start).toISOString(), ended_at: new Date(start + seconds * 1000).toISOString(), seconds };
    // A channel is watched inside the TV screen, as on a real tablet.
    if (kind === 'channel') out.push({ ...span, kind: 'module', name: 'iptv', package: '' });
    out.push({ ...span, kind, name, package: pkg });
  }
  return out;
}

/** Usage since a date, newest first, up to each terminal's last sync. */
export function sampleUsage(site: string, since: Date, serial?: string): UsageRow[] {
  const out: UsageRow[] = [];
  terminals(site).filter(t => !serial || t.serial === serial).forEach(t => {
    const until = t.live.last_usage_upload!;
    const from = since.toISOString();
    for (const d = new Date(since.getFullYear(), since.getMonth(), since.getDate()); d.getTime() <= Date.now(); d.setDate(d.getDate() + 1)) {
      dayOf(t, d).forEach(x => { if (x.started_at >= from && x.ended_at <= until) out.push(x); });
    }
  });
  return out.sort((a, b) => b.started_at.localeCompare(a.started_at));
}

/** Sync on sample terminals: the online ones answer. No real tablet is asked. */
export async function sampleSync(site: string, serials: string[]): Promise<{ answered: string[]; missing: string[] }> {
  await new Promise(res => setTimeout(res, 1200));
  const at = new Date().toISOString();
  const answered = terminals(site).filter(t => t.online && serials.includes(t.serial));
  answered.forEach(t => { t.live = { ...t.live, last_usage_upload: at }; });
  listeners.forEach(l => l());
  return { answered: answered.map(t => t.serial), missing: serials.filter(s => !answered.some(t => t.serial === s)) };
}
