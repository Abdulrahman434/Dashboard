/**
 * Moments (Content Manager) — the hospital switches on the automatic moments CareInn prepared,
 * creates scheduled ones, sets quiet hours / Adhan, and previews what each screen shows.
 * Card types and HIS mapping live in the admin portal (Moments Creator). See docs/moments-strategy.md.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, ChevronRight, Copy, Search, Sparkles, Trash2, X } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import PillTabs from '../PillTabs';
import TableSortIcon from '../TableSortIcon';
import { MultiSelectDropdown } from '../UnifiedDropdown';
import { Btn, Card, Toggle } from '../food/foodAtoms';
import { getDb as getAdminDb } from '../../admin/store/adminStore';
import { CARD_H, CARD_W, Fit, MomentCard, Scaled } from '../../moments/MomentCard';
import { ScreenPreview } from '../../moments/ScreenPreview';
import { CTA_TARGETS, DAYS, PLATFORMS, PRAYERS, PRIORITIES, WARDS, platformLabel, sampleContext, sourceLabel, tri, whenText } from '../../moments/catalog';
import { Chips, Field, ImageField, PreviewPanel, Section, Segmented, Select, Tokens, TriInput, cx, inputCls, useBrand } from '../../moments/fields';
import { simContext, simulate, type SimState } from '../../moments/resolve';
import { availableTypes, currentHospitalId, currentUser, newMoment, settingsFor, uid, updateMoments, useMomentsDb } from '../../moments/store';
import { usePublishState } from '../../moments/publish';
import type { CardType, Lang, Moment, MomentSettings, Platform, Priority, Tri } from '../../moments/types';

const thLeft = "py-3 px-4 text-left text-[12px] font-semibold text-[#16274D] font-['Poppins',sans-serif]";
const thCenter = "py-3 px-4 text-center text-[12px] font-semibold text-[#16274D] font-['Poppins',sans-serif]";
const tdCls = 'py-3.5 px-4';
const rowCls = 'hover:bg-[#F8FAFC] transition-colors cursor-pointer';
const nameCls = "font-medium text-[#19233a] text-[13.5px] font-['Poppins',sans-serif]";
const checkboxCls = 'w-4 h-4 rounded border-2 border-gray-300 text-[#4EBEE3] focus:ring-2 focus:ring-[#4EBEE3]/20 cursor-pointer';
const inlineInputCls = "w-full px-2 py-1 border border-[#4EBEE3] rounded text-[13px] font-['Poppins',sans-serif] text-[#19233a] focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/20";
const nowIso = () => new Date().toISOString();

type Row = { m: Moment | null; t: CardType };

const hospitalName = (id: string) => getAdminDb().organizations.find(o => o.id === id)?.name ?? 'CareInn Hospital';
const screensText = (p: Platform[]) => p.map(platformLabel).join(', ') || '—';
const wardsText = (w: string[]) => (w.length ? w.join(', ') : 'All wards');
const title = (r: Row, lang: Lang = 'en') => (r.m?.title?.[lang] || r.t.definition.defaults.title[lang] || '').trim();

function Thumb({ r, brand }: { r: Row; brand: string }) {
  const ctx = useMemo(() => sampleContext(), []);
  return (
    <div className="rounded-md overflow-hidden bg-[#5E86B0] p-[3px] inline-block">
      <Scaled w={CARD_W} h={CARD_H} width={124}><MomentCard type={r.t} moment={r.m} lang="ar" platform="tv" brand={brand} ctx={ctx} /></Scaled>
    </div>
  );
}

function Popup({ title, sub, onClose, children, footer, width = 'max-w-[1240px]' }: { title: string; sub?: string; onClose: () => void; children: ReactNode; footer?: ReactNode; width?: string }) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div role="dialog" aria-label={title} className={cx("bg-white rounded-xl shadow-2xl w-full max-h-[92vh] flex flex-col font-['Poppins',sans-serif]", width)} onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between px-6 py-4 border-b border-gray-200">
          <div>
            <h3 className="text-[19px] font-semibold text-[#16274D]">{title}</h3>
            {sub && <p className="text-[13px] text-[#6B7280] mt-0.5">{sub}</p>}
          </div>
          <button onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-600"><X size={20} /></button>
        </div>
        <div className="px-6 py-5 overflow-y-auto">{children}</div>
        {footer && <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-end gap-3">{footer}</div>}
      </div>
    </div>
  );
}

function useSort<T>(rows: T[], get: Record<string, (r: T) => string | number>) {
  const [field, setField] = useState('');
  const [dir, setDir] = useState<'asc' | 'desc'>('asc');
  const sorted = useMemo(() => {
    const g = get[field]; if (!g) return rows;
    return [...rows].sort((a, b) => { const x = g(a), y = g(b); return (x > y ? 1 : x < y ? -1 : 0) * (dir === 'asc' ? 1 : -1); });
  }, [rows, field, dir]); // eslint-disable-line react-hooks/exhaustive-deps
  const head = (key: string, label: string, cls = thLeft) => (
    <th className={cls}>
      <button className="inline-flex items-center gap-1.5 hover:text-[#4EBEE3]" onClick={() => { if (field === key) setDir(d => (d === 'asc' ? 'desc' : 'asc')); else { setField(key); setDir('asc'); } }}>
        {label}<TableSortIcon field={key} currentField={field} direction={dir} />
      </button>
    </th>
  );
  return { sorted, head };
}

function Empty({ filtered, what }: { filtered: boolean; what: string }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-5">
      <div className="w-14 h-14 rounded-full bg-[#f7f8fb] flex items-center justify-center text-[#9099ab] mb-3"><Sparkles size={26} /></div>
      <div className="font-semibold text-[#16274D] font-['Poppins',sans-serif]">{filtered ? `No ${what} match your filters` : `No ${what} yet`}</div>
      <div className="text-[13px] text-[#5d6678] mt-1">{filtered ? 'Try adjusting filters, or clear the search.' : what === 'automatic moments' ? 'CareInn has not made any automatic moments available to this hospital yet.' : 'Add your first scheduled moment.'}</div>
    </div>
  );
}

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative flex-1 min-w-[200px] max-w-sm">
      <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
      <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        className="w-full pl-9 pr-3 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/50 focus:border-[#4EBEE3] transition-all text-[14px] font-['Poppins',sans-serif]" />
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────
export default function MomentsPage() {
  const db = useMomentsDb();
  const hospital = currentHospitalId();
  const [tab, setTab] = useState('automatic');
  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState<{ t: CardType | null; m: Moment | null; isNew: boolean } | null>(null);
  const types = availableTypes(db, hospital);
  const auto = types.filter(t => t.category === 'automatic');
  const sched = db.moments.filter(m => m.hospital_id === hospital && types.some(t => t.id === m.card_type_id && t.category === 'scheduled'));
  const pub = usePublishState();
  const autoOn = auto.filter(t => db.moments.some(m => m.hospital_id === hospital && m.card_type_id === t.id && m.active)).length;

  const switchTab = (v: string) => { setTab(v); setSelected([]); };
  const setActive = (ids: string[], on: boolean) => {
    updateMoments(d => {
      ids.forEach(id => {
        const t = d.cardTypes.find(x => x.id === id);
        let m = d.moments.find(x => x.id === id) ?? (t ? d.moments.find(x => x.hospital_id === hospital && x.card_type_id === t.id) : undefined);
        if (!m && t) { m = newMoment(t, hospital); d.moments.push(m); }
        if (m) { m.active = on; m.updated_at = nowIso(); }
      });
    });
  };
  const removeSelected = () => {
    updateMoments(d => { d.moments = d.moments.filter(m => !selected.includes(m.id)); });
    toast.success(`${selected.length} moment${selected.length > 1 ? 's' : ''} deleted`);
    setSelected([]);
  };

  return (
    <div className="p-6 font-['Poppins',sans-serif]">
      <Card>
        <div className="flex items-start gap-3 md:gap-4 px-5 pt-5 pb-4 border-b border-[#eef0f4]">
          <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-[#4EBEE3]/10 shrink-0"><Sparkles size={20} className="text-[#4EBEE3]" strokeWidth={2} /></div>
          <div className="flex-1">
            <h1 className="text-[24px] font-semibold text-[#16274D]">Moments</h1>
            <p className="text-[14px] text-[#6B7280]">{autoOn} of {auto.length} automatic on · {sched.length} scheduled
              {pub.error ? <span className="text-[#b9770b]"> · Screens not updated: {pub.error}</span>
                : pub.at ? <span> · Screens updated {new Date(pub.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span> : null}</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap justify-end">
            {selected.length > 0 && (tab === 'automatic' || tab === 'scheduled') && (
              <>
                <span className="text-[13px] text-[#5d6678] font-medium mr-1">{selected.length} selected</span>
                <Btn onClick={() => { setActive(selected, true); toast.success('Switched on'); setSelected([]); }}>Switch on</Btn>
                <Btn onClick={() => { setActive(selected, false); toast.success('Switched off'); setSelected([]); }}>Switch off</Btn>
                {tab === 'scheduled' && (
                  <button onClick={removeSelected} className="flex items-center gap-2 px-5 py-2.5 bg-[#EF4444] hover:bg-[#DC2626] text-white rounded-lg transition-colors text-[14px] font-medium shadow-sm">
                    <Trash2 size={16} strokeWidth={2} />Delete ({selected.length})
                  </button>
                )}
              </>
            )}
            {tab === 'scheduled' && <Btn variant="primary" onClick={() => setEditing({ t: null, m: null, isNew: true })}>+ Add moment</Btn>}
          </div>
        </div>
        <PillTabs className="mb-1" activeTab={tab} onChange={switchTab} tabs={[
          { id: 'automatic', label: 'Automatic moments' }, { id: 'scheduled', label: 'Scheduled moments' }, { id: 'timeline', label: 'Timeline' }, { id: 'settings', label: 'Settings' }, { id: 'preview', label: 'Preview' },
        ]} />
        <div className="p-5">
          {tab === 'automatic' && <AutomaticTab types={auto} hospital={hospital} selected={selected} setSelected={setSelected} onOpen={(t, m) => setEditing({ t, m, isNew: false })} setActive={setActive} />}
          {tab === 'scheduled' && <ScheduledTab rows={sched} hospital={hospital} selected={selected} setSelected={setSelected} onOpen={(t, m) => setEditing({ t, m, isNew: false })} />}
          {tab === 'timeline' && <TimelineTab hospital={hospital} onOpen={(t, m) => setEditing({ t, m, isNew: false })} />}
          {tab === 'settings' && <SettingsTab hospital={hospital} />}
          {tab === 'preview' && <PreviewTab hospital={hospital} />}
        </div>
      </Card>
      {editing && <MomentEditor hospital={hospital} type={editing.t} moment={editing.m} isNew={editing.isNew} onClose={() => setEditing(null)} />}
    </div>
  );
}

// ── Automatic ────────────────────────────────────────────────────────────────
function AutomaticTab({ types, hospital, selected, setSelected, onOpen, setActive }: {
  types: CardType[]; hospital: string; selected: string[]; setSelected: (v: string[]) => void;
  onOpen: (t: CardType, m: Moment | null) => void; setActive: (ids: string[], on: boolean) => void;
}) {
  const db = useMomentsDb();
  const [brand] = useBrand();
  const [q, setQ] = useState('');
  const [fSource, setFSource] = useState<string[]>([]);
  const [fScreen, setFScreen] = useState<string[]>([]);
  const [fStatus, setFStatus] = useState<string[]>([]);
  const all: Row[] = types.map(t => ({ t, m: db.moments.find(m => m.hospital_id === hospital && m.card_type_id === t.id) ?? null }));
  const screens = (r: Row) => r.m?.platforms ?? r.t.platforms_allowed;
  const rows = all.filter(r => {
    const s = q.trim().toLowerCase();
    if (s && !r.t.name.en.toLowerCase().includes(s) && !title(r).toLowerCase().includes(s) && !r.t.name.ar.includes(q.trim()) && !title(r, 'ar').includes(q.trim())) return false;
    if (fSource.length && !fSource.includes(sourceLabel(r.t.source))) return false;
    if (fScreen.length && !screens(r).some(p => fScreen.includes(platformLabel(p)))) return false;
    if (fStatus.length && !fStatus.includes(r.m?.active ? 'On' : 'Off')) return false;
    return true;
  });
  const { sorted, head } = useSort(rows, { name: r => r.t.name.en, when: r => whenText(r.t), wards: r => wardsText(r.m?.wards ?? []), priority: r => r.m?.priority ?? 'normal', on: r => (r.m?.active ? 1 : 0) });
  const filtered = !!(q || fSource.length || fScreen.length || fStatus.length);
  const ids = sorted.map(r => r.t.id);
  const patch = (r: Row, p: Partial<Moment>) => updateMoments(d => {
    let m = d.moments.find(x => x.hospital_id === hospital && x.card_type_id === r.t.id);
    if (!m) { m = newMoment(r.t, hospital); m.active = false; d.moments.push(m); }
    Object.assign(m, p, { updated_at: nowIso() });
  });
  return (
    <>
      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <SearchBox value={q} onChange={v => { setQ(v); setSelected([]); }} placeholder="Search moments by name..." />
        <div className="flex-1" />
        <MultiSelectDropdown options={['Hospital system (HIS)', 'Prayer times', 'External feed']} selectedValues={fSource} onChange={v => { setFSource(v); setSelected([]); }} placeholder="Source" className="min-w-[150px]" showSelectAll={false} />
        <MultiSelectDropdown options={PLATFORMS.map(p => p.label)} selectedValues={fScreen} onChange={v => { setFScreen(v); setSelected([]); }} placeholder="Screen" className="min-w-[130px]" showSelectAll={false} />
        <MultiSelectDropdown options={['On', 'Off']} selectedValues={fStatus} onChange={v => { setFStatus(v); setSelected([]); }} placeholder="Status" className="min-w-[120px]" showSelectAll={false} />
      </div>
      <div className="bg-white rounded-xl border-2 border-gray-200 overflow-hidden shadow-sm">
        {sorted.length === 0 ? <Empty filtered={filtered} what="automatic moments" /> : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-[#F8FAFC] border-b border-[#E5E7EB]">
                <tr>
                  <th className="py-3 px-4 w-[50px]"><input type="checkbox" className={checkboxCls} aria-label="Select all" checked={selected.length === ids.length && ids.length > 0} onChange={() => setSelected(selected.length === ids.length ? [] : ids)} /></th>
                  <th className={cx(thLeft, 'w-[150px]')}>Preview</th>
                  {head('name', 'Moment')}
                  {head('when', 'When it shows')}
                  {head('wards', 'Wards', thCenter)}
                  <th className={thCenter}>Screens</th>
                  {head('priority', 'Priority', thCenter)}
                  {head('on', 'On', thCenter)}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {sorted.map(r => {
                  const can = (e: string) => r.t.hospital_editable.includes(e as any);
                  return (
                    <tr key={r.t.id} className={rowCls} onClick={() => onOpen(r.t, r.m)}>
                      <td className={tdCls}><input type="checkbox" className={checkboxCls} aria-label="Select" checked={selected.includes(r.t.id)} onClick={e => e.stopPropagation()}
                        onChange={() => setSelected(selected.includes(r.t.id) ? selected.filter(x => x !== r.t.id) : [...selected, r.t.id])} /></td>
                      <td className={tdCls}><Thumb r={r} brand={brand} /></td>
                      <td className={tdCls}>
                        <div className={nameCls}>{r.t.name.en}</div>
                        <div className="text-[12.5px] text-[#5d6678] text-left" dir="rtl">{r.t.name.ar}</div>
                      </td>
                      <td className={cx(tdCls, 'text-[13px] text-[#16274D] max-w-[260px]')}>{whenText(r.t)}</td>
                      <td className={cx(tdCls, 'text-center text-[13px]')}>{wardsText(r.m?.wards ?? [])}</td>
                      <td className={cx(tdCls, 'text-center text-[13px]')}>{screensText(screens(r))}</td>
                      <td className={cx(tdCls, 'text-center')}>
                        {can('priority') ? (
                          <select aria-label="Priority" value={r.m?.priority ?? 'normal'} onClick={e => e.stopPropagation()}
                            onChange={e => { patch(r, { priority: e.target.value as Priority }); toast.success('Updated successfully'); }}
                            className="h-[30px] px-2 border border-gray-300 rounded-lg text-[12.5px] bg-white focus:outline-none focus:border-[#4EBEE3]">
                            {PRIORITIES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                          </select>
                        ) : <span className="text-[13px]">{PRIORITIES.find(p => p.value === (r.m?.priority ?? 'normal'))?.label}</span>}
                      </td>
                      <td className={cx(tdCls, 'text-center')}>
                        <span className="inline-flex" onClick={e => e.stopPropagation()}>
                          <Toggle on={!!r.m?.active} disabled={!can('active')} onClick={() => { setActive([r.t.id], !r.m?.active); toast.success(r.m?.active ? 'Switched off' : 'Switched on'); }} />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

// ── Scheduled ────────────────────────────────────────────────────────────────
function ScheduledTab({ rows: moments, hospital, selected, setSelected, onOpen }: {
  rows: Moment[]; hospital: string; selected: string[]; setSelected: (v: string[]) => void; onOpen: (t: CardType, m: Moment) => void;
}) {
  const db = useMomentsDb();
  const [brand] = useBrand();
  const [q, setQ] = useState('');
  const [fType, setFType] = useState<string[]>([]);
  const [fScreen, setFScreen] = useState<string[]>([]);
  const [fStatus, setFStatus] = useState<string[]>([]);
  const [editingField, setEditingField] = useState<{ id: string; field: 'en' | 'ar' } | null>(null);
  const [editValue, setEditValue] = useState('');
  const editorWasOpen = useRef(false);
  const all: Row[] = moments.map(m => ({ m, t: db.cardTypes.find(t => t.id === m.card_type_id)! })).filter(r => r.t);
  const rows = all.filter(r => {
    const s = q.trim().toLowerCase();
    if (s && !title(r).toLowerCase().includes(s) && !title(r, 'ar').includes(q.trim())) return false;
    if (fType.length && !fType.includes(r.t.name.en)) return false;
    if (fScreen.length && !r.m!.platforms.some(p => fScreen.includes(platformLabel(p)))) return false;
    if (fStatus.length && !fStatus.includes(r.m!.active ? 'On' : 'Off')) return false;
    return true;
  });
  const { sorted, head } = useSort(rows, { name: r => title(r), type: r => r.t.name.en, when: r => r.m!.time ?? '', dates: r => r.m!.start_date ?? '', wards: r => wardsText(r.m!.wards), on: r => (r.m!.active ? 1 : 0) });
  const filtered = !!(q || fType.length || fScreen.length || fStatus.length);
  const ids = sorted.map(r => r.m!.id);
  const patch = (id: string, p: Partial<Moment>) => updateMoments(d => { const m = d.moments.find(x => x.id === id); if (m) Object.assign(m, p, { updated_at: nowIso() }); });

  const startEdit = (r: Row, field: 'en' | 'ar') => { setEditingField({ id: r.m!.id, field }); setEditValue(r.m!.title[field] ?? ''); };
  const cancelEdit = () => setEditingField(null);
  const saveEdit = () => {
    if (!editingField) return;
    const r = all.find(x => x.m!.id === editingField.id); if (!r) return cancelEdit();
    const v = editValue.trim();
    const before = (r.m!.title[editingField.field] ?? '').trim();
    if (editingField.field === 'en' && !v && !r.t.definition.defaults.title.en.trim()) { toast.error('English title is required'); return; }
    setEditingField(null);
    if (v === before) return;
    patch(r.m!.id, { title: { ...r.m!.title, [editingField.field]: v } });
    toast.success('Updated successfully');
  };
  const duplicate = (r: Row) => {
    const copy: Moment = { ...structuredClone(r.m!), id: uid('m'), active: false, title: { ...r.m!.title, en: `${title(r)} (copy)` }, created_by: currentUser(), updated_at: nowIso() };
    updateMoments(d => { d.moments.push(copy); });
    toast.success('Duplicated (switched off)');
  };
  const remove = (r: Row) => { updateMoments(d => { d.moments = d.moments.filter(m => m.id !== r.m!.id); }); toast.success('Moment deleted'); };
  const schedule = (m: Moment) => {
    const days = m.days_of_week ?? [];
    return `${days.length === 7 ? 'Daily' : days.map(x => DAYS[x]).join(', ') || 'No days'} at ${m.time}`;
  };
  const dates = (m: Moment) => (!m.start_date && !m.end_date ? 'Always' : `${m.start_date ?? '…'} – ${m.end_date ?? '…'}`);
  const titleCell = (r: Row, field: 'en' | 'ar') => {
    if (editingField?.id === r.m!.id && editingField.field === field) return (
      <input type="text" value={editValue} dir={field === 'ar' ? 'rtl' : 'ltr'} onChange={e => setEditValue(e.target.value)} onBlur={saveEdit}
        onClick={e => e.stopPropagation()} onKeyDown={e => { if (e.key === 'Enter') saveEdit(); if (e.key === 'Escape') cancelEdit(); }} autoFocus className={cx(inlineInputCls, field === 'ar' && 'text-left')} />
    );
    const v = title(r, field);
    if (field === 'ar' && !v) return (
      <span onClick={e => { e.stopPropagation(); startEdit(r, 'ar'); }} className="inline-flex items-center gap-1.5 text-[12px] text-[#b9770b] cursor-pointer"><AlertTriangle size={13} /> Missing</span>
    );
    return (
      <span onClick={e => { e.stopPropagation(); startEdit(r, field); }} dir={field === 'ar' ? 'rtl' : undefined}
        className={cx('inline-block cursor-pointer hover:text-[#4EBEE3] transition-colors', field === 'en' ? nameCls : 'text-[12.5px] text-[#5d6678]')}>{v}</span>
    );
  };

  return (
    <>
      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <SearchBox value={q} onChange={v => { setQ(v); setSelected([]); }} placeholder="Search moments by title..." />
        <div className="flex-1" />
        <MultiSelectDropdown options={Array.from(new Set(all.map(r => r.t.name.en)))} selectedValues={fType} onChange={v => { setFType(v); setSelected([]); }} placeholder="Card type" className="min-w-[150px]" showSelectAll={false} />
        <MultiSelectDropdown options={PLATFORMS.map(p => p.label)} selectedValues={fScreen} onChange={v => { setFScreen(v); setSelected([]); }} placeholder="Screen" className="min-w-[130px]" showSelectAll={false} />
        <MultiSelectDropdown options={['On', 'Off']} selectedValues={fStatus} onChange={v => { setFStatus(v); setSelected([]); }} placeholder="Status" className="min-w-[120px]" showSelectAll={false} />
      </div>
      <div className="bg-white rounded-xl border-2 border-gray-200 overflow-hidden shadow-sm">
        {sorted.length === 0 ? <Empty filtered={filtered} what="scheduled moments" /> : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-[#F8FAFC] border-b border-[#E5E7EB]">
                <tr>
                  <th className="py-3 px-4 w-[50px]"><input type="checkbox" className={checkboxCls} aria-label="Select all" checked={selected.length === ids.length && ids.length > 0} onChange={() => setSelected(selected.length === ids.length ? [] : ids)} /></th>
                  <th className={cx(thLeft, 'w-[150px]')}>Preview</th>
                  {head('name', 'Moment')}
                  {head('type', 'Card type', thCenter)}
                  {head('when', 'Schedule', thCenter)}
                  {head('dates', 'Dates', thCenter)}
                  {head('wards', 'Wards', thCenter)}
                  <th className={thCenter}>Screens</th>
                  {head('on', 'On', thCenter)}
                  <th className={cx(thCenter, 'w-[96px]')}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {sorted.map(r => (
                  <tr key={r.m!.id} className={rowCls}
                    onMouseDown={() => { editorWasOpen.current = editingField != null; }}
                    onClick={() => { if (editorWasOpen.current) { editorWasOpen.current = false; return; } onOpen(r.t, r.m!); }}>
                    <td className={tdCls}><input type="checkbox" className={checkboxCls} aria-label="Select" checked={selected.includes(r.m!.id)} onClick={e => e.stopPropagation()}
                      onChange={() => setSelected(selected.includes(r.m!.id) ? selected.filter(x => x !== r.m!.id) : [...selected, r.m!.id])} /></td>
                    <td className={tdCls}><Thumb r={r} brand={brand} /></td>
                    <td className={tdCls}><div>{titleCell(r, 'en')}</div><div className="text-left">{titleCell(r, 'ar')}</div></td>
                    <td className={cx(tdCls, 'text-center text-[13px]')}>{r.t.name.en}</td>
                    <td className={cx(tdCls, 'text-center text-[13px]')}>{schedule(r.m!)}<div className="text-[12px] text-[#5d6678]">{r.m!.show_before_min ?? 0} min before · {r.m!.show_for_min ?? 0} min</div></td>
                    <td className={cx(tdCls, 'text-center text-[13px]')}>{dates(r.m!)}</td>
                    <td className={cx(tdCls, 'text-center text-[13px]')}>{wardsText(r.m!.wards)}</td>
                    <td className={cx(tdCls, 'text-center text-[13px]')}>{screensText(r.m!.platforms)}</td>
                    <td className={cx(tdCls, 'text-center')}>
                      <span className="inline-flex" onClick={e => e.stopPropagation()}>
                        <Toggle on={r.m!.active} onClick={() => { patch(r.m!.id, { active: !r.m!.active }); toast.success(r.m!.active ? 'Switched off' : 'Switched on'); }} />
                      </span>
                    </td>
                    <td className={tdCls}>
                      <div className="flex items-center justify-center gap-1">
                        <button onClick={e => { e.stopPropagation(); duplicate(r); }} className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors" title="Duplicate"><Copy size={14} className="text-[#5d6678]" strokeWidth={2} /></button>
                        <button onClick={e => { e.stopPropagation(); remove(r); }} className="p-1.5 hover:bg-red-50 rounded-lg transition-colors" title="Delete"><Trash2 size={14} className="text-red-500" strokeWidth={2} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

// ── Editor (centered popup) ──────────────────────────────────────────────────
function MomentEditor({ hospital, type, moment, isNew, onClose }: { hospital: string; type: CardType | null; moment: Moment | null; isNew: boolean; onClose: () => void }) {
  const db = useMomentsDb();
  const [brand] = useBrand();
  const [t, setT] = useState<CardType | null>(type);
  const [m, setM] = useState<Moment | null>(moment ? structuredClone(moment) : type ? newMoment(type, hospital) : null);
  const ctx = useMemo(() => sampleContext(), []);
  const settings = settingsFor(db, hospital);

  if (!t || !m) {
    const choices = availableTypes(db, hospital).filter(x => x.category === 'scheduled');
    return (
      <Popup title="Add moment" sub="Choose a card" onClose={onClose} width="max-w-[1000px]">
        {choices.length === 0 ? <Empty filtered={false} what="scheduled card types" /> : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {choices.map(c => (
              <button key={c.id} onClick={() => { setT(c); setM(newMoment(c, hospital)); }}
                className="text-left rounded-xl border-2 border-gray-200 hover:border-[#4EBEE3] overflow-hidden transition-colors">
                <div className="bg-[#5E86B0] p-3"><Fit w={CARD_W} h={CARD_H}><MomentCard type={c} lang="ar" platform="tv" brand={brand} ctx={ctx} /></Fit></div>
                <div className="p-3 flex items-center justify-between">
                  <div><div className={nameCls}>{c.name.en}</div><div className="text-[12px] text-[#5d6678]">{whenText(c)}</div></div>
                  <ChevronRight size={18} className="text-[#4EBEE3]" />
                </div>
              </button>
            ))}
          </div>
        )}
      </Popup>
    );
  }

  const can = (e: string) => t.hospital_editable.includes(e as any);
  const set = (fn: (d: Moment) => void) => setM(prev => { const d = structuredClone(prev!); fn(d); return d; });
  const def = t.definition.defaults;
  const scheduled = t.category === 'scheduled';
  const screenOptions = t.platforms_allowed.map(p => ({ value: p, label: platformLabel(p), disabled: p === 'signage' && !settings.signage_allowed, title: p === 'signage' && !settings.signage_allowed ? 'Signage is switched off in Settings' : undefined }));
  const cta = m.cta ?? def.cta;

  const save = () => {
    if (!m.platforms.length) return toast.error('Choose at least one screen.');
    if (!(m.title.en || def.title.en).trim()) return toast.error('Enter the English title.');
    if (scheduled) {
      if (!m.time) return toast.error('Enter the time.');
      if (!(m.days_of_week ?? []).length) return toast.error('Choose at least one day.');
      if (m.start_date && m.end_date && m.start_date > m.end_date) return toast.error('The end date is before the start date.');
    }
    const clean = (x: Partial<Tri>) => Object.fromEntries(Object.entries(x).filter(([, v]) => String(v ?? '').trim())) as Partial<Tri>;
    const next: Moment = { ...m, title: clean(m.title), subtitle: clean(m.subtitle), updated_at: nowIso() };
    updateMoments(d => { const i = d.moments.findIndex(x => x.id === next.id); if (i >= 0) d.moments[i] = next; else d.moments.push(next); });
    toast.success(isNew ? 'Moment added' : 'Moment saved');
    onClose();
  };

  return (
    <Popup title={isNew ? `Add ${t.name.en.toLowerCase()} moment` : title({ t, m }) || t.name.en} sub={whenText(t, m)} onClose={onClose}
      footer={<><Btn onClick={onClose}>Cancel</Btn><Btn variant="primary" onClick={save}>Save</Btn></>}>
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-6 items-start">
        <div className="space-y-4">
          {can('active') && (
            <div className="flex items-center gap-3"><Toggle on={m.active} onClick={() => set(d => { d.active = !d.active; })} /><span className="text-[13.5px] text-[#16274D]">{m.active ? 'On — shows on screens' : 'Off'}</span></div>
          )}
          {(can('title') || can('subtitle') || can('image') || can('cta')) && (
            <Section title="Content" right={<Tokens />}>
              {can('title') && <Field label="Title"><TriInput value={m.title} placeholder={def.title} onChange={v => set(d => { d.title = v; })} /></Field>}
              {can('subtitle') && <Field label="Subtitle"><TriInput multiline value={m.subtitle} placeholder={def.subtitle} onChange={v => set(d => { d.subtitle = v; })} /></Field>}
              {can('image') && (t.layout === 'image-full-dark' || t.layout === 'image-left-gradient') && (
                <Field label="Image"><ImageField value={m.image_url ?? ''} fallback={def.image} onChange={v => set(d => { d.image_url = v || null; })} /></Field>
              )}
              {can('cta') && (
                <Field label="Action">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Segmented value={cta.type === 'url' ? 'screen' : cta.type} onChange={v => set(d => { d.cta = v === 'none' ? { type: 'none', target: '', label: tri() } : { ...(d.cta ?? def.cta), type: 'screen', target: (d.cta ?? def.cta).target || 'my-stay' }; })}
                        options={[{ value: 'none', label: 'None' }, { value: 'screen', label: 'Open screen' }]} />
                      {cta.type !== 'none' && <div className="w-[200px]"><Select value={cta.target} onChange={v => set(d => { d.cta = { ...(d.cta ?? def.cta), target: v }; })} options={CTA_TARGETS} /></div>}
                    </div>
                    {cta.type !== 'none' && <TriInput value={cta.label} placeholder={def.cta.label} onChange={v => set(d => { d.cta = { ...(d.cta ?? def.cta), label: { ...(d.cta ?? def.cta).label, ...v } as Tri }; })} />}
                  </div>
                </Field>
              )}
            </Section>
          )}
          {scheduled && can('schedule') && (
            <Section title="Schedule">
              <div className="grid grid-cols-4 gap-3">
                <Field label="Time"><input type="time" className={inputCls} value={m.time ?? ''} onChange={e => set(d => { d.time = e.target.value; })} /></Field>
                <Field label="Min before"><input type="number" min={0} className={inputCls} value={m.show_before_min ?? 0} onChange={e => set(d => { d.show_before_min = Math.max(0, +e.target.value); })} /></Field>
                <Field label="Min shown"><input type="number" min={1} className={inputCls} value={m.show_for_min ?? settings.default_show_for_min} onChange={e => set(d => { d.show_for_min = Math.max(1, +e.target.value); })} /></Field>
                <Field label="Max per day"><input type="number" min={1} className={inputCls} value={m.max_per_day ?? 1} onChange={e => set(d => { d.max_per_day = Math.max(1, +e.target.value); })} /></Field>
              </div>
              <Field label="Days"><Chips options={DAYS.map((x, i) => ({ value: i, label: x }))} value={m.days_of_week ?? []} onChange={v => set(d => { d.days_of_week = [...v].sort(); })} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Start date"><input type="date" className={inputCls} value={m.start_date ?? ''} onChange={e => set(d => { d.start_date = e.target.value || null; })} /></Field>
                <Field label="End date"><input type="date" className={inputCls} value={m.end_date ?? ''} onChange={e => set(d => { d.end_date = e.target.value || null; })} /></Field>
              </div>
            </Section>
          )}
          <Section title="Where">
            {can('platforms') && <Field label="Screens"><Chips options={screenOptions} value={m.platforms} onChange={(v: Platform[]) => set(d => { d.platforms = v; })} /></Field>}
            {can('wards') && <Field label="Wards (none selected = all wards)"><Chips options={WARDS.map(w => ({ value: w, label: w }))} value={m.wards} onChange={v => set(d => { d.wards = v; })} /></Field>}
            {can('priority') && <Field label="Priority"><Segmented value={m.priority} onChange={v => set(d => { d.priority = v; })} options={PRIORITIES} /></Field>}
          </Section>
        </div>
        <div className="lg:sticky lg:top-0">
          <PreviewPanel type={t} moment={m} ctx={ctx} hospital={hospitalName(hospital)} platforms={m.platforms.length ? m.platforms : t.platforms_allowed} initialPlatform="tv" />
        </div>
      </div>
    </Popup>
  );
}

// ── Settings ─────────────────────────────────────────────────────────────────
// ── Timeline ─────────────────────────────────────────────────────────────────
const toMin = (s: string) => { const [h, m] = (s || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const hhmm = (n: number) => { const v = ((n % 1440) + 1440) % 1440; return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`; };
/** A window as one or two [from, to) spans inside a day; wraps past midnight. */
const spans = (from: number, to: number): [number, number][] => {
  const a = ((from % 1440) + 1440) % 1440, len = Math.max(1, to - from);
  return a + len <= 1440 ? [[a, a + len]] : [[a, 1440], [0, a + len - 1440]];
};

