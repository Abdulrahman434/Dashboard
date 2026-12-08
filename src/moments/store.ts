/**
 * Moments store — one localStorage key per table of docs/moments-schema.html.
 * TODO(backend): replace with the Moments API; the same rules must be enforced server-side.
 * Shared by the admin portal and the hospital dashboard, and kept in sync across open tabs.
 */
import { useSyncExternalStore } from 'react';
import corridor from '../assets/login-corridor.jpg';
import room from './img/patient-room.png';
import lunch from './img/lunch.webp';
import { tri } from './catalog';
import { schedulePublish } from './publish';
import type { CardType, HospitalIntegration, Moment, MomentSettings, MomentsDb } from './types';

const KEYS = {
  cardTypes: 'careinn_card_types',
  integrations: 'careinn_hospital_integrations',
  feeds: 'careinn_external_feeds',
  moments: 'careinn_moments',
  settings: 'careinn_moment_settings',
} as const;

export const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const now = () => new Date().toISOString();

/** The hospital this dashboard belongs to (the demo dashboard is CareInn Demo). */
export const currentHospitalId = () => localStorage.getItem('careinn-hospital-id') || 'org-demo';

export function currentUser(): string {
  try { const u = JSON.parse(localStorage.getItem('careinn-user-info') || 'null'); return u?.email || u?.name || 'admin'; } catch { return 'admin'; }
}

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

