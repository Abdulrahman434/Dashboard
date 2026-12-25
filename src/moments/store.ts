/**
 * Moments store — one localStorage key per table of docs/moments-schema.html.
 * TODO(backend): replace with the Moments API; the same rules must be enforced server-side.
 * Shared by the admin portal and the hospital dashboard, and kept in sync across open tabs.
 */
import { useSyncExternalStore } from 'react';
import { toast } from 'sonner@2.0.3';
import corridor from '../assets/login-corridor.jpg';
import room from './img/patient-room.png';
import lunch from './img/lunch.webp';
import mealOrder from './img/meal-order.webp';
import { getTabletFields } from '../usage/overrides';
import { getDb as getAdminDb } from '../admin/store/adminStore';
import { ALADHAN_API, TIMED_NAME, isTimed, tri } from './catalog';
import { schedulePublish } from './publish';
import { layoutsOf } from '../services/homeLayouts';
import { groupOf } from '../services/deviceGroups';
import { emptySettings } from '../services/screenDefaults';
import { BACKGROUND_GROUP, FADE_MIN, addBackgrounds } from './backgrounds';
import { builtIn } from './builtin';
import type { CardLayout, CardType, HospitalIntegration, Moment, MomentSettings, MomentsDb } from './types';

const LAYOUT_NAMES: Record<string, string> = { 'image-full-dark': 'Full image', 'image-left-gradient': 'Image left', people: 'People', countdown: 'Countdown', 'journey-stepper': 'Journey' };
const SOURCE_NAMES: Record<string, string> = { his: 'HIS', 'external-feed': 'API', recurrence: 'Recurring', 'manual-schedule': 'One-time' };

const KEYS = {
  layouts: 'careinn_card_layouts',
  cardTypes: 'careinn_card_types',
  integrations: 'careinn_hospital_integrations',
  feeds: 'careinn_external_feeds',
  moments: 'careinn_moments',
  settings: 'careinn_moment_settings',
  staff: 'careinn_moment_staff',
  apis: 'careinn_data_apis',
} as const;

const MEAL_ORDER_ID = 'm-meal-order';
/** Set once the meal-ordering moment has been added to this browser's saved moments. */
const MEAL_ORDER_SEEDED = 'careinn_moments_meal_order_seeded';

export const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const now = () => new Date().toISOString();

export const PRAYER_GROUP = 'Prayer times';
const PRAYER_LAYOUT_ID = 'cl-image-full-dark-adhan-api';
const PRAYER_CARDS: [string, string, string, string][] = [
  ['fajr', 'Fajr', 'الفجر', 'فجر'], ['dhuhr', 'Dhuhr', 'الظهر', 'ظہر'], ['asr', 'Asr', 'العصر', 'عصر'],
  ['maghrib', 'Maghrib', 'المغرب', 'مغرب'], ['isha', 'Isha', 'العشاء', 'عشاء'],
];
/** The five prayer cards, one per prayer, in the "Prayer times" group. Each reads its time from the Aladhan API. */
export function prayerCards(base: CardType | undefined, layoutId: string | undefined): CardType[] {
  const t = now();
  return PRAYER_CARDS.map(([key, en, ar, ur]) => ({
    id: `ct-prayer-${key}`, key: `prayer-${key}`, name: tri(`${en} prayer`, `صلاة ${ar}`, `${ur} کی نماز`),
    group: PRAYER_GROUP, layout_id: layoutId, category: 'automatic', slot: 'moment', layout: base?.layout ?? 'image-full-dark', source: 'third-party',
    status: 'published', version: 1, created_at: t, updated_at: t,
    platforms_allowed: base?.platforms_allowed ?? ['bedside', 'tv', 'signage'], hospital_editable: base?.hospital_editable ?? ['active', 'platforms', 'image'],
    definition: {
      api: { api_id: ALADHAN_API.id, time_var: `data.timings.${en}`, offset_min: -10, show_for_min: 20 },
      defaults: {
        title: tri(`${en} prayer {countdown}`, `صلاة ${ar} {countdown}`, `${ur} کی نماز {countdown}`),
        subtitle: base?.definition.defaults.subtitle ?? tri('Pray as you are able', 'صلِّ على قدر استطاعتك', 'اپنی استطاعت کے مطابق نماز ادا کریں'),
        image: base?.definition.defaults.image ?? '', images: base?.definition.defaults.images, badge: 'time',
        cta: base?.definition.defaults.cta ?? { type: 'none', target: '', label: tri() },
      },
    },
  }));
}

