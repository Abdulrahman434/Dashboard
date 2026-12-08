/**
 * Moments resolver — decides which moments a screen shows and fills the card text.
 * The dashboard preview runs it today; the Moments API runs the same rules for devices later
 * (docs/moments-strategy.md, section 5).
 */
import { PRAYERS, tri } from './catalog';
import { integrationFor, settingsFor } from './store';
import type { Badge, CardType, Cta, Lang, LiveContext, Moment, MomentsDb, Platform, Tri } from './types';

export const pick = (t: Partial<Tri> | undefined, lang: Lang) => (t?.[lang] || '').trim();
export const isRtl = (lang: Lang) => lang !== 'en';
/** 14:43 → 2:43, as the home screen shows times. */
export const h12 = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return `${(h % 12) || 12}:${String(m || 0).padStart(2, '0')}`; };
export const ampm = (hhmm: string, lang: Lang) => { const pm = +hhmm.split(':')[0] >= 12; return lang === 'en' ? (pm ? 'PM' : 'AM') : lang === 'ar' ? (pm ? 'م' : 'ص') : (pm ? 'شام' : 'صبح'); };

/** Everything a card needs, in one language, tokens filled. */
export interface CardView {
  layout: CardType['layout'];
  title: string;
  subtitle: string;
  image: string;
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
  const vars: Record<string, string> = {
    patientName: pick(ctx.patientName, lang) || ctx.patientName.en,
    doctorName: doc ? pick(doc.name, lang) || doc.name.en : '',
    nurseName: nurse ? pick(nurse.name, lang) || nurse.name.en : '',
    room: ctx.room,
    dischargeDate: ctx.dischargeDate.toLocaleDateString(locale(lang), { weekday: 'long', day: 'numeric', month: 'long' }),
    prayer: ctx.prayer ? pick(ctx.prayer.name, lang) || ctx.prayer.name.en : '',
    minutes: ctx.prayer ? String(ctx.prayer.minutesLeft) : '',
  };
  return text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
}

/** Text in the chosen language, falling back to the default and then to English. */
function text(override: Partial<Tri> | undefined, def: Tri, lang: Lang) {
  return pick(override, lang) || pick(def, lang) || pick(override, 'en') || pick(def, 'en');
}

export function cardView(t: CardType, m: Moment | null, lang: Lang, ctx: LiveContext): CardView {
  const d = t.definition.defaults;
  const cta = m?.cta ?? d.cta;
  return {
    layout: t.layout,
    title: fill(text(m?.title, d.title, lang), ctx, lang),
    subtitle: fill(text(m?.subtitle, d.subtitle, lang), ctx, lang),
    image: m?.image_url || d.image,
    badge: d.badge,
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
}

export interface Outcome { moment: Moment; type: CardType; show: boolean; reason: string; rank: number }

const mins = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const fmt = (n: number) => `${two(Math.floor(((n % 1440) + 1440) % 1440 / 60))}:${two(((n % 60) + 60) % 60)}`;
const inWindow = (t: number, from: number, to: number) => (from <= to ? t >= from && t < to : t >= from || t < to);
const PRIORITY = { high: 0, normal: 1, low: 2 } as const;

/** Next / current prayer around the given time, for the countdown card. */
export function prayerAround(time: string, before: number, after: number) {
  const t = mins(time);
  for (const p of PRAYERS) {
    const at = mins(p.at);
    if (t >= at - before && t < at + after) return { ...p, minutesLeft: Math.max(0, at - t) };
  }
  return null;
}

export function simulate(d: MomentsDb, hospitalId: string, s: SimState): Outcome[] {
  const settings = settingsFor(d, hospitalId);
  const t = mins(s.time);
  const quiet = inWindow(t, mins(settings.quiet_hours_start), mins(settings.quiet_hours_end));
  const out: Outcome[] = d.moments.filter(m => m.hospital_id === hospitalId).map(m => {
    const type = d.cardTypes.find(x => x.id === m.card_type_id);
    const no = (reason: string) => ({ moment: m, type: type!, show: false, reason, rank: 99 });
    if (!type) return null;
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
        const classes = integ.conditions_override.patientClass.length ? integ.conditions_override.patientClass : tr.conditions.patientClass;
        if (classes.length && !classes.includes(s.patientClass)) return no(`Only for ${classes.join(', ')} patients`);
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
    } else if (type.source === 'external-feed') {
      return no('No current item from the feed');
    } else {
      const days = m.days_of_week ?? [];
      if (days.length && !days.includes(s.day)) return no('Not scheduled today');
      const at = mins(m.time ?? '00:00');
      const from = at - (m.show_before_min ?? 0); const to = at + (m.show_for_min ?? 0);
      if (!inWindow(t, ((from % 1440) + 1440) % 1440, to % 1440)) return no(`Shows ${fmt(from)}–${fmt(to)}`);
      reason = `Scheduled ${fmt(from)}–${fmt(to)}`;
    }
    const specific = type.category === 'automatic' ? 0 : 1;
    return { moment: m, type, show: true, reason, rank: PRIORITY[m.priority] * 10 + specific };
  }).filter(Boolean) as Outcome[];
  return out.sort((a, b) => (a.show === b.show ? a.rank - b.rank || b.moment.updated_at.localeCompare(a.moment.updated_at) : a.show ? -1 : 1));
}

/** Live context for a simulation (sample patient, prayer from the chosen time). */
export function simContext(base: LiveContext, s: SimState, d: MomentsDb): LiveContext {
  const pr = d.cardTypes.find(t => t.source === 'adhan-api')?.definition.prayer;
  const hit = prayerAround(s.time, pr?.show_before_min ?? 15, pr?.show_for_min ?? 10);
  const t = mins(s.time);
  const next = hit ?? PRAYERS.find(p => mins(p.at) > t) ?? PRAYERS[0];
  const left = ((mins(next.at) - t) % 1440 + 1440) % 1440;
  return { ...base, journeyStep: s.journeyStep, prayer: { name: next.name, at: next.at, minutesLeft: hit ? hit.minutesLeft : left } };
}

export const emptyTri = () => tri();
