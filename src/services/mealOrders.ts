/**
 * Meal orders, live: the Supabase table "meal_orders" (supabase/sql/meals.sql), written by the site's registered TVs and
 * tablets and by staff. This keeps yesterday's, today's and the coming days' orders in memory (older days when the
 * Kitchen opens them), follows every change as it happens, and saves what staff change. The screens hear about it from
 * the database itself.
 */
import { toast } from 'sonner@2.0.3';
import { backendOn, currentSiteId, getAccess, supabase } from '../backend/sync';
import type { MealRow } from '../components/food/foodData';
import type { LiveStatus } from './serviceRequests';

const TABLE = 'meal_orders';
const PAGE = 1000;
const isoDay = (plus = 0) => { const d = new Date(); d.setDate(d.getDate() + plus); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

let rows = new Map<string, MealRow>();
let status: LiveStatus = backendOn ? 'connecting' : 'off';
let error: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
export const onMealOrders = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
export const mealOrders = (): MealRow[] => [...rows.values()].filter((r) => r.status !== 'Cancelled').sort((a, b) => b.no - a.no);
export const mealOrdersStatus = () => ({ status, error });
const setStatus = (s: LiveStatus, e: string | null = null) => { if (s !== status || e !== error) { status = s; error = e; emit(); } };
const put = (changed: MealRow[]) => { rows = new Map(rows); changed.forEach((r) => rows.set(r.id, r)); emit(); };
const explain = (m: string) => (/meal_orders/.test(m) ? 'The meal orders table is not set up on the server yet.' : m);

/** Reads whole days from the server and replaces what was here for them. */
async function read(from: string, to?: string) {
  const got: MealRow[] = [];
  for (let at = 0; ; at += PAGE) {
    let q = supabase().from(TABLE).select('*').eq('site', currentSiteId()).gte('service_date', from);
    if (to) q = q.lte('service_date', to);
    const { data, error: e } = await q.order('no').range(at, at + PAGE - 1);
    if (e) throw new Error(e.message);
    got.push(...(data as MealRow[]));
    if (data.length < PAGE) break;
  }
  rows = new Map([...rows].filter(([, r]) => r.service_date < from || (to && r.service_date > to)));
  got.forEach((r) => rows.set(r.id, r));
}
const older = new Set<string>();
async function load() {
  try {
    await read(isoDay(-1));
    for (const day of older) await read(day, day);
    status = 'live'; error = null; emit();
  } catch (e) { setStatus('error', explain((e as Error).message || 'Offline')); }
}
/** The Kitchen opened an older day. */
export function openMealDay(day: string) {
  if (!started || day >= isoDay(-1) || older.has(day)) return;
  older.add(day);
  read(day, day).then(emit, (e: Error) => { older.delete(day); toast.error(`Orders of that day could not be loaded: ${e.message}`); });
}

let started = false;
/** Starts following the site's orders (once; the site only changes with a page load). */
export function startMealOrders() {
  if (started || !backendOn || !getAccess()) return;
  started = true;
  void load();
  supabase().channel(`meal-orders-${currentSiteId()}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: TABLE, filter: `site=eq.${currentSiteId()}` }, (p: { new?: Record<string, unknown> }) => { const r = p.new as unknown as MealRow | undefined; if (r?.id) put([r]); })
    // Every (re)connection reads the days again, so nothing ordered while offline is missed.
    .subscribe((s: string) => { if (s === 'SUBSCRIBED') void load(); else if (s !== 'CLOSED') setStatus('error', 'The live connection was lost. Trying again.'); });
}

export interface MealChange { id: string; status?: MealRow['status']; lines?: MealRow['lines'] }
/** Saves changes and shows them at once; what the server refuses, or a colleague changed meanwhile, is taken back. */
export async function changeMeals(changes: MealChange[]): Promise<boolean> {
  // One request for all orders that make the same step.
  const groups = new Map<string, { before: MealRow[]; patch: Omit<MealChange, 'id'> }>();
  changes.forEach(({ id, ...patch }) => {
    const before = rows.get(id);
    if (!before) return;
    const key = JSON.stringify([before.status, patch]);
    if (!groups.has(key)) groups.set(key, { before: [], patch });
    groups.get(key)!.before.push(before);
  });
  put([...groups.values()].flatMap((g) => g.before.map((r) => ({ ...r, ...g.patch }))));
  let missed = 0, refused = '';
  await Promise.all([...groups.values()].flatMap((g) => {
    const parts: MealRow[][] = [];
    for (let i = 0; i < g.before.length; i += 100) parts.push(g.before.slice(i, i + 100));
    return parts.map(async (part) => {
      const { data, error: e } = await supabase().from(TABLE).update(g.patch).in('id', part.map((r) => r.id)).eq('status', part[0].status).select();
      const saved = (data ?? []) as MealRow[], ok = new Set(saved.map((r) => r.id)), back = part.filter((r) => !ok.has(r.id));
      put([...saved, ...back]);
      if (e) refused = e.message; else missed += back.length;
    });
  }));
  if (refused) toast.error(`Not saved: ${refused}`);
  else if (missed) toast.error(missed === 1 ? 'Someone else changed this order. Showing its current status.' : `Someone else changed ${missed} of these orders. Showing their current status.`);
  if (refused || missed) void load();
  return !refused && !missed;
}

export type NewMeal = Pick<MealRow, 'id' | 'room' | 'bed' | 'mrn' | 'name' | 'eater' | 'diet' | 'meal' | 'service_date' | 'lines'>;
/** Sends an order typed by staff. Resolves when the server has it; else says why not. */
export async function addMeal(meal: NewMeal): Promise<{ no?: number; error?: string }> {
  const { data, error: e } = await supabase().from(TABLE).insert({ ...meal, site: currentSiteId(), source: 'dashboard' }).select().maybeSingle();
  if (data) { put([data as MealRow]); return { no: (data as MealRow).no }; }
  if (e?.code === '23505') { void load(); return { error: 'This meal is already ordered. Change it in the Kitchen.' }; }
  return { error: explain(e?.message || 'Offline') };
}
