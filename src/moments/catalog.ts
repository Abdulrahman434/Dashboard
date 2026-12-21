/** Moments — labels, option lists and plain-word descriptions shared by both portals. */
import type { DataApi, ImageSet, Lang, Ratio,CardDesign, CardType, Category, Editable, Layout, LiveContext, Moment, Platform, Priority, Source, Tri, Cta, CtaKind, CtaType, Rotation } from './types';

export const tri = (en = '', ar = '', ur = ''): Tri => ({ en, ar, ur });

export const LAYOUTS: { value: Layout; label: string; hint: string }[] = [
  { value: 'people', label: 'People', hint: 'Care team photos on a brand panel' },
  { value: 'image-full-dark', label: 'Full image', hint: 'Photo with a dark gradient and date badge' },
  { value: 'image-left-gradient', label: 'Image left', hint: 'Photo fading into the text panel' },
  { value: 'countdown', label: 'Countdown', hint: 'Time left to an event' },
  { value: 'journey-stepper', label: 'Journey', hint: 'Steps with the current one highlighted' },
  { value: 'designed', label: 'Designed', hint: 'Your own: a background and the pieces dragged where you want' },
  { value: 'wallpapers', label: 'Wallpapers', hint: 'Home background images, each with its own times' },
  { value: 'screen-saver', label: 'Screen saver', hint: 'Screen saver images, each with its own times' },
];
/** Full-screen images with times: no text, and never in the card rotation. */
export const isTimed = (l: Layout) => l === 'wallpapers' || l === 'screen-saver';
export const TIMED_NAME: Partial<Record<Layout, Tri>> = { wallpapers: { en: 'Wallpapers', ar: 'الخلفيات', ur: 'وال پیپرز' }, 'screen-saver': { en: 'Screen saver', ar: 'شاشة التوقف', ur: 'اسکرین سیور' } };

const box = (key: 'title' | 'subtitle' | 'badge' | 'action', x: number, y: number, w: number, size: number, align: 'start' | 'center' | 'end' = 'start', color = '#ffffff', show = true) =>
  ({ key, show, x, y, w, size, align, color });
/** Starting points for a new layout. */
export const DESIGN_TEMPLATES: { key: string; label: string; design: CardDesign }[] = [
  { key: 'full', label: 'Full image', design: { background: 'image', color: 'brand', shade: 0.45, boxes: [box('badge', 4, 7, 60, 22), box('title', 5, 52, 90, 34), box('subtitle', 5, 70, 90, 18), box('action', 5, 84, 50, 18, 'start', 'brand')] } },
  { key: 'centre', label: 'Centred', design: { background: 'image', color: 'brand', shade: 0.55, boxes: [box('badge', 25, 10, 50, 20, 'center'), box('title', 10, 36, 80, 36, 'center'), box('subtitle', 10, 58, 80, 18, 'center'), box('action', 25, 78, 50, 18, 'center', 'brand')] } },
  { key: 'panel', label: 'Brand colour', design: { background: 'color', color: 'brand', shade: 0, boxes: [box('badge', 6, 10, 60, 20, 'start', '#ffffff'), box('title', 6, 34, 88, 36), box('subtitle', 6, 58, 88, 19), box('action', 6, 80, 50, 18, 'start', '#16274D')] } },
  { key: 'top', label: 'Title on top', design: { background: 'image', color: 'brand', shade: 0.4, boxes: [box('title', 5, 8, 90, 32), box('subtitle', 5, 28, 90, 18), box('badge', 4, 82, 55, 20), box('action', 60, 82, 36, 18, 'end', 'brand')] } },
];
/** A new design from nothing: a plain background with only the title showing. */
export const BLANK_DESIGN: CardDesign = { background: 'color', color: 'brand', shade: 0,
  boxes: [box('title', 5, 40, 90, 32), box('subtitle', 5, 60, 90, 18, 'start', '#ffffff', false), box('badge', 4, 8, 50, 20, 'start', '#ffffff', false), box('action', 5, 80, 50, 18, 'start', '#16274D', false)] };

