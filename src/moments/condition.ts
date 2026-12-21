/**
 * A moment's condition, the same rules the bedside screen runs (src/app/lib/momentRules.ts there)
 * and the admin Moments Creator writes for card triggers:
 *   {dischargeInDays} = 1 & ({gender} = M | {age} >= 40)
 *   values   {name} or a literal (number, word or "quoted text")
 *   compare  = != > < >= <=      join  & (and)  | (or)  ( ) to group
 * A value the screen doesn't have is empty, so a rule on it is false. An empty condition always
 * passes; one that can't be read fails, so a broken rule never shows a card by mistake.
 */
export type Vars = Record<string, string | number | undefined>;

function run(expr: string, vars: Vars): boolean {
  const toks = expr.match(/\{[^}]*\}|"[^"]*"|>=|<=|!=|[=<>&|()]|[^\s=<>!&|()"{}]+/g) ?? [];
  let i = 0;
  const value = (): string | number => {
    const t = toks[i++];
    if (t === undefined) throw new Error('end');
    if (t.startsWith('{')) return vars[t.slice(1, -1).trim()] ?? '';
    if (t.startsWith('"')) return t.slice(1, -1);
    if (/^[=<>!&|()]/.test(t)) throw new Error('value');
    return t;
  };
  const same = (a: string | number, b: string | number) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
  const num = (v: string | number) => (v === '' ? NaN : Number(v));
  const compare = (): boolean => {
    if (toks[i] === '(') { i++; const r = or(); if (toks[i++] !== ')') throw new Error(')'); return r; }
    const a = value(); const op = toks[i++]; const b = value();
    switch (op) {
      case '=': return same(a, b);
      case '!=': return !same(a, b);
      case '>': return num(a) > num(b);
      case '<': return num(a) < num(b);
      case '>=': return num(a) >= num(b);
      case '<=': return num(a) <= num(b);
      default: throw new Error('op');
    }
  };
  const and = (): boolean => { let r = compare(); while (toks[i] === '&') { i++; const n = compare(); r = r && n; } return r; };
  const or = (): boolean => { let r = and(); while (toks[i] === '|') { i++; const n = and(); r = r || n; } return r; };
  const r = or();
  if (i !== toks.length) throw new Error('rest');
  return r;
}

export function evalCondition(expr: string | undefined, vars: Vars): boolean {
  const src = (expr ?? '').trim();
  if (!src) return true;
  try { return run(src, vars); } catch { return false; }
}

/** Why a condition can't be read, or null when it can. */
export function conditionError(expr: string | undefined): string | null {
  const src = (expr ?? '').trim();
  if (!src) return 'Write the condition, or untick Only when.';
  try { run(src, {}); return null; } catch { return 'The condition can’t be read. Example: {gender} = M & {age} >= 40'; }
}
