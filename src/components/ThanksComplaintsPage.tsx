/**
 * Survey → Thanks & Complaints: the cards patients send from the Feedback button, as they arrive, and what the screens
 * offer: each card on or off, and what it can be about.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, Eye, Heart, Megaphone, MessageSquareHeart, Plus, Search, Trash2, X } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import InlineEditCell from './InlineEditCell';
import PillTabs from './PillTabs';
import TablePagination from './TablePagination';
import TableSortIcon from './TableSortIcon';
import { MultiSelectDropdown, SingleSelectDropdown } from './UnifiedDropdown';
import { Toggle } from './food/foodAtoms';
import { loadRules, type FeedbackCard } from '../services/feedbackDefaults';
import { setRules } from '../services/feedbackScreens';
import { FEEDBACK_STATUSES, SENT_FROM, sentFrom, setFeedbackStatus, useFeedback, type FeedbackEntry, type FeedbackStatus } from '../services/patientFeedback';

const thCls = "py-3 px-4 text-left text-[12px] font-semibold text-[#16274D] font-['Poppins',sans-serif] select-none";
const tdCls = 'py-3.5 px-4';
const textCls = "text-[13px] text-[#19233a] font-['Poppins',sans-serif]";
const checkboxCls = 'w-4 h-4 rounded border-2 border-gray-300 text-[#4EBEE3] focus:ring-2 focus:ring-[#4EBEE3]/20 cursor-pointer';
const cardCls = 'bg-white rounded-xl border-2 border-gray-200 overflow-hidden shadow-sm';
const TYPES = { thanks: 'Thank-you', complaint: 'Complaint' } as const;
const TYPE_PILL = { thanks: 'bg-green-50 text-green-700', complaint: 'bg-amber-50 text-amber-700' } as const;
const STATUS_PILL: Record<FeedbackStatus, string> = { New: 'bg-blue-50 text-blue-700', 'In progress': 'bg-amber-50 text-amber-700', Closed: 'bg-gray-100 text-gray-700' };
const PER_PAGE = 25;
/** As many as fit the screens' list. */
const MAX_TOPICS = 12;

