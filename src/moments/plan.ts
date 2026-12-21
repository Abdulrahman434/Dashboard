/**
 * Screen schedule — what one bedside screen shows, minute by minute, over one day.
 * It replays the bedside's own rules (useMomentRotation in the bedside app):
 *  - each card stays for its priority's rotation time (Moments → Rotation; no rotation saved = 1 min each);
 *  - while an "Always on" card is due, only Always on cards show;
 *  - a card that has just come due shows first, at once, for its own turn, whatever else is showing;
 *    the chime rings then, for a Recurring or One-time moment with the chime on;
 *  - nothing shows in quiet hours.
 * Keep this in step with the bedside when its rules change.
 */
import { simulate, slotMinutes, type SimState } from './resolve';
import { integrationFor, settingsFor } from './store';
import { PRAYERS } from './catalog';
import type { CardType, Moment, MomentsDb, Priority } from './types';


export interface PlanCard { id: string; moment: Moment; type: CardType; name: string; priority: Priority; turn: number; always: boolean }
/** One stretch of the day: from–to in minutes since midnight (to is exclusive). */
export interface PlanPeriod {
  from: number; to: number;
  kind: 'quiet' | 'none' | 'new' | 'rotation' | 'always';
  /** The new card (kind 'new'), or the cards taking turns. */
  cards: PlanCard[];
  chime: boolean;
}
export interface PlanMinute { card: PlanCard | null; isNew: boolean }
export interface PlanOff { moment: Moment; type: CardType; name: string; reason: string }
export interface ScreenPlan { minutes: PlanMinute[]; periods: PlanPeriod[]; off: PlanOff[] }

