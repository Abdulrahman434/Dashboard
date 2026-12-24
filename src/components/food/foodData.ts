import type { DeliveryRating } from '../../services/careSuiteService';
/**
 * foodData — the food list and its rules, without React or a server (so `npm test` can run it).
 *
 * One list for all sites: dishes, reference lists (sections, diets, allergens, meals), menu sets and the ordering window.
 * Dishes, sections and diets are named by their English name across the list, as the pages use them; each also has an
 * `id` that never changes, which is what the screens and the orders carry. `foodStore.ts` keeps the open list and saves it.
 */

export const DAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as const;

export const MEAL_SECTIONS: Record<string, string[]> = {
  Breakfast: ['Eggs', 'Hot dishes', 'Cereals', 'Baked breads', 'Dairy', 'Drinks'],
  Lunch: ['Soup', 'Salad', 'Mains', 'Side orders', 'Dessert', 'Drinks'],
  Dinner: ['Soup', 'Salad', 'Mains', 'Side orders', 'Dessert', 'Drinks'],
};

// Per-section selection rule (min/max picks, served-to-all), read off the
// section's own library entry (db.sections) so it's configured once in
// Reference Lists and reused as the default everywhere that section is
// added to a menu set. Falls back to "choose one" if the section isn't in
// the library yet (e.g. a legacy section referenced only by old data).
export function sectionRule(db: any, sectionName: string): { min: number; max: number; forAll: boolean } {
  const s = db.sections.find((x: any) => x.en === sectionName);
  if (s && s.forAll) return { min: 0, max: 1, forAll: true };
  if (s) return { min: s.min ?? 1, max: s.max ?? 1, forAll: false };
  return { min: 1, max: 1, forAll: false };
}

/* Kitchen → Kiosk hand-off. The Kitchen's "Not Ordered" tab names the person
   whose row was clicked; the kiosk consumes it once, on arrival. Kept out of
   `db` because it is navigation intent, not data. */
export type KioskPrefill = {
  /** Omitted when the hand-off is only "open the kiosk, and let me back out". */
  name?: string;
  room?: string;
  bed?: string;
  diet?: string;
  mrn?: string;
  floor?: string;
  meal?: string;
  day?: 'today' | 'tomorrow';
  eater?: 'Patient' | 'Guest';
  /** Route to offer as a way back, and what to call it. */
  returnTo?: string;
  returnLabel?: string;
};

let _kioskPrefill: KioskPrefill | null = null;

export function setKioskPrefill(v: KioskPrefill | null) {
  _kioskPrefill = v;
}

export function takeKioskPrefill(): KioskPrefill | null {
  const v = _kioskPrefill;
  _kioskPrefill = null;
  return v;
}

// ---- printed meal ticket lookups -------------------------------------------

// Fallback serving windows, used until a meal is given explicit times in
// Reference Lists. Kept here so the ticket and any preview agree.
const MEAL_TIME_DEFAULT: Record<string, { start: string; end: string }> = {
  Breakfast: { start: '8:00 AM', end: '9:00 AM' },
  Lunch: { start: '1:00 PM', end: '2:00 PM' },
  Dinner: { start: '7:00 PM', end: '8:00 PM' },
};

const MEAL_AR_DEFAULT: Record<string, string> = {
  Breakfast: 'افطار', Lunch: 'غداء', Dinner: 'عشاء',
};

// The diet's editable print colour. Unknown or uncoloured diets fall back to
// slate rather than inventing one, so a missing colour is visible, not silent.
export function dietColor(db: any, dietName: string): string {
  const dt = (db.diets || []).find((x: any) => x.en === dietName);
  return (dt && dt.color) || '#475569';
}

export function dietAr(db: any, dietName: string): string {
  const dt = (db.diets || []).find((x: any) => x.en === dietName);
  return (dt && dt.ar) || '';
}

export function sectionAr(db: any, sectionName: string): string {
  const s = (db.sections || []).find((x: any) => x.en === sectionName);
  return (s && s.ar) || '';
}

export function allergenAr(db: any, allergen: string): string {
  return (db.allergenAr && db.allergenAr[allergen]) || '';
}

export function mealAr(db: any, meal: string): string {
  return (db.mealMeta && db.mealMeta[meal] && db.mealMeta[meal].ar) || MEAL_AR_DEFAULT[meal] || '';
}

