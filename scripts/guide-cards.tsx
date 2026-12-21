/**
 * Draws Moments cards and screens for the developer guide with the dashboard's own components
 * (MomentCard, ScreenPreview) and its own card types, so the guide always looks like the app.
 * Bundled and run by scripts/build-moments-guide.mjs; never part of the app build.
 */
import './guide-shim';
import { renderToStaticMarkup } from 'react-dom/server';
import { getMomentsDb, newMoment } from '../src/moments/store';
import { MomentCard, CARD_W, CARD_H } from '../src/moments/MomentCard';
import { ScreenPreview } from '../src/moments/ScreenPreview';
import { PRAYERS, sampleContext } from '../src/moments/catalog';
import type { Lang, LiveContext, Moment, Platform, Tri } from '../src/moments/types';

export const BRAND = '#16274D';   // the demo hospital's Identity settings: primary
export const ACCENT = '#4EBEE3';  // and secondary colour
const DAY = '2027-01-03';         // a Sunday
const db = getMomentsDb();
const typeOf = (id: string) => {
  const t = db.cardTypes.find(x => x.id === id);
  if (!t) throw new Error(`No card type ${id} in the dashboard's seed`);
  return t;
};

export interface CardOpts {
  lang?: Lang; platform?: Platform; brand?: string; at?: string;
  title?: Partial<Tri>; subtitle?: Partial<Tri>; countdown?: number; patient?: Partial<Tri>;
}
function ctxFor(o: CardOpts): LiveContext {
  const ctx = sampleContext(new Date(`${DAY}T${o.at ?? '11:29'}:00`));
  const dhuhr = PRAYERS.find(p => p.key === 'dhuhr')!;
  const left = o.countdown ?? 8;
  return { ...ctx, ...(o.patient ? { patientName: { en: '', ar: '', ur: '', ...o.patient } } : {}),
    prayer: { name: dhuhr.name, at: dhuhr.at, minutesLeft: left }, countdown: left } as LiveContext;
}
function element(id: string, o: CardOpts = {}) {
  const t = typeOf(id);
  let m: Moment | null = null;
  if (o.title || o.subtitle) { m = newMoment(t, 'org-demo'); m.title = o.title ?? {}; m.subtitle = o.subtitle ?? {}; }
  return <MomentCard type={t} moment={m} lang={o.lang ?? 'en'} platform={o.platform ?? 'tv'} brand={o.brand ?? BRAND} ctx={ctxFor(o)} />;
}
const fx = (w: number, h: number, inner: string) =>
  `<div class="fx" data-w="${w}" data-h="${h}" style="aspect-ratio:${w}/${h}"><div class="fx-in" style="width:${w}px;height:${h}px">${inner}</div></div>`;

/** One card at its real 675 × 380 size; the guide scales it to its box. */
export const card = (id: string, o: CardOpts = {}) => fx(CARD_W, CARD_H, renderToStaticMarkup(element(id, o)));

/** The whole 1920 × 1080 screen with the card in its slot (null = no moment right now). */
export function screen(platform: Platform, id: string | null, o: CardOpts = {}) {
  const lang = o.lang ?? 'en';
  return renderToStaticMarkup(
    <ScreenPreview platform={platform} lang={lang} brand={o.brand ?? BRAND} ctx={ctxFor(o)} hospital="CareInn Demo"
      card={id ? element(id, { ...o, platform }) : null} />,
  );
}

/** The card types the guide talks about, as the dashboard has them. */
export const types = () => db.cardTypes.map(t => ({ id: t.id, name: t.name, layout: t.layout, source: t.source, group: t.group ?? '',
  platforms: t.platforms_allowed, api: t.definition.api ?? null, title: t.definition.defaults.title }));
export const prayers = PRAYERS.map(p => ({ key: p.key, name: p.name, at: p.at }));