const two = (n: number) => String(n).padStart(2, '0');
const hm = (n: number) => `${two(Math.floor(n / 60))}:${two(n % 60)}`;
const shift = (date: string, days: number) => { const d = new Date(date + 'T00:00:00'); d.setDate(d.getDate() + days); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
const mins = (v: string) => { const [h, m] = v.split(':').map(Number); return (h || 0) * 60 + (m || 0); };
/** The bedside shows a prayer card from 10 minutes before the adhan to 10 minutes after, whatever the card says. */
const PRAYER_BEFORE = 10, PRAYER_AFTER = 10;
const RANK = { critical: 0, high: 1, normal: 2, low: 3 } as const;
const inWindow = (t: number, from: number, to: number) => (from <= to ? t >= from && t < to : t >= from || t < to);
export const nameOf = (m: Moment, t: CardType) => (t.category === 'automatic' ? t.name.en : m.title?.en || t.definition.defaults.title.en || t.name.en);

/**
 * The plan for one bedside screen: groups = the device group ids the tablet is in, or 'web' for the
 * web version (a browser), which shows every moment of the site, group-limited ones included.
 */
export function screenPlan(d: MomentsDb, hospital: string, date: string, groups: string[] | 'web'): ScreenPlan {
  const settings = settingsFor(d, hospital);
  const rotation = settings.rotation;
  const off: PlanOff[] = [];
  const skip = new Set<string>();
  for (const m of d.moments.filter(x => x.hospital_id === hospital && x.active && x.platforms.includes('bedside'))) {
    const type = d.cardTypes.find(x => x.id === m.card_type_id);
    if (!type || !type.platforms_allowed.includes('bedside')) continue;
    const no = (reason: string) => { off.push({ moment: m, type, name: nameOf(m, type), reason }); skip.add(m.id); };
    if (m.wards.length) no('Limited to wards: screens don’t know their ward, so it shows on none');
    else if (m.groups?.length && groups !== 'web' && !m.groups.some(g => groups.includes(g))) no(groups.length ? 'For other device groups, not this screen’s' : 'For device groups; this screen is in none'); else if (type.source === 'his') no('Shows when the hospital system sends the patient’s event, so it isn’t on a timetable');
    else if (type.source === 'external-feed') no('Shows when the feed has an item');
    else if (m.condition?.trim()) no(`Only when ${m.condition.trim()}: depends on the patient in the bed`);
  }

  const day = new Date(date + 'T00:00:00').getDay();
  const base: SimState = { platform: 'bedside', lang: 'en', time: '00:00', day, date, ward: '', patientClass: 'IP', events: [], journeyStep: null, dismissed: [] };
  const cards = new Map<string, PlanCard>();
  const quietOn = settings.quiet_hours_on !== false;
  const isQuiet = (t: number) => quietOn && inWindow(t, mins(settings.quiet_hours_start), mins(settings.quiet_hours_end));
  // Prayer cards: the bedside's own window around each chosen prayer's time for this site.
  const prayerMoments = d.moments.filter(m => {
    const type = d.cardTypes.find(x => x.id === m.card_type_id);
    return type?.source === 'adhan-api' && m.hospital_id === hospital && m.active && !skip.has(m.id) && m.platforms.includes('bedside')
      && type.platforms_allowed.includes('bedside') && type.status === 'published' && integrationFor(d, hospital, type.id)?.available;
  });
  const prayerWindows = (onDate: string) => new Map(prayerMoments.map(m => {
    const chosen = d.cardTypes.find(x => x.id === m.card_type_id)!.definition.prayer?.prayers ?? [];
    return [m.id, PRAYERS.filter(p => !chosen.length || chosen.includes(p.key)).map(p => slotMinutes(p.key, d, hospital, onDate))] as const;
  }));
  const windows = new Map<string, ReturnType<typeof prayerWindows>>();
  const prayerDue = (minute: number, onDate: string) => {
    if (!windows.has(onDate)) windows.set(onDate, prayerWindows(onDate));
    const w = windows.get(onDate)!;
    return prayerMoments.filter(m => w.get(m.id)!.some(at => inWindow(minute, ((at - PRAYER_BEFORE) + 1440) % 1440, (at + PRAYER_AFTER) % 1440)));
  };
  const dueAt = (minute: number, onDate: string, onDay: number) => [
    ...simulate(d, hospital, { ...base, time: hm(minute), date: onDate, day: onDay })
      .filter(o => o.show && !skip.has(o.moment.id) && o.type.source !== 'adhan-api'),
    ...(isQuiet(minute) ? [] : prayerDue(minute, onDate).map(m => ({ moment: m, type: d.cardTypes.find(x => x.id === m.card_type_id)! }))),
  ]
    .map(o => ({ ...o, rank: RANK[o.moment.priority] * 10 + (o.type.category === 'automatic' ? 0 : 1) }))
    .sort((a, b) => a.rank - b.rank || b.moment.updated_at.localeCompare(a.moment.updated_at))
    .map(o => {
      let c = cards.get(o.moment.id);
      if (!c) {
        const r = (rotation?.[o.moment.priority]) || 1;
        c = { id: o.moment.id, moment: o.moment, type: o.type, name: nameOf(o.moment, o.type), priority: o.moment.priority, turn: r === 'always' ? 1 : r, always: r === 'always' };
        cards.set(o.moment.id, c);
      }
      return c;
    });

  // Replay the bedside, minute by minute, starting from the last minute of the day before.
  let prev = new Set(dueAt(1439, shift(date, -1), (day + 6) % 7).map(c => c.id));
  const arrived = new Map<string, number>();
  let index = 0, started = 0, lastActive: string | null = null, lastN = 0, lastFresh: string | null = null;
  const minutes: PlanMinute[] = [];
  const chimes = new Set<number>();
  const dues: PlanCard[][] = [];
  for (let t = 0; t < 1440; t++) {
    const due = dueAt(t, date, day);
    dues.push(due);
    for (const c of due) if (!prev.has(c.id)) {
      arrived.set(c.id, t);
      const src = c.type.source;
      if (c.moment.ring && (src === 'recurrence' || src === 'manual-schedule')) chimes.add(t);
    }
    for (const id of [...arrived.keys()]) if (!due.some(c => c.id === id)) arrived.delete(id);
    prev = new Set(due.map(c => c.id));

    const pinned = due.filter(c => c.always);
    const list = pinned.length ? pinned : due;
    const fresh = due.filter(c => arrived.has(c.id) && t - arrived.get(c.id)! < c.turn)
      .sort((a, b) => arrived.get(b.id)! - arrived.get(a.id)!)[0];
    if (!fresh && lastFresh) { index = list.findIndex(c => c.id === lastFresh) + 1; started = t; }
    lastFresh = fresh?.id ?? null;

    let active: PlanCard | null = null;
    if (fresh) active = fresh;
    else if (list.length) {
      let a = list[index % list.length];
      if (a.id !== lastActive || list.length !== lastN) started = t;
      else if (list.length > 1 && t - started >= a.turn) { index++; started = t; a = list[index % list.length]; }
      active = a;
    }
    lastActive = active?.id ?? null; lastN = list.length;
    minutes.push({ card: active, isNew: !!fresh });
    if (fresh && t - arrived.get(fresh.id)! + 1 >= fresh.turn) arrived.delete(fresh.id);
  }

  // Group the minutes into readable stretches.
  const periods: PlanPeriod[] = [];
  for (let t = 0; t < 1440; t++) {
    const quiet = isQuiet(t);
    const mm = minutes[t];
    const due = mm.card ? dues[t] : [];
    const pinned = due.filter(c => c.always);
    const kind: PlanPeriod['kind'] = quiet ? 'quiet' : !mm.card ? 'none' : mm.isNew ? 'new' : pinned.length ? 'always' : 'rotation';
    const group = kind === 'new' ? [mm.card!] : kind === 'always' ? pinned : kind === 'rotation' ? due : [];
    const key = kind + ':' + group.map(c => c.id).join(',');
    const last = periods[periods.length - 1];
    if (last && last.to === t && last.kind + ':' + last.cards.map(c => c.id).join(',') === key && !(kind === 'new' && chimes.has(t))) last.to = t + 1;
    else periods.push({ from: t, to: t + 1, kind, cards: group, chime: kind === 'new' && chimes.has(t) });
  }
  return { minutes, periods, off };
}
