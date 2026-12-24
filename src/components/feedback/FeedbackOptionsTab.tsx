import { useEffect, useMemo, useState } from 'react';
import {
  Search, Plus, Eye, Edit2, Trash2, ExternalLink, AlertTriangle, X, MonitorPlay,
  ListOrdered, ClipboardList, Link2, Image as ImageIcon,
} from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import InlineEditCell from '../InlineEditCell';
import TableSortIcon from '../TableSortIcon';
import { MultiSelectDropdown, SingleSelectDropdown } from '../UnifiedDropdown';
import { loadRules } from '../../services/feedbackDefaults';
import { setRules } from '../../services/feedbackScreens';
import OptionIcon, { useBrandColors } from './OptionIcon';
import PatientScreenPreview from './PatientScreenPreview';
import InfoTip from './InfoTip';
import FeedbackOrderModal from './FeedbackOrderModal';
import FeedbackOptionDrawer, { SurveyChoice } from './FeedbackOptionDrawer';
import { FeedbackOption, OPTION_TYPE_LABELS, OptionType, feedbackBehavior } from './feedbackOptions';

interface Props {
  options: FeedbackOption[];
  setOptions: (next: FeedbackOption[]) => void;
  surveys: SurveyChoice[];
  onPreviewSurvey: (surveyId: string) => void;
  onRenameSurvey: (surveyId: string, field: 'nameEn' | 'nameAr', value: string) => void;
  onEditSurvey: (surveyId: string) => void;
  /** open the survey wizard from the drawer ("Create Survey") */
  onCreateSurvey: () => void;
  /** set after a survey was created from the drawer: reopen the drawer with it selected */
  reopenWithSurveyId: string | null;
  onReopenHandled: () => void;
}

type SortKey = 'order' | 'nameEn' | 'nameAr' | 'type' | 'target' | 'status';

const thCls =
  "py-3 px-4 text-left text-[12px] font-semibold text-[#16274D] font-['Poppins',sans-serif] select-none";
const tdCls = 'py-3.5 px-4';
const checkboxCls =
  'w-4 h-4 rounded border-2 border-gray-300 text-[#4EBEE3] focus:ring-2 focus:ring-[#4EBEE3]/20 cursor-pointer';
const secondaryBtn =
  "flex items-center gap-2 px-4 py-2.5 border border-gray-300 bg-white text-[#16274D] hover:bg-gray-50 rounded-lg transition-colors font-['Poppins',sans-serif] text-[14px] font-medium disabled:opacity-50 disabled:cursor-not-allowed";
const primaryBtn =
  "flex items-center gap-2 px-5 py-2.5 bg-[#16274D] hover:bg-[#0f1c38] text-white rounded-lg transition-colors font-['Poppins',sans-serif] text-[14px] font-medium";

const TYPE_PILL: Record<OptionType, string> = {
  survey: 'bg-blue-50 text-blue-700',
  link: 'bg-violet-50 text-violet-700',
  image: 'bg-slate-100 text-slate-700',
};

const AUTO_RULE =
  'The screens adapt automatically. No active options: they have no survey. One: CareTV opens it directly. Two or more: they show as tiles in the order you set. CareInn15 always shows them as tiles, next to Concern and Appreciation.';

/** How soon the same bed may answer the same survey again. */
const AGAIN: [string, string][] = [['1', 'Every hour'], ['2', 'Every 2 hours'], ['3', 'Every 3 hours'], ['6', 'Every 6 hours'], ['12', 'Every 12 hours'], ['24', 'Once a day'], ['168', 'Once a week']];