/** The hospital this dashboard belongs to (the demo dashboard is CareInn Demo). */
export const currentHospitalId = () => localStorage.getItem('careinn-hospital-id') || 'org-demo';

export function currentUser(): string {
  try { const u = JSON.parse(localStorage.getItem('careinn-user-info') || 'null'); return u?.email || u?.name || 'admin'; } catch { return 'admin'; }
}

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

function seed(): MomentsDb {
  const t = '2026-11-01T08:00:00.000Z';
  const myStay = { type: 'screen' as const, target: 'careme', label: tri('CareMe', 'كير مي', 'کیئر می') };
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
        people: [
          { name: tri('{nurseName}', '{nurseName}', ''), role: tri('Your nurse', 'ممرضتك', ''), image: '{nurseImage}' },
          { name: tri('{doctorName}', '{doctorName}', ''), role: tri('Your doctor', 'طبيبك', ''), image: '{doctorImage}' },
        ],
      },
    },
    {
      id: 'ct-discharge', key: 'discharge-tomorrow', name: tri('Discharge tomorrow', 'الخروج غدًا', 'کل ڈسچارج'), category: 'automatic', slot: 'moment',
      layout: 'image-full-dark', source: 'his', status: 'published', version: 3, created_at: t, updated_at: t,
      platforms_allowed: ['bedside', 'tv'], hospital_editable: ['active', 'priority', 'wards', 'platforms', 'title', 'subtitle', 'image', 'cta'],
      definition: {
        trigger: { his_event: 'A16', delay: '0m', period: { mode: 'duration', value: '24:00' }, cancel_on: ['A13', 'A03'], conditions: { patientClass: ['IP'] } },
        defaults: {
          title: tri('Your discharge is tomorrow', 'موعد خروجك غدًا بإذن الله', 'آپ کا ڈسچارج کل ہے'),
          subtitle: tri('Before you leave: your medicines, nurse instructions and follow-up', 'قبل خروجك: أدويتك، وتعليمات الممرضة، وموعد المتابعة', 'جانے سے پہلے: دوائیں، نرس کی ہدایات اور فالو اپ'),
          image: corridor, badge: 'event-date', cta: myStay,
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
        timing: { time: '12:30', days_of_week: ALL_DAYS, show_before_min: 10, show_for_min: 20 },
        defaults: {
          title: tri('Your meal is on its way', 'وجبتك في الطريق إليك', 'آپ کا کھانا آ رہا ہے'),
          subtitle: tri('Lunch will be served in your room shortly', 'سيُقدَّم الغداء في غرفتك بعد قليل', 'دوپہر کا کھانا جلد آپ کے کمرے میں پیش کیا جائے گا'),
          image: lunch, badge: 'time', cta: { type: 'screen', target: 'meal-ordering', label: tri('Food menu', 'قائمة الطعام', 'کھانے کا مینو') },
        },
      },
    },
    {
      id: 'ct-announcement', key: 'announcement', name: tri('Announcement', 'إعلان', 'اعلان'), category: 'scheduled', slot: 'moment',
      layout: 'image-full-dark', source: 'manual-schedule', status: 'published', version: 1, created_at: t, updated_at: t,
      platforms_allowed: ['bedside', 'tv', 'signage'], hospital_editable: ['active', 'priority', 'wards', 'platforms', 'title', 'subtitle', 'image', 'cta', 'schedule'],
      definition: {
        timing: { time: '10:00', days_of_week: ALL_DAYS, show_before_min: 0, show_for_min: 60 },
        defaults: { title: tri('Announcement', 'إعلان', 'اعلان'), subtitle: tri(), image: '', badge: 'today', cta: none },
      },
    },
    {
      id: 'ct-events', key: 'city-events', name: tri('City events', 'فعاليات المدينة', 'شہر کی تقریبات'), category: 'automatic', slot: 'moment',
      layout: 'image-left-gradient', source: 'external-feed', status: 'draft', version: 0, created_at: t, updated_at: t,
      platforms_allowed: ['bedside', 'tv', 'signage'], hospital_editable: ['active', 'priority', 'platforms'],
      definition: { defaults: { title: tri('Happening in the city', 'فعاليات في المدينة', 'شہر میں کیا ہو رہا ہے'), subtitle: tri(), image: '', badge: 'none', cta: none } },
    },
    ...prayerCards(undefined, PRAYER_LAYOUT_ID).map(c => ({ ...c, definition: { ...c.definition, defaults: { ...c.definition.defaults, image: room } } })),
  ];
  const integ = (hospital_id: string, card_type_id: string, extra: Partial<HospitalIntegration> = {}): HospitalIntegration => ({
    hospital_id, card_type_id, available: true, event_mapping: {}, conditions_override: { wards: [], patientClass: [] },
    fallback: 'none', notes: '', updated_at: t, ...extra,
  });
  const integrations = [
    ...['ct-care-team', 'ct-discharge', ...PRAYER_CARDS.map(p => `ct-prayer-${p[0]}`), 'ct-meal', 'ct-announcement'].map(id => integ('org-demo', id)),
    integ('org-demo', 'ct-journey', { fallback: 'nurse', event_mapping: { 'pre-op': 'A09', 'in-surgery': 'A09:OR', recovery: 'A10:PACU', returning: 'A10' }, notes: 'OR and PACU locations come in PV1-3.' }),
    integ('dallah', 'ct-care-team'), integ('dallah', 'ct-discharge', { notes: 'Pending discharge sent as A16 from the ward clerk.' }),
  ];
  const mo = (id: string, card_type_id: string, extra: Partial<Moment> = {}): Moment => ({
    id, hospital_id: 'org-demo', card_type_id, active: true, priority: 'normal', platforms: ['bedside', 'tv'], wards: [],
    title: {}, subtitle: {}, image_url: null, cta: null, created_by: 'admin@careinn.com', updated_at: t, ...extra,
  });
  const moments: Moment[] = [
    mo('m-care-team', 'ct-care-team'),
    mo('m-discharge', 'ct-discharge', { priority: 'high' }),
    ...PRAYER_CARDS.map(p => mo(`m-prayer-${p[0]}`, `ct-prayer-${p[0]}`, { platforms: ['bedside', 'tv', 'signage'] })),
    mo('m-lunch', 'ct-meal', { time: '12:30', days_of_week: ALL_DAYS, start_date: null, end_date: null, show_before_min: 10, show_for_min: 20 }),
    // Tomorrow's meal ordering, while the kitchen's window is open: 4 pm to 8 pm daily. Replaces the bedside pop-up reminder.
    mo(MEAL_ORDER_ID, 'ct-announcement', {
      title: tri("Tomorrow's menu is open", 'قائمة الغد متاحة الآن', 'کل کا مینو کھل گیا ہے'),
      subtitle: tri('Choose your breakfast, lunch and dinner for tomorrow. Ordering closes at 8:00 PM.', 'اختر الفطور والغداء والعشاء ليوم غد. يغلق الطلب الساعة ٨:٠٠ م.', 'کل کے لیے اپنا ناشتہ، دوپہر اور رات کا کھانا منتخب کریں۔ آرڈر رات 8:00 بجے بند ہو جائے گا۔'),
      image_url: mealOrder, cta: { type: 'screen', target: 'meal-ordering', label: tri('Order Now', 'اطلب الآن', 'ابھی آرڈر کریں') },
      platforms: ['bedside'], time: '16:00', days_of_week: ALL_DAYS, start_date: null, end_date: null, show_before_min: 0, show_for_min: 240,
    }),
    mo('m-visiting', 'ct-announcement', {
      title: tri('Visiting hours', 'مواعيد الزيارة', 'ملاقات کے اوقات'),
      subtitle: tri('Daily from 4 pm to 9 pm, two visitors at a time', 'يوميًا من ٤ مساءً حتى ٩ مساءً، زائران في كل مرة', 'روزانہ شام 4 سے 9 بجے تک، ایک وقت میں دو ملاقاتی'),
      image_url: corridor, cta: { type: 'screen', target: 'visitor-info', label: tri('Visitor info', 'معلومات الزوار', 'ملاقاتیوں کی معلومات') },
      time: '15:30', days_of_week: ALL_DAYS, start_date: null, end_date: null, show_before_min: 0, show_for_min: 90,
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
  return { layouts: layoutsFrom(cardTypes), cardTypes, integrations, feeds, moments, settings, staff: [], apis: [structuredClone(ALADHAN_API)] };
}

function load(): MomentsDb {
  const fresh = seed();
  const out = {} as MomentsDb;
  (Object.keys(KEYS) as (keyof MomentsDb)[]).forEach(k => {
    try {
      const raw = JSON.parse(localStorage.getItem(KEYS[k]) || 'null', (_, v) => (typeof v === 'string' && v.length < 300 ? builtIn(v)?.src ?? v : v));
      (out as any)[k] = Array.isArray(raw) ? raw : fresh[k];
    } catch { (out as any)[k] = fresh[k]; }
  });
  // "Show until an event" and "Shown once" are gone: the event becomes a cancel event, and every card shows for a duration.
  for (const c of out.cardTypes) {
    const tr = c.definition.trigger;
    if (!tr) continue;
    if (tr.period.mode === 'until_event') { if (tr.period.value && !tr.cancel_on.includes(tr.period.value)) tr.cancel_on.push(tr.period.value); tr.period = { mode: 'duration', value: '24:00' }; }
    else if (tr.period.mode === 'once') tr.period = { mode: 'duration', value: '00:10' };
  }
  // Hospitals may always change the image, on every layout and card.
  for (const x of [...out.layouts, ...out.cardTypes]) if (!x.hospital_editable.includes('image')) x.hospital_editable.push('image');
  // Every card belongs to a card layout; older cards get one made from their look and source.
  for (const c of out.cardTypes) {
    if (c.layout_id && out.layouts.some(l => l.id === c.layout_id)) continue;
    let l = out.layouts.find(x => x.layout === c.layout && x.source === c.source);
    if (!l) { l = layoutsFrom([c])[0]; out.layouts.push(l); }
    c.layout_id = l.id;
  }
  // The single prayer card became five cards in the "Prayer times" group, each timed by the Aladhan API.
  if (!out.cardTypes.some(c => c.group === PRAYER_GROUP)) {
    const old = out.cardTypes.find(c => c.source === 'adhan-api');
    const cards = prayerCards(old, old?.layout_id ?? PRAYER_LAYOUT_ID);
    out.cardTypes.push(...cards);
    for (const m of out.moments.filter(x => old && x.card_type_id === old.id))
      cards.forEach(c => out.moments.push({ ...structuredClone(m), id: uid('m'), card_type_id: c.id }));
    for (const i of out.integrations.filter(x => old && x.card_type_id === old.id))
      cards.forEach(c => out.integrations.push({ ...structuredClone(i), card_type_id: c.id }));
    if (old) {
      out.cardTypes = out.cardTypes.filter(c => c !== old);
      out.moments = out.moments.filter(m => m.card_type_id !== old.id);
      out.integrations = out.integrations.filter(i => i.card_type_id !== old.id);
    }
  }
  // The meal-ordering moment is added once to saves made before it existed; deleting it afterwards keeps it deleted.
  if (!localStorage.getItem(MEAL_ORDER_SEEDED)) {
    const m = fresh.moments.find(x => x.id === MEAL_ORDER_ID);
    if (m && !out.moments.some(x => x.id === MEAL_ORDER_ID)) out.moments.push(structuredClone(m));
    try { localStorage.setItem(MEAL_ORDER_SEEDED, '1'); } catch { /* ignore */ }
  }
  // Wallpapers and Screen saver are always in the layouts.
  for (const layout of ['wallpapers', 'screen-saver'] as const)
    if (!out.layouts.some(l => l.layout === layout))
      out.layouts.push({ id: `cl-${layout}`, name: TIMED_NAME[layout]!.en, layout, platforms_allowed: ['bedside'], hospital_editable: ['active', 'image', 'schedule', 'wards'], updated_at: now() });
  addBackgrounds(out, out.layouts.find(l => l.layout === 'wallpapers')!.id);
  // A hospital's own Wallpapers and Screen saver moments can go to any device type; older ones were for CareInn15 only.
  for (const c of out.cardTypes) if (c.hospital_id && isTimed(c.layout)) c.platforms_allowed = ['bedside', 'tv', 'signage'];
  mergeLayouts(out);
  // Sunrise comes with the prayer times; saves made before images could start at it didn't keep it.
  const aladhan = out.apis?.find(a => a.id === ALADHAN_API.id);
  if (aladhan?.variables.includes('data.timings.Fajr') && !aladhan.variables.includes('data.timings.Sunrise')) aladhan.variables.splice(1, 0, 'data.timings.Sunrise');
  // Layouts keep the screens and hospital rules; fill them where an older save left them out.
  for (const l of out.layouts) {
    if (!l.platforms_allowed?.length) l.platforms_allowed = out.cardTypes.find(c => c.layout_id === l.id)?.platforms_allowed ?? ['bedside', 'tv'];
    if (!l.hospital_editable) l.hospital_editable = out.cardTypes.find(c => c.layout_id === l.id)?.hospital_editable ?? ['active', 'platforms', 'title', 'subtitle', 'image', 'cta', 'schedule'];
  }
  // Seed card types redesigned after release (prayer and meal now use the full-image card), if never edited.
  out.cardTypes = out.cardTypes.map(t => {
    const f = fresh.cardTypes.find(x => x.id === t.id);
    // The prayer card is standard: always the built-in version.
    if (f && t.source === 'adhan-api') return { ...f, layout_id: t.layout_id };
    return f && t.updated_at === f.updated_at && t.version < f.version ? f : t;
  });
  return out;
}

/** One layout per built-in look: older saves had one per look and source ("Full image · HIS", "Full image · Recurring"). */
export function mergeLayouts(d: MomentsDb): boolean {
  const before = d.layouts.length;
  let renamed = false;
for (const l of [...d.layouts]) {
  if (l.standard || l.layout === 'designed') continue;
  const keep = d.layouts.find(x => !x.standard && x.layout === l.layout);
  if (!keep) continue;
  if (keep !== l) {
    d.cardTypes.forEach(c => { if (c.layout_id === l.id) c.layout_id = keep.id; });
    keep.platforms_allowed = [...new Set([...(keep.platforms_allowed ?? []), ...(l.platforms_allowed ?? [])])];
    if (l.hospital_use) keep.hospital_use = true;
    d.layouts = d.layouts.filter(x => x !== l);
  } else if (/ · /.test(l.name) && LAYOUT_NAMES[l.layout]) { l.name = LAYOUT_NAMES[l.layout]; renamed = true; }
}
  return renamed || d.layouts.length !== before;
}

let db: MomentsDb = load();
const listeners = new Set<() => void>();

/** Keeps the change in the browser (and, from there, on the server). When it doesn't fit, everything goes back as it was and the person is told. */
function save(prev: MomentsDb): boolean {
  const before = new Map<string, string | null>();
  try {
    (Object.keys(KEYS) as (keyof MomentsDb)[]).forEach(k => {
      const old = localStorage.getItem(KEYS[k]);
      if (prev[k] === db[k] && old) return;
      const next = JSON.stringify(db[k]);
      if (next === old) return;
      before.set(KEYS[k], old);
      localStorage.setItem(KEYS[k], next);
    });
  } catch {
    db = prev;
    before.forEach((v, k) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* the old value is still there */ } });
    listeners.forEach(l => l());
    toast.error('Not saved: this browser has no space left for it. Use a smaller photo or video, or paste a link.', { duration: 10_000 });
    return false;
  }
  listeners.forEach(l => l());
  schedulePublish(() => db);
  return true;
}

