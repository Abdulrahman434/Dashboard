/**
 * The services a hospital starts with in CareSuite Manager: what the bedside tablet (CareInn15) and the TV (CareTV)
 * offered before the dashboard managed them, in one list. `on` says which screens had each one.
 *
 * Ids are fixed: the tablet knows them (Urdu names, the choices under "Report an Issue", its own photos), so a hospital
 * may rename an item or change its photo or icon without losing those.
 * Photos are in public/services; the tablet carries the same ones, so they show without a download.
 */
import type { LibraryItem, Priority, RequestType, ScreenPlatform, TeamCategory } from './careSuiteService';

type Row = [slug: string, en: string, ar: string, icon: string, on?: ScreenPlatform[], priority?: Priority];
const TABLET: ScreenPlatform[] = ['bedside'], TV: ScreenPlatform[] = ['tv'], BOTH: ScreenPlatform[] = ['bedside', 'tv'];

const NEED: Row[] = [
  ['blanket', 'Blanket', 'بطانية', 'tv:blanket'],
  ['water', 'Water', 'ماء', 'tv:water'],
  ['pillow', 'Pillow', 'وسادة', 'tv:pillow'],
  ['towel', 'Towel', 'منشفة', 'tv:towel'],
  ['toiletries', 'Toiletries', 'أدوات نظافة', 'tv:kit'],
  ['tissues', 'Tissues', 'مناديل', 'tv:tissue'],
  ['sheets', 'Fresh Sheets', 'شراشف نظيفة', 'tv:sheets'],
  ['nonslipsocks', 'Non-Slip Socks', 'جوارب مانعة للانزلاق', 'tv:socks'],
  ['slippers', 'Slippers', 'شبشب', 'tv:slippers'],
  ['earplugs', 'Earplugs', 'سدادات أذن', 'tv:earplug'],
  ['sleepmask', 'Sleep Mask', 'قناع النوم', 'tv:mask'],
  ['wheelchair', 'Wheelchair', 'كرسي متحرك', 'tv:wheelchair', BOTH, 'Medium'],
  ['facemask', 'Face Mask', 'كمامة', 'tv:shield', TABLET],
  ['prayermat', 'Prayer Mat', 'سجادة صلاة', 'tv:prayermat', TABLET],
  ['quran', 'Quran', 'مصحف', 'book-open', TABLET],
  ['crutches', 'Crutches', 'عكازات طبية', 'person-standing', TABLET, 'Medium'],
  ['walkingcane', 'Walking Cane', 'عكاز', 'person-standing', TABLET, 'Medium'],
  ['dentalkit', 'Dental Kit', 'طقم أسنان', 'brush', TABLET],
  ['comb', 'Comb', 'مشط', 'scissors', TABLET],
  ['wetwipes', 'Wet Wipes', 'مناديل مبللة', 'droplets', TABLET],
  ['walker', 'Walker', 'مشّاية', 'person-standing', TABLET, 'Medium'],
  ['chair', 'Visitor Chair', 'كرسي الزائر', 'armchair', TABLET],
];
const CARE: Row[] = [
  ['bedlinen', 'Change Bed Linen', 'تغيير مفارش السرير', 'tv:bed'],
  ['trash', 'Remove Trash', 'إفراغ سلة المهملات', 'tv:trash'],
  ['spill', 'Clean a Spill', 'تنظيف سوائل منسكبة', 'tv:spill', BOTH, 'High'],
  ['bathroom', 'Bathroom Cleaning', 'تنظيف الحمام', 'tv:bath'],
];
const SUPPORT: Row[] = [
  ['interpreter', 'Interpreter Request', 'طلب مترجم', 'tv:speech'],
  ['clergy', 'Religious & Spiritual Care', 'الرعاية الدينية والروحية', 'book-open', TABLET],
  ['barber', 'Barber & Salon', 'الحلاقة والتجميل', 'scissors', TABLET, 'Low'],
  ['relations', 'Patient Relations', 'علاقات المرضى', 'tv:people', TV],
  ['move', 'Help to Sit Up or Move', 'مساعدة في الجلوس أو الحركة', 'tv:move', TV, 'High'],
  ['escort', 'Wheelchair Escort', 'مرافقة بكرسي متحرك', 'tv:wheelchair', TV],
];
const ISSUE: Row[] = [
  ['ac', 'Air Conditioner', 'المكيّف', 'tv:ac', BOTH, 'High'],
  ['lights', 'Lights', 'الإضاءة', 'tv:bulb'],
  ['tv', 'TV', 'التلفاز', 'tv:tv'],
  ['bed', 'Bed', 'السرير', 'tv:bed', BOTH, 'High'],
  ['bathroom', 'Bathroom', 'الحمّام', 'tv:bath', BOTH, 'High'],
  ['power', 'Power Outlet', 'مقبس الكهرباء', 'tv:plug', BOTH, 'High'],
];
// Burjeel only, on the tablet.
const WIFI: Row = ['wifi', 'Wi-Fi', 'الواي فاي', 'tv:wifi', TABLET];
const COMPLAINT: Row[] = [
  ['staff', 'Staff Complaint', 'شكوى بحق الموظفين', 'user', TABLET, 'High'],
  ['service', 'Service Complaint', 'شكوى بخصوص الخدمة', 'concierge-bell', TABLET, 'High'],
  ['general', 'General Complaint', 'شكوى عامة', 'message-square-warning', TABLET],
];
const MEDICAL: Row[] = [['sickLeave', 'Request Sick Leave', 'طلب إجازة مرضية', 'clipboard-plus', TABLET]];