// Serving window for a meal, as shown on the ticket — not the ordering cut-off.
export function mealServingTime(db: any, meal: string): { start: string; end: string } {
  const m = (db.mealMeta && db.mealMeta[meal]) || {};
  const def = MEAL_TIME_DEFAULT[meal] || { start: '', end: '' };
  return { start: m.start || def.start, end: m.end || def.end };
}

// Patient record by name, the join used by every ticket field that isn't on the
// order itself (MRN, floor, pediatric flag, allergies).
export function patientByName(db: any, name: string): any {
  return (db.patients || []).find((p: any) => p.name === name);
}

function d(en: string, ar: string, section: string, allergens: string[], kcal?: number, photo = ''): any {
  return { en, ar, section, allergens, kcal: kcal ?? '', photo: photo && `/food/${photo}.webp`, on: true };
}

/** The list a new server starts with. Calories and allergens are samples: a dietitian must check them. */
function SEED(): any {
  return {
    allergens: ['Milk', 'Egg', 'Gluten', 'Nuts', 'Fish', 'Shellfish', 'Soy', 'Sesame', 'Peanut'],
    meals: ['Breakfast', 'Lunch', 'Dinner'],
    // Per-meal metadata keyed by meal name: editable Arabic + images (base64).
    // Kept separate so `meals` stays a plain string[] referenced by name everywhere.
    // `start`/`end` are the SERVING window shown on the printed meal ticket —
    // distinct from `win` below, which is the ordering cut-off.
    mealMeta: {
      Breakfast: { ar: 'فطور', regular: '', landscape: '/food/breakfast.webp', start: '8:00 AM', end: '9:00 AM' },
      Lunch: { ar: 'غداء', regular: '', landscape: '/food/hammour.webp', start: '1:00 PM', end: '2:00 PM' },
      Dinner: { ar: 'عشاء', regular: '', landscape: '/food/mezze.webp', start: '7:00 PM', end: '8:00 PM' },
    } as Record<string, { id?: string; ar?: string; regular?: string; landscape?: string; start?: string; end?: string }>,
    // Arabic name per allergen, keyed by the English name (which is the id used
    // on dishes and patient records). Editable in Reference Lists; seeded so the
    // printed allergy strip is bilingual out of the box.
    allergenAr: {
      Milk: 'حليب',
      Egg: 'بيض',
      Gluten: 'جلوتين',
      Nuts: 'مكسرات',
      Fish: 'أسماك',
      Shellfish: 'محار وقشريات',
      Soy: 'صويا',
      Sesame: 'سمسم',
      Peanut: 'فول سوداني',
    } as Record<string, string>,
    win: { serviceDay: 'Tomorrow only', open: '4:00 PM', close: '8:00 PM', sameAll: true, allowEdit: true },
    sections: [
      { en: 'Hot dishes', ar: 'أطباق ساخنة', on: true, min: 1, max: 1, forAll: false },
      { en: 'Cereals', ar: 'حبوب الإفطار', on: true, min: 1, max: 1, forAll: false },
      { en: 'Eggs', ar: 'بيض', on: true, min: 1, max: 1, forAll: false },
      { en: 'Baked breads', ar: 'مخبوزات', on: true, min: 1, max: 1, forAll: false },
      { en: 'Dairy', ar: 'ألبان', on: true, min: 1, max: 1, forAll: false },
      { en: 'Soup', ar: 'شوربة', on: true, min: 1, max: 1, forAll: false },
      { en: 'Salad', ar: 'سلطة', on: true, min: 1, max: 1, forAll: false },
      { en: 'Mains', ar: 'الأطباق الرئيسية', on: true, min: 1, max: 1, forAll: false },
      { en: 'Side orders', ar: 'أطباق جانبية', on: true, min: 1, max: 1, forAll: false },
      { en: 'Dessert', ar: 'حلويات', on: true, min: 1, max: 1, forAll: false },
      { en: 'Drinks', ar: 'مشروبات', on: true, min: 1, max: 1, forAll: false },
    ],
    // `color` is the diet's print colour — one editable hex per diet, used for
    // the ticket header and group accents. Pediatric decoration is separate.
    diets: [
      { en: 'Regular', ar: 'عادي', his: '577365', reg: true, on: true, color: '#6B3FA0' },
      { en: 'Diabetic', ar: 'سكري', his: '577365-DM', on: true, color: '#1F5C93' },
      { en: 'Low sodium', ar: 'قليل الصوديوم', his: '577365-LS', on: true, color: '#1E6B4D' },
      { en: 'Low potassium', ar: 'قليل البوتاسيوم', his: '577365-LK', on: true, color: '#A81E5F' },
      { en: 'Soft diet', ar: 'طعام طري', his: '577365-SOFT', on: true, color: '#9A7620' },
      { en: 'Chemotherapy', ar: 'علاج كيماوي', his: '577365-CH', on: true, color: '#2E7D7B' },
      { en: 'Kids', ar: 'أطفال', his: '577365-KD', on: true, color: '#C05A2E' },
      { en: 'OB / maternity', ar: 'ولادة', his: '577365-OB', on: true, color: '#8C5E2A' },
    ],
    dishes: [
      d('Cornflakes', 'رقائق الذرة', 'Cereals', ['Gluten']),
      d('Bran flakes', 'رقائق النخالة', 'Cereals', ['Gluten']),
      d('Muesli', 'موسلي', 'Cereals', ['Gluten', 'Nuts']),
      d('Rice krispies', 'رقائق الأرز', 'Cereals', ['Gluten']),
      d('Oats with cinnamon', 'شوفان بالقرفة', 'Cereals', ['Gluten'], 240),
      d('Shakshuka', 'شكشوكة', 'Eggs', ['Egg'], 240),
      d('Vegetable omelette', 'أومليت بالخضار', 'Eggs', ['Egg'], 220),
      d('Boiled eggs', 'بيض مسلوق', 'Eggs', ['Egg'], 150),
      d('Scrambled eggs', 'بيض مخفوق', 'Eggs', ['Egg', 'Milk'], 200),
      d('Omelette', 'أومليت', 'Eggs', ['Egg']),
      d('Foul medames', 'فول مدمس', 'Hot dishes', [], 320),
      d('Falafel', 'فلافل', 'Hot dishes', ['Sesame'], 330),
      d('Arabic bread', 'خبز عربي', 'Baked breads', ['Gluten']),
      d('Whole-wheat bread', 'خبز البر', 'Baked breads', ['Gluten'], 140),
      d('Brown toast', 'توست أسمر', 'Baked breads', ['Gluten']),
      d('Croissant', 'كرواسون', 'Baked breads', ['Gluten', 'Milk', 'Egg'], 270),
      d('Muffin', 'مافن', 'Baked breads', ['Gluten', 'Milk', 'Egg'], 300),
      d('Labneh', 'لبنة', 'Dairy', ['Milk'], 150),
      d('Plain yogurt', 'زبادي سادة', 'Dairy', ['Milk'], 110),
      d('White cheese', 'جبنة بيضاء', 'Dairy', ['Milk'], 130),
      d('Fruit yogurt', 'زبادي بالفواكه', 'Dairy', ['Milk'], 150),
      d('Lentil soup', 'شوربة عدس', 'Soup', [], 210),
      d('Vegetable soup', 'شوربة خضار', 'Soup', [], 120),
      d('Chicken soup', 'شوربة دجاج', 'Soup', [], 180),
      d('Fattoush', 'فتوش', 'Salad', ['Gluten'], 150, 'fattoush'),
      d('Garden salad', 'سلطة خضراء', 'Salad', [], 90),
      d('Tabbouleh', 'تبولة', 'Salad', ['Gluten'], 140),
      d('Greek salad', 'سلطة يونانية', 'Salad', ['Milk']),
      d('Chicken kabsa', 'كبسة دجاج', 'Mains', [], 520, 'kabsa'),
      d('Grilled hammour with vegetables', 'هامور مشوي مع خضار', 'Mains', ['Fish'], 410, 'hammour'),
      d('Stuffed zucchini', 'كوسا محشي', 'Mains', [], 340),
      d('Grilled chicken with brown rice', 'دجاج مشوي مع أرز بني', 'Mains', [], 480),
      d('Pasta with tomato sauce', 'مكرونة بصلصة الطماطم', 'Mains', ['Gluten'], 450),
      d('Beef steak with mashed potato', 'ستيك لحم مع بطاطس مهروسة', 'Mains', ['Milk'], 560),
      d('Grilled halloumi wrap', 'لفافة حلوم مشوي', 'Mains', ['Gluten', 'Milk'], 380),
      d('Grilled chicken', 'دجاج مشوي', 'Mains', [], 400),
      d('Baked fish', 'سمك بالفرن', 'Mains', ['Fish'], 360),
      d('Vegetable pasta', 'مكرونة بالخضار', 'Mains', ['Gluten'], 390),
      d('Beef stew', 'يخنة لحم', 'Mains', []),
      d('Vegetable biryani', 'برياني خضار', 'Mains', []),
      d('Steamed rice', 'أرز مطهو', 'Mains', []),
      d('Grilled salmon', 'سلمون مشوي', 'Mains', ['Fish']),
      d('Hummus', 'حمص', 'Side orders', ['Sesame'], 180, 'mezze'),
      d('Mutabbal', 'متبل', 'Side orders', ['Sesame'], 150),
      d('Steamed vegetables', 'خضار مطهوة', 'Side orders', []),
      d('Mashed potato', 'بطاطس مهروسة', 'Side orders', ['Milk']),
      d('French fries', 'بطاطس مقلية', 'Side orders', []),
      d('Sauteed greens', 'خضار سوتيه', 'Side orders', [], 100),
      d('Fruit salad', 'سلطة فواكه', 'Dessert', [], 110),
      d('Kunafa', 'كنافة', 'Dessert', ['Gluten', 'Milk', 'Nuts'], 380, 'kunafa'),
      d('Sugar-free jelly', 'جيلي خالٍ من السكر', 'Dessert', [], 20),
      d('Om Ali', 'أم علي', 'Dessert', ['Gluten', 'Milk', 'Nuts'], 420),
      d('Fresh fruit', 'فاكهة طازجة', 'Dessert', [], 80),
      d('Rice pudding', 'أرز بالحليب', 'Dessert', ['Milk']),
      d('Sponge cake', 'كيك', 'Dessert', ['Gluten', 'Egg', 'Milk'], 330),
      d('Chocolate cake', 'كيكة شوكولاتة', 'Dessert', ['Gluten', 'Egg', 'Milk']),
      d('Water', 'ماء', 'Drinks', []),
      d('Orange juice', 'عصير برتقال', 'Drinks', []),
      d('Apple juice', 'عصير تفاح', 'Drinks', []),
      d('Laban', 'لبن', 'Drinks', ['Milk']),
      d('Arabic coffee', 'قهوة عربية', 'Drinks', []),
    ],
    sets: [
      { id: 'standard', name: 'Standard week', nameAr: 'الأسبوع العادي', status: 'Published', groups: ['Kids', 'Adults', 'VIP'], activeFrom: '', activeTo: '' },
    ],
  };
}