// ── Seed: the app's built-in card layouts, card types and Data APIs in the spec's shapes ──
// Written to docs/moments-spec/seed.json; the moments-backend-setup skill loads it into a new database.
const snake = (s: string) => s.replace(/-/g, '_');
const minutes = (v?: string) => { const m = /^(\d+)\s*([mhd])$/.exec(v ?? ''); return m ? +m[1] * ({ m: 1, h: 60, d: 1440 } as const)[m[2] as 'm' | 'h' | 'd'] : undefined; };
const hm = (v: string, add: number) => { const [h, m] = v.split(':').map(Number); const t = ((h * 60 + m + add) % 1440 + 1440) % 1440; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
const text = (t?: Partial<Tri>) => (t && (t.en || t.ar) ? { en: t.en ?? '', ar: t.ar || t.en || '', ...(t.ur ? { ur: t.ur } : {}) } : undefined);
const EDIT: Record<string, string> = { priority: 'priority', wards: 'audience', platforms: 'audience', title: 'title', subtitle: 'subtitle', image: 'media', cta: 'cta', schedule: 'schedule' };
const BADGE: Record<string, string> = { none: 'none', name: 'card_name', today: 'today', 'event-date': 'event_date', time: 'time', prayer: 'time' };
const CLASS: Record<string, string> = { IP: 'IP', OP: 'OP', ER: 'ER', I: 'IP', O: 'OP', E: 'ER' };
const TOKEN_KEYS = ['patientName', 'doctorName', 'nurseName', 'doctorId', 'nurseId', 'room', 'dischargeDate', 'prayer', 'minutes', 'countdown', 'nurseImage', 'doctorImage', 'firstName', 'admitDate', 'admittedDays', 'dischargeInDays', 'bed'];

export function seed() {
  const cards = db.cardTypes.filter(t => !['wallpapers', 'screen-saver'].includes(t.layout) && t.source !== 'adhan-api' && !t.hospital_id);
  const layoutKeys = [...new Set(cards.map(t => t.layout))];
  const LAYOUT_NAME: Record<string, [string, string]> = { people: ['People', 'أشخاص'], 'image-full-dark': ['Full image', 'صورة كاملة'], 'image-left-gradient': ['Image left', 'صورة يسار'], countdown: ['Countdown', 'عدّ تنازلي'], 'journey-stepper': ['Journey', 'الرحلة'], designed: ['Designed', 'مصمم'] };
  const card_layouts = layoutKeys.map((l, i) => ({ id: i + 1, key: snake(l), name: { en: LAYOUT_NAME[l]?.[0] ?? l, ar: LAYOUT_NAME[l]?.[1] ?? l }, formats: ['card_16x9'], design: {}, status: 'published', version: 1 }));
  const card_types = cards.map((t, i) => {
    const d = t.definition, dd = d.defaults;
    const cta = dd.cta && dd.cta.type !== 'none' ? { type: dd.cta.type, ...(dd.cta.kind ? { kind: dd.cta.kind } : {}), target: dd.cta.target, ...(text(dd.cta.label) ? { label: text(dd.cta.label) } : {}) } : undefined;
    const people = d.people?.map(p => ({ name: text(p.name)!, ...(text(p.role) ? { role: text(p.role) } : {}), ...(p.image ? { photo: p.image } : {}) }));
    const defaults = { ...(text(dd.title) ? { title: text(dd.title) } : {}), ...(text(dd.subtitle) ? { subtitle: text(dd.subtitle) } : {}), badge: BADGE[dd.badge] ?? 'none', ...(cta ? { cta } : {}), ...(people?.length ? { people } : {}) };
    const all = JSON.stringify([dd.title, dd.subtitle, d.people]);
    const tokens = TOKEN_KEYS.filter(k => all.includes(`{${k}}`));
    const tr = d.trigger;
    const his_trigger = t.source === 'his' && tr ? {
      start_events: [tr.his_event.split(':')[0]],
      ...(minutes(tr.delay) ? { start_offset_min: minutes(tr.delay) } : {}),
      ...(tr.period?.mode === 'duration' && minutes(tr.period.value) ? { duration_min: minutes(tr.period.value) } : {}),
      ...(tr.cancel_on?.length ? { end_events: tr.cancel_on.map(c => c.split(':')[0]) } : {}),
      ...(tr.conditions?.patientClass?.length ? { patient_classes: [...new Set(tr.conditions.patientClass.map(c => CLASS[c]).filter(Boolean))] } : {}),
      ...(tr.his_event.includes(':') ? { location_codes: [tr.his_event.split(':')[1]] } : {}),
    } : t.source === 'his' && d.steps?.length
      // Journey: each step moves on by an event the hospital maps (A09 / A09:OR / A10:PACU / A10 by default).
      ? { start_events: ['A09', 'A10'], location_codes: ['OR', 'PACU'], end_events: ['A03'] } : undefined;
    const tm = d.timing;
    const default_schedule = t.source === 'recurrence' && tm ? { ...(tm.days_of_week?.length && tm.days_of_week.length < 7 ? { days_of_week: tm.days_of_week } : {}), time_windows: [{ start: hm(tm.time, -tm.show_before_min), end: hm(tm.time, tm.show_for_min - tm.show_before_min) }] } : undefined;
    return {
      id: i + 1, key: snake(t.key), name: text(t.name), category: t.category, source: snake(t.source),
      layout_id: card_layouts.find(l => l.key === snake(t.layout))!.id, screen_types: t.platforms_allowed,
      ...(his_trigger ? { his_trigger } : {}), ...(d.api ? { api_trigger: d.api } : {}), ...(default_schedule ? { default_schedule } : {}),
      tokens, editable_fields: [...new Set(t.hospital_editable.map(e => EDIT[e]).filter(Boolean))], defaults,
      default_priority: t.source === 'third-party' ? 'high' : 'normal', status: 'published', version: Math.max(1, t.version || 1),
    };
  });
  const data_apis = (db.apis ?? []).map(a => ({ id: a.id, name: a.name, url: a.url, days: a.days, variables: a.variables }));
  return { $comment: 'Built from the dashboard\'s card types by scripts/build-moments-guide.mjs. Load with the moments-backend-setup skill. Ids are for a new, empty database.', card_layouts, card_types, data_apis };
}
