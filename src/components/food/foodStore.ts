/**
 * foodStore — what the food pages work on: `useFood()` reads it, `updateFood()` changes it.
 *
 *   • The food list is one for all sites: the Supabase table "food_library" (supabase/sql/meals.sql). Every change is
 *     saved there at once, together with the menu the screens read, and every open dashboard follows. Only a
 *     full-access account can change it; the server checks that too.
 *   • Orders are the site's real ones, live (services/mealOrders.ts). While "Sample data" is on, or with no server,
 *     they are made-up patients and orders that are never saved.
 */
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { toast } from 'sonner@2.0.3';
import { backendOn, getAccess, supabase } from '../../backend/sync';
import { CARESUITE_EVENT, requestPatient, type DeviceRow } from '../../services/careSuiteService';
import { sampleOn } from '../../services/sampleRequests';
import { addMeal, changeMeals, mealOrders, mealOrdersStatus, onMealOrders, startMealOrders, type MealChange } from '../../services/mealOrders';
import { useServiceRooms } from '../../hooks/useCareSuite';
import { patientAt, useCurrentPatients } from '../../osense/feed';
import { dateSets, followRenames, initFood, linesForServer, mealByName, orderFromRow, samplePeople, screenMenu, tidyFood } from './foodData';

export * from './foodData';

const TABLE = 'food_library', ALL_SITES = '*';
const LOCAL = 'careinn-food-library'; // with no server only
/** Built-in photos (public/food) are served by the live dashboard, also when saved from a local copy. */
const PUBLIC_DASHBOARD = (import.meta as unknown as { env: Record<string, string | undefined> }).env.VITE_PUBLIC_DASHBOARD_URL || 'https://dashboard.careinn.com';
const link = (src: string) => (src.startsWith('/') ? PUBLIC_DASHBOARD + src : /^https:/.test(src) ? src : '');

/** Whether this account may change the food list. */
export const canEditFood = () => !backendOn || getAccess()?.role === 'super-admin';

// ---- the list ----------------------------------------------------------------

/** ready: the list is here; until then the pages wait. */
export interface FoodSaveState { ready: boolean; state: 'loading' | 'saving' | 'saved' | 'error'; at: string | null; error: string | null }
let food: any = backendOn ? null : localFood();
let saveState: FoodSaveState = { ready: !!food, state: food ? 'saved' : 'loading', at: null, error: null };
let version = 0;
let dirty = false, busy = false;
let timer: ReturnType<typeof setTimeout> | undefined;
/** Who waits to hear whether their change reached the server. */
let waiting: ((saved: boolean) => void)[] = [];
const answer = (who: typeof waiting, saved: boolean) => who.forEach((tell) => tell(saved));
const starting = food ?? initFood();

function localFood() {
  try { const raw = localStorage.getItem(LOCAL); if (raw) return tidyFood(JSON.parse(raw)); } catch { /* start again */ }
  return initFood();
}
const setSave = (s: Partial<FoodSaveState>) => { saveState = { ...saveState, ...s, ready: !!food }; emit(); };
const explain = (m: string) => (/food_library/.test(m) ? 'The food list is not set up on the server yet.' : m);

async function load() {
  const { data, error } = await supabase().from(TABLE).select('data, version, updated_at').eq('site', ALL_SITES).maybeSingle();
  if (dirty || busy) return; // a change made here is on its way, and says so if it was overtaken
  if (error) return setSave({ state: 'error', error: explain(error.message) });
  if (!data) {
    if (!canEditFood()) return setSave({ state: 'error', error: 'CareInn has not set up the food list yet.' });
    food = starting; // the first full-access account to open it saves the starting list
    dirty = true;
    return save();
  }
  food = tidyFood(data.data); version = data.version;
  setSave({ state: 'saved', at: data.updated_at, error: null });
}

