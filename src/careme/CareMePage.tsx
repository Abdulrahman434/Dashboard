/**
 * CareMe — what patients see in CareMe on the bedside and the TV: whole categories or single details, per device type,
 * and the code that says where each detail comes from. The whole of CareMe is switched in the row above the page.
 */
import { Fragment, useMemo, useState } from 'react';
import { ChevronDown, Heart, Search } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { MultiSelectDropdown } from '../components/UnifiedDropdown';
import { BoxCheck, cx } from '../moments/fields';
import { SCREEN_TYPES, SECTIONS, isHidden, setShown, useHiddenSections } from '../services/screenSections';
import type { Platform } from '../moments/types';
import { CAREME, SOURCE_LABEL, categoryOn, type CareMeCategory, type CareMeDetail, type CareMeSource } from './catalog';

const SCREENS = SCREEN_TYPES.filter((t) => SECTIONS.careme.on.includes(t.value));
const SOURCES = Object.keys(SOURCE_LABEL) as CareMeSource[];
const thLeft = "py-3 px-4 text-left text-[12px] font-semibold text-[#16274D] font-['Poppins',sans-serif]";
const thCenter = "py-3 px-4 text-center text-[12px] font-semibold text-[#16274D] font-['Poppins',sans-serif]";
const tdCls = 'py-3 px-4';

const copyCode = (code: string) => {
  navigator.clipboard?.writeText(`{${code}}`).then(() => toast.success(`{${code}} copied`, { duration: 1500 }), () => toast.error('Could not copy'));
};
const detailText = (d: CareMeDetail) => [d.en, d.ar, d.code, d.hl7, d.from].filter(Boolean).join(' ').toLowerCase();

