/**
 * Notifications staff send to the hospital's screens: the Supabase table "screen_notifications"
 * (supabase/sql/screen_notifications.sql). A saved one reaches the screens by itself: the database tells them, each shows
 * it at its time, and tells back that it was on the screen. Dates and times are the hospital's (Riyadh).
 */
import { useEffect, useSyncExternalStore } from 'react';
import { toast } from 'sonner@2.0.3';
import { backendOn, currentSiteId, getAccess, supabase } from '../backend/sync';
import type { LiveStatus } from './serviceRequests';

const TABLE = 'screen_notifications';
export type Repeat = 'daily' | 'weekly' | 'monthly' | 'yearly';
export interface NoticeDraft {
  titleEn: string; titleAr: string; bodyEn: string; bodyAr: string;
  /** popup: stays until the patient presses OK. */
  showAs: 'card' | 'popup';
  /** Device group ids and rooms (bed '': every bed of the room). Both empty: every screen. */
  groups: string[]; rooms: { room: string; bed: string }[];
  date: string; time: string;
  repeat: Repeat | null; days: string[]; day: number | null; until: string | null;
}
export interface Notice extends NoticeDraft { id: string; shown: number; shownAt: number; createdBy: string }

interface Row {
  id: string; title_en: string; title_ar: string; body_en: string; body_ar: string; show_as: 'card' | 'popup'; groups: string[]; rooms: { room: string; bed: string }[];
  on_date: string; at_time: string; repeat: Repeat | null; days: string[]; day: number | null; until: string | null; shown: number; shown_at: string | null; created_by: string | null;
}
const fromRow = (r: Row): Notice => ({
  id: r.id, titleEn: r.title_en, titleAr: r.title_ar, bodyEn: r.body_en, bodyAr: r.body_ar, showAs: r.show_as, groups: r.groups ?? [], rooms: r.rooms ?? [],
  date: r.on_date, time: r.at_time.slice(0, 5), repeat: r.repeat, days: r.days ?? [], day: r.day, until: r.until, shown: r.shown,
  shownAt: r.shown_at ? Date.parse(r.shown_at) : 0, createdBy: r.created_by ?? '',
});
const toRow = (d: NoticeDraft) => ({
  title_en: d.titleEn.trim(), title_ar: d.titleAr.trim(), body_en: d.bodyEn.trim(), body_ar: d.bodyAr.trim(), show_as: d.showAs, groups: d.groups, rooms: d.rooms,
  on_date: d.date, at_time: d.time, repeat: d.repeat, days: d.repeat === 'weekly' ? d.days : [], day: d.repeat === 'monthly' ? d.day : null, until: d.repeat ? d.until || null : null,
});

/** The hospital's date and time, wherever this browser is. */
export const hospitalNow = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
};
export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Is it due on that day (YYYY-MM-DD)? The same rule as notification_times() on the server. */
export function dueOn(n: NoticeDraft, date: string): boolean {
  if (!n.repeat) return n.date === date;
  if (date < n.date || (n.until && date > n.until)) return false;
  const [y, m, d] = date.split('-').map(Number), last = new Date(y, m, 0).getDate();
  if (n.repeat === 'weekly') return n.days.includes(DAY_NAMES[new Date(y, m - 1, d).getDay()]);
  if (n.repeat === 'monthly') return d === Math.min(n.day ?? Number(n.date.slice(8)), last);
  return n.repeat === 'daily' || date.slice(5) === n.date.slice(5);
}
/** Its time has passed and it does not come back. */
export function isSent(n: NoticeDraft): boolean {
  const now = hospitalNow();
  if (n.repeat) return !!n.until && (n.until < now.date || (n.until === now.date && n.time <= now.time));
  return n.date < now.date || (n.date === now.date && n.time <= now.time);
}

export interface NoticesData { rows: Notice[]; status: LiveStatus; error: string | null }
let data: NoticesData = { rows: [], status: backendOn ? 'connecting' : 'off', error: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<NoticesData>) => { data = { ...data, ...patch }; listeners.forEach((l) => l()); };
const order = (l: Notice[]) => [...l].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
const put = (n: Notice) => set({ rows: order([n, ...data.rows.filter((x) => x.id !== n.id)]) });