async function save() {
  if (busy || !dirty) return;
  const who = waiting;
  waiting = [];
  if (!backendOn) { dirty = false; localStorage.setItem(LOCAL, JSON.stringify(food)); return answer(who, true); }
  busy = true; dirty = false;
  setSave({ state: 'saving', error: null });
  const row = { data: food, menu: screenMenu(food, link), version: version + 1 }, table = supabase().from(TABLE);
  const { data, error } = version
    ? await table.update(row).eq('site', ALL_SITES).eq('version', version).select('version, updated_at').maybeSingle()
    : await table.insert({ ...row, site: ALL_SITES }).select('version, updated_at').maybeSingle();
  busy = false;
  if (data) {
    version = data.version;
    setSave({ state: 'saved', at: data.updated_at, error: null });
    answer(who, true);
    if (dirty) void save();
    return;
  }
  if (error && !error.code) { // no answer from the server: keep the change and send it again
    dirty = true;
    waiting = [...who, ...waiting];
    setSave({ state: 'error', error: 'Not saved yet, trying again.' });
    clearTimeout(timer); timer = setTimeout(save, 5000);
    return;
  }
  // Refused, or someone saved in between: show what the server has.
  dirty = false;
  answer([...who, ...waiting], false);
  waiting = [];
  if (error && error.code !== '23505') toast.error(`Not saved: ${explain(error.message)}`);
  else if (version) toast.error('Someone else changed the food list just now. This is their version: please make your last change again.');
  await load();
}

/** Puts a dish photo in public storage and returns its link. */
export async function saveFoodPhoto(file: File): Promise<string> {
  const picture = await createImageBitmap(file), scale = Math.min(1, 960 / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * scale); canvas.height = Math.round(picture.height * scale);
  canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  if (!backendOn) return canvas.toDataURL('image/webp', 0.8);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/webp', 0.85));
  const { uploadFile } = await import('../../moments/publish');
  return uploadFile(new File([blob!], 'dish.webp', { type: blob!.type }));
}

// ---- what the pages read -------------------------------------------------------

let sample = samplePeople();
let snap = read();
const listeners = new Set<() => void>();
function read(): any {
  const list = food ?? starting, live = backendOn && !sampleOn();
  return { ...list, live, server: backendOn, ordersStatus: mealOrdersStatus(), orders: live ? mealOrders().map((r) => orderFromRow(list, r)) : sample.orders, patients: live ? [] : sample.patients };
}
function emit() { snap = read(); listeners.forEach((l) => l()); }
const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };

let started = false;
function start() {
  if (started) return;
  started = true;
  if (!backendOn) return;
  window.addEventListener(CARESUITE_EVENT, (e) => { if (!(e as CustomEvent).detail) emit(); }); // the "Sample data" switch
  onMealOrders(emit);
  startMealOrders();
  void load();
  supabase().channel('careinn-meals:all')
    .on('broadcast', { event: 'sync' }, (m: { payload?: { version?: number } }) => { if ((m.payload?.version ?? Infinity) > version) void load(); })
    .subscribe((s: string) => { if (s === 'SUBSCRIBED' && saveState.state !== 'loading') void load(); });
  window.addEventListener('beforeunload', (e) => { if (dirty || busy) e.preventDefault(); });
}

/** The people in the site's beds now, by name from the hospital's messages. Diet and allergies are not in them. */
function withPeople(base: any, beds: DeviceRow[], people: ReturnType<typeof useCurrentPatients>): any {
  const names = new Map([...people.values()].map((p) => [p.mrn, p.name]));
  const call = (mrn: string, typed = '') => names.get(mrn) || typed || requestPatient({ mrn });
  const inBeds = beds.filter((b) => b.roomNo).map((b) => {
    const mrn = patientAt(people, b.roomNo, b.bedNo)?.mrn ?? '';
    return { name: call(mrn), room: b.roomNo, bed: b.bedNo, floor: b.floor, building: b.building, diet: '', allergies: [], mrn, nameAr: '', _place: b.place };
  });
  return {
    ...base,
    // Empty beds are left out once the hospital's messages say who is where.
    patients: people.size ? inBeds.filter((p) => p.mrn) : inBeds,
    orders: base.orders.map((o: any) => {
      const bed = beds.find((b) => b.place === o._place), name = call(o._mrn, o.name);
      // Room and bed are written as that place has them now: "01" and "1" are the same bed.
      return { ...o, name: o.eater === 'Guest' ? `Guest — ${name}` : name, room: bed?.roomNo ?? o.room, bed: bed?.bedNo ?? o.bed, _floor: bed?.floor, _building: bed?.building };
    }),
  };
}