/** Made-up patients and orders: what the Kitchen and the Patient Kiosk show while "Sample data" is on. Never saved. */
export function samplePeople(): { patients: any[]; orders: any[] } {
  return {
    // `mrn` prints on the ticket; `pediatric` is an explicit flag driving the
    // playful ticket decoration, independent of which diet the child is on.
    patients: [
      { name: 'Ahmed Al-Salem', room: '312', bed: 'A', floor: '3', building: 'A', diet: 'Low sodium', allergies: [], mrn: '20046317', nameAr: 'احمد السالم' },
      { name: 'Sara Hassan', room: '305', bed: 'B', floor: '3', building: 'A', diet: 'Diabetic', allergies: ['Nuts'], mrn: '20058879', nameAr: 'سارة حسن' },
      { name: 'Khalid Al-Otaibi', room: '210', bed: 'A', floor: '2', building: 'A', diet: 'Soft diet', allergies: ['Milk'], mrn: '20059016', nameAr: 'خالد العتيبي' },
      { name: 'Maryam Saleh', room: '418', bed: 'C', floor: '4', building: 'B', diet: 'Regular', allergies: ['Fish', 'Shellfish'], mrn: '20059153', nameAr: 'مريم صالح' },
      { name: 'Fatima Noor', room: '401', bed: 'A', floor: '4', building: 'B', diet: 'Diabetic', allergies: [], mrn: '20059290', nameAr: 'فاطمة نور' },
      { name: 'Omar Said', room: '208', bed: 'B', floor: '2', building: 'A', diet: 'Regular', allergies: ['Egg'], mrn: '20059427', nameAr: 'عمر سعيد' },
      { name: 'Layla Ibrahim', room: '316', bed: 'B', floor: '3', building: 'A', diet: 'Low sodium', allergies: ['Gluten'], mrn: '20059564', nameAr: 'ليلى إبراهيم' },
      { name: 'Yousef Al-Harbi', room: '223', bed: 'A', floor: '2', building: 'A', diet: 'Soft diet', allergies: [], mrn: '20059701', nameAr: 'يوسف الحربي' },
      { name: 'Noura Al-Qahtani', room: '410', bed: 'A', floor: '4', building: 'B', diet: 'Regular', allergies: ['Milk', 'Soy'], mrn: '20059838', nameAr: 'نورة القحطاني' },
      { name: 'Hassan Ali', room: '507', bed: 'C', floor: '5', building: 'B', diet: 'Diabetic', allergies: ['Nuts'], mrn: '20059975', nameAr: 'حسن علي' },
      { name: 'Aisha Mohammed', room: '119', bed: 'A', floor: '1', building: 'A', diet: 'Regular', allergies: [], mrn: '20060112', nameAr: 'عائشة محمد' },
      { name: 'Tariq Zaid', room: '514', bed: 'B', floor: '5', building: 'B', diet: 'Low sodium', allergies: ['Shellfish'], mrn: '20060249', nameAr: 'طارق زيد' },
      { name: 'Reem Al-Dosari', room: '327', bed: 'C', floor: '3', building: 'A', diet: 'Soft diet', allergies: [], mrn: '20060386', pediatric: true, nameAr: 'ريم الدوسري' },
      { name: 'Sami Al-Ghamdi', room: '105', bed: 'B', floor: '1', building: 'A', diet: 'Regular', allergies: ['Fish'], mrn: '20060523', pediatric: true, nameAr: 'سامي الغامدي' },
    ],
    orders: [
      {
        id: 'ORD-1042', name: 'Fatima Noor', room: '401', bed: 'A', diet: 'Diabetic', meal: 'Lunch', date: 'Today', time: '11:40', status: 'Submitted',
        lines: [['Soup', 'Vegetable soup'], ['Mains', 'Grilled chicken'], ['Mains', 'Steamed rice'], ['Dessert', 'Sugar-free jelly'], ['Drinks', 'Water']],
      },
      {
        id: 'ORD-1041', name: 'Omar Said', room: '208', bed: 'B', diet: 'Regular', meal: 'Lunch', date: 'Today', time: '11:22', status: 'Printed',
        lines: [['Soup', 'Lentil soup'], ['Mains', 'Beef stew'], ['Mains', 'Vegetable biryani'], ['Side orders', 'French fries'], ['Drinks', 'Orange juice']],
      },
    ],
  };
}