const items = (categoryId: string, prefix: string, rows: Row[], type: RequestType, base: Priority): LibraryItem[] =>
  rows.map(([slug, nameEn, nameAr, icon, platforms = BOTH, priority = base], order) => ({
    id: `svc-${prefix}-${slug}`, nameEn, nameAr, icon, platforms, priority, type, categoryId, order, active: true, groups: [],
    ...(prefix === 'item' ? { image: `/services/${slug}.${slug === 'chair' ? 'jpg' : 'webp'}` } : {}),
  }));

const cat = (id: string, nameEn: string, displayNameAr: string, icon: string, subheadingEn: string, subheadingAr: string, more: Partial<TeamCategory> = {}): TeamCategory =>
  ({ id, nameEn, displayNameEn: nameEn, displayNameAr, icon, subheadingEn, subheadingAr, active: true, tone: 'primary', cardStyle: 'icon', allowMultiple: false, ...more });

export function defaultServices(site: string): { categories: TeamCategory[]; library: LibraryItem[] } {
  const burjeel = site === 'burjeel';
  const categories = [
    cat('cat-need', 'I Need Something', 'أحتاج شيئاً', 'hand-helping', "Tap what you'd like us to bring.", 'اختر ما تودّ أن نُحضره لك.', { cardStyle: 'image', allowMultiple: true }),
    cat('cat-room-care', 'Room Care', 'العناية بالغرفة', 'sparkles', 'Let us know what your room needs.', 'أخبرنا بما تحتاجه غرفتك.', { allowMultiple: true }),
    ...(burjeel ? [
      cat('cat-complaint', 'Submit a Complaint', 'تقديم شكوى', 'message-square-warning', "Tell us what went wrong and we'll look into it.", 'أخبرنا بما حدث وسنتابع الأمر.'),
      cat('cat-medical', 'Medical Requests', 'طلبات طبية', 'stethoscope', 'Ask for medical documents for your stay.', 'اطلب المستندات الطبية الخاصة بإقامتك.'),
    ] : [
      cat('cat-support', 'Support Services', 'خدمات الدعم', 'heart-handshake', 'Personal care, language, faith and grooming services.', 'العناية الشخصية واللغة والدعم الديني وخدمات الحلاقة.'),
    ]),
    cat('cat-issue', 'Report an Issue', 'أبلغ عن مشكلة', 'wrench', 'Tell us what needs attention.', 'أخبرنا بما يحتاج إلى اهتمام.', { tone: 'alert' }),
  ].map((c, order) => ({ ...c, order }));
  const library = [
    ...items('cat-need', 'item', NEED, 'Amenity', 'Low'),
    ...items('cat-room-care', 'care', CARE, 'Service', 'Medium'),
    ...(burjeel
      ? [...items('cat-complaint', 'complaint', COMPLAINT, 'Service', 'Medium'), ...items('cat-medical', 'medical', MEDICAL, 'Service', 'Medium')]
      : items('cat-support', 'support', SUPPORT, 'Service', 'Medium')),
    ...items('cat-issue', 'issue', burjeel ? [WIFI, ...ISSUE] : ISSUE, 'Service', 'Medium'),
  ];
  return { categories, library };
}

/** The nine sample items CareSuite Manager began with, as they were: replaced by the real list unless someone changed them. */
const SAMPLES: Record<string, string> = {
  'lib-towel': 'Extra towel', 'lib-water': 'Water bottle', 'lib-clean': 'Room cleaning', 'lib-pillow': 'Extra pillow', 'lib-ac': 'Air conditioning',
  'lib-plumbing': 'Toilet / plumbing', 'lib-lights': 'Lights', 'lib-tv': 'TV not working', 'lib-wifi': 'Wi-Fi / tablet issue',
};
const untouchedSample = (i: LibraryItem) => SAMPLES[i.id] === i.nameEn && !i.image && !i.iconSvg;

/**
 * Brings the services saved so far up to the real list, once: adds what is missing, takes out untouched samples, and
 * keeps everything the hospital made or changed (its own item wins over ours of the same name; a category it deleted stays deleted).
 */
export function withRealServices(site: string, savedCategories: TeamCategory[], savedLibrary: LibraryItem[]): { categories: TeamCategory[]; library: LibraryItem[] } {
  const d = defaultServices(site);
  const isNew = (c: TeamCategory) => !['cat-need', 'cat-room-care', 'cat-issue'].includes(c.id) && !savedCategories.some(s => s.id === c.id || s.nameEn.trim().toLowerCase() === c.nameEn.toLowerCase());
  const last = savedCategories.findIndex(c => c.id === 'cat-issue'); // new ones go before "Report an Issue", as on the tablet
  const at = last < 0 ? savedCategories.length : last;
  const categories = [...savedCategories.slice(0, at), ...d.categories.filter(isNew), ...savedCategories.slice(at)].map((c, order) => ({ ...c, order }));
  const kept = savedLibrary.map(i => (untouchedSample(i) ? { ...i, archived: true } : i));
  const live = kept.filter(i => !i.archived);
  const has = new Set(categories.map(c => c.id));
  const add = d.library.filter(i => has.has(i.categoryId!) && !kept.some(k => k.id === i.id)
    && !live.some(k => k.categoryId === i.categoryId && k.nameEn.trim().toLowerCase() === i.nameEn.toLowerCase()));
  // The hospital's own items stay where they were, ours follow.
  const next = new Map<string, number>();
  live.forEach(i => { if (i.categoryId) next.set(i.categoryId, Math.max(next.get(i.categoryId) ?? 0, (i.order ?? 0) + 1)); });
  return { categories, library: [...kept, ...add.map(i => ({ ...i, order: (next.get(i.categoryId!) ?? 0) + i.order! }))] };
}