function TimelineTab({ hospital, onOpen }: { hospital: string; onOpen: (t: CardType, m: Moment | null) => void }) {
  const db = useMomentsDb();
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const [date, setDate] = useState(today);
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick(n => n + 1), 60_000); return () => clearInterval(id); }, []);
  const s = settingsFor(db, hospital);
  const day = new Date(date + 'T00:00:00').getDay();
  const types = availableTypes(db, hospital);
  const nowMin = now.getHours() * 60 + now.getMinutes();

  type TRow = { key: string; t: CardType; m: Moment | null; name: string; sub: string; bars: [number, number][]; on: boolean };
  const rows: TRow[] = [];
  types.forEach(t => {
    const ms = db.moments.filter(m => m.hospital_id === hospital && m.card_type_id === t.id);
    const list: (Moment | null)[] = t.category === 'automatic' ? [ms[0] ?? null] : ms;
    list.forEach(m => {
      const name = m?.title?.en || t.name.en;
      const on = !!m?.active;
      let bars: [number, number][] = [];
      let sub = '';
      if (t.source === 'adhan-api') {
        const p = t.definition.prayer;
        const before = m?.show_before_min ?? p?.show_before_min ?? 0;
        const dur = m?.show_for_min ?? p?.show_for_min ?? s.default_show_for_min;
        const chosen = PRAYERS.filter(x => !p?.prayers?.length || p.prayers.includes(x.key));
        chosen.forEach(x => bars.push(...spans(toMin(x.at) - before, toMin(x.at) + dur)));
        sub = chosen.map(x => `${x.name.en} ${x.at}`).join(' · ');
      } else if (t.source === 'his') {
        sub = whenText(t);
      } else if (t.source === 'external-feed') {
        sub = 'When the feed has an item';
      } else {
        const tm = t.definition.timing;
        const days = m?.days_of_week ?? tm?.days_of_week ?? [];
        const inDates = (!m?.start_date || date >= m.start_date) && (!m?.end_date || date <= m.end_date);
        if (!inDates || (days.length && !days.includes(day))) sub = 'Not on this day';
        else {
          const at = toMin(m?.time ?? tm?.time ?? '09:00');
          const before = m?.show_before_min ?? tm?.show_before_min ?? 0;
          const dur = m?.show_for_min ?? tm?.show_for_min ?? s.default_show_for_min;
          bars = spans(at - before, at + dur);
          sub = `${hhmm(at - before)} – ${hhmm(at + dur)}`;
        }
      }
      rows.push({ key: m?.id ?? t.id, t, m, name, sub, bars, on });
    });
  });
  rows.sort((a, b) => (a.bars[0]?.[0] ?? 9999) - (b.bars[0]?.[0] ?? 9999) || a.name.localeCompare(b.name));
  const qs = toMin(s.quiet_hours_start);
  const quiet = spans(qs, qs + (((toMin(s.quiet_hours_end) - qs) + 1440) % 1440 || 1440));
  const pct = (n: number) => `${(n / 1440) * 100}%`;
  const hours = [0, 3, 6, 9, 12, 15, 18, 21];
  const label = (h: number) => `${h % 12 || 12}${h < 12 ? 'a' : 'p'}`;

  return (
    <div>
      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <input type="date" value={date} onChange={e => setDate(e.target.value || today)} className={cx(inputCls, 'max-w-[180px]')} />
        <div className="flex-1" />
        <span className="inline-flex items-center gap-1.5 text-[12px] text-[#5d6678]"><span className="w-3 h-3 rounded-sm bg-[#4EBEE3]" />On screen</span>
        <span className="inline-flex items-center gap-1.5 text-[12px] text-[#5d6678]"><span className="w-3 h-3 rounded-sm bg-[#E2E8F0]" />Quiet hours {s.quiet_hours_start}–{s.quiet_hours_end}</span>
        {date === today && <span className="inline-flex items-center gap-1.5 text-[12px] text-[#5d6678]"><span className="w-0.5 h-3 bg-[#EF4444]" />Now</span>}
      </div>
      <div className="bg-white rounded-xl border-2 border-gray-200 overflow-hidden shadow-sm">
        {rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-14 px-5">
            <div className="font-semibold text-[#16274D]">No moments yet</div>
            <div className="text-[13px] text-[#5d6678] mt-1">Switch on an automatic moment or add a scheduled one.</div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <div className="min-w-[900px]">
              <div className="flex bg-[#F8FAFC] border-b border-[#E5E7EB]">
                <div className="w-[260px] shrink-0 py-3 px-4 text-[12px] font-semibold text-[#16274D]">Moment</div>
                <div className="flex-1 relative h-[42px] mr-6">
                  {hours.map(h => <span key={h} className="absolute top-3 text-[12px] font-semibold text-[#16274D] -translate-x-1/2" style={{ left: pct(h * 60) }}>{label(h)}</span>)}
                </div>
              </div>
              <div className="divide-y divide-[#E5E7EB]">
                {rows.map(r => (
                  <div key={r.key} onClick={() => onOpen(r.t, r.m)} className={cx('flex items-center hover:bg-[#F8FAFC] transition-colors cursor-pointer', !r.on && 'opacity-50')}>
                    <div className="w-[260px] shrink-0 py-3 px-4 min-w-0">
                      <div className="font-medium text-[#19233a] text-[13.5px] truncate">{r.name}{!r.on && <span className="ml-2 text-[11px] text-[#9099ab]">Off</span>}</div>
                      <div className="text-[12px] text-[#6B7280] truncate">{r.sub}</div>
                    </div>
                    <div className="flex-1 relative h-[44px] mr-6">
                      {quiet.map(([a, b], i) => <div key={'q' + i} className="absolute inset-y-0 bg-[#E2E8F0]/60" style={{ left: pct(a), width: pct(b - a) }} />)}
                      {hours.map(h => <div key={h} className="absolute inset-y-0 border-l border-[#EEF0F4]" style={{ left: pct(h * 60) }} />)}
                      {r.bars.map(([a, b], i) => <div key={i} className="absolute top-3 bottom-3 rounded bg-[#4EBEE3]" style={{ left: pct(a), width: `max(3px, ${pct(b - a)})` }} title={`${hhmm(a)} – ${hhmm(b)}`} />)}
                      {date === today && <div className="absolute inset-y-0 w-0.5 bg-[#EF4444]" style={{ left: pct(nowMin) }} />}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function SettingsTab({ hospital }: { hospital: string }) {
  const db = useMomentsDb();
  const [s, setS] = useState<MomentSettings>(() => settingsFor(db, hospital));
  const save = () => {
    if (Number.isNaN(+s.lat) || Math.abs(+s.lat) > 90 || Number.isNaN(+s.lng) || Math.abs(+s.lng) > 180) return toast.error('Enter a valid latitude and longitude.');
    updateMoments(d => { const i = d.settings.findIndex(x => x.hospital_id === hospital); const v = { ...s, lat: +s.lat, lng: +s.lng }; if (i >= 0) d.settings[i] = v; else d.settings.push(v); });
    toast.success('Settings saved');
  };
  return (
    <div className="max-w-3xl space-y-4">
      <Section title="Prayer times (Adhan)">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Field label="City"><input className={inputCls} value={s.adhan_city} onChange={e => setS({ ...s, adhan_city: e.target.value })} /></Field>
          <Field label="Latitude"><input className={inputCls} value={s.lat} onChange={e => setS({ ...s, lat: e.target.value as any })} /></Field>
          <Field label="Longitude"><input className={inputCls} value={s.lng} onChange={e => setS({ ...s, lng: e.target.value as any })} /></Field>
          <Field label="Method"><Select value={s.adhan_method} onChange={v => setS({ ...s, adhan_method: v })}
            options={['Umm al-Qura', 'Muslim World League', 'Egyptian', 'ISNA', 'Karachi', 'Dubai'].map(x => ({ value: x, label: x }))} /></Field>
        </div>
      </Section>
      <Section title="Screens">
        <div className="grid grid-cols-3 gap-3">
          <Field label="Quiet hours from"><input type="time" className={inputCls} value={s.quiet_hours_start} onChange={e => setS({ ...s, quiet_hours_start: e.target.value })} /></Field>
          <Field label="Quiet hours until"><input type="time" className={inputCls} value={s.quiet_hours_end} onChange={e => setS({ ...s, quiet_hours_end: e.target.value })} /></Field>
          <Field label="Default minutes shown"><input type="number" min={1} className={inputCls} value={s.default_show_for_min} onChange={e => setS({ ...s, default_show_for_min: Math.max(1, +e.target.value) })} /></Field>
        </div>
        <div className="flex items-center gap-3"><Toggle on={s.signage_allowed} onClick={() => setS({ ...s, signage_allowed: !s.signage_allowed })} /><span className="text-[13.5px] text-[#16274D]">Show moments on signage</span></div>
      </Section>
      <div className="flex justify-end"><Btn variant="primary" onClick={save}>Save settings</Btn></div>
    </div>
  );
}

// ── Preview (simulator) ──────────────────────────────────────────────────────
const SITUATIONS = [
  { code: 'A01', label: 'Admitted' },
  { code: 'A16', label: 'Discharge planned' },
  { code: 'A13', label: 'Discharge cancelled' },
  { code: 'A03', label: 'Discharged' },
];

function PreviewTab({ hospital }: { hospital: string }) {
  const db = useMomentsDb();
  const [brand, setBrand] = useBrand();
  const journey = db.cardTypes.find(t => t.layout === 'journey-stepper');
  const now = new Date();
  const [s, setS] = useState<SimState>({
    platform: 'tv', lang: 'ar', time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, day: now.getDay(),
    ward: WARDS[0], patientClass: 'IP', events: ['A01', 'A16'], journeyStep: null, dismissed: [],
  });
  const [index, setIndex] = useState(0);
  const outcomes = simulate(db, hospital, s);
  const shown = outcomes.filter(o => o.show);
  const cur = shown[Math.min(index, Math.max(0, shown.length - 1))];
  const ctx = simContext(sampleContext(), s, db);
  const [hh, mm] = s.time.split(':').map(Number);
  ctx.now = new Date(); ctx.now.setHours(hh || 0, mm || 0);

  useEffect(() => { setIndex(0); }, [s]);
  useEffect(() => {
    if (shown.length < 2) return;
    const t = setInterval(() => setIndex(i => (i + 1) % shown.length), 15000);
    return () => clearInterval(t);
  }, [shown.length]);

  const ok = () => {
    if (!cur) return;
    setS(p => ({ ...p, dismissed: [...p.dismissed, cur.moment.id] }));
    toast.success(`OK pressed — “${cur.type.name.en}” dismissed for this patient`);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[300px_minmax(0,1fr)] gap-5 items-start">
      <div className="space-y-3">
        <Section title="Screen">
          <Segmented value={s.platform} onChange={v => setS({ ...s, platform: v })} options={PLATFORMS.map(p => ({ value: p.value, label: p.label }))} />
          <Segmented value={s.lang} onChange={v => setS({ ...s, lang: v })} options={[{ value: 'en', label: 'English' }, { value: 'ar', label: 'Arabic' }]} />
          <div className="grid grid-cols-2 gap-2">
            <Field label="Time"><input type="time" className={inputCls} value={s.time} onChange={e => setS({ ...s, time: e.target.value || '00:00' })} /></Field>
            <Field label="Day"><Select value={String(s.day)} onChange={v => setS({ ...s, day: +v })} options={DAYS.map((d, i) => ({ value: String(i), label: d }))} /></Field>
          </div>
          <Field label="Ward"><Select value={s.ward} onChange={v => setS({ ...s, ward: v })} options={WARDS.map(w => ({ value: w, label: w }))} /></Field>
          <div className="flex items-center gap-1.5" aria-label="Brand colour">
            {['#E21F26', '#4EBEE3', '#0E7C66', '#16274D', '#8A5CF6'].map(c => (
              <button key={c} type="button" title={`Brand ${c}`} onClick={() => setBrand(c)} className={cx('w-5 h-5 rounded-full ring-offset-1', brand === c ? 'ring-2 ring-[#16274D]' : 'ring-1 ring-black/10')} style={{ background: c }} />
            ))}
          </div>
        </Section>
        <Section title="Patient">
          <Field label="Patient type"><Select value={s.patientClass} onChange={v => setS({ ...s, patientClass: v })} options={[{ value: 'IP', label: 'Inpatient' }, { value: 'OP', label: 'Outpatient' }, { value: 'ER', label: 'Emergency' }]} /></Field>
          <Field label="Situation"><Chips options={SITUATIONS.map(x => ({ value: x.code, label: x.label }))} value={s.events} onChange={v => setS({ ...s, events: v })} /></Field>
          {journey && (
            <Field label="Surgery journey">
              <Select value={s.journeyStep ?? ''} onChange={v => setS({ ...s, journeyStep: v || null })}
                options={[{ value: '', label: 'Not on a journey' }, ...(journey.definition.steps ?? []).map(x => ({ value: x.key, label: x.label.en }))]} />
            </Field>
          )}
          {s.dismissed.length > 0 && <Btn onClick={() => setS({ ...s, dismissed: [] })}>Reset OK presses ({s.dismissed.length})</Btn>}
        </Section>
      </div>
      <div className="space-y-4 min-w-0">
        <ScreenPreview platform={s.platform} lang={s.lang} brand={brand} ctx={ctx} hospital={hospitalName(hospital)} count={shown.length} index={Math.min(index, shown.length - 1)}
          onCard={s.platform === 'signage' ? undefined : ok}
          card={cur ? <MomentCard type={cur.type} moment={cur.moment} lang={s.lang} platform={s.platform} brand={brand} ctx={ctx} /> : null} />
        <div className="bg-white rounded-xl border-2 border-gray-200 overflow-hidden shadow-sm">
          <table className="w-full">
            <thead className="bg-[#F8FAFC] border-b border-[#E5E7EB]">
              <tr><th className={thLeft}>Moment</th><th className={thCenter}>On screen</th><th className={thLeft}>Why</th></tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {outcomes.map(o => {
                const pos = shown.indexOf(o);
                const on = pos >= 0 && pos === Math.min(index, shown.length - 1);
                return (
                  <tr key={o.moment.id} className={cx(on && 'bg-[#4EBEE3]/5')}>
                    <td className={tdCls}><div className={nameCls}>{o.type.category === 'automatic' ? o.type.name.en : (o.moment.title.en || o.type.definition.defaults.title.en)}</div><div className="text-[12px] text-[#5d6678]">{o.type.category === 'automatic' ? sourceLabel(o.type.source) : o.type.name.en}</div></td>
                    <td className={cx(tdCls, 'text-center')}>
                      {pos >= 0
                        ? <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11.5px] font-medium bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">{on ? 'Showing' : 'Queued'}</span>
                        : <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11.5px] font-medium bg-gray-100 text-gray-600 ring-1 ring-gray-200">Not shown</span>}
                    </td>
                    <td className={cx(tdCls, 'text-[13px] text-[#16274D]')}>{o.reason}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