// Which dishes seed a section for a given diet (Diabetic desserts limited to sugar-free / fruit).
function dishesSeed(db: any, sn: string, diet: string): string[] {
  let l = db.dishes.filter((x: any) => x.section === sn && x.on);
  if (diet === 'Diabetic' && sn === 'Dessert') l = l.filter((x: any) => /sugar|fruit/i.test(x.en));
  if (diet === 'Diabetic' && sn === 'Baked breads') l = l.filter((x: any) => !/croissant|muffin/i.test(x.en));
  return l.map((x: any) => x.en);
}

// Build the full menu tree: diet -> meal -> [ section config with per-day items + default ].
export function buildMenu(db: any): any {
  const m: any = {};
  db.diets.forEach((dt: any) => {
    m[dt.en] = {};
    db.meals.forEach((meal: string) => {
      m[dt.en][meal] = (MEAL_SECTIONS[meal] || []).map((sn) => {
        const r = sectionRule(db, sn);
        const items = dishesSeed(db, sn, dt.en);
        const days: any = {};
        DAYS.forEach((dy) => {
          days[dy] = { items: [...items], def: r.forAll ? null : items[0] || null };
        });
        return { sec: sn, min: r.min || 0, max: r.forAll ? null : r.max || 1, forAll: !!r.forAll, days };
      });
    });
  });
  return m;
}