/** A starting point for the designer: full background, badge top-left, text and button at the bottom. */
export const DEFAULT_DESIGN: CardDesign = {
  background: 'image', color: 'brand', shade: 0.45,
  boxes: [
    { key: 'badge', show: true, x: 4, y: 7, w: 50, size: 22, align: 'start', color: '#ffffff' },
    { key: 'title', show: true, x: 5, y: 52, w: 90, size: 34, align: 'start', color: '#ffffff' },
    { key: 'subtitle', show: true, x: 5, y: 70, w: 90, size: 18, align: 'start', color: '#ffffff' },
    { key: 'action', show: true, x: 5, y: 84, w: 50, size: 18, align: 'start', color: 'brand' },
  ],
};
export const layoutLabel = (l: Layout) => LAYOUTS.find(x => x.value === l)?.label ?? l;

export const SOURCES: { value: Source; label: string; category: Category }[] = [
  { value: 'his', label: 'HIS event', category: 'automatic' },
  { value: 'adhan-api', label: 'Standard', category: 'automatic' },
  { value: 'external-feed', label: 'External API', category: 'automatic' },
  { value: 'third-party', label: 'Third-party API', category: 'automatic' },
  { value: 'recurrence', label: 'Recurring', category: 'scheduled' },
  { value: 'manual-schedule', label: 'One-time schedule', category: 'scheduled' },
];
export const sourceLabel = (s: Source) => SOURCES.find(x => x.value === s)?.label ?? s;

export const PLATFORMS: { value: Platform; label: string }[] = [
  { value: 'bedside', label: 'CareInn15' },
  { value: 'tv', label: 'TV' },
  { value: 'signage', label: 'Signage' },
];
export const platformLabel = (p: Platform) => PLATFORMS.find(x => x.value === p)?.label ?? p;

export const PRIORITIES: { value: Priority; label: string }[] = [
  { value: 'critical', label: 'Critical' }, { value: 'high', label: 'High' }, { value: 'normal', label: 'Medium' }, { value: 'low', label: 'Low' },
];

export const DEFAULT_ROTATION: Rotation = { critical: 'always', high: 2, normal: 1, low: 1 };

export const EDITABLE: { value: Editable; label: string }[] = [
  { value: 'active', label: 'On / off' },
  { value: 'priority', label: 'Priority' },
  { value: 'wards', label: 'Groups' },
  { value: 'platforms', label: 'Screens' },
  { value: 'title', label: 'Title' },
  { value: 'subtitle', label: 'Subtitle' },
  { value: 'image', label: 'Image' },
  { value: 'cta', label: 'Action' },
  { value: 'schedule', label: 'Schedule' },
];

/** HL7 ADT events the CareInn team maps. Hospitals never see these codes. */
export const HIS_EVENTS: { code: string; label: string; plain: string }[] = [
  { code: 'A01', label: 'A01 · Admit', plain: 'on admission' },
  { code: 'A02', label: 'A02 · Transfer', plain: 'after a transfer' },
  { code: 'A03', label: 'A03 · Discharge', plain: 'at discharge' },
  { code: 'A08', label: 'A08 · Update patient info', plain: 'when patient details change' },
  { code: 'A09', label: 'A09 · Patient departing', plain: 'when the patient leaves the room' },
  { code: 'A10', label: 'A10 · Patient arriving', plain: 'when the patient arrives' },
  { code: 'A11', label: 'A11 · Cancel admit', plain: 'if the admission is cancelled' },
  { code: 'A13', label: 'A13 · Cancel discharge', plain: 'if the discharge is cancelled' },
  { code: 'A16', label: 'A16 · Pending discharge', plain: 'the day before a planned discharge' },
  { code: 'A54', label: 'A54 · Change attending doctor', plain: 'when the doctor changes' },
];
const hisPlain = (code: string) => HIS_EVENTS.find(e => e.code === code.split(':')[0])?.plain ?? 'on a hospital event';