export default function FeedbackOptionsTab({
  options, setOptions, surveys, onPreviewSurvey, onRenameSurvey, onEditSurvey,
  onCreateSurvey, reopenWithSurveyId, onReopenHandled,
}: Props) {
  const [search, setSearch] = useState('');
  const [filterTypes, setFilterTypes] = useState<string[]>([]);
  const [filterStatuses, setFilterStatuses] = useState<string[]>([]);
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' } | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [drawer, setDrawer] = useState<{ option: FeedbackOption | null; presetSurveyId?: string } | null>(null);
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);
  const [showScreenPreview, setShowScreenPreview] = useState(false);
  const [showOrder, setShowOrder] = useState(false);
  const [imagePreview, setImagePreview] = useState<FeedbackOption | null>(null);
  const { primary } = useBrandColors();
  const [every, setEvery] = useState(() => String(loadRules().every_hours));

  // back from "Create Survey": reopen the drawer with the new survey picked
  useEffect(() => {
    if (!reopenWithSurveyId) return;
    setDrawer({ option: null, presetSurveyId: reopenWithSurveyId });
    onReopenHandled();
  }, [reopenWithSurveyId, onReopenHandled]);

  const behavior = feedbackBehavior(options);
  const surveyName = (id?: string) => surveys.find((s) => s.id === id)?.nameEn;
  const targetOf = (o: FeedbackOption) =>
    o.type === 'survey' ? (surveyName(o.surveyId) ? 'Edit survey' : '') : o.type === 'link' ? o.url ?? '' : '';
  const typeLabelToKey = (label: string) =>
    (Object.keys(OPTION_TYPE_LABELS) as OptionType[]).find((k) => OPTION_TYPE_LABELS[k] === label);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const typeKeys = filterTypes.map(typeLabelToKey);
    let list = options
      .map((o, idx) => ({ o, order: idx + 1 }))
      .filter(({ o }) => {
        if (q && !o.nameEn.toLowerCase().includes(q) && !o.nameAr.includes(search.trim())) return false;
        if (typeKeys.length && !typeKeys.includes(o.type)) return false;
        if (filterStatuses.length && !filterStatuses.includes(o.status)) return false;
        return true;
      });
    if (sort) {
      const m = sort.dir === 'asc' ? 1 : -1;
      list = [...list].sort((a, b) => {
        switch (sort.key) {
          case 'order': return m * (a.order - b.order);
          case 'nameEn': return m * a.o.nameEn.localeCompare(b.o.nameEn);
          case 'nameAr': return m * a.o.nameAr.localeCompare(b.o.nameAr);
          case 'type': return m * OPTION_TYPE_LABELS[a.o.type].localeCompare(OPTION_TYPE_LABELS[b.o.type]);
          case 'target': return m * targetOf(a.o).localeCompare(targetOf(b.o));
          case 'status': return m * a.o.status.localeCompare(b.o.status);
        }
      });
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options, search, filterTypes, filterStatuses, sort, surveys]);

  const hasFilters = !!search.trim() || filterTypes.length > 0 || filterStatuses.length > 0;
  const clearSelection = () => setSelected([]);
  const toggleSort = (key: SortKey) =>
    setSort((s) => (s?.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }));

  const update = (id: string, patch: Partial<FeedbackOption>) =>
    setOptions(options.map((o) => (o.id === id ? { ...o, ...patch } : o)));

  const saveInlineName = (o: FeedbackOption, field: 'nameEn' | 'nameAr', value: string) => {
    if (!value.trim()) return toast.error('Title cannot be empty');
    // survey options are named by their survey: rename the survey itself
    if (o.type === 'survey' && o.surveyId) return onRenameSurvey(o.surveyId, field, value.trim());
    update(o.id, { [field]: value.trim() });
    toast.success('Updated successfully');
  };

  const saveFromDrawer = (option: FeedbackOption) => {
    const exists = options.some((o) => o.id === option.id);
    setOptions(exists ? options.map((o) => (o.id === option.id ? option : o)) : [...options, option]);
    setDrawer(null);
    toast.success(exists ? 'Feedback option updated' : 'Feedback option added');
  };

  const confirmDelete = () => {
    if (!deleteIds) return;
    setOptions(options.filter((o) => !deleteIds.includes(o.id)));
    setSelected((s) => s.filter((id) => !deleteIds.includes(id)));
    setDeleteIds(null);
    toast.success(deleteIds.length > 1 ? 'Feedback options deleted' : 'Feedback option deleted');
  };

  const preview = (o: FeedbackOption) => {
    if (o.type === 'survey') {
      if (!o.surveyId || !surveyName(o.surveyId)) return toast.error('The linked survey no longer exists');
      onPreviewSurvey(o.surveyId);
    } else if (o.type === 'link') {
      if (o.url) window.open(o.url, '_blank', 'noopener,noreferrer');
    } else {
      setImagePreview(o);
    }
  };

  const saveOrder = (ids: string[]) => {
    const byId = new Map(options.map((o) => [o.id, o]));
    setOptions(ids.map((id) => byId.get(id)!).filter(Boolean));
    setSort(null);
  };

  const sortTh = (label: string, key: SortKey) => (
    <th
      className={`${thCls} cursor-pointer hover:bg-gray-100 transition-colors`}
      onClick={() => toggleSort(key)}
      aria-sort={sort?.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <span className="inline-flex items-center gap-2">
        {label}
        <TableSortIcon field={key} currentField={sort?.key ?? ''} direction={sort?.dir ?? 'asc'} />
      </span>
    </th>
  );

  const allSelected = rows.length > 0 && rows.every(({ o }) => selected.includes(o.id));

  // Read-only line: what the patient gets right now
  const statusLine = (() => {
    if (behavior.kind === 'none') {
      return (
        <span className="inline-flex items-center gap-1.5 text-amber-700">
          <AlertTriangle size={14} /> No active options. The screens have no survey, and CareTV leaves Feedback out.
        </span>
      );
    }
    if (behavior.kind === 'direct') {
      return (
        <span>
          1 active option. CareTV opens <span className="font-semibold text-[#16274D]">{behavior.option.nameEn}</span> directly; CareInn15 shows it as a tile.
        </span>
      );
    }
    return <span>{behavior.active.length} active options. Feedback shows them as tiles.</span>;
  })();

  const modals = (
    <>
      {drawer && (
        <FeedbackOptionDrawer
          option={drawer.option}
          presetSurveyId={drawer.presetSurveyId}
          surveys={surveys}
          onClose={() => setDrawer(null)}
          onSave={saveFromDrawer}
          onCreateSurvey={() => { setDrawer(null); onCreateSurvey(); }}
        />
      )}
      {showScreenPreview && (
        <PatientScreenPreview options={options} surveys={surveys} onClose={() => setShowScreenPreview(false)} />
      )}
      {showOrder && (
        <FeedbackOrderModal options={options} onSave={saveOrder} onClose={() => setShowOrder(false)} />
      )}
    </>
  );

  // ── First-time setup: nothing but an explanation and one action ──
  if (options.length === 0) {
    return (
      <div className="bg-white rounded-xl border-2 border-gray-200 shadow-sm">
        <div className="flex flex-col items-center justify-center text-center py-16 px-6">
          <EmptyIllustration primary={primary} />
          <h2 className="mt-6 text-[18px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">
            Set up the Feedback button
          </h2>
          <p className="mt-2 max-w-md text-[14px] text-[#5d6678] font-['Poppins',sans-serif]">
            Add a survey, a link or an image. With one option, CareTV opens it directly. With more, patients choose from tiles.
          </p>
          <button onClick={() => setDrawer({ option: null })} className={`${primaryBtn} mt-6`}>
            <Plus size={16} strokeWidth={2} /> Add Feedback
          </button>
        </div>
        {modals}
      </div>
    );
  }

  return (
    <div>
      {/* Header: title + read-only behavior line · actions */}
      <div className="flex items-start justify-between gap-4 mb-4 flex-wrap">
        <div>
          <h2 className="text-[18px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">
            Feedback Options ({options.length})
          </h2>
          <div className="mt-0.5 flex items-center gap-1.5 text-[13px] text-[#6B7280] font-['Poppins',sans-serif]">
            {statusLine}
            <InfoTip text={AUTO_RULE} />
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {selected.length > 0 && (
            <button
              onClick={() => setDeleteIds(selected)}
              className="flex items-center gap-2 px-5 py-2.5 bg-[#EF4444] hover:bg-[#DC2626] text-white rounded-lg transition-colors font-['Poppins',sans-serif] text-[14px] font-medium shadow-sm"
            >
              <Trash2 size={16} strokeWidth={2} />
              Delete ({selected.length})
            </button>
          )}
          <button onClick={() => setShowScreenPreview(true)} className={secondaryBtn}>
            <MonitorPlay size={16} strokeWidth={2} /> Preview
          </button>
          <button
            onClick={() => setShowOrder(true)}
            disabled={options.length < 2}
            title={options.length < 2 ? 'Add a second option to set an order' : undefined}
            className={secondaryBtn}
          >
            <ListOrdered size={16} strokeWidth={2} /> Manage Order
          </button>
          <button onClick={() => setDrawer({ option: null })} className={primaryBtn}>
            <Plus size={16} strokeWidth={2} /> Add Feedback
          </button>
        </div>
      </div>

      {/* Filters bar */}
      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(e) => { setSearch(e.target.value); clearSelection(); }}
            placeholder="Search feedback options..."
            className="w-full pl-9 pr-3 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/50 focus:border-[#4EBEE3] transition-all text-[14px] font-['Poppins',sans-serif]"
          />
        </div>
        <div className="flex-1" />
        <div className="flex items-center gap-2 text-[13px] text-[#16274D] font-['Poppins',sans-serif]">
          Each survey can be answered
          <InfoTip text="Counted for each bed and each survey. Until then the screen tells the patient when they can answer again. Thank-you cards and complaints have no limit." />
          <SingleSelectDropdown
            options={(AGAIN.some(([v]) => v === every) ? AGAIN : [...AGAIN, [every, `Every ${every} hours`]]).map(([value, label]) => ({ value, label }))}
            value={every}
            onChange={(v) => { setEvery(v); setRules({ every_hours: Number(v) }); toast.success('Saved. The screens follow it.'); }}
            className="min-w-[160px]"
          />
        </div>
        <MultiSelectDropdown
          options={Object.values(OPTION_TYPE_LABELS)}
          selectedValues={filterTypes}
          onChange={(v) => { setFilterTypes(v); clearSelection(); }}
          placeholder="Type"
          className="min-w-[150px]"
          showSelectAll={false}
        />
        <MultiSelectDropdown
          options={['Active', 'Inactive']}
          selectedValues={filterStatuses}
          onChange={(v) => { setFilterStatuses(v); clearSelection(); }}
          placeholder="Status"
          className="min-w-[140px]"
          showSelectAll={false}
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border-2 border-gray-200 overflow-hidden shadow-sm">
        {rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-14 px-5">
            <div className="w-14 h-14 rounded-full bg-[#f7f8fb] flex items-center justify-center text-[#9099ab] mb-3">
              <Search size={24} />
            </div>
            <div className="font-semibold text-[#16274D] font-['Poppins',sans-serif]">No feedback options match your filters</div>
            <div className="text-[13px] text-[#5d6678] mt-1">Try adjusting filters, or clear the search.</div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-[#F8FAFC] border-b border-[#E5E7EB]">
                <tr>
                  <th className="w-[50px] py-3 px-4">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={() => setSelected(allSelected ? [] : rows.map(({ o }) => o.id))}
                      className={checkboxCls}
                      aria-label="Select all"
                    />
                  </th>
                  {sortTh('Order', 'order')}
                  <th className={thCls}>Icon</th>
                  {sortTh('Name (EN)', 'nameEn')}
                  {sortTh('Name (AR)', 'nameAr')}
                  {sortTh('Type', 'type')}
                  {sortTh('Target', 'target')}
                  {sortTh('Status', 'status')}
                  <th className={`${thCls} w-[128px] text-center`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {rows.map(({ o, order }) => (
                  <tr
                    key={o.id}
                    onClick={() => setDrawer({ option: o })}
                    className="hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                  >
                    <td className={tdCls} onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selected.includes(o.id)}
                        onChange={() => setSelected((s) => (s.includes(o.id) ? s.filter((x) => x !== o.id) : [...s, o.id]))}
                        className={checkboxCls}
                        aria-label={`Select ${o.nameEn}`}
                      />
                    </td>
                    <td className={tdCls}>
                      <span className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-gray-100 text-[13px] text-[#16274D] font-['Poppins',sans-serif]">
                        {order}
                      </span>
                    </td>
                    <td className={tdCls}>
                      <span className={o.status !== 'Active' ? 'opacity-50 inline-flex' : 'inline-flex'}>
                        <OptionIcon icon={o.icon} size={40} />
                      </span>
                    </td>
                    <td className={tdCls}>
                      <span className="inline-block text-[13.5px] font-medium text-[#19233a] font-['Poppins',sans-serif]" onClick={(e) => e.stopPropagation()}>
                        <InlineEditCell value={o.nameEn} onSave={(v) => saveInlineName(o, 'nameEn', v)} placeholder="Name (English)" />
                      </span>
                    </td>
                    <td className={tdCls}>
                      <span className="inline-block text-left text-[13.5px] text-[#19233a]" onClick={(e) => e.stopPropagation()}>
                        <InlineEditCell value={o.nameAr} onSave={(v) => saveInlineName(o, 'nameAr', v)} placeholder="الاسم (عربي)" dir="rtl" />
                      </span>
                    </td>
                    <td className={tdCls}>
                      <span className={`inline-flex px-2.5 py-1 rounded-full text-[12px] font-medium font-['Poppins',sans-serif] ${TYPE_PILL[o.type]}`}>
                        {OPTION_TYPE_LABELS[o.type]}
                      </span>
                    </td>
                    <td className={`${tdCls} text-[13px] text-[#16274D]/80 font-['Poppins',sans-serif] max-w-[220px]`}>
                      {o.type === 'survey' && (
                        surveyName(o.surveyId) ? (
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); o.surveyId && onEditSurvey(o.surveyId); }}
                            className="inline-flex items-center gap-1.5 hover:text-[#4EBEE3]"
                            title="Open this survey in the Survey Builder"
                          >
                            Edit survey <ExternalLink size={13} />
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[12px] text-amber-700">
                            <AlertTriangle size={13} /> Survey missing
                          </span>
                        )
                      )}
                      {o.type === 'link' && (
                        <a
                          href={o.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1.5 max-w-full hover:text-[#4EBEE3]"
                          title={o.url}
                        >
                          <span className="truncate">{o.url}</span>
                          <ExternalLink size={13} className="shrink-0" />
                        </a>
                      )}
                      {o.type === 'image' && <span className="text-[#16274D]/40">—</span>}
                    </td>
                    <td className={tdCls} onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => update(o.id, { status: o.status === 'Active' ? 'Inactive' : 'Active' })}
                        title="Click to toggle"
                        className={`px-3 py-1 rounded-full text-[12px] font-medium font-['Poppins',sans-serif] transition-colors ${
                          o.status === 'Active' ? 'bg-green-100 text-green-700 hover:bg-green-200' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                        }`}
                      >
                        {o.status}
                      </button>
                    </td>
                    <td className={tdCls}>
                      <div className="flex items-center justify-center gap-1">
                        <button onClick={(e) => { e.stopPropagation(); preview(o); }} className="p-1.5 hover:bg-[#4EBEE3]/10 rounded-lg transition-colors" title="Preview">
                          <Eye size={16} className="text-[#4EBEE3]" strokeWidth={2} />
                        </button>
                        <button onClick={(e) => { e.stopPropagation(); setDrawer({ option: o }); }} className="p-1.5 hover:bg-[#4EBEE3]/10 rounded-lg transition-colors" title="Edit">
                          <Edit2 size={16} className="text-[#4EBEE3]" strokeWidth={2} />
                        </button>
                        <button onClick={(e) => { e.stopPropagation(); setDeleteIds([o.id]); }} className="p-1.5 hover:bg-red-50 rounded-lg transition-colors" title="Delete">
                          <Trash2 size={16} className="text-red-500" strokeWidth={2} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modals}

      {deleteIds && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-md p-6" role="alertdialog" aria-modal="true">
            <h3 className="text-[18px] font-medium text-[#0f1729] font-['Poppins',sans-serif] mb-2">
              Delete {deleteIds.length > 1 ? `${deleteIds.length} feedback options` : 'feedback option'}
            </h3>
            <p className="text-[14px] text-[#0f1729]/60 font-['Poppins',sans-serif] mb-6">
              This removes it from the Feedback button. Linked surveys are not deleted. This action cannot be undone.
            </p>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setDeleteIds(null)} className="px-4 py-2 text-[14px] font-medium text-gray-700 hover:bg-gray-100 rounded-lg font-['Poppins',sans-serif]">
                Cancel
              </button>
              <button onClick={confirmDelete} className="px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg text-[14px] font-medium font-['Poppins',sans-serif]">
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {imagePreview && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-6" onClick={() => setImagePreview(null)}>
          <button className="absolute top-4 right-4 p-2 bg-white/90 rounded-full" aria-label="Close preview">
            <X size={18} />
          </button>
          <img
            src={imagePreview.imageEn}
            alt={imagePreview.nameEn}
            className="max-h-full max-w-full rounded-xl bg-white object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}

/** Three mini feedback tiles (survey, link, image) in the hospital's brand color. */
function EmptyIllustration({ primary }: { primary: string }) {
  const tint = `color-mix(in srgb, ${primary} 14%, white)`;
  const tiles = [ClipboardList, Link2, ImageIcon];
  return (
    <div className="relative flex items-end gap-3" aria-hidden>
      {tiles.map((Icon, i) => (
        <div
          key={i}
          className={`w-[84px] rounded-2xl border border-gray-200 bg-white shadow-sm flex flex-col items-center gap-2 py-4 ${i === 1 ? 'h-[112px] -translate-y-2' : 'h-[100px]'}`}
        >
          <span className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: tint }}>
            <Icon size={19} color={primary} />
          </span>
          <span className="w-12 h-1.5 rounded-full bg-gray-200" />
          <span className="w-8 h-1.5 rounded-full bg-gray-100" />
        </div>
      ))}
    </div>
  );
}
