/**
 * Moments resolver — decides which moments a screen shows and fills the card text.
 * The dashboard preview runs it today; the Moments API runs the same rules for devices later
 * (docs/moments-strategy.md, section 5).
 */
import { DAY_TIMES, PRAYERS, countdownText, isTimed, tri } from './catalog';
import { apiTime, dayTime, ymd } from './apis';
import { integrationFor, settingsFor } from './store';
import { normalizeCta } from './catalog';
import { evalCondition } from './condition';
import type { ImageSet, ImageSlot, Person, Badge, CardType, Cta, Lang, LiveContext, Moment, MomentsDb, Platform, Tri } from './types';

export const pick = (t: Partial<Tri> | undefined, lang: Lang) => (t?.[lang] || '').trim();
export const isRtl = (lang: Lang) => lang !== 'en';
/** 14:43 → 2:43, as the home screen shows times. */
export const h12 = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return `${(h % 12) || 12}:${String(m || 0).padStart(2, '0')}`; };
export const ampm = (hhmm: string, lang: Lang) => { const pm = +hhmm.split(':')[0] >= 12; return lang === 'en' ? (pm ? 'PM' : 'AM') : lang === 'ar' ? (pm ? 'م' : 'ص') : (pm ? 'شام' : 'صبح'); };

/** Everything a card needs, in one language, tokens filled. */
export interface CardView {
  layout: CardType['layout'];
  /** The card's name, for the 'name' badge. */
  name: string;
  /** Images by shape; screens take the closest one. */
  images?: ImageSet;
  title: string;
  subtitle: string;
  image: string;
  video: string;
  badge: Badge;
  cta: Cta;
  ctaLabel: string;
  /** Scheduled time (HH:MM) for the "time" badge. */
  time: string;
}

const two = (n: number) => String(n).padStart(2, '0');
const locale = (lang: Lang) => (lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : lang === 'ur' ? 'ur-PK' : 'en-GB');

export function fill(text: string, ctx: LiveContext, lang: Lang): string {
  const doc = ctx.careTeam[0]; const nurse = ctx.careTeam[1];
  const staffId = (p?: Person) => (p ? p.id ?? '' : '');
  const vars: Record<string, string> = {
    patientName: pick(ctx.patientName, lang) || ctx.patientName.en,
    doctorName: doc ? pick(doc.name, lang) || doc.name.en : '',
    nurseName: nurse ? pick(nurse.name, lang) || nurse.name.en : '',
    doctorId: staffId(doc), nurseId: staffId(nurse),
    doctorImage: doc?.photo ?? '', nurseImage: nurse?.photo ?? '',
    room: ctx.room,
    dischargeDate: ctx.dischargeDate.toLocaleDateString(locale(lang), { weekday: 'long', day: 'numeric', month: 'long' }),
    prayer: ctx.prayer ? pick(ctx.prayer.name, lang) || ctx.prayer.name.en : '',
    minutes: ctx.prayer ? String(ctx.prayer.minutesLeft) : '',
    countdown: countdownText(ctx.countdown ?? 10, lang),
  };
  return text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
}

/** Text in the chosen language, falling back to the default and then to English. */
function text(override: Partial<Tri> | undefined, def: Tri, lang: Lang) {
  return pick(override, lang) || pick(def, lang) || pick(override, 'en') || pick(def, 'en');
}

/** The standard prayer card's wording: before the adhan a countdown, after it the time since. */
function prayerText(ctx: LiveContext, lang: Lang) {
  const p = ctx.prayer;
  const name = p ? pick(p.name, lang) || p.name.en : '';
  const left = p?.minutesLeft ?? 0;
  if (left > 0) return lang === 'ar'
    ? { title: `صلاة ${name} بعد ${left} دقيقة`, subtitle: 'صلِّ على قدر استطاعتك' }
    : { title: `${name} prayer in ${left} min`, subtitle: 'Pray as you are able' };
  const n = (p as { since?: number } | undefined)?.since ?? 1;
  return lang === 'ar'
    ? { title: `دخل وقت صلاة ${name}`, subtitle: `منذ ${n === 1 ? 'دقيقة' : n === 2 ? 'دقيقتين' : n <= 10 ? `${n} دقائق` : `${n} دقيقة`}` }
    : { title: `${name} prayer time has started`, subtitle: `${n} minute${n === 1 ? '' : 's'} ago` };
}

/** The people a People card shows: each slot filled from live values; empty names are left out. */
export function peopleView(t: CardType, ctx: LiveContext, lang: Lang): Person[] {
  const slots = t.definition.people;
  if (!slots?.length) return ctx.careTeam.slice(0, 2);
  return slots.map(s => ({
    name: { en: fill(text(undefined, s.name, lang), ctx, lang).trim(), ar: '', ur: '' },
    role: { en: fill(text(undefined, s.role, lang), ctx, lang).trim(), ar: '', ur: '' },
    photo: fill(s.image ?? '', ctx, lang).trim(),
  })).filter(p => p.name.en);
}

