/**
 * Shared admin building blocks. Same tokens as the hospital dashboard
 * (#4EBEE3 primary, #16274D navy, Poppins) so both portals feel like one product.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { ArrowUpDown, Search, X, Inbox, AlertTriangle, Loader2, Lock, Check, Minus } from 'lucide-react';
import TablePagination from '../components/TablePagination';
import { can, type Permission } from './store/adminStore';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

// ── Buttons ──────────────────────────────────────────────────────────────────
type BtnVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
export function Btn({ variant = 'primary', className, children, perm, ...rest }:
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; perm?: Permission }) {
  const denied = perm ? !can(perm) : false;
  const styles: Record<BtnVariant, string> = {
    primary: 'bg-[#4EBEE3] hover:bg-[#3DA5CA] text-white',
    secondary: 'bg-white border-2 border-[#4EBEE3] text-[#4EBEE3] hover:bg-[#4EBEE3]/5',
    danger: 'bg-[#EF4444] hover:bg-[#DC2626] text-white',
    ghost: 'text-[#16274D] hover:bg-gray-100',
  };
  return (
    <button
      {...rest}
      disabled={rest.disabled || denied}
      title={denied ? 'You do not have permission for this action' : rest.title}
      className={cx('inline-flex items-center justify-center gap-1.5 h-[38px] px-4 rounded-lg text-[14px] font-medium transition-colors disabled:opacity-45 disabled:cursor-not-allowed shrink-0', styles[variant], className)}
    >
      {denied && <Lock size={13} />}
      {children}
    </button>
  );
}

export function IconBtn({ label, onClick, children, tone = 'primary', disabled, perm }:
  { label: string; onClick: () => void; children: ReactNode; tone?: 'primary' | 'danger' | 'muted'; disabled?: boolean; perm?: Permission }) {
  const denied = perm ? !can(perm) : false;
  const colors = { primary: 'text-[#4EBEE3] hover:bg-[#4EBEE3]/10', danger: 'text-[#EF4444] hover:bg-red-50', muted: 'text-[#6B7280] hover:bg-gray-100' };
  return (
    <button aria-label={label} title={denied ? 'No permission' : label} onClick={onClick} disabled={disabled || denied}
      className={cx('p-1.5 rounded-md transition-colors disabled:opacity-35 disabled:cursor-not-allowed', colors[tone])}>
      {children}
    </button>
  );
}

// ── Checkbox ───
/** Clearly outlined checkbox (native boxes are too faint on white tables). */
export function Checkbox({ checked, onChange, label, indeterminate, disabled }:
  { checked: boolean; onChange: (v: boolean) => void; label: string; indeterminate?: boolean; disabled?: boolean }) {
  const on = checked || indeterminate;
  return (
    <button type="button" role="checkbox" aria-checked={indeterminate ? 'mixed' : checked} aria-label={label} disabled={disabled}
      onClick={e => { e.stopPropagation(); onChange(!checked); }}
      className={cx('w-[18px] h-[18px] shrink-0 rounded-[5px] border-2 flex items-center justify-center transition-colors disabled:opacity-40',
        on ? 'bg-[#4EBEE3] border-[#4EBEE3] text-white' : 'bg-white border-[#94A3B8] hover:border-[#4EBEE3]')}>
      {indeterminate ? <Minus size={12} strokeWidth={3.5} /> : checked && <Check size={12} strokeWidth={3.5} />}
    </button>
  );
}