/** The list a new server starts with. "Standard week" offers up to 6 dishes a section, others on other days. */
export function initFood(): any {
  const food = SEED();
  const menu = buildMenu(food);
  Object.values(menu).forEach((meals: any) => Object.entries(meals).forEach(([meal, secs]: any) => secs.forEach((sec: any) => {
    const all: string[] = sec.days[DAYS[0]].items;
    if (all.length > 6) DAYS.forEach((day, i) => {
      const from = i * 3 + (meal === 'Dinner' ? 7 : 0);
      const items = Array.from({ length: 6 }, (_, k) => all[(from + k) % all.length]);
      sec.days[day] = { items, def: items[0] };
    });
  })));
  food.sets.forEach((s: any) => { s.menu = structuredClone(menu); s.diets = food.diets.map((dt: any) => dt.en); s.meals = [...food.meals]; s.edited = ''; });
  return tidyFood(food);
}

// The menu set patients actually order from / kitchen actually serves —
// whichever set is Published, falling back to the first set if none are.
export function getLiveSet(db: any): any {
  return db.sets.find((s: any) => s.status === 'Published') || db.sets[0] || { name: 'No menu', status: 'Draft', menu: {}, diets: [], meals: [] };
}

// Flatten a diet/meal/day into concrete sections + their items + default for
// that day. `menu` is a single set's menu tree (e.g. `someSet.menu`), not db.
export function resolve(menu: any, diet: string, meal: string, day: string): any[] {
  const base = menu[diet]?.[meal] || [];
  return base.map((s: any) => {
    const dd = s.days[day] || { items: [], def: null };
    return { ...s, items: dd.items, def: dd.def };
  });
}