if (typeof window !== 'undefined') {
  // A tablet moved to another group in CareInn15.
  window.addEventListener('careinn-tablet-group', () => updateMoments(() => {}));
  // Another layout for the TVs of a site or group. Kept in the site's settings, which are merged with the saved ones:
  // a dashboard left open elsewhere can't send the old layout again.
  window.addEventListener('careinn-tv-layout', e => updateMoments(d => {
    const site = (e as CustomEvent<string>).detail;
    let s = d.settings.find(x => x.hospital_id === site);
    if (!s) { s = settingsFor(d, site); d.settings.push(s); }
    s.tv_layouts = layoutsOf(getAdminDb(), site, 'tv');
  }));
  // Screens get the current moments once per session too, not only after an edit.
  schedulePublish(() => db);
  // The admin portal and the hospital dashboard are often open side by side.
  window.addEventListener('storage', e => {
    // Removed is not "nothing saved yet": reading it so would bring the samples back.
    if (e.newValue !== null && e.key && (Object.values(KEYS) as string[]).includes(e.key)) reload();
  });
  // Someone else's saved changes, so the next save here starts from them.
  const reload = () => { db = load(); listeners.forEach(l => l()); };
  window.addEventListener('careinn-backend-remote', e => {
    const key = (e as CustomEvent).detail?.key;
    if ((Object.values(KEYS) as string[]).includes(key) && localStorage.getItem(key) !== null) reload();
  });
  window.addEventListener('careinn-settings-merged', reload);
}

