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
import { DAYS, DEFAULT_ROTATION, LAYOUTS, TIMED_NAME, isTimed, pickImage, PLATFORMS, PRAYERS, PRIORITIES, WARDS, platformLabel, sampleContext, setTimeRange, sourceLabel, timeRange, timeRangeError, tri, whenText } from '../../moments/catalog';
import { Chips, Field, ImageField, ImagesField, PreviewPanel, Section, Segmented, Select, Tokens, TriInput, cx, inputCls, momentColor, CardColorPicker, CtaEditor, TimeRange, VideoField, BoxCheck, ParamInput } from '../../moments/fields';
import { conditionError } from '../../moments/condition';
import { DayTimeline, TimedImagesField, TimedImagesPreview, newSlot, slotsError } from '../../moments/TimedImages';
import { inDates, simContext, simulate, slotMinutes, type SimState } from '../../moments/resolve';
import { availableTypes, currentHospitalId, currentUser, newMoment, settingsFor, uid, updateMoments, useMomentsDb } from '../../moments/store';
import { usePublishState } from '../../moments/publish';
import { screenPlan, type PlanCard } from '../../moments/plan';
import { useTabletFields } from '../../usage/overrides';
import { apiTime, refreshIfStale } from '../../moments/apis';
import { byGroup } from '../../admin/pages/MomentsCreatorPage';
import type {CardLayout, CardType, Lang, Moment, MomentSettings, Platform, Priority, StaffMember, Tri } from '../../moments/types';
import { groupNameOf, groupOf } from '../../services/deviceGroups';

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
/** Names of the device groups a moment is limited to; none = every screen. */
const groupsText = (ids: string[] | undefined) => {
  const names = (ids ?? []).map(id => getAdminDb().groups.find(g => g.id === id)?.name).filter(Boolean);
  return names.length ? names.join(', ') : 'All screens';
};
const title = (r: Row, lang: Lang = 'en') => (r.m?.title?.[lang] || r.t.definition.defaults.title[lang] || '').trim();

function Thumb({ r }: { r: Row }) {
  const ctx = useMemo(() => sampleContext(), []);
  return (
    <div className="rounded-md overflow-hidden bg-[#5E86B0] p-[3px] inline-block">
      <Scaled w={CARD_W} h={CARD_H} width={124}><MomentCard type={r.t} moment={r.m} lang="ar" platform="tv" brand={momentColor(r.m?.color)} ctx={ctx} /></Scaled>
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
  const [editing, setEditing] = useState<{ t: CardType | null; m: Moment | null; isNew: boolean; at?: At } | null>(null);
  const [rotationOpen, setRotationOpen] = useState(false);
  /** New card: the admin Card list's editor, with the source fixed to Recurring (see CardTypeEditor's hospital mode). */
  const addAt = (at: At) => setEditing({ t: null, m: null, isNew: true, at });
  const types = availableTypes(db, hospital);
  const auto = types.filter(t => t.category === 'automatic');
  const saved = db.moments.filter(m => m.hospital_id === hospital && types.some(t => t.id === m.card_type_id && t.category === 'scheduled'));
  /** Scheduled cards CareInn made show here before the hospital touches them; saving one keeps it. */
  const sched = [...saved, ...types.filter(t => t.category === 'scheduled' && !t.hospital_id && !saved.some(m => m.card_type_id === t.id)).map(t => newMoment(t, hospital))];
  const open = (t: CardType, m: Moment | null) => setEditing({ t, m, isNew: !m || !db.moments.some(x => x.id === m.id) });
  const pub = usePublishState();
  useEffect(() => { refreshIfStale(db.apis ?? []); }, []); // eslint-disable-line react-hooks/exhaustive-deps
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
            <Btn onClick={() => setRotationOpen(true)}>Rotation</Btn>
            {tab === 'scheduled' && <Btn variant="primary" onClick={() => setEditing({ t: null, m: null, isNew: true })}>+ Add moment</Btn>}
          </div>
        </div>
        <PillTabs className="mb-1" activeTab={tab} onChange={switchTab} tabs={[
          { id: 'automatic', label: 'Automatic moments' }, { id: 'scheduled', label: 'Schedule moments' }, { id: 'screen', label: 'Screen schedule' }, { id: 'preview', label: 'Preview' },
        ]} />
        <div className="p-5">
          {tab === 'automatic' && <AutomaticTab types={auto} hospital={hospital} selected={selected} setSelected={setSelected} onOpen={(t, m) => setEditing({ t, m, isNew: false })} setActive={setActive} />}
          {tab === 'scheduled' && <ScheduledTab rows={sched} hospital={hospital} selected={selected} setSelected={setSelected} onOpen={open} onOpenAny={open} onAdd={addAt} />}
          {tab === 'screen' && <ScreenScheduleTab hospital={hospital} onOpen={open} />}
          {tab === 'preview' && <PreviewTab hospital={hospital} />}
        </div>
      </Card>
      {rotationOpen && <RotationPopup hospital={hospital} onClose={() => setRotationOpen(false)} />}
      {editing && <MomentEditor hospital={hospital} type={editing.t} moment={editing.m} isNew={editing.isNew} at={editing.at} onClose={() => setEditing(null)} />}
    </div>
  );
}

/** How long each priority's card stays on screen before the next. Saving updates the terminals right away. */
function RotationPopup({ hospital, onClose }: { hospital: string; onClose: () => void }) {
  const db = useMomentsDb();
  const current = settingsFor(db, hospital);
  const rotation = { ...DEFAULT_ROTATION, ...current.rotation };
  const quietOn = current.quiet_hours_on !== false;
  const setQuiet = (fn: (s: MomentSettings) => void) => updateMoments(d => {
    let s = d.settings.find(x => x.hospital_id === hospital);
    if (!s) { s = settingsFor(d, hospital); d.settings.push(s); }
    fn(s);
  });
  const options = [{ value: 'always', label: 'Always on' }, ...[1, 2, 3, 5, 10].map(n => ({ value: String(n), label: `${n} min` }))];
  const set = (p: Priority, v: string) => updateMoments(d => {
    let s = d.settings.find(x => x.hospital_id === hospital);
    if (!s) { s = settingsFor(d, hospital); d.settings.push(s); }
    s.rotation = { ...DEFAULT_ROTATION, ...s.rotation, [p]: v === 'always' ? 'always' : Number(v) };
  });
  return (
    <Popup title="Rotation" sub="How long a moment of each priority stays on screen, and the quiet hours when none show" onClose={onClose} width="max-w-[520px]"
      footer={<Btn variant="primary" onClick={onClose}>Done</Btn>}>
      <div className="flex flex-col gap-3">
        {PRIORITIES.map(p => (
          <div key={p.value} className="flex items-center justify-between gap-4">
            <span className="text-[14px] font-medium text-[#19233a]">{p.label}</span>
            <div className="w-[180px]"><Select value={String(rotation[p.value])} onChange={v => set(p.value, v)} options={options} /></div>
          </div>
        ))}
        <p className="text-[12.5px] text-[#6B7280]">Always on keeps that moment on screen while it is due; other moments wait until it ends. A moment that has just started always shows first, for its own time.</p>
        <div className={cx('mt-2 space-y-3', quietOn && 'rounded-lg border-2 border-[#4EBEE3]/40 p-3')}>
          <label className="flex items-center gap-3 text-[14px] font-medium text-[#19233a]">
            <Toggle on={quietOn} onClick={() => setQuiet(s => { s.quiet_hours_on = !quietOn; })} />
            Quiet hours {quietOn ? '' : <span className="text-[12.5px] font-normal text-[#6B7280]">· off, moments show all night</span>}
          </label>
          {quietOn && (
            <TimeRange value={{ start: current.quiet_hours_start, end: current.quiet_hours_end }}
              onChange={(start, end) => setQuiet(s => { s.quiet_hours_start = start; s.quiet_hours_end = end; })} />
          )}
          {quietOn && <p className="text-[12.5px] text-[#6B7280]">No moments and no chime on screens from {current.quiet_hours_start} to {current.quiet_hours_end}.</p>}
        </div>
      </div>
    </Popup>
  );
}

