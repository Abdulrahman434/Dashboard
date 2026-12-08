/** Moments — labels, option lists and plain-word descriptions shared by both portals. */
import type { CardType, Category, Editable, Layout, LiveContext, Moment, Platform, Priority, Source, Tri } from './types';

export const tri = (en = '', ar = '', ur = ''): Tri => ({ en, ar, ur });

export const LAYOUTS: { value: Layout; label: string; hint: string }[] = [
  { value: 'people', label: 'People', hint: 'Care team photos on a brand panel' },
  { value: 'image-full-dark', label: 'Full image', hint: 'Photo with a dark gradient and date badge' },
  { value: 'image-left-gradient', label: 'Image left', hint: 'Photo fading into the text panel' },
  { value: 'countdown', label: 'Countdown', hint: 'Time left to an event' },
  { value: 'journey-stepper', label: 'Journey', hint: 'Steps with the current one highlighted' },
];
export const layoutLabel = (l: Layout) => LAYOUTS.find(x => x.value === l)?.label ?? l;

export const SOURCES: { value: Source; label: string; category: Category }[] = [
  { value: 'his', label: 'Hospital system (HIS)', category: 'automatic' },
  { value: 'adhan-api', label: 'Prayer times', category: 'automatic' },
  { value: 'external-feed', label: 'External feed', category: 'automatic' },
  { value: 'recurrence', label: 'Recurring', category: 'scheduled' },
  { value: 'manual-schedule', label: 'One-off schedule', category: 'scheduled' },
];
export const sourceLabel = (s: Source) => SOURCES.find(x => x.value === s)?.label ?? s;

export const PLATFORMS: { value: Platform; label: string }[] = [
  { value: 'bedside', label: 'Bedside' },
  { value: 'tv', label: 'TV' },
  { value: 'signage', label: 'Signage' },
];
export const platformLabel = (p: Platform) => PLATFORMS.find(x => x.value === p)?.label ?? p;

export const PRIORITIES: { value: Priority; label: string }[] = [
  { value: 'high', label: 'High' }, { value: 'normal', label: 'Normal' }, { value: 'low', label: 'Low' },
];

export const EDITABLE: { value: Editable; label: string }[] = [
  { value: 'active', label: 'On / off' },
  { value: 'priority', label: 'Priority' },
  { value: 'wards', label: 'Wards' },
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

export const PATIENT_CLASSES = [{ value: 'IP', label: 'Inpatient' }, { value: 'OP', label: 'Outpatient' }, { value: 'ER', label: 'Emergency' }];

export const PRAYERS: { key: string; name: Tri; at: string }[] = [
  { key: 'fajr', name: tri('Fajr', 'الفجر', 'فجر'), at: '05:10' },
  { key: 'dhuhr', name: tri('Dhuhr', 'الظهر', 'ظہر'), at: '11:37' },
  { key: 'asr', name: tri('Asr', 'العصر', 'عصر'), at: '14:43' },
  { key: 'maghrib', name: tri('Maghrib', 'المغرب', 'مغرب'), at: '17:05' },
  { key: 'isha', name: tri('Isha', 'العشاء', 'عشاء'), at: '18:35' },
];

export const CTA_TARGETS: { value: string; label: string }[] = [
  { value: 'my-stay', label: 'My stay' },
  { value: 'patient-services', label: 'Patient services' },
  { value: 'food', label: 'Food ordering' },
  { value: 'patient-guide', label: 'Patient guide' },
  { value: 'education', label: 'Health education' },
  { value: 'survey', label: 'Your feedback' },
  { value: 'visitor-info', label: 'Visitor information' },
  { value: 'live-tv', label: 'Live TV' },
  { value: 'prayer-times', label: 'Prayer times' },
];

export const WARDS = ['Ward 4A', 'Ward 4B', 'Surgery 3', 'Maternity', 'Pediatrics', 'ICU', 'VIP'];
export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const TOKENS = ['{patientName}', '{doctorName}', '{nurseName}', '{room}', '{dischargeDate}', '{prayer}', '{minutes}'];

/** Plain-word "when it shows" for the hospital (never HL7 codes). */
export function whenText(t: CardType, m?: Moment): string {
  const d = t.definition;
  if (t.source === 'his') {
    if (t.layout === 'journey-stepper') return 'While the patient is on this journey (surgery, procedure)';
    const tr = d.trigger;
    if (!tr) return 'On a hospital event';
    const start = hisPlain(tr.his_event);
    const until = tr.period.mode === 'until_event' ? `, until ${hisPlain(tr.period.value).replace(/^(on|at|when|after|if) /, '')}`
      : tr.period.mode === 'duration' ? ` for ${tr.period.value}` : ', once';
    return `${start[0].toUpperCase()}${start.slice(1)}${until}`;
  }
  if (t.source === 'adhan-api') {
    const p = d.prayer;
    return p ? `${p.show_before_min} min before each prayer, for ${p.show_before_min + p.show_for_min} min` : 'Around prayer times';
  }
  if (t.source === 'external-feed') return 'When the feed has a current item';
  const time = m?.time ?? d.timing?.time ?? '—';
  const days = m?.days_of_week ?? d.timing?.days_of_week ?? [];
  return `${days.length === 7 || !days.length ? 'Daily' : days.map(x => DAYS[x]).join(', ')} at ${time}`;
}

/** Sample live data for previews (a real screen gets this from the HIS). */
export function sampleContext(now = new Date()): LiveContext {
  const discharge = new Date(now); discharge.setDate(now.getDate() + 1);
  return {
    patientName: tri('Noura', 'نورة', 'نورہ'),
    room: '412',
    careTeam: [
      { name: tri('Dr. Khalid Al-Otaibi', 'د. خالد العتيبي', 'ڈاکٹر خالد العتیبی'), role: tri('Internal medicine consultant', 'استشاري الباطنة', 'کنسلٹنٹ اندرونی طب'), photo: '' },
      { name: tri('Sarah Al-Qahtani', 'سارة القحطاني', 'سارہ القحطانی'), role: tri('Head nurse', 'الممرضة الرئيسية', 'ہیڈ نرس'), photo: '' },
    ],
    dischargeDate: discharge,
    journeyStep: 'recovery',
    prayer: { name: PRAYERS[2].name, at: PRAYERS[2].at, minutesLeft: 12 },
    now,
  };
}
