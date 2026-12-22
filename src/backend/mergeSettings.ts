/**
 * Moments settings hold one entry per hospital in one saved value, so a dashboard that has been open
 * for a while could save an old copy over another hospital's newer About Us or channels.
 * Before saving, only what changed here since the last load is applied to what the server has now.
 */
type Entry = { hospital_id: string } & Record<string, unknown>;
const parse = (v: string | null | undefined): Entry[] => {
  try { const x = JSON.parse(v || '[]'); return Array.isArray(x) ? x : []; } catch { return []; }
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function mergeSettings(base: string | null | undefined, local: string, remote: string | null | undefined): string {
  const b = parse(base), l = parse(local), out = parse(remote);
  for (const mine of l) {
    const was = b.find(x => x.hospital_id === mine.hospital_id);
    const i = out.findIndex(x => x.hospital_id === mine.hospital_id);
    if (i < 0) { out.push(mine); continue; }
    const next: Entry = { ...out[i] };
    for (const k of new Set([...Object.keys(mine), ...Object.keys(was ?? {})])) {
      if (same(mine[k], was?.[k])) continue; // not changed here: the server's stays
      if (mine[k] === undefined) delete next[k]; else next[k] = mine[k];
    }
    out[i] = next;
  }
  return JSON.stringify(out);
}