function seed(): MomentsDb {
  const t = '2026-11-01T08:00:00.000Z';
  const myStay = { type: 'screen' as const, target: 'my-stay', label: tri('My stay', 'إقامتي', 'میرا قیام') };
  const none = { type: 'none' as const, target: '', label: tri() };
  const cardTypes: CardType[] = [
    {
      id: 'ct-care-team', key: 'care-team', name: tri('Care team', 'فريق الرعاية', 'نگہداشت ٹیم'), category: 'automatic', slot: 'moment',
      layout: 'people', source: 'his', status: 'published', version: 2, created_at: t, updated_at: t,
      platforms_allowed: ['bedside', 'tv'], hospital_editable: ['active', 'priority', 'wards', 'platforms', 'title', 'subtitle', 'cta'],
      definition: {
        trigger: { his_event: 'A01', delay: '2h', period: { mode: 'duration', value: '48h' }, cancel_on: ['A11'], conditions: { patientClass: ['IP'] } },
        defaults: {
          title: tri('Meet your care team', 'تعرّف على فريق رعايتك', 'اپنی نگہداشت ٹیم سے ملیں'),
          subtitle: tri('With you step by step on your way to recovery', 'يرافقانك خطوة بخطوة في رحلة تعافيك', 'صحت یابی کے سفر میں قدم بہ قدم آپ کے ساتھ'),
          image: '', badge: 'none', cta: myStay,
        },
      },
    },
    {
      id: 'ct-discharge', key: 'discharge-tomorrow', name: tri('Discharge tomorrow', 'الخروج غدًا', 'کل ڈسچارج'), category: 'automatic', slot: 'moment',
      layout: 'image-full-dark', source: 'his', status: 'published', version: 3, created_at: t, updated_at: t,
      platforms_allowed: ['bedside', 'tv'], hospital_editable: ['active', 'priority', 'wards', 'platforms', 'title', 'subtitle', 'image', 'cta'],
      definition: {
        trigger: { his_event: 'A16', delay: '0m', period: { mode: 'until_event', value: 'A03' }, cancel_on: ['A13'], conditions: { patientClass: ['IP'] } },
        defaults: {
          title: tri('Your discharge is tomorrow', 'موعد خروجك غدًا بإذن الله', 'آپ کا ڈسچارج کل ہے'),
          subtitle: tri('Before you leave: your medicines, nurse instructions and follow-up', 'قبل خروجك: أدويتك، وتعليمات الممرضة، وموعد المتابعة', 'جانے سے پہلے: دوائیں، نرس کی ہدایات اور فالو اپ'),
          image: corridor, badge: 'event-date', cta: myStay,
        },
      },
    },
    {
      id: 'ct-prayer', key: 'prayer', name: tri('Prayer time', 'وقت الصلاة', 'نماز کا وقت'), category: 'automatic', slot: 'moment',
      layout: 'image-full-dark', source: 'adhan-api', status: 'published', version: 2, created_at: t, updated_at: t,
      platforms_allowed: ['bedside', 'tv', 'signage'], hospital_editable: ['active', 'priority', 'wards', 'platforms', 'title', 'subtitle', 'image', 'cta'],
      definition: {
        prayer: { prayers: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'], show_before_min: 15, show_for_min: 10 },
        defaults: {
          title: tri('{prayer} prayer in {minutes} min', 'صلاة {prayer} بعد {minutes} دقيقة', '{prayer} کی نماز {minutes} منٹ میں'),
          subtitle: tri('Pray as you are able', 'صلِّ على قدر استطاعتك', 'اپنی استطاعت کے مطابق نماز ادا کریں'),
          image: room, badge: 'prayer', cta: { type: 'screen', target: 'prayer-times', label: tri('Prayer times', 'مواقيت الصلاة', 'نماز کے اوقات') },
        },
      },
    },
    {
      id: 'ct-journey', key: 'patient-journey', name: tri('Surgery journey', 'رحلة العملية', 'آپریشن کا سفر'), category: 'automatic', slot: 'moment',
      layout: 'journey-stepper', source: 'his', status: 'published', version: 1, created_at: t, updated_at: t,
      platforms_allowed: ['bedside', 'tv'], hospital_editable: ['active', 'wards', 'platforms', 'title', 'subtitle'],
      definition: {
        steps: [
          { key: 'pre-op', label: tri('Preparing', 'التحضير', 'تیاری') },
          { key: 'in-surgery', label: tri('In surgery', 'في العملية', 'آپریشن میں') },
          { key: 'recovery', label: tri('Recovery', 'الإفاقة', 'ریکوری') },
          { key: 'returning', label: tri('Back to room', 'العودة للغرفة', 'کمرے میں واپسی') },
        ],
        defaults: {
          title: tri('Surgery journey', 'رحلة العملية الجراحية', 'آپریشن کا سفر'),
          subtitle: tri('This screen updates at every step', 'تتحدّث هذه الشاشة مع كل خطوة', 'یہ اسکرین ہر قدم پر اپ ڈیٹ ہوتی ہے'),
          image: '', badge: 'none', cta: none,
        },
      },
    },
    {
      id: 'ct-meal', key: 'meal', name: tri('Meal', 'وجبة', 'کھانا'), category: 'scheduled', slot: 'moment',
      layout: 'image-full-dark', source: 'recurrence', status: 'published', version: 2, created_at: t, updated_at: t,
      platforms_allowed: ['bedside', 'tv'], hospital_editable: ['active', 'priority', 'wards', 'platforms', 'title', 'subtitle', 'image', 'cta', 'schedule'],
      definition: {
        timing: { time: '12:30', days_of_week: ALL_DAYS, show_before_min: 10, show_for_min: 20, max_per_day: 1 },
        defaults: {
          title: tri('Your meal is on its way', 'وجبتك في الطريق إليك', 'آپ کا کھانا آ رہا ہے'),
          subtitle: tri('Lunch will be served in your room shortly', 'سيُقدَّم الغداء في غرفتك بعد قليل', 'دوپہر کا کھانا جلد آپ کے کمرے میں پیش کیا جائے گا'),
          image: lunch, badge: 'time', cta: { type: 'screen', target: 'food', label: tri('Food menu', 'قائمة الطعام', 'کھانے کا مینو') },
        },
      },
    },
    {
      id: 'ct-announcement', key: 'announcement', name: tri('Announcement', 'إعلان', 'اعلان'), category: 'scheduled', slot: 'moment',
      layout: 'image-full-dark', source: 'manual-schedule', status: 'published', version: 1, created_at: t, updated_at: t,
      platforms_allowed: ['bedside', 'tv', 'signage'], hospital_editable: ['active', 'priority', 'wards', 'platforms', 'title', 'subtitle', 'image', 'cta', 'schedule'],
      definition: {
        timing: { time: '10:00', days_of_week: ALL_DAYS, show_before_min: 0, show_for_min: 60, max_per_day: 2 },
        defaults: { title: tri('Announcement', 'إعلان', 'اعلان'), subtitle: tri(), image: '', badge: 'today', cta: none },
      },
    },
    {
      id: 'ct-events', key: 'city-events', name: tri('City events', 'فعاليات المدينة', 'شہر کی تقریبات'), category: 'automatic', slot: 'moment',
      layout: 'image-left-gradient', source: 'external-feed', status: 'draft', version: 0, created_at: t, updated_at: t,
      platforms_allowed: ['bedside', 'tv', 'signage'], hospital_editable: ['active', 'priority', 'platforms'],
      definition: { defaults: { title: tri('Happening in the city', 'فعاليات في المدينة', 'شہر میں کیا ہو رہا ہے'), subtitle: tri(), image: '', badge: 'none', cta: none } },
    },
  ];
  const integ = (hospital_id: string, card_type_id: string, extra: Partial<HospitalIntegration> = {}): HospitalIntegration => ({
    hospital_id, card_type_id, available: true, event_mapping: {}, conditions_override: { wards: [], patientClass: [] },
    fallback: 'none', notes: '', updated_at: t, ...extra,
  });
  const integrations = [
    ...['ct-care-team', 'ct-discharge', 'ct-prayer', 'ct-meal', 'ct-announcement'].map(id => integ('org-demo', id)),
    integ('org-demo', 'ct-journey', { fallback: 'nurse', event_mapping: { 'pre-op': 'A09', 'in-surgery': 'A09:OR', recovery: 'A10:PACU', returning: 'A10' }, notes: 'OR and PACU locations come in PV1-3.' }),
    integ('org-north', 'ct-care-team'), integ('org-north', 'ct-discharge', { notes: 'Pending discharge sent as A16 from the ward clerk.' }),
  ];
  const mo = (id: string, card_type_id: string, extra: Partial<Moment> = {}): Moment => ({
    id, hospital_id: 'org-demo', card_type_id, active: true, priority: 'normal', platforms: ['bedside', 'tv'], wards: [],
    title: {}, subtitle: {}, image_url: null, cta: null, created_by: 'admin@careinn.com', updated_at: t, ...extra,
  });
  const moments: Moment[] = [
    mo('m-care-team', 'ct-care-team'),
    mo('m-discharge', 'ct-discharge', { priority: 'high' }),
    mo('m-prayer', 'ct-prayer', { platforms: ['bedside', 'tv', 'signage'] }),
    mo('m-lunch', 'ct-meal', { time: '12:30', days_of_week: ALL_DAYS, start_date: null, end_date: null, show_before_min: 10, show_for_min: 20, max_per_day: 1 }),
    mo('m-visiting', 'ct-announcement', {
      title: tri('Visiting hours', 'مواعيد الزيارة', 'ملاقات کے اوقات'),
      subtitle: tri('Daily from 4 pm to 9 pm, two visitors at a time', 'يوميًا من ٤ مساءً حتى ٩ مساءً، زائران في كل مرة', 'روزانہ شام 4 سے 9 بجے تک، ایک وقت میں دو ملاقاتی'),
      image_url: corridor, cta: { type: 'screen', target: 'visitor-info', label: tri('Visitor info', 'معلومات الزوار', 'ملاقاتیوں کی معلومات') },
      time: '15:30', days_of_week: ALL_DAYS, start_date: null, end_date: null, show_before_min: 0, show_for_min: 90, max_per_day: 1,
    }),
  ];
  const settings: MomentSettings[] = [{
    hospital_id: 'org-demo', adhan_city: 'Riyadh', lat: 24.7136, lng: 46.6753, adhan_method: 'Umm al-Qura',
    quiet_hours_start: '22:00', quiet_hours_end: '06:00', default_show_for_min: 20, signage_allowed: true,
  }];
  const feeds = [{
    id: 'feed-tourism', hospital_id: null, name: 'Ministry of Tourism events', card_type_id: 'ct-events',
    endpoint_url: '', webhook_secret_set: false, field_mapping: { title: 'name', start_at: 'startDate', image_url: 'cover' },
    active: false, last_sync_at: null, last_error: null,
  }];
  return { cardTypes, integrations, feeds, moments, settings };
}

function load(): MomentsDb {
  const fresh = seed();
  const out = {} as MomentsDb;
  (Object.keys(KEYS) as (keyof MomentsDb)[]).forEach(k => {
    try {
      const raw = JSON.parse(localStorage.getItem(KEYS[k]) || 'null');
      (out as any)[k] = Array.isArray(raw) ? raw : fresh[k];
    } catch { (out as any)[k] = fresh[k]; }
  });
  // Seed card types redesigned after release (prayer and meal now use the full-image card), if never edited.
  out.cardTypes = out.cardTypes.map(t => {
    const f = fresh.cardTypes.find(x => x.id === t.id);
    return f && t.updated_at === f.updated_at && t.version < f.version ? f : t;
  });
  return out;
}

let db: MomentsDb = load();
const listeners = new Set<() => void>();

function save(prev: MomentsDb) {
  (Object.keys(KEYS) as (keyof MomentsDb)[]).forEach(k => {
    if (prev[k] === db[k] && localStorage.getItem(KEYS[k])) return;
    try { localStorage.setItem(KEYS[k], JSON.stringify(db[k])); } catch { /* quota — keep in memory */ }
  });
  listeners.forEach(l => l());
  schedulePublish(db);
}

if (typeof window !== 'undefined') {
  // Screens get the current moments once per session too, not only after an edit.
  schedulePublish(db);
  // The admin portal and the hospital dashboard are often open side by side.
  window.addEventListener('storage', e => {
    if (e.key && (Object.values(KEYS) as string[]).includes(e.key)) { db = load(); listeners.forEach(l => l()); }
  });
}

export function useMomentsDb(): MomentsDb {
  return useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, () => db);
}
export const getMomentsDb = () => db;