export function useMomentsDb(): MomentsDb {
  return useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, () => db);
}
export const getMomentsDb = () => db;

/** The group of each screen at the site (Default unless staff chose another), and the TVs with a layout of their own.
 *  default_group is for a screen that is not in the list yet. Only for the site whose tablets are loaded here. */
function syncDeviceGroups(d: MomentsDb) {
  const saved = getTabletFields(), fields = Object.entries(saved), site = currentHospitalId(), adminDb = getAdminDb();
  const serials = [...new Set([...fields.map(([serial]) => serial), ...adminDb.devices.filter(x => x.orgId === site).map(x => x.serial)])].sort();
  const pick = (name?: string) => { const g = groupOf(adminDb, site, name); return g && { id: g.id, name: g.name }; };
  const standard = pick();
  if (!standard) return;
  const map = Object.fromEntries(serials.map(serial => [serial, pick(saved[serial]?.group)!]));
  let s = d.settings.find(x => x.hospital_id === site);
  const layouts = Object.fromEntries(fields.filter(([, f]) => f.layout).map(([serial, f]) => [serial, f.layout!]));
  if (JSON.stringify([s?.device_groups ?? {}, s?.device_layouts ?? {}, s?.default_group]) === JSON.stringify([map, layouts, standard])) return;
  if (!s) { s = settingsFor(d, site); d.settings.push(s); }
  s.device_groups = map;
  s.default_group = standard;
  s.device_layouts = layouts;
}