/** Durations are HH:MM; older values like "24h" or "30m" are read too. */
export function toHM(v: string): { h: number; m: number } {
  const hm = /^(\d+):(\d{1,2})$/.exec(v ?? '');
  if (hm) return { h: +hm[1], m: +hm[2] };
  const h = /(\d+)\s*h/.exec(v ?? ''); const m = /(\d+)\s*m/.exec(v ?? '');
  return { h: h ? +h[1] : 0, m: m ? +m[1] : 0 };
}
export const fromHM = (h: number, m: number) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
export function durText(v: string) {
  const { h, m } = toHM(v);
  return [h ? `${h} h` : '', m ? `${m} min` : ''].filter(Boolean).join(' ') || '0 min';
}

export const PATIENT_CLASSES = [{ value: 'IP', label: 'Inpatient' }, { value: 'OP', label: 'Outpatient' }, { value: 'ER', label: 'Emergency' }];

export const PRAYERS: { key: string; name: Tri; at: string }[] = [
  { key: 'fajr', name: tri('Fajr', 'الفجر', 'فجر'), at: '05:10' },
  { key: 'dhuhr', name: tri('Dhuhr', 'الظهر', 'ظہر'), at: '11:37' },
  { key: 'asr', name: tri('Asr', 'العصر', 'عصر'), at: '14:43' },
  { key: 'maghrib', name: tri('Maghrib', 'المغرب', 'مغرب'), at: '17:05' },
  { key: 'isha', name: tri('Isha', 'العشاء', 'عشاء'), at: '18:35' },
];
/** The times an image can start or end at: the prayers, and sunrise (not a prayer, so no prayer card or countdown). */
export const DAY_TIMES: typeof PRAYERS = [PRAYERS[0], { key: 'sunrise', name: tri('Sunrise', 'الشروق', 'طلوعِ آفتاب'), at: '06:32' }, ...PRAYERS.slice(1)];

/** CareInn services a card can open. Keys are shared with the bedside app; each platform maps them to its own screen. */
export const SERVICES: { value: string; label: string; label_ar: string; tv: boolean }[] = [
  { value: 'careme', label: 'CareMe', label_ar: 'كير مي', tv: true },
  { value: 'call', label: 'Call', label_ar: 'اتصال', tv: false },
  { value: 'meal-ordering', label: 'Meal ordering', label_ar: 'طلب الوجبات', tv: false },
  { value: 'feedback', label: 'Feedback', label_ar: 'رأيك', tv: false },
  { value: 'patient-services', label: 'Patient services', label_ar: 'خدمات المرضى', tv: true },
  { value: 'about-hospital', label: 'About hospital', label_ar: 'عن المستشفى', tv: true },
  { value: 'education', label: 'Education', label_ar: 'التثقيف الصحي', tv: true },
  { value: 'weather', label: 'Weather', label_ar: 'الطقس', tv: true },
  { value: 'settings', label: 'Settings', label_ar: 'الإعدادات', tv: false },
];
/** @deprecated old name, kept for imports */
export const CTA_TARGETS = SERVICES;
/** Old target keys moved to the generic service names. */
const OLD_SERVICE: Record<string, string> = { 'my-stay': 'careme', food: 'meal-ordering', survey: 'feedback', 'patient-guide': 'education', 'visitor-info': 'about-hospital', 'live-tv': 'patient-services' };
export const serviceKey = (k: string) => OLD_SERVICE[k] ?? k;
export const CTA_TYPES: { value: Exclude<CtaType, 'none'>; label: string }[] = [
  { value: 'screen', label: 'System' }, { value: 'service', label: 'Service' }, { value: 'stream', label: 'Stream' },
];
export const CTA_KINDS: Record<'service' | 'stream', { value: CtaKind; label: string; placeholder: string }[]> = {
  service: [
    { value: 'apk', label: 'App (APK)', placeholder: 'Package, e.g. com.hospital.app' },
    { value: 'url', label: 'Web link', placeholder: 'https://…' },
    { value: 'pdf', label: 'PDF', placeholder: 'PDF link (https://…)' },
    { value: 'image', label: 'Image', placeholder: '' },
  ],
  stream: [
    { value: 'udp', label: 'Live UDP', placeholder: 'udp://@239.0.0.1:1234' },
    { value: 'live', label: 'Live URL', placeholder: 'https://… (HLS / RTSP)' },
    { value: 'video', label: 'Video', placeholder: '' },
  ],
};
/** Older saved actions (media / document / url) as the new types. */
export function normalizeCta(c: Cta): Cta {
  const t = c.type as string;
  if (t === 'screen') return c.target === 'prayer-times' ? { type: 'none', target: '', label: c.label } : { ...c, target: serviceKey(c.target) };
  if (t === 'url') return { ...c, type: 'service', kind: 'url' };
  if (t === 'document') return { ...c, type: 'service', kind: 'pdf' };
  if (t === 'media') return /\.(mp4|webm|mov|m3u8)(\?|$)/i.test(c.target) ? { ...c, type: 'stream', kind: 'video' } : { ...c, type: 'service', kind: 'image' };
  return c;
}