export function ruleText(s: any): string {
  if (s.forAll) return 'Served to everyone';
  if (s.min >= 1 && s.max > 1) return 'Choose ' + s.max;
  if (s.min >= 1 && s.max === 1) return 'Choose one';
  if (s.max > 1) return 'Choose up to ' + s.max;
  return 'Choose one';
}

export function ruleTextAr(s: any): string {
  if (s.forAll) return 'يُقدَّم للجميع';
  if (s.min >= 1 && s.max > 1) return 'اختر ' + s.max;
  if (s.min >= 1 && s.max === 1) return 'اختر واحد';
  if (s.max > 1) return 'حتى ' + s.max;
  return 'اختر واحد';
}

// ---- keeping the list whole ------------------------------------------------

const slug = (s: string) => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
/** Gives an id to each entry that has none; it stays the same whatever the entry is called later. */
function giveIds(list: any[]) {
  const used = new Set(list.map((x) => x.id).filter(Boolean));
  list.forEach((x) => {
    if (x.id) return;
    const base = slug(x.en) || 'item';
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id); x.id = id;
  });
}

/** Every entry has its id, every set has a place for each of its diets and meals, and no menu keeps a deleted dish. */
export function tidyFood(food: any): any {
  giveIds(food.dishes); giveIds(food.sections); giveIds(food.diets);
  food.mealMeta ||= {};
  const meals = food.meals.map((en: string) => ({ en, ...(food.mealMeta[en] ||= {}) }));
  giveIds(meals);
  meals.forEach((m: any) => { food.mealMeta[m.en].id = m.id; });
  const known = new Set(food.dishes.map((x: any) => x.en));
  food.sets.forEach((s: any) => {
    s.menu ||= {};
    s.diets.forEach((dt: string) => { s.menu[dt] ||= {}; s.meals.forEach((meal: string) => { s.menu[dt][meal] ||= []; }); });
    Object.values(s.menu).forEach((byMeal: any) => Object.values(byMeal).forEach((secs: any) => secs.forEach((sec: any) => Object.values(sec.days).forEach((day: any) => {
      day.items = day.items.filter((en: string) => known.has(en));
      if (day.def && !day.items.includes(day.def)) day.def = null;
    }))));
  });
  return food;
}

const renameKey = (o: any, from: string, to: string) => { if (o && from in o) { o[to] = o[from]; delete o[from]; } };
/** The one name that changed in a plain list of names, if that is all that happened. */
function renamed(prev: string[], next: string[]): [string, string] | null {
  if (prev.length !== next.length) return null;
  const at = prev.flatMap((x, i) => (x === next[i] ? [] : [i]));
  return at.length === 1 && !next.includes(prev[at[0]]) ? [prev[at[0]], next[at[0]]] : null;
}