export default function CareMePage() {
  const hidden = useHiddenSections();
  const [search, setSearch] = useState('');
  const [sources, setSources] = useState<string[]>([]);
  const [states, setStates] = useState<string[]>([]);
  const [closed, setClosed] = useState<string[]>([]);

  const q = search.trim().toLowerCase();
  const filtering = !!q || !!sources.length || !!states.length;
  const offSomewhere = (c: CareMeCategory, d: CareMeDetail) => d.on.some((p) => isHidden(hidden, `careme.${c.id}.${d.id}`, p));
  const rows = useMemo(() => CAREME.map((c) => {
    const nameHit = !!q && `${c.en} ${c.ar}`.toLowerCase().includes(q);
    return {
      c,
      details: c.details.filter((d) => (!q || nameHit || detailText(d).includes(q))
        && (!sources.length || sources.includes(SOURCE_LABEL[d.source]))
        && (!states.length || states.includes(offSomewhere(c, d) ? 'Hidden' : 'Shown'))),
    };
  }).filter((r) => r.details.length),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [q, sources, states, hidden]);

  const total = CAREME.reduce((n, c) => n + c.details.length, 0);
  const off = CAREME.reduce((n, c) => n + c.details.filter((d) => offSomewhere(c, d)).length, 0);

  const change = (key: string, name: string, screen: Platform, shown: boolean) => {
    const label = SCREENS.find((s) => s.value === screen)!.label;
    if (setShown([key], [screen], shown)) toast.success(`${name} is ${shown ? 'shown' : 'hidden'} on ${label}`, { duration: 2000 });
  };
  /** One checkbox. `parent`: what it sits in is hidden, so it can't show until that is switched on. */
  const cell = (key: string, name: string, on: Platform[], parent: string) => SCREENS.map((s) => {
    if (!on.includes(s.value)) return <td key={s.value} className={cx(tdCls, 'text-center text-gray-300')} title={`Not on ${s.label}`}>–</td>;
    const under = isHidden(hidden, parent, s.value);
    return (
      <td key={s.value} className={cx(tdCls, 'text-center')}>
        <span className={cx('inline-flex align-middle', under && 'opacity-40 pointer-events-none')} title={under ? 'Hidden with its section' : undefined}
          aria-label={`${name} on ${s.label}`}>
          <BoxCheck checked={!under && !isHidden(hidden, key, s.value)} onChange={(v) => change(key, name, s.value, v)} />
        </span>
      </td>
    );
  });

  return (
    <div className="p-4 md:p-8 font-['Poppins',sans-serif]">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-[24px] font-semibold text-[#16274D]">CareMe</h1>
          <div className="text-[14px] text-[#6B7280]">{CAREME.length} categories, {total} details{off ? `, ${off} hidden on a screen` : ''}</div>
        </div>
      </div>

      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or code..."
            className="w-full pl-9 pr-3 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/50 focus:border-[#4EBEE3] transition-all text-[14px]" />
        </div>
        <div className="flex-1" />
        <MultiSelectDropdown options={SOURCES.map((s) => SOURCE_LABEL[s])} selectedValues={sources} onChange={setSources} placeholder="Comes from" className="min-w-[200px]" showSelectAll={false} />
        <MultiSelectDropdown options={['Shown', 'Hidden']} selectedValues={states} onChange={setStates} placeholder="Status" className="min-w-[140px]" showSelectAll={false} />
      </div>

      <div className="bg-white rounded-xl border-2 border-gray-200 overflow-hidden shadow-sm">
        {!rows.length ? (
          <div className="flex flex-col items-center justify-center text-center py-14 px-5">
            <div className="w-14 h-14 rounded-full bg-[#f7f8fb] flex items-center justify-center text-[#9099ab] mb-3"><Heart size={26} /></div>
            <div className="font-semibold text-[#16274D]">Nothing matches your filters</div>
            <div className="text-[13px] text-[#5d6678] mt-1">Try adjusting filters, or clear the search.</div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-[#F8FAFC] border-b border-[#E5E7EB]">
                <tr>
                  <th className={thLeft}>Name (EN)</th>
                  <th className={thLeft}>Name (AR)</th>
                  <th className={thLeft}>Code</th>
                  <th className={thLeft}>Comes from</th>
                  {SCREENS.map((s) => <th key={s.value} className={thCenter} style={{ width: 120 }}>{s.label}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {rows.map(({ c, details }) => {
                  const open = filtering || !closed.includes(c.id);
                  return (
                    <Fragment key={c.id}>
                      <tr className="bg-[#F8FAFC]/70">
                        <td className={tdCls}>
                          <button type="button" aria-expanded={open} onClick={() => setClosed((x) => (x.includes(c.id) ? x.filter((i) => i !== c.id) : [...x, c.id]))}
                            className="inline-flex items-center gap-2 text-start text-[14px] font-semibold text-[#16274D]">
                            <ChevronDown size={16} className={cx('text-[#6B7280] transition-transform shrink-0', !open && '-rotate-90')} />{c.en}
                          </button>
                        </td>
                        <td className={cx(tdCls, 'text-[14px] font-semibold text-[#16274D] text-left')} dir="rtl">{c.ar}</td>
                        <td className={cx(tdCls, 'text-[12.5px] text-[#6B7280]')} colSpan={2}>{c.details.length} {c.details.length === 1 ? 'detail' : 'details'}</td>
                        {cell(`careme.${c.id}`, c.en, categoryOn(c), 'careme')}
                      </tr>
                      {open && details.map((d) => (
                        <tr key={d.id} className="hover:bg-[#F8FAFC] transition-colors">
                          <td className={cx(tdCls, 'ps-10 text-[13.5px] font-medium text-[#19233a]')}>{d.en}</td>
                          <td className={cx(tdCls, 'text-[13.5px] text-[#19233a] text-left')} dir="rtl">{d.ar}</td>
                          <td className={tdCls}>
                            <button type="button" onClick={() => copyCode(d.code)} title="Copy the code"
                              className="inline-block rounded-md bg-[#eaf7fc] hover:bg-[#d8f0f9] text-[#1d7da3] px-2 py-0.5 text-[12.5px] font-mono transition-colors">{`{${d.code}}`}</button>
                          </td>
                          <td className={tdCls}>
                            <span className="text-[13px] text-[#19233a]">{SOURCE_LABEL[d.source]}</span>
                            {(d.hl7 || d.from) && <span className="block text-[12px] text-[#6B7280]">{[d.hl7, d.from !== d.hl7 && d.from].filter(Boolean).join(' · ')}</span>}
                          </td>
                          {cell(`careme.${c.id}.${d.id}`, d.en, d.on, `careme.${c.id}`)}
                        </tr>
                      ))}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
