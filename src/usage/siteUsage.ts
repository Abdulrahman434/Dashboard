/** Sums for the Analytics page, worked out from the usage the site's tablets uploaded (tablets.ts). */
import type { UsageRow } from './tablets';

type Span = [number, number];
const span = (r: UsageRow): Span => [new Date(r.started_at).getTime(), new Date(r.ended_at).getTime()];
const HOUR = 3_600_000;

/** Time in use per tablet. Overlaps count once: a TV channel inside the TV screen is one hour, not two. */
function inUse(rows: UsageRow[]): Map<string, Span[]> {
  const by = new Map<string, Span[]>();
  rows.forEach(r => { const l = by.get(r.serial); if (l) l.push(span(r)); else by.set(r.serial, [span(r)]); });
  by.forEach((spans, serial) => {
    const merged: Span[] = [];
    spans.sort((a, b) => a[0] - b[0]).forEach(([s, e]) => {
      const last = merged[merged.length - 1];
      if (last && s <= last[1]) last[1] = Math.max(last[1], e); else merged.push([s, e]);
    });
    by.set(serial, merged);
  });
  return by;
}

/** Seconds in use per tablet. */
export function secondsBySerial(rows: UsageRow[]): Record<string, number> {
  return Object.fromEntries([...inUse(rows)].map(([serial, spans]) => [serial, spans.reduce((n, [s, e]) => n + (e - s) / 1000, 0)]));
}

/** Hours in use at each hour of the day, all tablets and days together. */
export function hoursOfDay(rows: UsageRow[]): { hour: string; hours: number }[] {
  const out = Array.from({ length: 24 }, (_, h) => ({ hour: `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`, hours: 0 }));
  inUse(rows).forEach(spans => spans.forEach(([s, e]) => {
    for (let t = s; t < e;) {
      const next = new Date(t); next.setMinutes(60, 0, 0);
      const end = Math.min(e, next.getTime());
      out[new Date(t).getHours()].hours += (end - t) / HOUR;
      t = end;
    }
  }));
  return out;
}

/** One group or ward per bar, longest first. */
export function hoursBy(rows: UsageRow[], keyOf: (serial: string) => string): { name: string; hours: number }[] {
  const m = new Map<string, number>();
  Object.entries(secondsBySerial(rows)).forEach(([serial, sec]) => m.set(keyOf(serial), (m.get(keyOf(serial)) ?? 0) + sec / 3600));
  return [...m].map(([name, hours]) => ({ name, hours })).sort((a, b) => b.hours - a.hours);
}

export interface Item { name: string; kind: UsageRow['kind']; opens: number; hours: number }
/** One line per screen, channel, app or document: times opened and hours. Overlapping records of one item are one visit. */
export function items(rows: UsageRow[]): Item[] {
  const m = new Map<string, UsageRow[]>();
  rows.forEach(r => {
    const k = `${r.kind}|${r.package}|${itemName(r)}`;
    const l = m.get(k); if (l) l.push(r); else m.set(k, [r]);
  });
  return [...m.values()].map(l => {
    const visits = [...inUse(l).values()].flat();
    return { name: itemName(l[0]), kind: l[0].kind, opens: visits.length, hours: visits.reduce((n, [s, e]) => n + (e - s) / HOUR, 0) };
  }).sort((a, b) => b.hours - a.hours || b.opens - a.opens);
}

/** Tools and games report their short id; these are their names on the screen. */
const NAMES: Record<string, string> = {
  iptv: 'TV channels', roomcontrol: 'Room control', patientguide: 'Patient guide', unitconverter: 'Unit converter', tictactoe: 'Tic Tac Toe', colormatch: 'Color match',
  patternmemory: 'Pattern memory', emojimatch: 'Emoji match', simonsays: 'Simon says', wordsearch: 'Word search', reactiontime: 'Reaction time',
  brainmath: 'Brain math', triviaquiz: 'Trivia quiz', picturepuzzle: 'Picture puzzle', wordchain: 'Word chain', memory: 'Memory', puzzle: 'Sliding puzzle',
};
export const itemName = (r: Pick<UsageRow, 'kind' | 'name'>) =>
  r.kind !== 'module' ? r.name : NAMES[r.name] ?? r.name.charAt(0).toUpperCase() + r.name.slice(1);

/** Screens patients open to ask for or manage a service. */
export const SERVICE_SCREENS = ['Food order', 'Need something', 'Call nurse', 'Room control', 'Preferences', 'Patient feedback'];