/** A dish, section, diet, meal or allergen got a new name: everything that names it follows. */
export function followRenames(prev: any, next: any): any {
  const changes = (key: string): [string, string][] => {
    const was = new Map(prev[key].map((x: any) => [x.id, x.en]));
    return next[key].filter((x: any) => x.id && was.has(x.id) && was.get(x.id) !== x.en).map((x: any) => [was.get(x.id), x.en]);
  };
  const eachSection = (fn: (sec: any) => void) => next.sets.forEach((s: any) => Object.values(s.menu).forEach((m: any) => Object.values(m).forEach((secs: any) => secs.forEach(fn))));
  changes('dishes').forEach(([from, to]) => eachSection((sec) => Object.values(sec.days).forEach((day: any) => {
    day.items = day.items.map((x: string) => (x === from ? to : x));
    if (day.def === from) day.def = to;
  })));
  changes('sections').forEach(([from, to]) => {
    next.dishes.forEach((x: any) => { if (x.section === from) x.section = to; });
    eachSection((sec) => { if (sec.sec === from) sec.sec = to; });
  });
  changes('diets').forEach(([from, to]) => next.sets.forEach((s: any) => { s.diets = s.diets.map((x: string) => (x === from ? to : x)); renameKey(s.menu, from, to); }));
  const meal = renamed(prev.meals, next.meals);
  if (meal) {
    const [from, to] = meal;
    next.mealMeta[to] = { ...next.mealMeta[to], id: prev.mealMeta[from]?.id };
    next.sets.forEach((s: any) => { s.meals = s.meals.map((x: string) => (x === from ? to : x)); Object.values(s.menu).forEach((m: any) => renameKey(m, from, to)); });
  }
  const allergen = renamed(prev.allergens, next.allergens);
  if (allergen) next.dishes.forEach((x: any) => { x.allergens = (x.allergens || []).map((a: string) => (a === allergen[0] ? allergen[1] : a)); });
  return next;
}

/** Dates every menu set that is new or different from before. */
export function dateSets(prev: any, next: any, at: string): any {
  const was = new Map(prev.sets.map((s: any) => [s.id, JSON.stringify({ ...s, edited: '' })]));
  next.sets.forEach((s: any) => { if (was.get(s.id) !== JSON.stringify({ ...s, edited: '' })) s.edited = at; });
  return next;
}
/** "23 Dec 2026, 2:05 PM", or "—" for a set nobody has changed yet. */
export function editedText(at: string): string {
  const d = new Date(at || NaN);
  return Number.isNaN(+d) ? '—' : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
}

// ---- what the screens read --------------------------------------------------

/** "4:00 PM" → "16:00". */
export function to24h(s: string): string {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i.exec((s || '').trim());
  if (!m) return '';
  let h = +m[1];
  if (m[3]) { const pm = m[3].toUpperCase() === 'PM'; if (h === 12) h = pm ? 12 : 0; else if (pm) h += 12; }
  return String(h).padStart(2, '0') + ':' + m[2];
}

/**
 * The published menu for the TVs, tablets and phones, by ids and in the CareInn API style (snake_case). Only what can be
 * ordered: a dish, section or diet that is off is not in it. `link` turns a stored photo into a public link.
 */
export function screenMenu(food: any, link: (src: string) => string = (s) => s) {
  const set = food.sets.find((s: any) => s.status === 'Published');
  const names = (x: any) => ({ name_en: x.en, name_ar: x.ar || '' });
  const byName = (list: any[]) => new Map<string, any>(list.map((x) => [x.en, x]));
  const dishes = byName(food.dishes.filter((x: any) => x.on !== false)), sections = byName(food.sections.filter((x: any) => x.on !== false));
  const used = { dishes: {} as any, sections: {} as any, allergens: {} as any };
  const mealId = (en: string) => food.mealMeta[en]?.id as string;
  const meals = set ? food.meals.filter((en: string) => set.meals.includes(en)) : [];
  const diets = set ? food.diets.filter((x: any) => x.on !== false && set.diets.includes(x.en)) : [];
  const plan: any = {};
  diets.forEach((dt: any) => { plan[dt.id] = {}; meals.forEach((meal: string) => {
    plan[dt.id][mealId(meal)] = (set.menu[dt.en]?.[meal] || []).flatMap((sec: any) => {
      const section = sections.get(sec.sec);
      const days = Object.fromEntries(DAYS.map((day) => [day, (sec.days[day]?.items || []).map((en: string) => dishes.get(en)).filter(Boolean)]));
      if (!section || !Object.values(days).some((l) => l.length)) return [];
      used.sections[section.id] = names(section);
      Object.values(days).flat().forEach((x: any) => {
        (x.allergens || []).forEach((a: string) => { used.allergens[slug(a)] = { name_en: a, name_ar: food.allergenAr?.[a] || '' }; });
        used.dishes[x.id] = { ...names(x), kcal: Number(x.kcal) || null, image: link(x.photo || ''), allergens: (x.allergens || []).map(slug) };
      });
      return [{ id: section.id, min: sec.forAll ? 0 : sec.min || 0, max: sec.forAll ? null : sec.max || 1, all: !!sec.forAll,
        days: Object.fromEntries(Object.entries(days).map(([day, l]) => [day, l.map((x: any) => x.id)])) }];
    });
  }); });
  const week = /^Whole week starting (\w{3})/.exec(food.win.serviceDay || '');
  return {
    version: 1,
    set: set ? { id: set.id, name_en: set.name, name_ar: set.nameAr || '' } : null,
    window: { service: week ? 'week' : 'tomorrow', week_start: week?.[1] ?? null, open: to24h(food.win.open), close: to24h(food.win.close), allow_edit: food.win.allowEdit !== false },
    meals: meals.map((en: string) => {
      const m = food.mealMeta[en] || {}, t = mealServingTime(food, en);
      return { id: m.id, name_en: en, name_ar: mealAr(food, en), from: to24h(t.start), to: to24h(t.end), image: link(m.landscape || m.regular || '') };
    }),
    diets: diets.map((x: any) => ({ id: x.id, ...names(x), his: x.his || '', regular: !!x.reg })),
    ...used,
    plan,
  };
}