/** Apply a change to a copy of the store and persist it. */
export function updateMoments(fn: (draft: MomentsDb) => void) {
  const prev = db;
  const draft: MomentsDb = structuredClone(db);
  fn(draft);
  db = draft;
  save(prev);
}

export function resetMomentsDemo() {
  const prev = db; db = seed();
  (Object.keys(KEYS) as (keyof MomentsDb)[]).forEach(k => localStorage.removeItem(KEYS[k]));
  save(prev);
}

export function settingsFor(d: MomentsDb, hospitalId: string): MomentSettings {
  return d.settings.find(s => s.hospital_id === hospitalId) ?? {
    hospital_id: hospitalId, adhan_city: '', lat: 0, lng: 0, adhan_method: 'Umm al-Qura',
    quiet_hours_start: '22:00', quiet_hours_end: '06:00', default_show_for_min: 20, signage_allowed: false,
  };
}

export const integrationFor = (d: MomentsDb, hospitalId: string, cardTypeId: string) =>
  d.integrations.find(i => i.hospital_id === hospitalId && i.card_type_id === cardTypeId);

/** Card types this hospital can use: published and mapped as available. */
export const availableTypes = (d: MomentsDb, hospitalId: string) =>
  d.cardTypes.filter(t => t.status === 'published' && integrationFor(d, hospitalId, t.id)?.available);

/** A new moment with the card type's defaults (nothing overridden). */
export function newMoment(t: CardType, hospitalId: string): Moment {
  const tm = t.definition.timing;
  return {
    id: uid('m'), hospital_id: hospitalId, card_type_id: t.id, active: t.category === 'scheduled', priority: 'normal',
    platforms: [...t.platforms_allowed], wards: [], title: {}, subtitle: {}, image_url: null, cta: null,
    ...(t.category === 'scheduled' ? {
      time: tm?.time ?? '09:00', days_of_week: tm?.days_of_week ?? ALL_DAYS, start_date: null, end_date: null,
      show_before_min: tm?.show_before_min ?? 0, show_for_min: tm?.show_for_min ?? 20, max_per_day: tm?.max_per_day ?? 1,
    } : {}),
    created_by: currentUser(), updated_at: now(),
  };
}