export const WARDS = ['Ward 4A', 'Ward 4B', 'Surgery 3', 'Maternity', 'Pediatrics', 'ICU', 'VIP'];
export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const TOKENS = ['{patientName}', '{doctorName}', '{nurseName}', '{room}', '{dischargeDate}'];

/** Everything a text or a condition can use, typed after "{". Hospital system fields are filled per patient. */
/**
 * Everything a text or a condition can use, typed after "{".
 * Hospital system values follow the O-Sense CareInn payload (docs/osense-hl7-analysis.md):
 * `hl7` is the HL7 position, `from` the payload key the value is read or worked out from.
 */
export interface Param { key: string; label: string; group: string; example: string; hl7?: string; from?: string }
const H = 'Hospital system';
export const HIS_PARAMS: Param[] = [
  { key: 'patientName', label: 'Patient name', group: H, example: 'Ahmed Ali', hl7: 'PID-5', from: 'pid_patient_name.given_name + family_name' },
  { key: 'firstName', label: 'First name', group: H, example: 'Ahmed', hl7: 'PID-5.2', from: 'pid_patient_name.given_name' },
  { key: 'gender', label: 'Gender (M / F)', group: H, example: 'M', hl7: 'PID-8', from: 'pid_administrative_sex' },
  { key: 'age', label: 'Age in years', group: H, example: '54', hl7: 'PID-7', from: 'pid_date_time_of_birth.time (worked out)' },
  { key: 'language', label: 'Preferred language', group: H, example: 'ar', hl7: 'PID-15.1', from: 'pid_primary_language.identifier' },
  { key: 'room', label: 'Room', group: H, example: '412', hl7: 'PV1-3.2', from: 'pv_assigned_patient_location.room' },
  { key: 'bed', label: 'Bed', group: H, example: 'B', hl7: 'PV1-3.3', from: 'pv_assigned_patient_location.bed' },
  { key: 'doctorName', label: 'Attending doctor name', group: H, example: 'Dr. Khalid Al-Otaibi', hl7: 'PV1-7.3 + 7.2', from: 'pv_attending_doctor.given_name + family_name (Staff photos name if listed)' },
  { key: 'doctorId', label: 'Attending doctor staff ID', group: H, example: 'D1024', hl7: 'PV1-7.1', from: 'pv_attending_doctor.id_number' },
  { key: 'doctorImage', label: 'Doctor photo, empty if none', group: H, example: 'photo link', hl7: '—', from: 'Staff photos, by doctorId' },
  { key: 'nurseName', label: 'Assigned nurse name', group: H, example: 'Sarah Al-Qahtani', hl7: 'ROL-4.3 + 4.2', from: 'role_N.rol_role_person, where rol_role.identifier is a nurse code' },
  { key: 'nurseId', label: 'Assigned nurse staff ID', group: H, example: 'N2210', hl7: 'ROL-4.1', from: 'role_N.rol_role_person.id_number' },
  { key: 'nurseImage', label: 'Nurse photo, empty if none', group: H, example: 'photo link', hl7: '—', from: 'Staff photos, by nurseId' },
  { key: 'admitDate', label: 'Admission date', group: H, example: '2026-12-07', hl7: 'PV1-44', from: 'pv_admit_date_time.time' },
  { key: 'admittedDays', label: 'Days since admission', group: H, example: '2', hl7: 'PV1-44', from: 'pv_admit_date_time.time (worked out)' },
  { key: 'dischargeDate', label: 'Discharge date (planned)', group: H, example: '2026-12-10', hl7: 'PV1-45 / PV2-9', from: 'pv_discharge_date_time, else pv2_expected_discharge_date_time' },
  { key: 'dischargeInDays', label: 'Days until discharge', group: H, example: '1', hl7: 'PV1-45 / PV2-9', from: 'worked out from dischargeDate' },
  { key: 'surgeryToday', label: 'Surgery today (yes / no)', group: H, example: 'yes', hl7: 'PV2-33', from: 'pv2_expected_surgery_date_time (only if the hospital sends it)' },
  { key: 'patientClass', label: 'Patient class (I / O / E)', group: H, example: 'I', hl7: 'PV1-2', from: 'pv_patient_class' },
  { key: 'event', label: 'Hospital event (A01…)', group: H, example: 'A01', hl7: 'MSH-9.2', from: 'trigger_event' },
];
/** The fields every feed is mapped onto (ours), with an example of what the provider sends. */
export const FEED_KEYS: { key: string; label: string; example: string }[] = [
  { key: 'title', label: 'Title', example: 'event.name' },
  { key: 'subtitle', label: 'Subtitle', example: 'event.summary' },
  { key: 'image', label: 'Image', example: 'event.cover_url' },
  { key: 'date', label: 'Date', example: 'event.start_date' },
  { key: 'time', label: 'Time', example: 'event.start_time' },
  { key: 'place', label: 'Place', example: 'venue.name' },
  { key: 'link', label: 'Link', example: 'event.url' },
];
/** Hospital system fields plus every mapped feed field, as feed.<key>. */
export function allParams(feeds: { field_mapping: Record<string, string>; name: string }[]): Param[] {
  const seen = new Set<string>();
  const feedParams: Param[] = [];
  for (const f of feeds) for (const [k, v] of Object.entries(f.field_mapping)) {
    const key = `feed.${k}`;
    if (seen.has(key)) continue;
    seen.add(key);
    feedParams.push({ key, label: FEED_KEYS.find(x => x.key === k)?.label ?? k, group: `Feed · ${f.name}`, example: v });
  }
  return [...HIS_PARAMS, ...feedParams];
}
/** Names used in a text or condition that aren't in the list. */
export const unknownParams = (text: string, params: Param[]) =>
  [...text.matchAll(/\{([\w.]+)\}/g)].map(m => m[1]).filter(k => !params.some(p => p.key === k));