async function load() {
  const { data: rows, error } = await supabase().from(TABLE).select('*').eq('site', currentSiteId()).order('on_date', { ascending: false }).limit(1000);
  if (error) return set({ status: 'error', error: /screen_notifications/.test(error.message) ? 'The notifications table is not set up on the server yet.' : error.message });
  set({ rows: order((rows as Row[]).map(fromRow)), status: 'live', error: null });
}

let started = false;
function start() {
  if (started || !backendOn || !getAccess()) return;
  started = true;
  void load();
  supabase().channel(`screen-notifications-${currentSiteId()}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: TABLE, filter: `site=eq.${currentSiteId()}` }, (p: { new?: Record<string, unknown> }) => { const r = p.new as unknown as Row | undefined; if (r?.id) put(fromRow(r)); else void load(); })
    .subscribe((s: string) => { if (s === 'SUBSCRIBED') void load(); else if (s !== 'CLOSED') set({ status: 'error', error: 'The live connection was lost. Trying again.' }); });
}
export function useNotices(): NoticesData {
  useEffect(start, []);
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => data);
}

/** Saves a new one, or a change. True once the server has it. */
export async function saveNotice(d: NoticeDraft, id?: string): Promise<boolean> {
  // The server finds a group's screens in the published list: have it up to date (moments/store.ts).
  if (d.groups.length) window.dispatchEvent(new Event('careinn-tablet-group'));
  const t = supabase().from(TABLE);
  const { data: row, error } = await (id ? t.update(toRow(d)).eq('id', id) : t.insert({ ...toRow(d), site: currentSiteId() })).select().maybeSingle();
  if (error || !row) { toast.error(`Not saved: ${error?.message ?? 'the server did not accept it'}`); return false; }
  put(fromRow(row as Row));
  return true;
}
export async function deleteNotice(id: string): Promise<boolean> {
  const { error } = await supabase().from(TABLE).delete().eq('id', id);
  if (error) { toast.error(`Not deleted: ${error.message}`); return false; }
  set({ rows: data.rows.filter((x) => x.id !== id) });
  return true;
}

const draft = (titleEn: string, titleAr: string, bodyEn: string, bodyAr: string) => ({ titleEn, titleAr, bodyEn, bodyAr });
/** Messages ready to send or change. */
export const READY_MESSAGES = [
  draft('Good Morning', 'صباح الخير', 'We wish you a comfortable and pleasant day.', 'نتمنى لك يوماً مريحاً وممتعاً.'),
  draft('Visiting Hours', 'أوقات الزيارة', 'Visiting hours are from 4:00 PM to 9:00 PM. Thank you for your understanding.', 'أوقات الزيارة من 4:00 م إلى 9:00 م. شكراً لتفهمكم.'),
  draft('Ramadan Mubarak', 'رمضان مبارك', 'We wish you a blessed Ramadan. May this month bring you comfort and peace during your stay.', 'نتمنى لكم رمضان مباركاً، ونسأل الله أن يحمل لكم هذا الشهر الراحة والطمأنينة خلال إقامتكم.'),
  draft('Eid Mubarak', 'عيد مبارك', 'Warm wishes for a happy Eid. May your day be filled with comfort and happiness.', 'أطيب الأمنيات لكم بعيد سعيد. نتمنى لكم يوماً مليئاً بالراحة والفرح.'),
  draft('Happy Saudi National Day', 'اليوم الوطني السعودي', 'Celebrating the spirit of unity and progress. Wishing everyone a wonderful National Day.', 'نحتفل بروح الوحدة والتقدم. نتمنى للجميع يوماً وطنياً سعيداً.'),
  draft('Good Night, Little Hero', 'تصبح على خير أيها البطل الصغير', 'Rest well. Tomorrow is a new day full of magic and adventures.', 'نم قرير العين، فغداً يوم جديد مليء بالسحر والمغامرات.'),
];