/** Apply a change to a copy of the store and persist it. False = it could not be saved and was undone. */
export function updateMoments(fn: (draft: MomentsDb) => void): boolean {
  const prev = db;
  const draft: MomentsDb = structuredClone(db);
  fn(draft);
  syncDeviceGroups(draft);
  db = draft;
  return save(prev);
}

export function resetMomentsDemo() {
  const prev = db; db = seed();
  (Object.keys(KEYS) as (keyof MomentsDb)[]).forEach(k => localStorage.removeItem(KEYS[k]));
  save(prev);
}

export function settingsFor(d: MomentsDb, hospitalId: string): MomentSettings {
  return d.settings.find(s => s.hospital_id === hospitalId) ?? emptySettings(hospitalId);
}

export const integrationFor = (d: MomentsDb, hospitalId: string, cardTypeId: string) =>
  d.integrations.find(i => i.hospital_id === hospitalId && i.card_type_id === cardTypeId);

/** Card types this hospital can use: published and mapped as available. */
/** Published cards from CareInn, plus this hospital's own recurring cards. */
export const availableTypes = (d: MomentsDb, hospitalId: string) =>
  d.cardTypes.filter(t => t.status === 'published' && (!t.hospital_id || t.hospital_id === hospitalId));

/** One card layout per look + source found in the given cards. */
export function layoutsFrom(cards: CardType[]): CardLayout[] {
  const out: CardLayout[] = [];
  for (const c of cards) {
    const std = c.source === 'adhan-api' || c.group === PRAYER_GROUP;
    if (out.some(l => l.layout === c.layout && !!l.standard === std)) continue;
    const name = std ? 'Prayer' : LAYOUT_NAMES[c.layout] ?? c.layout;
    out.push({ id: std ? `cl-${c.layout}-adhan-api` : `cl-${c.layout}`, name, layout: c.layout, source: c.source, platforms_allowed: [...c.platforms_allowed],
      hospital_editable: [...c.hospital_editable], standard: std || undefined, updated_at: new Date().toISOString() });
  }
  return out;
}

