/** Unit tests for the food list — run with `npm test`. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAYS, followRenames, initFood, linesForServer, orderFromRow, orderPlaced, orderSource, screenMenu, tidyFood } from './foodData.ts';

const edit = (food: any, fn: (d: any) => void) => { const next = structuredClone(food); fn(next); return tidyFood(followRenames(food, next)); };
const dish = (food: any, en: string) => food.dishes.find((x: any) => x.en === en);
const offered = (menu: any, id: string) => JSON.stringify(menu.plan).includes(`"${id}"`);

test('the starting list: every name once, in both languages, and a dish for every section of every day', () => {
  const food = initFood(), menu = screenMenu(food);
  for (const key of ['dishes', 'sections', 'diets']) {
    const names = food[key].map((x: any) => x.en.toLowerCase());
    assert.equal(new Set(names).size, names.length, key);
    assert.ok(food[key].every((x: any) => x.ar && x.id), key);
  }
  assert.ok(food.dishes.every((x: any) => food.sections.some((s: any) => s.en === x.section) && x.allergens.every((a: string) => food.allergens.includes(a))));
  assert.equal(menu.diets.length, 8);
  for (const meals of Object.values<any>(menu.plan)) for (const id of ['breakfast', 'lunch', 'dinner']) {
    assert.ok(meals[id].length >= 5);
    for (const sec of meals[id]) for (const day of DAYS) {
      assert.ok(sec.days[day].length >= 1 && sec.days[day].length <= 6, `${id} ${sec.id} ${day}`);
      assert.equal(new Set(sec.days[day]).size, sec.days[day].length);
    }
  }
});

test('the screens get ids, both names, calories, photo links, meal times and the ordering window', () => {
  const food = initFood();
  food.win = { ...food.win, serviceDay: 'Whole week starting Sunday', open: '12:00 AM', close: '9:30 PM', allowEdit: false };
  const menu = screenMenu(food, (s) => s && `https://x${s}`);
  assert.deepEqual(menu.dishes['chicken-kabsa'], { name_en: 'Chicken kabsa', name_ar: 'كبسة دجاج', kcal: 520, image: 'https://x/food/kabsa.webp', allergens: [] });
  assert.equal(menu.dishes['cornflakes'].kcal, null, 'unknown calories are not a number');
  assert.deepEqual(menu.window, { service: 'week', week_start: 'Sun', open: '00:00', close: '21:30', allow_edit: false });
  assert.deepEqual(menu.meals.map((m: any) => [m.id, m.from, m.to]), [['breakfast', '08:00', '09:00'], ['lunch', '13:00', '14:00'], ['dinner', '19:00', '20:00']]);
  assert.ok(JSON.stringify(menu).length < 200_000, `${JSON.stringify(menu).length}`);
});

test('a dish, section or diet that is off is not offered', () => {
  const food = initFood();
  assert.ok(offered(screenMenu(food), 'chicken-kabsa'));
  const off = screenMenu(edit(food, (d) => { dish(d, 'Chicken kabsa').on = false; d.sections.find((s: any) => s.en === 'Soup').on = false; d.diets.find((x: any) => x.en === 'Kids').on = false; }));
  assert.ok(!offered(off, 'chicken-kabsa') && !('chicken-kabsa' in off.dishes));
  assert.ok(!off.plan.regular.lunch.some((s: any) => s.id === 'soup'));
  assert.ok(!('kids' in off.plan));
});

test('a diabetic menu has no croissant, muffin or sweets', () => {
  const menu = screenMenu(initFood()), text = JSON.stringify(menu.plan.diabetic);
  for (const id of ['croissant', 'muffin', 'kunafa', 'om-ali', 'sponge-cake', 'chocolate-cake']) assert.ok(!text.includes(`"${id}"`), id);
  assert.ok(text.includes('"sugar-free-jelly"'));
});

test('only the published set reaches the screens', () => {
  const none = screenMenu(edit(initFood(), (d) => { d.sets[0].status = 'Draft'; }));
  assert.equal(none.set, null); assert.deepEqual(none.plan, {}); assert.deepEqual(none.meals, []);
});

test('a new name keeps the id, and every menu follows', () => {
  const food = initFood(), before = screenMenu(food);
  const next = edit(food, (d) => {
    dish(d, 'Chicken kabsa').en = 'Kabsa with chicken';
    d.sections.find((s: any) => s.en === 'Mains').en = 'Main course';
    d.diets.find((x: any) => x.en === 'Kids').en = 'Children';
  });
  const after = screenMenu(next);
  assert.equal(after.dishes['chicken-kabsa'].name_en, 'Kabsa with chicken');
  assert.equal(after.sections.mains.name_en, 'Main course');
  assert.deepEqual(after.plan, before.plan);
  assert.equal(dish(next, 'Kabsa with chicken').section, 'Main course');
});

test('a renamed meal and allergen are followed too, as the Reference Lists page saves them', () => {
  const food = initFood(), before = screenMenu(food);
  const next = edit(food, (d) => {
    const at = d.meals.indexOf('Dinner'); d.meals[at] = 'Supper'; delete d.mealMeta.Dinner; d.mealMeta.Supper = { ar: 'عشاء', start: '7:00 PM', end: '8:00 PM' };
    d.allergens[d.allergens.indexOf('Gluten')] = 'Wheat (gluten)';
  });
  const after = screenMenu(next);
  assert.deepEqual(after.plan, before.plan);
  assert.equal(after.meals[2].name_en, 'Supper');
  assert.deepEqual(dish(next, 'Fattoush').allergens, ['Wheat (gluten)']);
});

test('a deleted dish leaves every menu; a new one gets its own id', () => {
  const next = edit(initFood(), (d) => { d.dishes = d.dishes.filter((x: any) => x.en !== 'Lentil soup'); d.dishes.push({ en: 'Chicken-kabsa', ar: '', section: 'Mains', allergens: [], on: true }); });
  assert.ok(!JSON.stringify(next.sets).includes('Lentil soup'));
  assert.equal(dish(next, 'Chicken-kabsa').id, 'chicken-kabsa-2');
});

test('a new diet starts with an empty menu, not the regular one', () => {
  const next = edit(initFood(), (d) => { d.diets.push({ en: 'Renal', ar: 'كلى', his: '', on: true }); d.sets[0].diets.push('Renal'); });
  assert.deepEqual(screenMenu(next).plan.renal, { breakfast: [], lunch: [], dinner: [] });
});

const row = (food: any, lines: any): any => ({ id: 'a', no: 1001, site: 's', place: '101|1', room: '101', bed: '1', mrn: '', name: '', source: 'tv', by_phone: true, eater: 'companion', diet: 'low-sodium', meal: 'lunch', service_date: '2026-12-24', status: 'Submitted', created_at: '2026-12-23T10:05:00', lines: linesForServer(food, lines) });

test('an order from the server shows with the names of the list, also after a rename', () => {
  const food = initFood();
  const r = row(food, [['Mains', 'Chicken kabsa'], ['Drinks', 'Water']]);
  assert.deepEqual(r.lines[0], { id: 'chicken-kabsa', name_en: 'Chicken kabsa', name_ar: 'كبسة دجاج', section: 'mains', section_en: 'Mains', section_ar: food.sections.find((s: any) => s.en === 'Mains').ar });
  const o = orderFromRow(food, r);
  assert.equal(o.diet, 'Low sodium'); assert.equal(o.meal, 'Lunch'); assert.equal(o.eater, 'Guest'); assert.equal(o.time, '10:05'); assert.equal(orderSource(o), 'TV, ordered by phone');
  assert.deepEqual(orderFromRow(edit(food, (d) => { dish(d, 'Chicken kabsa').en = 'Kabsa'; }), r).lines[0], ['Mains', 'Kabsa']);
});

test('a dish deleted after it was ordered stays on the order, also when staff change the rest', () => {
  const food = initFood(), r = row(food, [['Mains', 'Chicken kabsa'], ['Drinks', 'Water']]);
  const next = edit(food, (d) => { d.dishes = d.dishes.filter((x: any) => x.en !== 'Chicken kabsa'); });
  const o = orderFromRow(next, r);
  assert.deepEqual(o.lines[0], ['Mains', 'Chicken kabsa']);
  assert.deepEqual(linesForServer(next, [...o.lines, ['Soup', 'Lentil soup']], r.lines).map((l: any) => l.id), ['chicken-kabsa', 'water', 'lentil-soup']);
});

test('the Kitchen shows when an order reached the server; made-up orders have no time', () => {
  const row: any = { id: '1', no: 7, name: 'A', eater: 'patient', room: '101', bed: '1', place: '', mrn: '', diet: '', meal: 'lunch', service_date: '2026-12-25', status: 'Submitted', source: 'tv', by_phone: false, rating: null, lines: [], created_at: new Date(2026, 11, 24, 12, 26, 5).toISOString() };
  const placed = orderPlaced(orderFromRow(initFood(), row));
  assert.deepEqual([placed?.day, placed?.time], ['Dec 24', '12:26 PM']);
  assert.match(placed!.exact, /Dec 24, 2026.*12:26:05 PM/);
  assert.match(placed!.ar, /٢٤ ديسمبر.*١٢:٢٦/);
  assert.equal(orderPlaced({ date: '2026-12-25', time: '20:00' }), null);
});
