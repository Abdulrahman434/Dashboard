/**
 * Small helpers shared by the content / software / infrastructure admin pages.
 * Kept local to pages/content so the shared ui.tsx stays untouched.
 */
import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { cx, IconBtn } from '../../ui';

export const isHttpUrl = (s: string) => {
  try { const u = new URL(s.trim()); return u.protocol === 'http:' || u.protocol === 'https:'; } catch { return false; }
};

const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
export const isIPv4 = (s: string) => IPV4.test(s.trim());
export const isHostname = (s: string) =>
  /^(?=.{1,253}$)([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/.test(s.trim());

/** Image URL / data URL vs emoji text. */
export const isImageRef = (s: string) => /^(https?:|data:image\/|\/)/.test((s || '').trim());

export function IconCell({ value, size = 28 }: { value: string; size?: number }) {
  if (isImageRef(value)) {
    return <img src={value} alt="" style={{ width: size, height: size }} className="rounded-md object-cover bg-gray-100" />;
  }
  return (
    <span style={{ width: size, height: size, fontSize: size * 0.6 }}
      className="inline-flex items-center justify-center rounded-md bg-[#F8FAFC] border border-gray-100">{value || '•'}</span>
  );
}

/** Move item at index i by delta inside a copy of the array. */
export function moveItem<T>(arr: T[], i: number, delta: number): T[] {
  const j = i + delta;
  if (j < 0 || j >= arr.length) return arr;
  const out = [...arr];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

export function ReorderBtns({ index, count, onMove, disabled }:
  { index: number; count: number; onMove: (delta: number) => void; disabled?: boolean }) {
  return (
    <span className="inline-flex">
      <IconBtn label="Move up" tone="muted" disabled={disabled || index === 0} onClick={() => onMove(-1)}><ArrowUp size={14} /></IconBtn>
      <IconBtn label="Move down" tone="muted" disabled={disabled || index === count - 1} onClick={() => onMove(1)}><ArrowDown size={14} /></IconBtn>
    </span>
  );
}

export function FieldLabel({ label, required, children, hint }: { label: string; required?: boolean; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block">
      <span className="block text-[13px] font-medium text-[#16274D] mb-1">{label}{required && <span className="text-red-500"> *</span>}</span>
      {children}
      {hint && <span className="block text-[12px] text-[#6B7280] mt-1">{hint}</span>}
    </label>
  );
}

/** Simple checkbox list used by assignment pickers. */
export function CheckList<T>({ items, selected, onChange, render, keyOf, emptyText = 'Nothing to choose from.' }: {
  items: T[]; selected: string[]; onChange: (ids: string[]) => void;
  render: (item: T) => ReactNode; keyOf: (item: T) => string; emptyText?: string;
}) {
  if (!items.length) return <p className="text-[13px] text-[#6B7280]">{emptyText}</p>;
  return (
    <div className="border border-gray-200 rounded-lg divide-y divide-gray-100 max-h-[320px] overflow-y-auto">
      {items.map(it => {
        const k = keyOf(it);
        const on = selected.includes(k);
        return (
          <label key={k} className={cx('flex items-center gap-3 px-3 py-2 cursor-pointer text-[13px] text-[#16274D]', on && 'bg-[#4EBEE3]/5')}>
            <input type="checkbox" className="w-4 h-4 accent-[#4EBEE3]" checked={on}
              onChange={() => onChange(on ? selected.filter(x => x !== k) : [...selected, k])} />
            {render(it)}
          </label>
        );
      })}
    </div>
  );
}

/**
 * Browser-side reachability probe. `no-cors` gives an opaque response, so a
 * resolved fetch only proves *something* answered — not that credentials or
 * the API contract are valid. TODO(backend): run real checks server-side.
 */
export async function probeUrl(url: string, timeoutMs = 6000): Promise<boolean> {
  try {
    await fetch(url, { method: 'GET', mode: 'no-cors', signal: AbortSignal.timeout(timeoutMs) });
    return true;
  } catch {
    return false;
  }
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