/** A new moment with the card type's defaults (nothing overridden). */
export function newMoment(t: CardType, hospitalId: string): Moment {
  const tm = t.definition.timing;
  // Backgrounds wait for the hospital's own photos; the card's is only a sample.
  const own = t.group === BACKGROUND_GROUP;
  return {
    id: uid('m'), hospital_id: hospitalId, card_type_id: t.id, active: t.category === 'scheduled' && !own, priority: 'normal',
    platforms: isTimed(t.layout) && t.platforms_allowed.length > 1 ? [own ? 'tv' : 'bedside'] : [...t.platforms_allowed], wards: [], title: {}, subtitle: {}, image_url: null, cta: null,
    ...(t.category === 'scheduled' ? {
      time: tm?.time ?? '09:00', days_of_week: tm?.days_of_week ?? ALL_DAYS, start_date: null, end_date: null,
      show_before_min: tm?.show_before_min ?? 0, show_for_min: tm?.show_for_min ?? 20,
    } : {}),
    ...(isTimed(t.layout) ? { slots: (t.definition.slots ?? []).map(s => ({ ...s, image: own ? '' : s.image })), fade_min: FADE_MIN, ...(own ? { as_screen_saver: true } : {}) } : {}),
    created_by: currentUser(), updated_at: now(),
  };
}