// ---- orders ------------------------------------------------------------------

/** One order as the server keeps it (supabase/sql/meals.sql). */
export interface MealRow {
  id: string; no: number; site: string; place: string; room: string; bed: string; mrn: string; name: string;
  source: 'bedside' | 'tv' | 'dashboard'; by_phone: boolean; eater: 'patient' | 'companion'; diet: string; meal: string;
  service_date: string; status: 'Submitted' | 'Printed' | 'Delivered' | 'Cancelled'; created_at: string;
  lines: { id: string; name_en: string; name_ar: string; section: string; section_en: string; section_ar: string }[];
  rating: DeliveryRating | null;
}
export const mealByName = (food: any, en: string): string => food.mealMeta[en]?.id ?? '';
const nameOf = (list: any[], id: string) => list.find((x) => x.id === id)?.en;

/** An order as the Kitchen shows it. Names are the ones in the list now, or as they were when it was ordered. */
export function orderFromRow(food: any, r: MealRow): any {
  const at = new Date(r.created_at), two = (n: number) => String(n).padStart(2, '0');
  return {
    id: r.id, orderNo: r.no, name: r.name, eater: r.eater === 'companion' ? 'Guest' : 'Patient', room: r.room, bed: r.bed, _place: r.place, _mrn: r.mrn,
    diet: nameOf(food.diets, r.diet) ?? r.diet, meal: food.meals.find((en: string) => mealByName(food, en) === r.meal) ?? r.meal,
    date: r.service_date, time: `${two(at.getHours())}:${two(at.getMinutes())}`, status: r.status, source: r.source, byPhone: r.by_phone, rating: r.rating, placedAt: r.created_at,
    lines: r.lines.map((l) => [nameOf(food.sections, l.section) ?? l.section_en, nameOf(food.dishes, l.id) ?? l.name_en]),
  };
}
/** The chosen dishes as the server keeps them; one that has left the list stays as it was ordered. */
export function linesForServer(food: any, lines: [string, string][], had: MealRow['lines'] = []): MealRow['lines'] {
  return lines.map(([sec, en]) => {
    const dish = food.dishes.find((x: any) => x.en === en), section = food.sections.find((x: any) => x.en === sec);
    return had.find((l) => (dish ? l.id === dish.id : l.name_en === en))
      ?? { id: dish?.id ?? '', name_en: en, name_ar: dish?.ar ?? '', section: section?.id ?? '', section_en: sec, section_ar: section?.ar ?? '' };
  });
}
/** When the order reached the server, on the clock of whoever is looking; null for made-up orders, which have no real time. */
export function orderPlaced(o: any): { day: string; time: string; ar: string; exact: string } | null {
  const at = new Date(o.placedAt ?? NaN);
  if (isNaN(at.getTime())) return null;
  const say = (lang: string, how: Intl.DateTimeFormatOptions) => at.toLocaleString(lang, how).replace(/\u202f/g, ' ');
  return {
    day: say('en-US', { day: 'numeric', month: 'short' }), time: say('en-US', { hour: 'numeric', minute: '2-digit' }),
    ar: say('ar-EG', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }),
    exact: say('en-US', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' }),
  };
}
/** Where an order came from, in words. */
export const orderSource = (o: any): string => (o.byPhone ? 'TV, ordered by phone' : o.source === 'tv' ? 'TV' : o.source === 'bedside' ? 'Bedside tablet' : o.source === 'dashboard' ? 'Entered by staff' : '');