export function cardView(t: CardType, m: Moment | null, lang: Lang, ctx: LiveContext): CardView {
  const d = t.definition.defaults;
  const raw = m?.cta ?? d.cta;
  const cta = normalizeCta(raw);
  const fixed = t.source === 'adhan-api' ? prayerText(ctx, lang) : null;
  return {
    layout: t.layout,
    name: (m?.name ? pick(m.name as Tri, lang) || m.name.en : '') || pick(t.name, lang) || t.name.en,
    title: fixed ? fixed.title : fill(text(m?.title, d.title, lang), ctx, lang),
    subtitle: fixed ? fixed.subtitle : fill(text(m?.subtitle, d.subtitle, lang), ctx, lang),
    image: m?.image_url || d.image,
    images: m?.images && Object.keys(m.images).length ? m.images : d.images,
    video: m?.video_url || d.video || '',
    badge: m?.badge ?? d.badge,
    cta,
    ctaLabel: cta.type === 'none' ? '' : fill(pick(cta.label, lang) || cta.label.en, ctx, lang),
    time: m?.time ?? t.definition.timing?.time ?? '',
  };
}

// ── Simulation ───────────────────────────────────────────────────────────────
export interface SimState {
  platform: Platform;
  lang: Lang;
  time: string;              // HH:MM
  day: number;               // 0–6
  ward: string;
  patientClass: string;      // IP | OP | ER
  events: string[];          // HIS events currently active for the patient, e.g. ['A01', 'A16']
  journeyStep: string | null;
  dismissed: string[];       // moment ids the patient pressed OK on
  gender?: 'M' | 'F';        // sample patient, for conditions
  age?: number;
  date?: string;             // YYYY-MM-DD, for start and end dates; today when missing
}

export interface Outcome { moment: Moment; type: CardType; show: boolean; reason: string; rank: number }

const mins = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const fmt = (n: number) => `${two(Math.floor(((n % 1440) + 1440) % 1440 / 60))}:${two(((n % 60) + 60) % 60)}`;
const inWindow = (t: number, from: number, to: number) => (from <= to ? t >= from && t < to : t >= from || t < to);
const PRIORITY = { critical: 0, high: 1, normal: 2, low: 3 } as const;

/** A slot's start or end in minutes: a clock time, or a prayer's or sunrise's time that day for the site (a sample time with none given). */
export function slotMinutes(v: string, site?: string, date?: string): number {
  if (/^\d/.test(v)) return mins(v);
  const at = site && date ? dayTime(v, site, date) : null;
  return mins(at ?? DAY_TIMES.find(p => p.key === v)?.at ?? '00:00');
}

/** Whether a moment's start and end dates (both included, either may be open) cover this date. */
export const inDates = (m: Pick<Moment, 'start_date' | 'end_date'> | null | undefined, date: string) =>
  (!m?.start_date || date >= m.start_date) && (!m?.end_date || date <= m.end_date);

/** The day as the screens show it: which image is on, minute by minute. Where two overlap, the one that started last shows. null = no image. */
export function daySpans(slots: ImageSlot[], minute: (v: string) => number): { slot: ImageSlot | null; from: number; to: number }[] {
  const rows = slots.map(slot => { const from = minute(slot.start); return { slot, from, len: (minute(slot.end) - from + 1440) % 1440 }; });
  const out: { slot: ImageSlot | null; from: number; to: number }[] = [];
  for (let t = 0; t < 1440; t++) {
    let best: ImageSlot | null = null, since = 1440;
    for (const r of rows) { const s = (t - r.from + 1440) % 1440; if (s < r.len && s < since) { best = r.slot; since = s; } }
    const last = out[out.length - 1];
    if (last && last.slot === best) last.to = t + 1; else out.push({ slot: best, from: t, to: t + 1 });
  }
  return out;
}

/** Next / current prayer around the given time, for the countdown card. */
export function prayerAround(time: string, before: number, after: number) {
  const t = mins(time);
  for (const p of PRAYERS) {
    const at = mins(p.at);
    if (t >= at - before && t < at + after) return { ...p, minutesLeft: Math.max(0, at - t), since: Math.max(1, t - at) };
  }
  return null;
}