const when = (t: number) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
const typeOf = (r: FeedbackEntry) => (r.kind === 'thanks' ? 'thanks' : 'complaint') as keyof typeof TYPES;
const Pill = ({ className, children }: { className: string; children: ReactNode }) => <span className={`inline-flex px-2.5 py-1 rounded-full text-[12px] font-medium whitespace-nowrap font-['Poppins',sans-serif] ${className}`}>{children}</span>;
const StatusSelect = ({ row }: { row: FeedbackEntry }) => (
  <select
    value={row.status}
    onChange={(e) => void setFeedbackStatus([row.id], e.target.value as FeedbackStatus)}
    aria-label={`Status of number ${row.no}`}
    className={`px-3 py-1 rounded-full text-[12px] font-medium cursor-pointer border-0 focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/40 font-['Poppins',sans-serif] ${STATUS_PILL[row.status]}`}
  >
    {FEEDBACK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
  </select>
);

export default function ThanksComplaintsPage() {
  const [tab, setTab] = useState('received');
  const { rows, status, error } = useFeedback();
  const cards = useMemo(() => rows.filter((r) => r.kind !== 'survey'), [rows]);
  const open = cards.filter((r) => r.kind === 'complaint' && r.status !== 'Closed').length;
  return (
    <div className="flex-1 bg-white overflow-auto p-8">
      <div className="flex items-center gap-3 mb-6">
        <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-[#4EBEE3]/10"><MessageSquareHeart size={20} className="text-[#4EBEE3]" strokeWidth={2} /></div>
        <div>
          <h1 className="text-[24px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">Thanks &amp; Complaints</h1>
          <p className="text-[14px] text-[#6B7280] font-['Poppins',sans-serif]">
            {error ?? (status === 'connecting' ? 'Loading…' : `${cards.length} received in the last 6 months, ${open} open ${open === 1 ? 'complaint' : 'complaints'}`)}
          </p>
        </div>
      </div>
      <PillTabs className="mb-5" activeTab={tab} onChange={setTab} tabs={[{ id: 'received', label: 'Received' }, { id: 'settings', label: 'Settings' }]} />
      {tab === 'received' ? <Received cards={cards} loading={status === 'connecting'} /> : <SettingsTab />}
    </div>
  );
}

type SortKey = 'no' | 'type' | 'topic' | 'note' | 'room' | 'from' | 'at' | 'status';
const sortValue: Record<SortKey, (r: FeedbackEntry) => string | number> = {
  no: (r) => r.no, type: (r) => r.kind, topic: (r) => r.nameEn, note: (r) => r.note, room: (r) => r.room, from: sentFrom, at: (r) => r.createdAt, status: (r) => FEEDBACK_STATUSES.indexOf(r.status),
};

function Received({ cards, loading }: { cards: FeedbackEntry[]; loading: boolean }) {
  const [search, setSearch] = useState('');
  const [types, setTypes] = useState<string[]>([]);
  const [topics, setTopics] = useState<string[]>([]);
  const [sources, setSources] = useState<string[]>([]);
  const [statuses, setStatuses] = useState<string[]>([]);
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'at', dir: 'desc' });
  const [selected, setSelected] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);

  const q = search.trim().toLowerCase();
  const list = cards
    .filter((r) => (!q || [r.note, r.room, r.mrn, r.nameEn, r.nameAr, String(r.no)].some((v) => v.toLowerCase().includes(q)))
      && (!types.length || types.includes(TYPES[typeOf(r)])) && (!topics.length || topics.includes(r.nameEn))
      && (!sources.length || sources.includes(sentFrom(r))) && (!statuses.length || statuses.includes(r.status)))
    .sort((a, b) => {
      const x = sortValue[sort.key](a), y = sortValue[sort.key](b);
      return (sort.dir === 'asc' ? 1 : -1) * (typeof x === 'number' ? x - (y as number) : x.localeCompare(y as string, undefined, { numeric: true }));
    });
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE)), at = Math.min(page, pages);
  const shown = list.slice((at - 1) * PER_PAGE, at * PER_PAGE);
  const filtered = !!q || types.length + topics.length + sources.length + statuses.length > 0;
  const changed = <T,>(set: (v: T) => void) => (v: T) => { set(v); setSelected([]); setPage(1); };
  const all = list.length > 0 && list.every((r) => selected.includes(r.id));
  const th = (label: string, key: SortKey) => (
    <th className={`${thCls} cursor-pointer hover:bg-gray-100 transition-colors`} onClick={() => setSort((s) => ({ key, dir: s.key === key && s.dir === 'asc' ? 'desc' : 'asc' }))} aria-sort={sort.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <span className="inline-flex items-center gap-2">{label}<TableSortIcon field={key} currentField={sort.key} direction={sort.dir} /></span>
    </th>
  );
  const one = cards.find((r) => r.id === openId);

  return (
    <>
      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={(e) => changed(setSearch)(e.target.value)} placeholder="Search message, room or MRN..."
            className="w-full pl-9 pr-3 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/50 focus:border-[#4EBEE3] transition-all text-[14px] font-['Poppins',sans-serif]" />
        </div>
        <div className="flex-1" />
        {selected.length > 0 && (
          <SingleSelectDropdown options={[...FEEDBACK_STATUSES]} value="" placeholder={`Mark ${selected.length} as...`} className="min-w-[160px]"
            onChange={(v) => { void setFeedbackStatus(selected, v as FeedbackStatus); setSelected([]); }} />
        )}
        <MultiSelectDropdown options={Object.values(TYPES)} selectedValues={types} onChange={changed(setTypes)} placeholder="Type" className="min-w-[140px]" showSelectAll={false} />
        <MultiSelectDropdown options={[...new Set(cards.map((r) => r.nameEn))].sort()} selectedValues={topics} onChange={changed(setTopics)} placeholder="About" className="min-w-[150px]" showSelectAll={false} />
        <MultiSelectDropdown options={Object.values(SENT_FROM)} selectedValues={sources} onChange={changed(setSources)} placeholder="Sent from" className="min-w-[150px]" showSelectAll={false} />
        <MultiSelectDropdown options={[...FEEDBACK_STATUSES]} selectedValues={statuses} onChange={changed(setStatuses)} placeholder="Status" className="min-w-[140px]" showSelectAll={false} />
      </div>
      <div className={cardCls}>
        {list.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-14 px-5">
            <div className="w-14 h-14 rounded-full bg-[#f7f8fb] flex items-center justify-center text-[#9099ab] mb-3"><MessageSquareHeart size={26} /></div>
            <div className="font-semibold text-[#16274D] font-['Poppins',sans-serif]">{loading ? 'Loading…' : filtered ? 'Nothing matches your filters' : 'Nothing received yet'}</div>
            {!loading && <div className="text-[13px] text-[#5d6678] mt-1">{filtered ? 'Try adjusting filters, or clear the search.' : 'Thank-you cards and complaints show here as soon as a patient sends one.'}</div>}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-[#F8FAFC] border-b border-[#E5E7EB]">
                <tr>
                  <th className="w-[50px] py-3 px-4"><input type="checkbox" checked={all} onChange={() => setSelected(all ? [] : list.map((r) => r.id))} className={checkboxCls} aria-label="Select all" /></th>
                  {th('No', 'no')}{th('Type', 'type')}{th('About', 'topic')}{th('Message', 'note')}{th('Room', 'room')}{th('Sent from', 'from')}{th('Time', 'at')}{th('Status', 'status')}
                  <th className={`${thCls} w-[96px] text-center`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {shown.map((r) => (
                  <tr key={r.id} onClick={() => setOpenId(r.id)} className="hover:bg-[#F8FAFC] transition-colors cursor-pointer">
                    <td className={tdCls}><input type="checkbox" checked={selected.includes(r.id)} onClick={(e) => e.stopPropagation()} onChange={() => setSelected((s) => (s.includes(r.id) ? s.filter((x) => x !== r.id) : [...s, r.id]))} className={checkboxCls} aria-label={`Select number ${r.no}`} /></td>
                    <td className={`${tdCls} ${textCls}`}>{r.no}</td>
                    <td className={tdCls}><Pill className={TYPE_PILL[typeOf(r)]}>{TYPES[typeOf(r)]}</Pill></td>
                    <td className={`${tdCls} ${textCls} font-medium whitespace-nowrap`}>{r.nameEn}</td>
                    <td className={`${tdCls} ${textCls} max-w-[360px]`}>{r.note ? <span dir="auto" className="block truncate text-left">{r.note}</span> : <span className="text-[#16274D]/40">-</span>}</td>
                    <td className={`${tdCls} ${textCls} whitespace-nowrap`}>{r.room}</td>
                    <td className={`${tdCls} ${textCls} whitespace-nowrap`}>{sentFrom(r)}</td>
                    <td className={`${tdCls} ${textCls} whitespace-nowrap`}>{when(r.createdAt)}</td>
                    <td className={tdCls}><span onClick={(e) => e.stopPropagation()}><StatusSelect row={r} /></span></td>
                    <td className={tdCls}>
                      <div className="flex items-center justify-center gap-1">
                        <button onClick={(e) => { e.stopPropagation(); setOpenId(r.id); }} className="p-1.5 hover:bg-[#4EBEE3]/10 rounded-lg transition-colors cursor-pointer" title="View"><Eye size={14} className="text-[#4EBEE3]" strokeWidth={2} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {pages > 1 && <div className="mt-6"><TablePagination currentPage={at} totalItems={list.length} itemsPerPage={PER_PAGE} onPageChange={setPage} itemLabel="cards" showRowsPerPage={false} /></div>}

      {one && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setOpenId(null)}>
          <div role="dialog" aria-label={`${TYPES[typeOf(one)]} number ${one.no}`} className="bg-white rounded-xl w-full max-w-xl max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-[18px] font-medium text-[#0f1729] font-['Poppins',sans-serif]">{one.nameEn}</h3>
                <p className="text-[13px] text-[#0f1729]/60 font-['Poppins',sans-serif] mt-0.5">{TYPES[typeOf(one)]} number {one.no}</p>
              </div>
              <button onClick={() => setOpenId(null)} title="Close" className="p-2 hover:bg-gray-100 rounded-lg transition-colors"><X size={20} className="text-[#0f1729]/60" strokeWidth={2} /></button>
            </div>
            <div className="p-6 overflow-auto space-y-5">
              <p dir="auto" className={`text-[15px] leading-relaxed whitespace-pre-wrap break-words text-start font-['Poppins',sans-serif] ${one.note ? 'text-[#0f1729]' : 'text-[#0f1729]/50'}`}>{one.note || 'The patient did not write a message.'}</p>
              <div className="grid grid-cols-2 gap-4 bg-gray-50 rounded-lg p-4">
                {([['Room', one.room], ['Patient (MRN)', one.mrn || '-'], ['Sent from', sentFrom(one)], ['Time', when(one.createdAt)]] as const).map(([k, v]) => (
                  <div key={k}><p className="text-[12px] text-[#0f1729]/60 font-['Poppins',sans-serif] mb-1">{k}</p><p className="text-[14px] font-medium text-[#0f1729] font-['Poppins',sans-serif]">{v}</p></div>
                ))}
              </div>
              <div className="flex items-center gap-3">
                <StatusSelect row={one} />
                {one.statusBy && one.status !== 'New' && <span className="text-[12px] text-[#0f1729]/60 font-['Poppins',sans-serif]">{one.statusBy}, {when(one.statusAt)}</span>}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function SettingsTab() {
  const [rules, setLocal] = useState(loadRules);
  const save = (kind: 'thanks' | 'complaints', card: FeedbackCard) => setLocal(setRules({ [kind]: card }));
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
      <CardSettings title="Thank-you cards" icon={<Heart size={18} />} card={rules.thanks} onChange={(c) => save('thanks', c)} />
      <CardSettings title="Complaints" icon={<Megaphone size={18} />} card={rules.complaints} onChange={(c) => save('complaints', c)} />
    </div>
  );
}

function CardSettings({ title, icon, card, onChange }: { title: string; icon: ReactNode; card: FeedbackCard; onChange: (c: FeedbackCard) => void }) {
  const [adding, setAdding] = useState<{ en: string; ar: string } | null>(null);
  const setTopics = (topics: FeedbackCard['topics']) => onChange({ ...card, topics });
  const taken = (en: string, but?: string) => card.topics.some((t) => t.id !== but && t.en.toLowerCase() === en.toLowerCase());
  const rename = (id: string, field: 'en' | 'ar', value: string) => {
    if (field === 'en' && !value) return void toast.error('The English name cannot be empty');
    if (field === 'en' && taken(value, id)) return void toast.error('This topic is already in the list');
    setTopics(card.topics.map((t) => (t.id === id ? { ...t, [field]: value } : t)));
    toast.success('Updated successfully');
  };
  const add = () => {
    const en = adding?.en.trim() ?? '';
    if (!en) return void toast.error('Write the English name first');
    if (taken(en)) return void toast.error('This topic is already in the list');
    setTopics([...card.topics, { id: Date.now().toString(36), en, ar: adding!.ar.trim() }]);
    setAdding(null);
    toast.success('Topic added');
  };
  const remove = (id: string) => {
    if (card.topics.length === 1) return void toast.error('Keep at least one topic, or switch the card off');
    const before = card;
    setTopics(card.topics.filter((t) => t.id !== id));
    toast.success('Topic removed', { action: { label: 'Undo', onClick: () => onChange(before) } });
  };
  const inputCls = "w-full px-2 py-1 border border-[#4EBEE3] rounded text-[13px] font-['Poppins',sans-serif] text-[#19233a] focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/20";
  return (
    <div className={cardCls}>
      <div className="flex items-center justify-between px-5 py-4">
        <div className="flex items-center gap-3 text-[#4EBEE3]">{icon}<h2 className="text-[16px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">{title}</h2></div>
        <label className="flex items-center gap-2 text-[13px] text-[#16274D] font-['Poppins',sans-serif]">
          {card.on ? 'On the screens' : 'Off'}<Toggle on={card.on} onClick={() => onChange({ ...card, on: !card.on })} />
        </label>
      </div>
      {card.on && (
        <>
          <table className="w-full border-t border-[#E5E7EB]">
            <thead className="bg-[#F8FAFC] border-b border-[#E5E7EB]"><tr><th className={thCls}>About (EN)</th><th className={thCls}>About (AR)</th><th className={`${thCls} w-[96px] text-center`}>Actions</th></tr></thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {card.topics.map((t) => (
                <tr key={t.id} className="hover:bg-[#F8FAFC] transition-colors">
                  <td className={`${tdCls} ${textCls} font-medium`}><InlineEditCell value={t.en} onSave={(v) => rename(t.id, 'en', v)} placeholder="Name (English)" /></td>
                  <td className={`${tdCls} ${textCls} text-left`}>
                    <InlineEditCell value={t.ar} onSave={(v) => rename(t.id, 'ar', v)} placeholder="الاسم (عربي)" dir="rtl" />
                    {!t.ar && <span className="inline-flex items-center gap-1.5 text-[12px] text-[#b9770b]"><AlertTriangle size={13} /> Missing, the English name is shown</span>}
                  </td>
                  <td className={tdCls}><div className="flex justify-center"><button onClick={() => remove(t.id)} title="Delete" className="p-1.5 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"><Trash2 size={14} className="text-red-500" strokeWidth={2} /></button></div></td>
                </tr>
              ))}
              {adding && (
                <tr>
                  {(['en', 'ar'] as const).map((k) => (
                    <td key={k} className={tdCls}>
                      <input autoFocus={k === 'en'} dir={k === 'ar' ? 'rtl' : 'ltr'} value={adding[k]} placeholder={k === 'en' ? 'Name (English)' : 'الاسم (عربي)'} className={inputCls}
                        onChange={(e) => setAdding({ ...adding, [k]: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') add(); if (e.key === 'Escape') setAdding(null); }} />
                    </td>
                  ))}
                  <td className={tdCls}><div className="flex justify-center gap-2 text-[13px] font-medium"><button onClick={add} className="text-[#4EBEE3]">Add</button><button onClick={() => setAdding(null)} className="text-[#5d6678]">Cancel</button></div></td>
                </tr>
              )}
            </tbody>
          </table>
          {!adding && card.topics.length < MAX_TOPICS && (
            <button onClick={() => setAdding({ en: '', ar: '' })} className="flex items-center gap-2 px-5 py-3 text-[13px] font-medium text-[#4EBEE3] border-t border-[#E5E7EB] w-full hover:bg-[#F8FAFC] font-['Poppins',sans-serif]"><Plus size={15} /> Add topic</button>
          )}
        </>
      )}
    </div>
  );
}