// ── Automatic ────────────────────────────────────────────────────────────────
function AutomaticTab({ types, hospital, selected, setSelected, onOpen, setActive }: {
  types: CardType[]; hospital: string; selected: string[]; setSelected: (v: string[]) => void;
  onOpen: (t: CardType, m: Moment | null) => void; setActive: (ids: string[], on: boolean) => void;
}) {
  const db = useMomentsDb();
  const [q, setQ] = useState('');
  const [fSource, setFSource] = useState<string[]>([]);
  const [fScreen, setFScreen] = useState<string[]>([]);
  const [fStatus, setFStatus] = useState<string[]>([]);
  const all: Row[] = byGroup(types).map(t => ({ t, m: db.moments.find(m => m.hospital_id === hospital && m.card_type_id === t.id) ?? null }));
  const screens = (r: Row) => r.m?.platforms ?? r.t.platforms_allowed;
  const rows = all.filter(r => {
    const s = q.trim().toLowerCase();
    if (s && !r.t.name.en.toLowerCase().includes(s) && !title(r).toLowerCase().includes(s) && !r.t.name.ar.includes(q.trim()) && !title(r, 'ar').includes(q.trim())) return false;
    if (fSource.length && !fSource.includes(sourceLabel(r.t.source))) return false;
    if (fScreen.length && !screens(r).some(p => fScreen.includes(platformLabel(p)))) return false;
    if (fStatus.length && !fStatus.includes(r.m?.active ? 'On' : 'Off')) return false;
    return true;
  });
  const { sorted, head } = useSort(rows, { name: r => r.t.name.en, when: r => whenText(r.t), wards: r => groupsText(r.m?.groups), priority: r => r.m?.priority ?? 'normal', on: r => (r.m?.active ? 1 : 0) });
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
                  {head('wards', 'Groups', thCenter)}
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
                      <td className={tdCls}><Thumb r={r} /></td>
                      <td className={tdCls}>
                        <div className={nameCls}>{r.t.name.en}{r.t.group && <span className="ml-2 align-middle px-2 py-0.5 rounded-full bg-[#16274D]/8 text-[11px] font-medium text-[#16274D]">{r.t.group}</span>}</div>
                        <div className="text-[12.5px] text-[#5d6678] text-left" dir="rtl">{r.t.name.ar}</div>
                      </td>
                      <td className={cx(tdCls, 'text-[13px] text-[#16274D] max-w-[260px]')}>{whenText(r.t)}</td>
                      <td className={cx(tdCls, 'text-center text-[13px]')}>{groupsText(r.m?.groups)}</td>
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
function ScheduledTab({ rows: moments, hospital, selected, setSelected, onOpen, onOpenAny, onAdd }: {
  rows: Moment[]; hospital: string; selected: string[]; setSelected: (v: string[]) => void; onOpen: (t: CardType, m: Moment) => void; onOpenAny: (t: CardType, m: Moment | null) => void; onAdd: (at: At) => void;
}) {
  const [view, setView] = useState<'list' | CalView>('day');
  return (
    <>
      <div className="mb-4"><Segmented value={view} onChange={setView} options={[{ value: 'list', label: 'List' }, { value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} /></div>
      {view === 'list'
        ? <ScheduledList rows={moments} hospital={hospital} selected={selected} setSelected={setSelected} onOpen={onOpen} />
        : <Calendar hospital={hospital} view={view} onView={setView} onOpen={onOpenAny} onAdd={onAdd} />}
    </>
  );
}

function ScheduledList({ rows: moments, hospital, selected, setSelected, onOpen }: {
  rows: Moment[]; hospital: string; selected: string[]; setSelected: (v: string[]) => void; onOpen: (t: CardType, m: Moment) => void;
}) {
  const db = useMomentsDb();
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
    if (s && !title(r).toLowerCase().includes(s) && !title(r, 'ar').includes(q.trim()) && !r.t.group?.toLowerCase().includes(s)) return false;
    if (fType.length && !fType.includes(r.t.name.en)) return false;
    if (fScreen.length && !r.m!.platforms.some(p => fScreen.includes(platformLabel(p)))) return false;
    if (fStatus.length && !fStatus.includes(r.m!.active ? 'On' : 'Off')) return false;
    return true;
  });
  const { sorted, head } = useSort(rows, { name: r => title(r), type: r => r.t.name.en, when: r => r.m!.time ?? '', dates: r => r.m!.start_date ?? '', wards: r => groupsText(r.m!.groups), on: r => (r.m!.active ? 1 : 0) });
  const filtered = !!(q || fType.length || fScreen.length || fStatus.length);
  const ids = sorted.map(r => r.m!.id);
  const patch = (id: string, p: Partial<Moment>) => updateMoments(d => {
    let m = d.moments.find(x => x.id === id);
    if (!m) { const r = all.find(x => x.m!.id === id); if (r) { m = structuredClone(r.m!); d.moments.push(m); } }
    if (m) Object.assign(m, p, { updated_at: nowIso() });
  });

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
    if (updateMoments(d => { d.moments.push(copy); })) toast.success('Duplicated (switched off)');
  };
  const remove = (r: Row) => { updateMoments(d => { d.moments = d.moments.filter(m => m.id !== r.m!.id); }); toast.success('Moment deleted'); };
  const schedule = (m: Moment, t: CardType) => {
    if (isTimed(t.layout)) return whenText(t, m);
    return (m.days_of_week ?? []).length ? whenText(t, m) : 'No days';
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
                  {head('wards', 'Groups', thCenter)}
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
                    <td className={tdCls}><Thumb r={r} /></td>
                    <td className={tdCls}><div>{titleCell(r, 'en')}{r.t.group && <span className="ml-2 align-middle px-2 py-0.5 rounded-full bg-[#16274D]/8 text-[11px] font-medium text-[#16274D]">{r.t.group}</span>}</div><div className="text-left">{titleCell(r, 'ar')}</div></td>
                    <td className={cx(tdCls, 'text-center text-[13px]')}>{r.t.name.en}</td>
                    <td className={cx(tdCls, 'text-center text-[13px]')}>{isTimed(r.t.layout) && r.m!.slots?.length ? <DayTimeline mini slots={r.m!.slots} minute={v => slotMinutes(v, r.m!.hospital_id, ymd(new Date()))} /> : schedule(r.m!, r.t)}</td>
                    <td className={cx(tdCls, 'text-center text-[13px]')}>{dates(r.m!)}</td>
                    <td className={cx(tdCls, 'text-center text-[13px]')}>{groupsText(r.m!.groups)}</td>
                    <td className={cx(tdCls, 'text-center text-[13px]')}>{screensText(r.m!.platforms)}</td>
                    <td className={cx(tdCls, 'text-center')}>
                      <span className="inline-flex" onClick={e => e.stopPropagation()}>
                        <Toggle on={r.m!.active} onClick={() => { if (!r.m!.active && isTimed(r.t.layout) && slotsError(r.m!.slots)) { toast.error('Add its images first.'); onOpen(r.t, r.m!); return; } patch(r.m!.id, { active: !r.m!.active }); toast.success(r.m!.active ? 'Switched off' : 'Switched on'); }} />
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
function MomentEditor({ hospital, type, moment, isNew, at, onClose }: { hospital: string; type: CardType | null; moment: Moment | null; isNew: boolean; at?: At; onClose: () => void }) {
  const db = useMomentsDb();
  /** A new moment, placed on the date and time picked in the calendar. */
  const fresh = (c: CardType) => {
    const n = newMoment(c, hospital);
    if (at) { n.show_before_min = 0; n.show_for_min = 60; n.time = at.time; n.start_date = at.date; n.end_date = at.date; n.days_of_week = [new Date(at.date + 'T00:00:00').getDay()]; }
    if (isTimed(c.layout) && !n.slots?.length) n.slots = [at ? newSlot(at.time, hhmm(toMin(at.time) + 60)) : newSlot()];
    return n;
  };
  const [t, setT] = useState<CardType | null>(type);
  const [m, setM] = useState<Moment | null>(moment ? structuredClone(moment) : type ? fresh(type) : null);
  const ctx = useMemo(() => sampleContext(), []);
  const settings = settingsFor(db, hospital);
  const [slot, setSlot] = useState<string | undefined>();

  if (!t || !m) {
    const usable = (l: CardLayout) => !l.standard;
    const saved = db.layouts.filter(l => usable(l) && l.hospital_use !== false);
    /** Every built-in look is offered, even one no admin card uses yet; the hospital's moment on it is always Recurring. */
    const own = [...saved, ...LAYOUTS.filter(x => x.value !== 'designed' && usable({ layout: x.value } as CardLayout)
      && !db.layouts.some(l => !l.standard && l.layout === x.value))
      .map(x => ({ id: `cl-${x.value}`, name: x.label, layout: x.value, updated_at: nowIso() }) as CardLayout)];
    /** A recurring card of the hospital's own, on a layout CareInn opened to hospitals. Saved with the moment. */
    const ownCard = (l: CardLayout): CardType => isTimed(l.layout) ? {
      id: uid('ct'), key: `${hospital}-${uid('own')}`, name: TIMED_NAME[l.layout]!, category: 'scheduled', slot: 'moment', layout: l.layout, layout_id: l.id, source: 'recurrence',
      hospital_id: hospital, status: 'published', version: 1, created_at: nowIso(), updated_at: nowIso(),
      definition: { defaults: { title: TIMED_NAME[l.layout]!, subtitle: tri(), image: '', badge: 'none', cta: { type: 'none', target: '', label: tri() } } },
      hospital_editable: ['active', 'image', 'schedule', 'wards'], platforms_allowed: ['bedside', 'tv', 'signage'],
    } : ({
      id: uid('ct'), key: `${hospital}-${uid('own')}`, name: tri(l.name, l.name, ''), category: 'scheduled', slot: 'moment', layout: l.layout, layout_id: l.id, source: 'recurrence', design: l.design ? structuredClone(l.design) : undefined,
      hospital_id: hospital, status: 'published', version: 1, created_at: nowIso(), updated_at: nowIso(),
      definition: { defaults: { title: tri(), subtitle: tri(), image: '', badge: 'none', cta: { type: 'none', target: '', label: tri() } },
        timing: { time: '10:00', days_of_week: [0, 1, 2, 3, 4, 5, 6], show_before_min: 0, show_for_min: 60 } },
      hospital_editable: ['active', 'title', 'subtitle', 'image', 'cta', 'schedule', 'platforms', 'wards', 'priority'], platforms_allowed: ['bedside', 'tv', 'signage'],
    });
    const pick = (c: CardType) => { setT(c); setM(fresh(c)); };
    return (
      <Popup title="Add moment" sub={at ? `Choose a card layout · ${at.date} at ${at.time}` : 'Choose a card layout'} onClose={onClose} width="max-w-[1000px]">
        {!own.length ? <Empty filtered={false} what="card layouts open to hospitals" /> : (
          <div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {own.map(l => { const c = ownCard(l); return (
                <button key={l.id} onClick={() => pick(c)} className="text-left rounded-xl border-2 border-gray-200 hover:border-[#4EBEE3] overflow-hidden transition-colors">
                  <div className="bg-[#5E86B0] p-3"><Fit w={CARD_W} h={CARD_H}><MomentCard type={{ ...c, definition: { ...c.definition, defaults: { ...c.definition.defaults, title: tri('Your title', 'عنوانك', '') } } }} lang="en" platform="tv" brand={momentColor()} ctx={ctx} /></Fit></div>
                  <div className="p-3 flex items-center justify-between">
                    <div><div className={nameCls}>{l.name}</div><div className="text-[12px] text-[#5d6678]">{isTimed(l.layout) ? 'Your images, each with a start and end' : 'Your text, image and schedule'}</div></div>
                    <ChevronRight size={18} className="text-[#4EBEE3]" />
                  </div>
                </button>
              ); })}
            </div>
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
    if (!m.platforms.length) return toast.error(isTimed(t.layout) ? 'Choose at least one device type.' : 'Choose at least one screen.');
    if (!(m.title.en || def.title.en).trim()) return toast.error('Enter the English title.');
    const timedErr = isTimed(t.layout) ? slotsError(m.slots) : null;
    if (timedErr) return toast.error(timedErr);
    if (m.start_date && m.end_date && m.start_date > m.end_date) return toast.error('The end date is before the start date.');
    if (scheduled && !isTimed(t.layout)) {
      const rangeErr = timeRangeError(m, t.definition.timing);
      if (rangeErr) return toast.error(rangeErr);
      if (!(m.days_of_week ?? []).length) return toast.error('Choose at least one day.');
      const condErr = m.condition !== undefined ? conditionError(m.condition) : null;
      if (condErr) return toast.error(condErr);
    }
    const clean = (x: Partial<Tri>) => Object.fromEntries(Object.entries(x).filter(([, v]) => String(v ?? '').trim())) as Partial<Tri>;
    const next: Moment = { ...m, title: clean(m.title), subtitle: clean(m.subtitle), updated_at: nowIso() };
    const kept = updateMoments(d => {
      if (t.hospital_id && !d.cardTypes.some(x => x.id === t.id)) d.cardTypes.push({ ...t, name: tri(next.title.en || t.name.en, next.title.ar || t.name.ar, '') });
      const i = d.moments.findIndex(x => x.id === next.id); if (i >= 0) d.moments[i] = next; else d.moments.push(next);
    });
    if (!kept) return; // the reason is already shown; the form stays open with everything typed
    toast.success(isNew ? 'Moment added' : 'Moment saved');
    onClose();
  };

  const datesField = (
    <div className="grid grid-cols-2 gap-3">
      <Field label="Start date"><input type="date" className={inputCls} value={m.start_date ?? ''} onChange={e => set(d => { d.start_date = e.target.value || null; })} /></Field>
      <Field label="End date"><input type="date" className={inputCls} value={m.end_date ?? ''} onChange={e => set(d => { d.end_date = e.target.value || null; })} /></Field>
    </div>
  );
  const groupsField = can('wards') && <Field label="Groups (none selected = all screens)"><Chips options={getAdminDb().groups.filter(g => g.orgId === hospital && g.active).map(g => ({ value: g.id, label: g.name }))} value={m.groups ?? []} onChange={v => set(d => { d.groups = v; d.wards = []; })} /></Field>;
  if (isTimed(t.layout)) return (
    <Popup title={isNew ? `Add ${t.name.en.toLowerCase()}` : title({ t, m }) || t.name.en} onClose={onClose}
      footer={<><Btn onClick={onClose}>Cancel</Btn><Btn variant="primary" onClick={save}>Save</Btn></>}>
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-6 items-start">
        <div className="space-y-4">
          <div className="flex items-center gap-3"><Toggle on={m.active} onClick={() => set(d => { d.active = !d.active; })} /><span className="text-[13.5px] text-[#16274D]">{m.active ? 'On — shows on screens' : 'Off'}</span></div>
          <Section title="Dates (none = always)"><div title="On its dates, this set shows instead of the one that is always on.">{datesField}</div></Section>
          <Section title="Images">{!!m.slots?.length && <DayTimeline slots={m.slots} minute={v => slotMinutes(v, hospital, ymd(new Date()))} selected={slot} onSelect={setSlot} />}<TimedImagesField value={m.slots ?? []} onChange={v => set(d => { d.slots = v; })} selected={slot} onSelect={setSlot} words={t.layout === 'wallpapers'} minute={v => slotMinutes(v, hospital, ymd(new Date()))} />
            {m.platforms.includes('tv') && (m.slots ?? []).length > 1 && (
              <div className="flex items-center gap-2 text-[13px] text-[#16274D]" title="How one image changes to the next on the TV.">Transition
                <div className="w-[110px]"><Select value={(m.fade_min ?? 5) > 0 ? 'fade' : 'none'} options={[{ value: 'fade', label: 'Fade' }, { value: 'none', label: 'None' }]}
                  onChange={v => set(d => { d.fade_min = v === 'fade' ? 5 : 0; })} /></div>
                {(m.fade_min ?? 5) > 0 && <><input type="number" min={1} max={60} aria-label="Fade minutes" className={cx(inputCls, 'max-w-[72px]')} value={m.fade_min ?? 5}
                  onChange={e => { const n = Math.min(60, Math.max(1, Math.round(Number(e.target.value)) || 1)); set(d => { d.fade_min = n; }); }} />minutes</>}
              </div>
            )}
            {t.layout === 'wallpapers' && (
              <label className="flex items-center gap-2 text-[13px] text-[#16274D] cursor-pointer" title="A Screen saver moment, when it is on, shows instead.">
                <BoxCheck checked={!!m.as_screen_saver} onChange={v => set(d => { d.as_screen_saver = v; })} />Also use as the screen saver</label>
            )}
          </Section>
          <Section title="Where">
            {t.platforms_allowed.length > 1 && <Field label="Device type"><Chips options={t.platforms_allowed.map(p => ({ value: p, label: platformLabel(p) }))} value={m.platforms} onChange={(v: Platform[]) => set(d => { d.platforms = v; })} /></Field>}
            {groupsField}
          </Section>
        </div>
        <div className="lg:sticky lg:top-0"><TimedImagesPreview slots={m.slots ?? []} layout={t.layout} selected={slot} showClock={settings.wallpaper?.show_clock ?? true} minute={v => slotMinutes(v, hospital, ymd(new Date()))} /></div>
      </div>
    </Popup>
  );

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
              {can('image') && t.layout === 'designed' && t.design?.background === 'video' && (
                <Field label="Video"><VideoField value={m.video_url ?? def.video ?? ''} onChange={v => set(d => { d.video_url = v || null; })} /></Field>
              )}
              {t.source !== 'adhan-api' && (t.layout === 'image-full-dark' || (t.layout === 'designed' && t.design?.boxes.some(b => b.key === 'badge' && b.show))) && (
                <Field label="Badge">
                  <Segmented value={m.badge ?? def.badge} onChange={v => set(d => { d.badge = v; })}
                    options={[{ value: 'none', label: 'None' }, { value: 'name', label: 'Card name' }, { value: 'today', label: 'Today' }, { value: 'event-date', label: 'Event date' }, { value: 'time', label: 'Time' }]} />
                </Field>
              )}
              {(m.badge ?? def.badge) === 'name' && (
                <Field label="Card name on the badge">
                  <TriInput value={m.name ?? {}} placeholder={t.name} onChange={v => set(d => { d.name = { ...(d.name ?? {}), ...v }; })} />
                </Field>
              )}
              {can('cta') && (
                <Field label="Action"><CtaEditor value={cta} placeholder={def.cta.label} onChange={c => set(d => { d.cta = c; })} /></Field>
              )}
            </Section>
          )}
          {can('image') && (t.layout === 'image-full-dark' || t.layout === 'image-left-gradient' || (t.layout === 'designed' && t.design?.background === 'image')) && (
            <Section title="Images" defaultOpen={false}>
              <ImagesField value={m.images ?? (m.image_url ? { '16:9': m.image_url } : {})} fallback={def.images ?? (def.image ? { '16:9': def.image } : {})}
                onChange={v => set(d => { d.images = v; d.image_url = pickImage(v, '16:9').src || null; })} />
            </Section>
          )}
          {scheduled && can('schedule') && (
            <Section title="Schedule" defaultOpen={false}>
              <TimeRange value={timeRange(m, t.definition.timing)} onChange={(start, end) => set(d => setTimeRange(d, start, end))} />
              <label className="flex items-center gap-3 text-[13.5px] text-[#16274D]"><Toggle on={!!m.ring} onClick={() => set(d => { d.ring = !d.ring; })} />Play a soft chime once when it starts</label>
              <Field label="Days"><Chips options={DAYS.map((x, i) => ({ value: i, label: x }))} value={m.days_of_week ?? []} onChange={v => set(d => { d.days_of_week = [...v].sort(); })} /></Field>
              {datesField}
              <div className={cx('space-y-2', m.condition !== undefined && 'rounded-lg border-2 border-[#4EBEE3]/40 p-3')}>
                <label className="inline-flex items-center gap-2 cursor-pointer text-[13px] text-[#16274D]">
                  <BoxCheck checked={m.condition !== undefined} onChange={on => set(d => { if (on) d.condition = ''; else delete d.condition; })} />
                  Only when
                </label>
                {m.condition !== undefined && (
                  <Field label="Condition">
                    <ParamInput mono value={m.condition} placeholder="{gender} = M & {age} >= 40" onChange={v => set(d => { d.condition = v; })} />
                    <span className="block mt-1 text-[11.5px] text-[#6B7280]">Shows only while this is true, inside the time, days and dates above · Type {'{'} for a value · & and · | or · = != &gt; &lt; · ( ) to group</span>
                  </Field>
                )}
              </div>
            </Section>
          )}
          <Section title="Where" defaultOpen={false}>
            {can('platforms') && <Field label="Screens"><Chips options={screenOptions} value={m.platforms} onChange={(v: Platform[]) => set(d => { d.platforms = v; })} /></Field>}
            {groupsField}
            {can('priority') && <Field label="Priority"><Segmented value={m.priority} onChange={v => set(d => { d.priority = v; })} options={PRIORITIES} /></Field>}
          </Section>
        </div>
        <div className="lg:sticky lg:top-0 space-y-3">
          <Field label="Card colour"><CardColorPicker value={m.color} onChange={v => set(d => { d.color = v; })} /></Field>
          <PreviewPanel color={momentColor(m.color)} type={t} moment={m} ctx={ctx} hospital={hospitalName(hospital)} platforms={m.platforms.length ? m.platforms : t.platforms_allowed} initialPlatform="tv" />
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

type At = { date: string; time: string };
type CalView = 'day' | 'week' | 'month';
type TRow = { key: string; t: CardType; m: Moment | null; name: string; sub: string; bars: [number, number][]; on: boolean };
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (date: string, n: number) => { const d = new Date(date + 'T00:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
const snap = (min: number) => hhmm(Math.min(23, Math.max(0, Math.floor(min / 60))) * 60);

/** Every moment on one date: its name, a short line, and the times it is on screen. */
function dayRows(db: ReturnType<typeof useMomentsDb>, hospital: string, types: CardType[], date: string): TRow[] {
  const s = settingsFor(db, hospital);
  const day = new Date(date + 'T00:00:00').getDay();
  const rows: TRow[] = [];
  // Of two sets of images for the same devices and groups, screens show the one with dates (the last to start), else the last saved.
  const since = (x: Moment) => x.start_date || (x.end_date ? '0' : '');
  const replacedOn = (m: Moment, on: string) => db.moments.some(x => x !== m && x.hospital_id === hospital && x.active
    && (since(x).localeCompare(since(m)) || x.updated_at.localeCompare(m.updated_at)) > 0 && inDates(x, on) && db.cardTypes.find(c => c.id === x.card_type_id)?.layout === db.cardTypes.find(c => c.id === m.card_type_id)?.layout
    && m.platforms.every(p => x.platforms.includes(p)) && [...(x.groups ?? [])].sort().join() === [...(m.groups ?? [])].sort().join());
  types.forEach(t => {
    const ms = db.moments.filter(m => m.hospital_id === hospital && m.card_type_id === t.id);
    const list: (Moment | null)[] = t.category === 'automatic' || (!ms.length && !t.hospital_id) ? [ms[0] ?? null] : ms;
    list.forEach(m => {
      // Sets of images: only the one the screens show that day (copies that are off, or on other dates, are in the list).
      if (isTimed(t.layout) && (!m?.active || !inDates(m, date) || replacedOn(m, date))) return;
      const name = m?.title?.en || t.name.en;
      let bars: [number, number][] = [];
      let sub = '';
      if (isTimed(t.layout)) {
        bars = (m?.slots ?? t.definition.slots ?? []).flatMap(x => {
          const from = slotMinutes(x.start, hospital, date), to = slotMinutes(x.end, hospital, date);
          return spans(from, to > from ? to : to + 1440);
        });
        sub = whenText(t, m ?? undefined);
      } else if (t.source === 'adhan-api') {
        const p = t.definition.prayer;
        const before = m?.show_before_min ?? p?.show_before_min ?? 0;
        const dur = m?.show_for_min ?? p?.show_for_min ?? s.default_show_for_min;
        const chosen = PRAYERS.filter(x => !p?.prayers?.length || p.prayers.includes(x.key));
        chosen.forEach(x => bars.push(...spans(toMin(x.at) - before, toMin(x.at) + dur)));
        sub = chosen.map(x => `${x.name.en} ${x.at}`).join(' · ');
      } else if (t.source === 'third-party') {
        const tm = apiTime(t, hospital, date); const a = t.definition.api!;
        if (tm) { const from = toMin(tm.at) + a.offset_min; bars = spans(from, from + a.show_for_min); sub = `${tm.at}${tm.live ? '' : ' · sample'}`; }
        else sub = 'No time from the API yet';
      } else if (t.source === 'his') {
        sub = whenText(t);
      } else if (t.source === 'external-feed') {
        sub = 'When the feed has an item';
      } else {
        const tm = t.definition.timing;
        const days = m?.days_of_week ?? tm?.days_of_week ?? [];
        if (!inDates(m, date) || (days.length && !days.includes(day))) sub = 'Not on this day';
        else {
          const at = toMin(m?.time ?? tm?.time ?? '09:00');
          const before = m?.show_before_min ?? tm?.show_before_min ?? 0;
          const dur = m?.show_for_min ?? tm?.show_for_min ?? s.default_show_for_min;
          bars = spans(at - before, at + dur);
          sub = `${hhmm(at - before)} – ${hhmm(at + dur)}`;
        }
      }
      rows.push({ key: m?.id ?? t.id, t, m, name, sub, bars, on: !!m?.active });
    });
  });
  return rows.sort((a, b) => (a.bars[0]?.[0] ?? 9999) - (b.bars[0]?.[0] ?? 9999) || a.name.localeCompare(b.name));
}

/** Day, week or month of moments, filtered like the Scheduled list. Click an empty spot to add a moment there; click a moment to edit it. */
function Calendar({ hospital, view, onView, onOpen, onAdd, onlyScheduled }: {
  hospital: string; view: CalView; onView: (v: CalView) => void; onOpen: (t: CardType, m: Moment | null) => void; onAdd: (at: At) => void; onlyScheduled?: boolean;
}) {
  const db = useMomentsDb();
  const now = new Date();
  const today = ymd(now);
  const [date, setDate] = useState(today);
  const [fType, setFType] = useState<string[]>([]);
  const [fScreen, setFScreen] = useState<string[]>([]);
  const [fStatus, setFStatus] = useState<string[]>([]);
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick(n => n + 1), 60_000); return () => clearInterval(id); }, []);
  const s = settingsFor(db, hospital);
  const types = availableTypes(db, hospital).filter(t => !onlyScheduled || t.category === 'scheduled');
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const keep = (r: TRow) => {
    if (fType.length && !fType.includes(r.t.name.en)) return false;
    if (fScreen.length && !(r.m?.platforms ?? r.t.platforms_allowed).some(p => fScreen.includes(platformLabel(p)))) return false;
    if (fStatus.length && !fStatus.includes(r.on ? 'On' : 'Off')) return false;
    return true;
  };
  const rowsFor = (d: string) => dayRows(db, hospital, types, d).filter(keep);
  const timed = (d: string) => rowsFor(d).filter(r => r.bars.length);

  // the visible range
  const base = new Date(date + 'T00:00:00');
  const weekStart = addDays(date, -base.getDay());
  const monthStart = ymd(new Date(base.getFullYear(), base.getMonth(), 1));
  const gridStart = addDays(monthStart, -new Date(monthStart + 'T00:00:00').getDay());
  const step = (dir: number) => {
    if (view === 'day') setDate(addDays(date, dir));
    else if (view === 'week') setDate(addDays(date, dir * 7));
    else setDate(ymd(new Date(base.getFullYear(), base.getMonth() + dir, 1)));
  };
  const rangeLabel = view === 'day' ? base.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    : view === 'week' ? `${new Date(weekStart + 'T00:00:00').toLocaleDateString([], { day: 'numeric', month: 'short' })} – ${new Date(addDays(weekStart, 6) + 'T00:00:00').toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}`
    : base.toLocaleDateString([], { month: 'long', year: 'numeric' });

  const pct = (n: number) => `${(n / 1440) * 100}%`;
  const hours = [0, 3, 6, 9, 12, 15, 18, 21];
  const label = (h: number) => `${h % 12 || 12}${h < 12 ? 'a' : 'p'}`;
  const qs = toMin(s.quiet_hours_start);
  const quiet = s.quiet_hours_on === false ? [] : spans(qs, qs + (((toMin(s.quiet_hours_end) - qs) + 1440) % 1440 || 1440));
  const allNames = Array.from(new Set(types.map(t => t.name.en)));
  const navBtn = 'h-[36px] w-[36px] inline-flex items-center justify-center rounded-lg border border-gray-300 hover:bg-[#F8FAFC] text-[#16274D]';
  const chip = (r: TRow, d: string, extra = '') => (
    <button key={r.key + d} type="button" title={`${r.name} · ${r.sub}`} onClick={e => { e.stopPropagation(); onOpen(r.t, r.m); }}
      className={cx('w-full text-left truncate rounded px-1.5 text-[11.5px] font-medium bg-[#4EBEE3] text-white hover:bg-[#3aa9ce]', !r.on && 'opacity-50', extra)}>
      {hhmm(r.bars[0][0])} {r.name}
    </button>
  );

  return (
    <div>
      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <button type="button" className={navBtn} onClick={() => step(-1)} aria-label="Previous"><ChevronRight size={16} className="rotate-180" /></button>
        <button type="button" className="h-[36px] px-3 rounded-lg border border-gray-300 text-[13px] font-medium text-[#16274D] hover:bg-[#F8FAFC]" onClick={() => setDate(today)}>Today</button>
        <button type="button" className={navBtn} onClick={() => step(1)} aria-label="Next"><ChevronRight size={16} /></button>
        <input type="date" value={date} onChange={e => setDate(e.target.value || today)} className={cx(inputCls, 'max-w-[170px]')} />
        <span className="text-[14px] font-semibold text-[#16274D]">{rangeLabel}</span>
        <div className="flex-1" />
        <MultiSelectDropdown options={allNames} selectedValues={fType} onChange={setFType} placeholder="Card type" className="min-w-[150px]" showSelectAll={false} />
        <MultiSelectDropdown options={PLATFORMS.map(p => p.label)} selectedValues={fScreen} onChange={setFScreen} placeholder="Screen" className="min-w-[130px]" showSelectAll={false} />
        <MultiSelectDropdown options={['On', 'Off']} selectedValues={fStatus} onChange={setFStatus} placeholder="Status" className="min-w-[120px]" showSelectAll={false} />
      </div>

      {view === 'day' && (() => {
        const rows = rowsFor(date);
        return (
          <div className="bg-white rounded-xl border-2 border-gray-200 overflow-hidden shadow-sm">
            {false ? (
              <div onClick={() => onAdd({ date, time: '09:00' })} className="flex flex-col items-center justify-center text-center py-14 px-5 cursor-pointer hover:bg-[#F8FAFC]">
                <div className="font-semibold text-[#16274D]">No moments on this day</div>
                <div className="text-[13px] text-[#5d6678] mt-1">Click here to add one, or clear the filters.</div>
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
                  <div className="flex border-b border-[#E5E7EB] bg-white">
                    <div className="w-[260px] shrink-0 py-2 px-4 text-[12px] font-medium text-[#4EBEE3]">+ Add at an hour</div>
                    <div className="flex-1 flex mr-6">
                      {Array.from({ length: 24 }, (_, h) => (
                        <button key={h} type="button" title={`Add a moment at ${hhmm(h * 60)}`} onClick={() => onAdd({ date, time: hhmm(h * 60) })}
                          className="flex-1 h-[34px] border-l border-[#EEF0F4] text-[10px] text-[#9CA3AF] hover:bg-[#4EBEE3]/10 hover:text-[#4EBEE3]">+</button>
                      ))}
                    </div>
                  </div>
                  <div className="divide-y divide-[#E5E7EB]">
                    {rows.length === 0 && <div className="py-10 text-center text-[13px] text-[#5d6678]">No moments on this day. Click an hour above to add one.</div>}
                    {rows.map(r => (
                      <div key={r.key} className={cx('flex items-center hover:bg-[#F8FAFC] transition-colors', !r.on && 'opacity-60')}>
                        <div onClick={() => onOpen(r.t, r.m)} className="w-[260px] shrink-0 py-3 px-4 min-w-0 cursor-pointer">
                          <div className="font-medium text-[#19233a] text-[13.5px] truncate">{r.name}{!r.on && <span className="ml-2 text-[11px] text-[#9099ab]">Off</span>}</div>
                          <div className="text-[12px] text-[#6B7280] truncate">{r.sub}</div>
                        </div>
                        <div className="flex-1 relative h-[44px] mr-6 cursor-copy" title="Click to add a moment at this time"
                          onClick={e => { const b = e.currentTarget.getBoundingClientRect(); onAdd({ date, time: snap(((e.clientX - b.left) / b.width) * 1440) }); }}>
                          {quiet.map(([a, b], i) => <div key={'q' + i} className="absolute inset-y-0 bg-[#E2E8F0]/60 pointer-events-none" style={{ left: pct(a), width: pct(b - a) }} />)}
                          {hours.map(h => <div key={h} className="absolute inset-y-0 border-l border-[#EEF0F4] pointer-events-none" style={{ left: pct(h * 60) }} />)}
                          {r.bars.map(([a, b], i) => <div key={i} onClick={e => { e.stopPropagation(); onOpen(r.t, r.m); }} className="absolute top-3 bottom-3 rounded bg-[#4EBEE3] cursor-pointer hover:bg-[#3aa9ce]" style={{ left: pct(a), width: `max(4px, ${pct(b - a)})` }} title={`${hhmm(a)} – ${hhmm(b)} · click to edit`} />)}
                          {date === today && <div className="absolute inset-y-0 w-0.5 bg-[#EF4444] pointer-events-none" style={{ left: pct(nowMin) }} />}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {view === 'week' && (() => {
        const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
        const H = 40; // px per hour
        return (
          <div className="bg-white rounded-xl border-2 border-gray-200 overflow-hidden shadow-sm">
            <div className="flex bg-[#F8FAFC] border-b border-[#E5E7EB] pr-[10px]">
              <div className="w-[56px] shrink-0" />
              {days.map(d => (
                <button key={d} type="button" onClick={() => { setDate(d); onView('day'); }} className={cx('flex-1 py-2 text-center text-[12px] font-semibold hover:bg-white', d === today ? 'text-[#4EBEE3]' : 'text-[#16274D]')}>
                  {DAYS[new Date(d + 'T00:00:00').getDay()]} {new Date(d + 'T00:00:00').getDate()}
                </button>
              ))}
            </div>
            <div className="max-h-[640px] overflow-y-auto">
              <div className="flex relative" style={{ height: 24 * H }}>
                <div className="w-[56px] shrink-0 relative">
                  {Array.from({ length: 24 }, (_, h) => <span key={h} className="absolute right-2 -translate-y-1/2 text-[11px] text-[#6B7280]" style={{ top: h * H }}>{h ? label(h) : ''}</span>)}
                </div>
                {days.map(d => {
                  const items = timed(d);
                  return (
                    <div key={d} className="flex-1 relative border-l border-[#E5E7EB] cursor-copy" title="Click to add a moment at this time"
                      onClick={e => { const b = e.currentTarget.getBoundingClientRect(); onAdd({ date: d, time: snap(((e.clientY - b.top) / b.height) * 1440) }); }}>
                      {Array.from({ length: 24 }, (_, h) => <div key={h} className="absolute inset-x-0 border-t border-[#EEF0F4] hover:bg-[#4EBEE3]/10" style={{ top: h * H, height: H }} />)}
                      {items.flatMap((r, ri) => r.bars.map(([a, b], i) => (
                        <button key={r.key + i} type="button" title={`${r.name} · ${hhmm(a)} – ${hhmm(b)}`} onClick={e => { e.stopPropagation(); onOpen(r.t, r.m); }}
                          className={cx('absolute rounded px-1 text-left text-[11px] font-medium text-white bg-[#4EBEE3] hover:bg-[#3aa9ce] overflow-hidden border border-white', !r.on && 'opacity-50')}
                          style={{ top: (a / 60) * H, height: Math.max(18, ((b - a) / 60) * H), left: `${(ri % 3) * 8}%`, right: 2 }}>
                          {hhmm(a)} {r.name}
                        </button>
                      )))}
                      {d === today && <div className="absolute inset-x-0 h-0.5 bg-[#EF4444] pointer-events-none" style={{ top: (nowMin / 60) * H }} />}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {view === 'month' && (() => {
        const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
        const month = base.getMonth();
        return (
          <div className="bg-white rounded-xl border-2 border-gray-200 overflow-hidden shadow-sm">
            <div className="grid grid-cols-7 bg-[#F8FAFC] border-b border-[#E5E7EB]">
              {DAYS.map(d => <div key={d} className="py-2 text-center text-[12px] font-semibold text-[#16274D]">{d}</div>)}
            </div>
            <div className="grid grid-cols-7">
              {cells.map(d => {
                const dt = new Date(d + 'T00:00:00');
                const items = timed(d);
                return (
                  <div key={d} onClick={() => onAdd({ date: d, time: '09:00' })} title="Click to add a moment on this day"
                    className={cx('min-h-[112px] border-b border-r border-[#EEF0F4] p-1.5 space-y-1 cursor-copy hover:bg-[#F8FAFC]', dt.getMonth() !== month && 'bg-[#FAFBFC]')}>
                    <button type="button" onClick={e => { e.stopPropagation(); setDate(d); onView('day'); }}
                      className={cx('text-[12px] font-semibold w-6 h-6 rounded-full', d === today ? 'bg-[#4EBEE3] text-white' : dt.getMonth() === month ? 'text-[#16274D] hover:bg-gray-100' : 'text-[#9CA3AF]')}>{dt.getDate()}</button>
                    {items.slice(0, 3).map(r => chip(r, d))}
                    {items.length > 3 && (
                      <button type="button" onClick={e => { e.stopPropagation(); setDate(d); onView('day'); }} className="text-[11.5px] font-medium text-[#4EBEE3] hover:underline">+{items.length - 3} more</button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}
    </div>
  );
}

const thL = "py-3 px-4 text-left text-[12px] font-semibold text-[#16274D] font-['Poppins',sans-serif]";
const ROLES: { value: StaffMember['role']; label: string }[] = [{ value: 'doctor', label: 'Doctor' }, { value: 'nurse', label: 'Nurse' }, { value: 'other', label: 'Other' }];

/** Control Panel → Staff: the hospital's doctors and nurses, by the staff ID the hospital system sends, with photos. */
export function StaffPage() {
  return <div className="p-6"><StaffTab hospital={currentHospitalId()} /></div>;
}

/** Staff by the ID the hospital system sends. A card's {doctorImage} / {nurseImage} use the photo here; no photo shows initials. */
function StaffTab({ hospital }: { hospital: string }) {
  const db = useMomentsDb();
  const [search, setSearch] = useState('');
  const [roles, setRoles] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [form, setForm] = useState<StaffMember | null>(null);
  const all = (db.staff ?? []).filter(m => m.hospital_id === hospital);
  const q = search.trim().toLowerCase();
  const rows = all.filter(m => (!roles.length || roles.includes(m.role))
    && (!q || m.staff_id.toLowerCase().includes(q) || m.name.en.toLowerCase().includes(q) || m.name.ar.includes(search.trim())));
  const blank = (): StaffMember => ({ id: uid('st'), hospital_id: hospital, staff_id: '', role: 'doctor', name: tri(), photo: '', updated_at: new Date().toISOString() });
  const save = (m: StaffMember) => {
    const id = m.staff_id.trim();
    if (!id) return toast.error('Enter the staff ID the hospital system sends.');
    if (!m.name.en.trim()) return toast.error('Enter the English name.');
    if (all.some(x => x.id !== m.id && x.staff_id.toLowerCase() === id.toLowerCase())) return toast.error('This staff ID is already listed.');
    updateMoments(d => {
      const next = { ...m, staff_id: id, updated_at: new Date().toISOString() };
      d.staff = d.staff ?? [];
      const i = d.staff.findIndex(x => x.id === m.id);
      if (i >= 0) d.staff[i] = next; else d.staff.push(next);
    });
    toast.success('Saved');
    setForm(null);
  };
  const remove = (ids: string[]) => {
    updateMoments(d => { d.staff = (d.staff ?? []).filter(x => !ids.includes(x.id)); });
    setSelected([]);
    toast.success(ids.length > 1 ? `${ids.length} removed` : 'Removed');
  };
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[24px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">Staff</h1>
          <div className="text-[14px] text-[#6B7280]">{all.length} doctors and nurses, with photos shown on the bedside screens</div>
        </div>
        <div className="flex gap-2">
          {selected.length > 0 && (
            <button onClick={() => remove(selected)} className="flex items-center gap-2 px-5 py-2.5 bg-[#EF4444] hover:bg-[#DC2626] text-white rounded-lg text-[14px] font-medium shadow-sm">
              <Trash2 size={16} />Delete ({selected.length})
            </button>
          )}
          <Btn variant="primary" onClick={() => setForm(blank())}>+ Add staff</Btn>
        </div>
      </div>
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={e => { setSearch(e.target.value); setSelected([]); }} placeholder="Search by name or staff ID..."
            className="w-full pl-9 pr-3 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/50 focus:border-[#4EBEE3] text-[14px]" />
        </div>
        <div className="flex-1" />
        <MultiSelectDropdown options={ROLES.map(r => ({ value: r.value, label: r.label }))} selectedValues={roles} onChange={v => { setRoles(v); setSelected([]); }} placeholder="Role" className="min-w-[140px]" showSelectAll={false} />
      </div>
      <div className="bg-white rounded-xl border-2 border-gray-200 overflow-hidden shadow-sm">
        {rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-14 px-5">
            <div className="font-semibold text-[#16274D]">{all.length ? 'No staff match your filters' : 'No staff yet'}</div>
            <div className="text-[13px] text-[#5d6678] mt-1">{all.length ? 'Try adjusting filters, or clear the search.' : 'Add doctors and nurses by the staff ID the hospital system sends.'}</div>
          </div>
        ) : (
          <table className="w-full">
            <thead className="bg-[#F8FAFC] border-b border-[#E5E7EB]"><tr>
              <th className="py-3 px-4 w-[50px]"><input type="checkbox" className="w-4 h-4" checked={selected.length === rows.length} onChange={() => setSelected(selected.length === rows.length ? [] : rows.map(r => r.id))} /></th>
              <th className={cx(thL, 'w-[76px]')}>Photo</th><th className={thL}>Name</th><th className={thL}>Staff ID</th><th className={thL}>Role</th><th className="w-[96px]" />
            </tr></thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {rows.map(m => (
                <tr key={m.id} onClick={() => setForm(structuredClone(m))} className="hover:bg-[#F8FAFC] transition-colors cursor-pointer">
                  <td className="py-3.5 px-4"><input type="checkbox" className="w-4 h-4" checked={selected.includes(m.id)} onClick={e => e.stopPropagation()} onChange={() => setSelected(p => p.includes(m.id) ? p.filter(x => x !== m.id) : [...p, m.id])} /></td>
                  <td className="py-3.5 px-4">{m.photo
                    ? <img src={m.photo} alt="" className="w-10 h-10 rounded-full object-cover" />
                    : <span className="w-10 h-10 rounded-full bg-[#f7f8fb] text-[#16274D] text-[12px] font-semibold inline-flex items-center justify-center">{m.name.en.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase()}</span>}</td>
                  <td className="py-3.5 px-4"><div className="font-medium text-[#19233a] text-[13.5px]">{m.name.en}</div><div dir="rtl" className="text-left text-[12.5px] text-[#6B7280]">{m.name.ar}</div></td>
                  <td className="py-3.5 px-4 font-mono text-[13px]">{m.staff_id}</td>
                  <td className="py-3.5 px-4 text-[13px]">{ROLES.find(r => r.value === m.role)?.label}</td>
                  <td className="py-3.5 px-4"><div className="flex items-center justify-center gap-1">
                    <button title="Delete" onClick={e => { e.stopPropagation(); remove([m.id]); }} className="p-1.5 hover:bg-red-50 rounded-lg"><Trash2 size={14} className="text-red-500" /></button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {form && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setForm(null)}>
          <div className="bg-white rounded-xl w-full max-w-lg p-5 space-y-3" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between"><h3 className="text-[16px] font-semibold text-[#16274D]">{all.some(x => x.id === form.id) ? 'Edit staff' : 'Add staff'}</h3>
              <button title="Close" onClick={() => setForm(null)} className="p-1 text-[#6B7280]"><X size={18} /></button></div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Staff ID"><input className={cx(inputCls, 'font-mono')} placeholder="D1024" value={form.staff_id} onChange={e => setForm({ ...form, staff_id: e.target.value })} /></Field>
              <Field label="Role"><Select value={form.role} onChange={v => setForm({ ...form, role: v })} options={ROLES} /></Field>
            </div>
            <Field label="Name"><TriInput value={form.name} required onChange={v => setForm({ ...form, name: { ...form.name, ...v } as Tri })} /></Field>
            <Field label="Photo"><ImageField value={form.photo} onChange={v => setForm({ ...form, photo: v })} /></Field>
            <div className="flex justify-end gap-2 pt-1"><Btn onClick={() => setForm(null)}>Cancel</Btn><Btn variant="primary" onClick={() => save(form)}>Save</Btn></div>
          </div>
        </div>
      )}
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
  const journey = db.cardTypes.find(t => t.layout === 'journey-stepper');
  const now = new Date();
  const [s, setS] = useState<SimState>({
    platform: 'tv', lang: 'ar', time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, day: now.getDay(),
    ward: WARDS[0], patientClass: 'IP', events: ['A01', 'A16'], journeyStep: null, dismissed: [], gender: 'M', age: 52,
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
        </Section>
        <Section title="Patient">
          <Field label="Situation"><Chips options={SITUATIONS.map(x => ({ value: x.code, label: x.label }))} value={s.events} onChange={v => setS({ ...s, events: v })} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Gender"><Segmented value={s.gender ?? 'M'} onChange={v => setS({ ...s, gender: v })} options={[{ value: 'M', label: 'M' }, { value: 'F', label: 'F' }]} /></Field>
            <Field label="Age"><input type="number" min={0} max={120} className={inputCls} value={s.age ?? ''} onChange={e => setS({ ...s, age: e.target.value === '' ? undefined : +e.target.value })} /></Field>
          </div>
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
        <ScreenPreview platform={s.platform} lang={s.lang} brand={momentColor()} ctx={ctx} hospital={hospitalName(hospital)} count={shown.length} index={Math.min(index, shown.length - 1)}
          onCard={s.platform === 'signage' ? undefined : ok}
          card={cur ? <MomentCard type={cur.type} moment={cur.moment} lang={s.lang} platform={s.platform} brand={momentColor(cur.moment?.color)} ctx={ctx} /> : null} />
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

// ── Screen schedule ──────────────────────────────────────────────────────────
const PRIORITY_COLOR: Record<Priority, string> = { critical: '#EF4444', high: '#F59E0B', normal: 'var(--brand-fill, #4EBEE3)', low: '#94A3B8' };
const priorityLabel = (p: Priority) => PRIORITIES.find(x => x.value === p)?.label ?? p;

/** What one bedside screen shows through a day, worked out with the bedside's own rotation rules (src/moments/plan.ts). */
function ScreenScheduleTab({ hospital, onOpen }: { hospital: string; onOpen: (t: CardType, m: Moment | null) => void }) {
  const db = useMomentsDb();
  const tablets = useTabletFields();
  const today = ymd(new Date());
  const [date, setDate] = useState(today);
  const [screen, setScreen] = useState('');
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick(n => n + 1), 60_000); return () => clearInterval(id); }, []);
  const screens = Object.entries(tablets).sort(([a, x], [b, y]) => (x.roomNo ?? '').localeCompare(y.roomNo ?? '', undefined, { numeric: true }) || a.localeCompare(b));
  const f = screen ? tablets[screen] : undefined;
  const mine = groupOf(getAdminDb(), hospital, f?.group), inGroups = mine ? [mine.id] : [];
  const plan = useMemo(() => screenPlan(db, hospital, date, screen ? inGroups : 'web'), [db, hospital, date, screen, inGroups.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  const now = new Date();
  const nowMin = date === today ? now.getHours() * 60 + now.getMinutes() : -1;
  const pct = (n: number) => `${(n / 1440) * 100}%`;
  const navBtn = 'h-[36px] w-[36px] inline-flex items-center justify-center rounded-lg border border-gray-300 hover:bg-[#F8FAFC] text-[#16274D]';
  const segs: { from: number; to: number; c: PlanCard; isNew: boolean }[] = [];
  plan.minutes.forEach((m, t) => {
    const last = segs[segs.length - 1];
    if (!m.card) return;
    if (last && last.to === t && last.c.id === m.card.id && last.isNew === m.isNew) last.to = t + 1;
    else segs.push({ from: t, to: t + 1, c: m.card, isNew: m.isNew });
  });
  const shownCount = new Set(segs.map(x => x.c.id)).size;
  const label = (r: { from: number; to: number }) => `${hhmm(r.from)} – ${hhmm(r.to)}`;
  const name = (c: PlanCard) => (
    <button type="button" onClick={() => onOpen(c.type, c.moment)} className="inline-flex items-center gap-1.5 hover:underline text-left">
      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: PRIORITY_COLOR[c.priority] }} />
      <span className={nameCls}>{c.name}</span>
    </button>
  );
  const turnText = (c: PlanCard) => `${c.always ? 'Always on' : `${c.turn} min`}`;
  const current = nowMin >= 0 ? plan.periods.find(p => nowMin >= p.from && nowMin < p.to) : undefined;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="w-[320px]">
          <Select value={screen} onChange={setScreen} options={[
            { value: '', label: 'Web version (default): every moment' },
            ...screens.map(([serial, x]) => ({ value: serial, label: `${x.roomNo ? `Room ${x.roomNo}${x.bedNo ? ` · Bed ${x.bedNo}` : ''}` : serial} · ${groupNameOf(getAdminDb(), hospital, x.group)}` })),
          ]} />
        </div>
        <button type="button" className={navBtn} onClick={() => setDate(addDays(date, -1))} aria-label="Previous day"><ChevronRight size={16} className="rotate-180" /></button>
        <button type="button" className="h-[36px] px-3 rounded-lg border border-gray-300 text-[13px] font-medium text-[#16274D] hover:bg-[#F8FAFC]" onClick={() => setDate(today)}>Today</button>
        <button type="button" className={navBtn} onClick={() => setDate(addDays(date, 1))} aria-label="Next day"><ChevronRight size={16} /></button>
        <input type="date" value={date} onChange={e => setDate(e.target.value || today)} className={cx(inputCls, 'max-w-[170px]')} />
        <span className="text-[14px] font-semibold text-[#16274D]">{new Date(date + 'T00:00:00').toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
        <div className="flex-1" />
        <span className="text-[13px] text-[#5d6678]">{shownCount} moment{shownCount === 1 ? '' : 's'} on screen{f ? ` · serial ${screen}` : ''}</span>
      </div>

      <div className="bg-white rounded-xl border-2 border-gray-200 shadow-sm p-4">
        <div className="relative h-[44px] rounded-lg bg-[#F1F5F9] overflow-hidden">
          {plan.periods.filter(p => p.kind === 'quiet').map(p => (
            <div key={'q' + p.from} className="absolute inset-y-0 bg-[repeating-linear-gradient(45deg,#e2e8f0_0,#e2e8f0_4px,transparent_4px,transparent_8px)]" style={{ left: pct(p.from), width: pct(p.to - p.from) }} title={`Quiet hours ${label(p)}`} />
          ))}
          {segs.map(x => (
            <div key={x.from} className="absolute inset-y-0" title={`${label(x)} · ${x.c.name}${x.isNew ? ' · new, shown first' : ''}`}
              style={{ left: pct(x.from), width: `max(2px, ${pct(x.to - x.from)})`, background: PRIORITY_COLOR[x.c.priority], opacity: x.isNew ? 1 : 0.75, borderTop: x.isNew ? '4px solid #16274D' : undefined }} />
          ))}
          {nowMin >= 0 && <div className="absolute inset-y-0 w-[2px] bg-[#16274D]" style={{ left: pct(nowMin) }} title={`Now ${hhmm(nowMin)}`} />}
        </div>
        <div className="relative h-[18px] mt-1 text-[11px] text-[#6B7280]">
          {[0, 3, 6, 9, 12, 15, 18, 21].map(h => <span key={h} className="absolute -translate-x-1/2 first:translate-x-0" style={{ left: pct(h * 60) }}>{`${h % 12 || 12}${h < 12 ? 'a' : 'p'}`}</span>)}
        </div>
        <div className="flex items-center gap-4 flex-wrap mt-2 text-[12px] text-[#5d6678]">
          {PRIORITIES.map(p => <span key={p.value} className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ background: PRIORITY_COLOR[p.value] }} />{p.label}</span>)}
          <span className="inline-flex items-center gap-1.5"><span className="w-4 h-2.5 border-t-4 border-[#16274D] bg-[#4EBEE3]" />Just started, shown first</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-4 h-2.5 bg-[repeating-linear-gradient(45deg,#cbd5e1_0,#cbd5e1_3px,transparent_3px,transparent_6px)]" />Quiet hours</span>
        </div>
      </div>

      <div className="bg-white rounded-xl border-2 border-gray-200 overflow-hidden shadow-sm">
        <table className="w-full">
          <thead className="bg-[#F8FAFC] border-b border-[#E5E7EB]">
            <tr><th className={cx(thLeft, 'w-[150px]')}>Time</th><th className={thLeft}>On screen</th><th className={cx(thLeft, 'w-[300px]')}>Why</th></tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB]">
            {plan.periods.map(p => (
              <tr key={p.from} className={cx(p === current && 'bg-[#4EBEE3]/5')}>
                <td className={cx(tdCls, 'text-[13px] font-medium text-[#16274D] whitespace-nowrap')}>{label(p)}{p === current && <span className="ml-2 text-[11px] font-semibold text-[#4EBEE3]">NOW</span>}</td>
                <td className={tdCls}>
                  {p.cards.length
                    ? <div className="flex flex-wrap gap-x-4 gap-y-1.5">{p.cards.map(c => <span key={c.id} className="inline-flex items-center gap-1.5">{name(c)}<span className="text-[12px] text-[#6B7280]">{priorityLabel(c.priority)} · {turnText(c)}</span></span>)}</div>
                    : <span className="text-[13px] text-[#6B7280]">{p.kind === 'quiet' ? 'Nothing: quiet hours' : 'No moments'}</span>}
                </td>
                <td className={cx(tdCls, 'text-[13px] text-[#16274D]')}>
                  {p.kind === 'new' ? <>Just started: shown first, for its own turn{p.chime ? ' · chime' : ''}</>
                    : p.kind === 'always' ? (p.cards.length > 1 ? 'Always on: these take turns; other moments wait' : 'Always on: other moments wait until it ends')
                    : p.kind === 'rotation' ? (p.cards.length > 1 ? 'Taking turns, each for its priority’s time' : 'The only moment due')
                    : p.kind === 'quiet' ? `Quiet hours (Rotation)` : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {plan.off.length > 0 && (
        <div className="bg-white rounded-xl border-2 border-gray-200 overflow-hidden shadow-sm">
          <table className="w-full">
            <thead className="bg-[#F8FAFC] border-b border-[#E5E7EB]">
              <tr><th className={thLeft}>Not on this timetable</th><th className={thLeft}>Why</th></tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {plan.off.map(o => (
                <tr key={o.moment.id}>
                  <td className={tdCls}><button type="button" onClick={() => onOpen(o.type, o.moment)} className={cx(nameCls, 'hover:underline text-left')}>{o.name}</button></td>
                  <td className={cx(tdCls, 'text-[13px] text-[#16274D]')}>{o.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