export function simulate(d: MomentsDb, hospitalId: string, s: SimState): Outcome[] {
  const settings = settingsFor(d, hospitalId);
  const t = mins(s.time);
  const quiet = settings.quiet_hours_on !== false && inWindow(t, mins(settings.quiet_hours_start), mins(settings.quiet_hours_end));
  const out: Outcome[] = d.moments.filter(m => m.hospital_id === hospitalId).map(m => {
    const type = d.cardTypes.find(x => x.id === m.card_type_id);
    const no = (reason: string) => ({ moment: m, type: type!, show: false, reason, rank: 99 });
    if (!type || isTimed(type.layout)) return null;
    const integ = integrationFor(d, hospitalId, type.id);
    if (type.status !== 'published') return no('Card type not published by CareInn');
    if (!integ?.available) return no('Not available for this hospital');
    if (!m.active) return no('Switched off');
    if (!m.platforms.includes(s.platform) || !type.platforms_allowed.includes(s.platform)) return no(`Not set for ${s.platform === 'tv' ? 'TV' : s.platform}`);
    if (s.platform === 'signage' && !settings.signage_allowed) return no('Signage is switched off in settings');
    if (s.platform === 'signage' && type.source === 'his') return no('Personal card, never on signage');
    if (m.wards.length && !m.wards.includes(s.ward)) return no(`Only for ${m.wards.join(', ')}`);
    if (quiet) return no(`Quiet hours (${settings.quiet_hours_start}–${settings.quiet_hours_end})`);
    if (s.dismissed.includes(m.id)) return no('Dismissed by the patient (OK)');

    let reason = '';
    if (type.source === 'his') {
      if (s.platform === 'signage') return no('Personal card, never on signage');
      if (type.layout === 'journey-stepper') {
        if (!s.journeyStep) return no('Patient is not on a journey');
        reason = integ.fallback === 'nurse' && !Object.keys(integ.event_mapping).length ? 'Journey step set by the nurse' : 'Journey step from the hospital system';
      } else {
        const tr = type.definition.trigger;
        if (!tr) return no('No trigger defined');
        const code = (integ.event_mapping.trigger || tr.his_event).split(':')[0];
        if (!s.events.includes(code)) return no('Waiting for the hospital system event');
        const cancel = tr.cancel_on.find(c => s.events.includes(c));
        if (cancel) return no('Cancelled by a later hospital event');
        if (tr.period.mode === 'until_event' && s.events.includes(tr.period.value)) return no('Period over (end event received)');
        reason = 'Hospital system event received';
      }
    } else if (type.source === 'adhan-api') {
      const p = type.definition.prayer;
      const hit = p && prayerAround(s.time, p.show_before_min, p.show_for_min);
      if (!p || !hit || !p.prayers.includes(hit.key)) return no('Not near a prayer time');
      reason = `${hit.name.en} at ${hit.at}`;
    } else if (type.source === 'third-party') {
      const a = type.definition.api;
      const tm = a && apiTime(type, hospitalId, ymd(new Date()));
      if (!a || !tm) return no('No time from the API yet');
      const from = mins(tm.at) + a.offset_min; const to = from + a.show_for_min;
      if (!inWindow(t, ((from % 1440) + 1440) % 1440, ((to % 1440) + 1440) % 1440)) return no(`Shows ${fmt(from)}–${fmt(to)}${tm.live ? '' : ' (sample time)'}`);
      reason = `${a.time_var.split('.').pop()} at ${tm.at}${tm.live ? '' : ' (sample time)'}`;
    } else if (type.source === 'external-feed') {
      return no('No current item from the feed');
    } else {
      const days = m.days_of_week ?? [];
      const today = s.date ?? ymd(new Date());
      if ((m.start_date && today < m.start_date) || (m.end_date && today > m.end_date)) return no(`Outside its dates (${m.start_date ?? '…'} – ${m.end_date ?? '…'})`);
      if (days.length && !days.includes(s.day)) return no('Not scheduled today');
      const at = mins(m.time ?? '00:00');
      const from = at - (m.show_before_min ?? 0); const to = at + (m.show_for_min ?? 0);
      if (!inWindow(t, ((from % 1440) + 1440) % 1440, to % 1440)) return no(`Shows ${fmt(from)}–${fmt(to)}`);
      reason = `Scheduled ${fmt(from)}–${fmt(to)}`;
      const cond = m.condition?.trim();
      if (cond) {
        if (!evalCondition(cond, simVars(s))) return no(`Only when ${cond}: not true for this patient`);
        reason += ` · ${cond}`;
      }
    }
    const specific = type.category === 'automatic' ? 0 : 1;
    return { moment: m, type, show: true, reason, rank: PRIORITY[m.priority] * 10 + specific };
  }).filter(Boolean) as Outcome[];
  return out.sort((a, b) => (a.show === b.show ? a.rank - b.rank || b.moment.updated_at.localeCompare(a.moment.updated_at) : a.show ? -1 : 1));
}

/** The sample patient's values a condition can use. */
export function simVars(s: SimState): Record<string, string | number> {
  const out = s.events.includes('A03');
  return {
    gender: s.gender ?? '', age: s.age ?? '', language: s.lang, room: '412', bed: 'B',
    patientClass: s.patientClass[0] ?? '', admittedDays: 2,
    dischargeInDays: !out && s.events.includes('A16') && !s.events.includes('A13') ? 1 : '',
    surgeryToday: s.journeyStep ? 'yes' : 'no',
  };
}

/** Live context for a simulation (sample patient, prayer from the chosen time). */
export function simContext(base: LiveContext, s: SimState, d: MomentsDb): LiveContext {
  const pr = d.cardTypes.find(t => t.source === 'adhan-api')?.definition.prayer;
  const hit = prayerAround(s.time, 10, 10);
  const t = mins(s.time);
  const next = hit ?? PRAYERS.find(p => mins(p.at) > t) ?? PRAYERS[0];
  const left = ((mins(next.at) - t) % 1440 + 1440) % 1440;
  return { ...base, journeyStep: s.journeyStep, prayer: { name: next.name, at: next.at, minutesLeft: hit ? hit.minutesLeft : left, since: hit?.since } as LiveContext['prayer'] };
}

export const emptyTri = () => tri();