// ── Layout ───────────────────────────────────────────────────────────────────
export function PageHeader({ icon, title, subtitle, actions, children }:
  { icon: ReactNode; title: string; subtitle?: string; actions?: ReactNode; children?: ReactNode }) {
  return (
    <div className="bg-white border-b border-gray-200">
      <div className="px-6 pt-4 pb-0">
        <div className={cx('flex items-center justify-between gap-4', children ? 'mb-3' : 'pb-4')}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 shrink-0 bg-[#4EBEE3]/10 rounded-lg flex items-center justify-center text-[#4EBEE3]">{icon}</div>
            <div className="min-w-0">
              <h1 className="text-[19px] leading-tight font-semibold text-[#16274D]">{title}</h1>
            </div>
          </div>
          {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
        </div>
        {children}
      </div>
    </div>
  );
}

export function PageBody({ children }: { children: ReactNode }) {
  return <div className="flex-1 overflow-auto px-6 py-4 space-y-4">{children}</div>;
}

export function Card({ title, actions, children, className, pad = true }:
  { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cx('bg-white rounded-xl border border-gray-200 shadow-sm', className)}>
      {(title || actions) && (
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-gray-100">
          <h3 className="text-[15px] font-semibold text-[#16274D]">{title}</h3>
          {actions}
        </div>
      )}
      <div className={pad ? 'p-5' : ''}>{children}</div>
    </section>
  );
}

export function InfoBanner({ title, children, tone = 'info' }: { title: string; children?: ReactNode; tone?: 'info' | 'warn' }) {
  // Informational notes are not shown in the portal; only warnings are.
  if (tone === 'info') return null;
  return (
    <div className="flex items-start gap-2.5 rounded-lg px-4 py-3 bg-amber-50 border border-amber-200">
      <AlertTriangle size={16} className="text-amber-600 mt-0.5 shrink-0" />
      <div>
        <p className="text-[14px] font-semibold text-[#16274D]">{title}</p>
        {children && <div className="text-[13px] text-[#1E6F8C]">{children}</div>}
      </div>
    </div>
  );
}

// ── Status ───────────────────────────────────────────────────────────────────
type Tone = 'green' | 'red' | 'amber' | 'gray' | 'blue' | 'navy';
const TONES: Record<Tone, string> = {
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  red: 'bg-red-50 text-red-700 ring-red-200',
  amber: 'bg-amber-50 text-amber-700 ring-amber-200',
  gray: 'bg-gray-100 text-gray-600 ring-gray-200',
  blue: 'bg-[#4EBEE3]/10 text-[#1E6F8C] ring-[#4EBEE3]/30',
  navy: 'bg-[#16274D]/5 text-[#16274D] ring-[#16274D]/15',
};
export function StatusBadge({ tone, children, dot }: { tone: Tone; children: ReactNode; dot?: boolean }) {
  return (
    <span className={cx('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium ring-1 whitespace-nowrap', TONES[tone])}>
      {dot && <span className="w-1.5 h-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
      className={cx('relative w-10 h-[22px] rounded-full transition-colors disabled:opacity-40 disabled:cursor-not-allowed shrink-0', checked ? 'bg-[#4EBEE3]' : 'bg-gray-300')}>
      <span className={cx('absolute top-[3px] left-[3px] w-4 h-4 bg-white rounded-full shadow transition-transform', checked && 'translate-x-[18px]')} />
    </button>
  );
}

export function Kpi({ label, value, hint, tone, onClick }: { label: string; value: ReactNode; hint?: ReactNode; tone?: Tone; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} className={cx('text-left bg-white rounded-xl border border-gray-200 shadow-sm px-4 py-3', onClick && 'hover:border-[#4EBEE3] transition-colors')}>
      <div className="text-[12px] text-[#6B7280]">{label}</div>
      <div className={cx('text-[24px] font-semibold leading-tight', tone === 'red' ? 'text-red-600' : tone === 'amber' ? 'text-amber-600' : tone === 'green' ? 'text-emerald-600' : 'text-[#16274D]')}>{value}</div>
      {hint && <div className="text-[12px] text-[#6B7280] mt-0.5">{hint}</div>}
    </Tag>
  );
}

export function Meter({ value, max }: { value: number; max: number }) {
  const pct = max ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="flex items-center gap-2 min-w-[120px]">
      <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
        <div className={cx('h-full rounded-full', pct >= 90 ? 'bg-red-500' : pct >= 75 ? 'bg-amber-500' : 'bg-[#4EBEE3]')} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-[12px] text-[#6B7280] w-9 text-right">{pct}%</span>
    </div>
  );
}

// ── States ───────────────────────────────────────────────────────────────────
export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="py-10 flex flex-col items-center text-center gap-2">
      <Inbox size={28} className="text-gray-300" />
      <p className="text-[14px] font-medium text-[#16274D]">{title}</p>
      {hint && <p className="text-[13px] text-[#6B7280] max-w-md">{hint}</p>}
      {action}
    </div>
  );
}
export const LoadingState = () => <div className="py-10 flex justify-center"><Loader2 className="animate-spin text-[#4EBEE3]" /></div>;