/** Sources a card type can be built on. The prayer card is standard and built in. */
export const PICKABLE_SOURCES = SOURCES.filter(s => s.value !== 'adhan-api');
export const OPEN_NOW = { en: 'Open now', ar: 'افتح الآن', ur: '' };

/** Plain-word "when it shows" for the hospital (never HL7 codes). */
export const REPEATS = [
  { value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'date', label: 'Specific date' }, { value: 'once', label: 'Once' },
] as const;
function repeatText(tr: { repeat?: string; days?: number[]; date?: string; date_end?: string }) {
  if (tr.repeat === 'weekly') return `every ${(tr.days ?? []).map(x => DAYS[x]).join(', ') || 'week'}`;
  if (tr.repeat === 'date') return tr.date_end && tr.date_end !== tr.date ? `${tr.date} to ${tr.date_end},` : `on ${tr.date || 'a date'}`;
  if (tr.repeat === 'once') return 'once per stay,';
  return 'every day';
}

const toMins = (v: string) => { const [h, m] = v.split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const toClock = (n: number) => { const v = ((n % 1440) + 1440) % 1440; return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`; };
type Timed = { time?: string; show_before_min?: number; show_for_min?: number };
/** When a scheduled moment starts and ends. Screens still receive a time plus minutes before and after it. */
export function timeRange(x: Timed, fallback?: Timed): { start: string; end: string } {
  const at = toMins(x.time ?? fallback?.time ?? '09:00');
  return { start: toClock(at - (x.show_before_min ?? fallback?.show_before_min ?? 0)), end: toClock(at + (x.show_for_min ?? fallback?.show_for_min ?? 20)) };
}
/** Saves a start and an end: the time is the start, with nothing before it. */
export function setTimeRange(x: Timed, start: string, end: string) {
  x.time = start; x.show_before_min = 0; x.show_for_min = toMins(end) - toMins(start);
}
/** What stops a start and end from being saved, or null. */
export const timeRangeError = (x: Timed, fallback?: Timed) => { const r = timeRange(x, fallback); return r.end > r.start ? null : 'The end time must be after the start time.'; };

const slotText = (v: string) => DAY_TIMES.find(p => p.key === v)?.name.en ?? v;
export function whenText(t: CardType, m?: Moment): string {
  if (isTimed(t.layout)) {
    const s = m?.slots ?? t.definition.slots ?? [];
    if (s.length > 2) return `${s.length} images through the day`;
    return s.length ? s.map(x => `${slotText(x.start)} – ${slotText(x.end)}`).join(', ') : 'No images yet';
  }
  const d = t.definition;
  if (t.source === 'third-party' && d.api) {
    const a = d.api, n = Math.abs(a.offset_min);
    const start = a.offset_min < 0 ? `${n} min before` : a.offset_min > 0 ? `${n} min after` : 'At';
    const what = a.time_var.split('.').pop() || 'the time';
    return `${start} ${what}, for ${a.show_for_min} min`;
  }
  if (t.source === 'his') {
    if (t.layout === 'journey-stepper') return 'While the patient is on this journey (surgery, procedure)';
    const tr = d.trigger;
    if (!tr) return 'On a hospital event';
    const delay = toHM(tr.delay); const after = delay.h || delay.m ? ` after ${durText(tr.delay)}` : '';
    const span = tr.start === 'time' ? `${repeatText(tr)} ${tr.at || '10:00'}–${tr.end || '10:10'}` : `${hisPlain(tr.his_event)}${after}, for ${durText(tr.period.value)}`;
    const cancel = tr.cancel_on.length ? `; hidden ${tr.cancel_on.map(c => hisPlain(c).replace(/^(on|at|when|after|if) /, '')).join(' or ')}` : '';
    return `${span[0].toUpperCase()}${span.slice(1)}${tr.condition?.trim() ? ', if the conditions are met' : ''}${cancel}`;
  }
  if (t.source === 'adhan-api') {
    const p = d.prayer;
    return p ? `${p.show_before_min} min before each prayer, for ${p.show_before_min + p.show_for_min} min` : 'Around prayer times';
  }
  if (t.source === 'external-feed') return 'When the feed has a current item';
  const r = timeRange(m ?? {}, d.timing);
  const days = m?.days_of_week ?? d.timing?.days_of_week ?? [];
  const only = m?.condition?.trim() ? ` · only when ${m.condition.trim()}` : '';
  return `${days.length === 7 || !days.length ? 'Daily' : days.map(x => DAYS[x]).join(', ')}, ${r.start} – ${r.end}${only}`;
}

/** Sample live data for previews (a real screen gets this from the HIS). */
export function sampleContext(now = new Date()): LiveContext {
  const discharge = new Date(now); discharge.setDate(now.getDate() + 1);
  return {
    patientName: tri('Noura', 'نورة', 'نورہ'),
    room: '412',
    careTeam: [
      { name: tri('Dr. Khalid Al-Otaibi', 'د. خالد العتيبي', 'ڈاکٹر خالد العتیبی'), role: tri('Internal medicine consultant', 'استشاري الباطنة', 'کنسلٹنٹ اندرونی طب'), photo: '', id: 'D1024' },
      { name: tri('Sarah Al-Qahtani', 'سارة القحطاني', 'سارہ القحطانی'), role: tri('Head nurse', 'الممرضة الرئيسية', 'ہیڈ نرس'), photo: '', id: 'N2210' },
    ],
    dischargeDate: discharge,
    journeyStep: 'recovery',
    prayer: { name: PRAYERS[2].name, at: PRAYERS[2].at, minutesLeft: 12 },
    now,
  };
}

/** Image shapes, in the order the editor shows them (the ones screens use today first). */
export const RATIOS: { value: Ratio; w: number; h: number }[] = [
  { value: '16:9', w: 16, h: 9 }, // screen saver and TV cards
  { value: '3:1', w: 3, h: 1 },   // Layout 5 home card
  // Add a shape here when a moment of that size is added (4:3, 3:4, 9:16, 1:3 are in Ratio already).
];
const RATIO_VALUE: Record<Ratio, number> = { '16:9': 16 / 9, '4:3': 4 / 3, '3:1': 3, '3:4': 3 / 4, '9:16': 9 / 16, '1:3': 1 / 3 };
const ratioOf = (r: Ratio) => RATIO_VALUE[r];
/** The image for a shape: the one uploaded for it, else the closest shape uploaded, else the fallback. */
export function pickImage(set: ImageSet | undefined, want: Ratio, fallback = ''): { src: string; from?: Ratio } {
  const have = (Object.keys(set ?? {}) as Ratio[]).filter(k => set![k]);
  if (!have.length) return { src: fallback };
  const best = have.sort((a, b) => Math.abs(Math.log(ratioOf(a) / ratioOf(want))) - Math.abs(Math.log(ratioOf(b) / ratioOf(want))))[0];
  return { src: set![best]!, from: best };
}

/** "in 7 minutes" / "now" / "since 3 minutes": minutes from now to the time (negative = it has passed). */
export function countdownText(minutesLeft: number, lang: Lang): string {
  const n = Math.abs(Math.round(minutesLeft));
  if (lang === 'ar') {
    const m = n === 1 ? 'دقيقة' : n === 2 ? 'دقيقتين' : n <= 10 ? `${n} دقائق` : `${n} دقيقة`;
    return n === 0 ? 'الآن' : minutesLeft > 0 ? `بعد ${m}` : `منذ ${m}`;
  }
  if (lang === 'ur') return n === 0 ? 'اب' : minutesLeft > 0 ? `${n} منٹ میں` : `${n} منٹ پہلے`;
  const m = `${n} minute${n === 1 ? '' : 's'}`;
  return n === 0 ? 'now' : minutesLeft > 0 ? `in ${m}` : `since ${m}`;
}

/** Prayer times from Aladhan, one call per site per day ahead (Umm Al-Qura). */
export const ALADHAN_API: DataApi = {
  id: 'api-aladhan', name: 'Prayer times (Aladhan)',
  url: 'https://api.aladhan.com/v1/timings/{date}?latitude={site.lat}&longitude={site.lng}&method=4',
  days: 7, variables: ['data.timings.Fajr', 'data.timings.Sunrise', 'data.timings.Dhuhr', 'data.timings.Asr', 'data.timings.Maghrib', 'data.timings.Isha'],
  updated_at: '2026-12-11T00:00:00.000Z',
};