/** The food list with the orders and patients, live in a component. */
export function useFood(): any {
  const base = useSyncExternalStore(subscribe, () => snap, () => snap);
  const beds = useServiceRooms(), people = useCurrentPatients();
  useEffect(start, []);
  return useMemo(() => (base.live ? withPeople(base, beds, people) : base), [base, beds, people]);
}
export const useFoodSave = () => useSyncExternalStore(subscribe, () => saveState, () => saveState);

// ---- what the pages change -----------------------------------------------------

const same = (a: any, b: any) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Hands out a copy to change, then saves what is different: the list for all sites, or the orders of this one.
 * Answers once it is saved (true) or refused (false); with no connection it waits until the change has gone out.
 */
export function updateFood(fn: (draft: any) => void): Promise<boolean> {
  let saved = Promise.resolve(true);
  const draft = structuredClone(snap);
  fn(draft);
  const { live, server, ordersStatus, orders, patients, ...list } = draft, now = food ?? starting;
  if (!same(list, now)) {
    const no = !canEditFood() ? 'The food list is the same for all sites. CareInn changes it in Central Administration.' : !food ? 'The food list is not loaded yet. Please try again in a moment.' : '';
    if (no) { toast.error(no); return Promise.resolve(false); }
    food = tidyFood(dateSets(now, followRenames(now, list), new Date().toISOString()));
    dirty = true;
    saved = new Promise((tell) => { waiting.push(tell); });
    if (backendOn) { // typing sends one save, not one per letter
      setSave({ state: 'saving', error: null });
      clearTimeout(timer); timer = setTimeout(save, 600);
    } else void save();
  }
  if (!live) sample = { orders, patients };
  else {
    const before = new Map<string, any>(snap.orders.map((o: any) => [o.id, o])), rows = new Map(mealOrders().map((r) => [r.id, r]));
    const changes = orders.flatMap((o: any): MealChange[] => {
      const was = before.get(o.id);
      if (!was) return [];
      const lines = same(o.lines, was.lines) ? {} : { lines: linesForServer(now, o.lines, rows.get(o.id)?.lines) };
      const status = o.status === was.status ? {} : { status: o.status };
      return 'lines' in lines || 'status' in status ? [{ id: o.id, ...status, ...lines }] : [];
    });
    if (changes.length) saved = changeMeals(changes);
  }
  emit();
  return saved;
}

let nextSample = 1043;
/** Sends a meal typed by staff to the Kitchen. Answers its id once it is there, or why it is not. */
export async function placeOrder(o: any): Promise<{ id?: string; error?: string }> {
  if (!snap.live) {
    const id = 'ORD-' + nextSample++;
    updateFood((d) => { d.orders.unshift({ ...o, id, status: 'Submitted' }); });
    return { id };
  }
  const list = food ?? starting, id = crypto.randomUUID(), guest = o.eater === 'Guest';
  const { error } = await addMeal({
    id, room: o.room, bed: o.bed, mrn: o.mrn ?? '', name: '', eater: guest ? 'companion' : 'patient',
    diet: list.diets.find((x: any) => x.en === o.diet)?.id ?? '', meal: mealByName(list, o.meal), service_date: o.date, lines: linesForServer(list, o.lines),
  });
  return error ? { error } : { id };
}