export function PermissionGuard({ perm, children }: { perm: Permission; children: ReactNode }) {
  if (can(perm)) return <>{children}</>;
  return <InfoBanner title="You don't have access to this section" tone="warn">Ask a Super Administrator for permission.</InfoBanner>;
}

// ── Inputs ───────────────────────────────────────────────────────────────────
export const inputCls = 'w-full h-[38px] px-3 border-2 border-gray-200 rounded-lg text-[14px] text-[#16274D] bg-white focus:outline-none focus:border-[#4EBEE3] disabled:bg-gray-50';

export function SearchInput({ value, onChange, placeholder = 'Search…' }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="relative w-full max-w-[280px]">
      <Search size={15} className="absolute start-3 top-1/2 -translate-y-1/2 text-gray-400" />
      <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder}
        className={cx(inputCls, 'ps-9')} />
    </div>
  );
}

export function FilterSelect({ label, value, onChange, options }:
  { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <select aria-label={label} value={value} onChange={e => onChange(e.target.value)}
      className="h-[38px] px-2.5 border-2 border-gray-200 rounded-lg text-[13px] text-[#16274D] bg-white focus:outline-none focus:border-[#4EBEE3]">
      <option value="">{label}: All</option>
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

// ── Data table ───────────────────────────────────────────────────────────────
export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  sort?: (row: T) => string | number;
  className?: string;
}

/**
 * Client-side table: search, sort, pagination, selection.
 * TODO(backend): switch to server-side paging/filtering for large inventories.
 */
export function DataTable<T>({ rows, columns, rowKey, search, toolbar, bulk, selectable, emptyTitle = 'Nothing here yet', emptyHint, itemLabel = 'items', onRowClick, pageSize: initialPageSize = 10 }: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  search?: (row: T) => string;
  toolbar?: ReactNode;
  bulk?: (selected: string[], clear: () => void) => ReactNode;
  selectable?: boolean;
  emptyTitle?: string;
  emptyHint?: string;
  itemLabel?: string;
  onRowClick?: (row: T) => void;
  pageSize?: number;
}) {
  const [q, setQ] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [dir, setDir] = useState<1 | -1>(1);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [selected, setSelected] = useState<string[]>([]);

  const filtered = useMemo(() => {
    let r = rows;
    if (q && search) { const s = q.toLowerCase(); r = r.filter(x => search(x).toLowerCase().includes(s)); }
    const col = columns.find(c => c.key === sortKey);
    if (col?.sort) r = [...r].sort((a, b) => { const x = col.sort!(a), y = col.sort!(b); return (x > y ? 1 : x < y ? -1 : 0) * dir; });
    return r;
  }, [rows, q, search, sortKey, dir, columns]);

  const maxPage = Math.max(1, Math.ceil(filtered.length / pageSize));
  const cur = Math.min(page, maxPage);
  const pageRows = filtered.slice((cur - 1) * pageSize, cur * pageSize);
  const visibleKeys = filtered.map(rowKey);
  const selectedVisible = selected.filter(k => visibleKeys.includes(k));
  const allChecked = visibleKeys.length > 0 && selectedVisible.length === visibleKeys.length;

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
      {(search || toolbar || (bulk && selectedVisible.length > 0)) && (
        <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b border-gray-100">
          {search && <SearchInput value={q} onChange={v => { setQ(v); setPage(1); }} />}
          {toolbar}
          {bulk && selectedVisible.length > 0 && (
            <div className="ml-auto flex items-center gap-2 text-[13px] text-[#16274D]">
              <span>{selectedVisible.length} selected</span>
              {bulk(selectedVisible, () => setSelected([]))}
            </div>
          )}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead className="bg-[#F8FAFC] border-b border-gray-200">
            <tr className="text-[#16274D]">
              {selectable && (
                <th className="w-10 px-4 py-3">
                  <Checkbox label="Select all" checked={allChecked}
                    indeterminate={!allChecked && visibleKeys.some(k => selected.includes(k))}
                    onChange={() => setSelected(allChecked ? selected.filter(k => !visibleKeys.includes(k)) : [...new Set([...selected, ...visibleKeys])])} />
                </th>
              )}
              {columns.map(c => (
                <th key={c.key} className={cx('px-4 py-3 text-start font-semibold whitespace-nowrap', c.className)}>
                  {c.sort ? (
                    <button className="inline-flex items-center gap-1 hover:text-[#4EBEE3]"
                      onClick={() => { if (sortKey === c.key) setDir(d => (d === 1 ? -1 : 1)); else { setSortKey(c.key); setDir(1); } }}>
                      {c.header}<ArrowUpDown size={12} className="text-gray-400" />
                    </button>
                  ) : c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 text-[#16274D]">
            {pageRows.map(r => {
              const k = rowKey(r);
              return (
                <tr key={k} onClick={onRowClick ? () => onRowClick(r) : undefined}
                  className={cx('hover:bg-[#F8FAFC]', onRowClick && 'cursor-pointer')}>
                  {selectable && (
                    <td className="px-4 py-2.5" onClick={e => e.stopPropagation()}>
                      <Checkbox label="Select row" checked={selected.includes(k)}
                        onChange={() => setSelected(s => (s.includes(k) ? s.filter(x => x !== k) : [...s, k]))} />
                    </td>
                  )}
                  {columns.map(c => <td key={c.key} className={cx('px-4 py-2.5 align-middle', c.className)}>{c.render(r)}</td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 && <EmptyState title={q ? 'No matches' : emptyTitle} hint={q ? 'Try a different search or clear the filters.' : emptyHint} />}
      </div>
      <TablePagination currentPage={cur} totalItems={filtered.length} itemsPerPage={pageSize}
        onPageChange={setPage} onItemsPerPageChange={n => { setPageSize(n); setPage(1); }} itemLabel={itemLabel} />
    </div>
  );
}

// ── Dialogs ──────────────────────────────────────────────────────────────────
export function Modal({ title, subtitle, onClose, children, footer, width = 'max-w-lg', titleExtra, icon }:
  { title: string; subtitle?: string; titleExtra?: ReactNode; icon?: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; width?: string }) {
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div role="dialog" aria-label={title} className={cx('bg-white rounded-2xl w-full max-h-[90vh] overflow-hidden shadow-2xl flex flex-col font-[\'Poppins\',sans-serif]', width)} onClick={e => e.stopPropagation()}>
        <div className="px-6 py-4 border-b border-gray-200 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            {icon}
            <div>
              <h3 className="text-[18px] font-semibold text-[#16274D] flex items-center gap-3 flex-wrap">{title}{titleExtra}</h3>
              {subtitle && <p className="text-[13px] text-[#6B7280] mt-0.5">{subtitle}</p>}
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1.5 hover:bg-gray-100 rounded-lg"><X size={18} className="text-gray-600" /></button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
        {footer && <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, message, confirmLabel = 'Confirm', danger, onConfirm, onClose }:
  { title: string; message: ReactNode; confirmLabel?: string; danger?: boolean; onConfirm: () => void; onClose: () => void }) {
  return (
    <Modal title={title} onClose={onClose} width="max-w-md"
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn variant={danger ? 'danger' : 'primary'} onClick={() => { onConfirm(); onClose(); }}>{confirmLabel}</Btn></>}>
      <div className="text-[14px] text-[#374151]">{message}</div>
    </Modal>
  );
}

// ── Config-driven form ───────────────────────────────────────────────────────
export interface FormField<T> {
  name: keyof T & string;
  label: string;
  kind?: 'text' | 'number' | 'select' | 'textarea' | 'checkbox' | 'date' | 'url' | 'multiselect' | 'password';
  options?: { value: string; label: string }[];
  required?: boolean;
  placeholder?: string;
  hint?: string;
  dir?: 'rtl' | 'ltr';
  show?: (v: T) => boolean;
  disabled?: boolean;
}

/** Centered popup with a simple form (no side drawers in this project). Validates required fields before calling onSave. */
export function FormDrawer<T extends Record<string, any>>({ title, initial, fields, onSave, onClose, validate, saveLabel = 'Save', extra }: {
  title: string;
  initial: T;
  fields: FormField<T>[];
  onSave: (v: T) => void;
  onClose: () => void;
  validate?: (v: T) => string | null;
  saveLabel?: string;
  extra?: (v: T, set: (p: Partial<T>) => void) => ReactNode;
}) {
  const [v, setV] = useState<T>(initial);
  const [err, setErr] = useState<string | null>(null);
  const set = (p: Partial<T>) => setV(cur => ({ ...cur, ...p }));
  const visible = fields.filter(f => !f.show || f.show(v));

  const submit = () => {
    const missing = visible.find(f => f.required && (v[f.name] === '' || v[f.name] === null || v[f.name] === undefined || (Array.isArray(v[f.name]) && !v[f.name].length)));
    if (missing) return setErr(`${missing.label} is required.`);
    const custom = validate?.(v);
    if (custom) return setErr(custom);
    onSave(v);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" onClick={onClose}>
      <div role="dialog" aria-label={title} className="w-full max-w-lg max-h-[90vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden font-['Poppins',sans-serif]" onClick={e => e.stopPropagation()}>
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-[18px] font-semibold text-[#16274D]">{title}</h3>
          <button onClick={onClose} aria-label="Close" className="p-1.5 hover:bg-gray-100 rounded-lg"><X size={18} className="text-gray-600" /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {visible.map(f => (
            <label key={f.name} className="block">
              {f.kind !== 'checkbox' && (
                <span className="block text-[13px] font-medium text-[#16274D] mb-1">{f.label}{f.required && <span className="text-red-500"> *</span>}</span>
              )}
              {f.kind === 'select' ? (
                <select value={v[f.name] ?? ''} disabled={f.disabled} onChange={e => set({ [f.name]: e.target.value } as Partial<T>)} className={inputCls}>
                  <option value="">Select…</option>
                  {f.options?.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              ) : f.kind === 'multiselect' ? (
                <div className="flex flex-wrap gap-2">
                  {f.options?.map(o => {
                    const on = (v[f.name] as string[]).includes(o.value);
                    return (
                      <button type="button" key={o.value} aria-pressed={on}
                        onClick={() => set({ [f.name]: on ? (v[f.name] as string[]).filter(x => x !== o.value) : [...v[f.name], o.value] } as Partial<T>)}
                        className={cx('px-3 py-1.5 rounded-lg border-2 text-[13px]', on ? 'border-[#4EBEE3] bg-[#4EBEE3]/10' : 'border-gray-200 hover:border-[#4EBEE3]')}>
                        {o.label}
                      </button>
                    );
                  })}
                </div>
              ) : f.kind === 'textarea' ? (
                <textarea value={v[f.name] ?? ''} dir={f.dir} disabled={f.disabled} rows={3} placeholder={f.placeholder}
                  onChange={e => set({ [f.name]: e.target.value } as Partial<T>)} className={cx(inputCls, 'h-auto py-2')} />
              ) : f.kind === 'checkbox' ? (
                <span className="flex items-center justify-between gap-3">
                  <span className="text-[13px] font-medium text-[#16274D]">{f.label}</span>
                  <Toggle label={f.label} checked={!!v[f.name]} onChange={c => set({ [f.name]: c } as Partial<T>)} />
                </span>
              ) : (
                <input type={f.kind === 'number' ? 'number' : f.kind === 'date' ? 'date' : f.kind === 'url' ? 'url' : f.kind === 'password' ? 'password' : 'text'}
                  value={v[f.name] ?? ''} dir={f.dir} disabled={f.disabled} placeholder={f.placeholder}
                  onChange={e => set({ [f.name]: f.kind === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value } as Partial<T>)}
                  className={inputCls} />
              )}
              {f.hint && <span className="block text-[12px] text-[#6B7280] mt-1">{f.hint}</span>}
            </label>
          ))}
          {extra?.(v, set)}
          {err && <p className="text-[13px] text-red-600 flex items-center gap-1.5"><AlertTriangle size={14} />{err}</p>}
        </div>
        <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3">
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
          <Btn onClick={submit}>{saveLabel}</Btn>
        </div>
      </div>
    </div>
  );
}

// ── Formatting ───────────────────────────────────────────────────────────────
export const fmtDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
export function fmtAgo(iso: string | null) {
  if (!iso) return 'Never';
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (m < 1) return 'Just now';
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} d ago`;
}
export const fmtBytes = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.round(n / 1e3)} KB`);

export const DEVICE_TYPE_LABEL: Record<string, string> = {
  bedside: 'Bedside terminal', 'nurse-station': 'Nurse station', tv: 'TV', signage: 'Signage', 'set-top-box': 'Set-top box',
};
export const PRODUCT_LABEL: Record<string, string> = { careinn: 'CareInn', 'nurse-station': 'Nurse Station', caretv: 'CareTV' };
