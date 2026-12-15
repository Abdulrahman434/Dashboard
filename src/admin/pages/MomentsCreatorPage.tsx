/**
 * Moments Creator (CareInn support team), three sections:
 *  - Card layouts: only the design (where image, title, subtitle, badge, people and action sit), and whether hospitals may build their own recurring moments on it.
 *  - Card list: the cards made from a layout, with their source, screens, what hospitals may change, content, timing and conditions. Prayer is standard.
 *  - External APIs: endpoints and their field mapping; a card on an API layout picks one.
 * Hospitals then switch cards on in the dashboard (Content Manager → Moments).
 */
import { useEffect, useMemo, useState } from 'react';
import { ArrowUp, ChevronLeft, ChevronRight, Copy, Layers, Pencil, Plus, Sparkles, Trash2, Unlink } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import PillTabs from '../../components/PillTabs';
import { mutate, useAdminDb } from '../store/adminStore';
import {
  Btn, Checkbox, ConfirmDialog, DataTable, EmptyState, FilterSelect, IconBtn, Modal, PageBody, PageHeader, StatusBadge, type Column,
} from '../ui';
import { CARD_H, CARD_W, Fit, MomentCard } from '../../moments/MomentCard';
import { ScreenPreview } from '../../moments/ScreenPreview';
import { Designer, sampleCard } from '../../moments/Designer';
import { TimedImagesField, TimedImagesPreview, newSlot, slotsError } from '../../moments/TimedImages';
import { BLANK_DESIGN, DESIGN_TEMPLATES, TIMED_NAME, isTimed, pickImage } from '../../moments/catalog';
import {
  DAYS, EDITABLE, FEED_KEYS, fromHM, toHM, HIS_EVENTS, allParams, unknownParams, LAYOUTS, PLATFORMS, PRAYERS, PICKABLE_SOURCES, REPEATS, SOURCES, layoutLabel, sampleContext, sourceLabel, tri, whenText,
} from '../../moments/catalog';
import { Chips, Field, ImageField, ImagesField, PreviewPanel, Section, Segmented, Select, Tokens, TriInput, cx, inputCls, useBrand, CtaEditor, ParamInput , BoxCheck, VideoField } from '../../moments/fields';
import { refreshIfStale } from '../../moments/apis';
import { getMomentsDb, mergeLayouts, newMoment, uid, updateMoments, useMomentsDb } from '../../moments/store';
import type { CardLayout, CardType, ExternalFeed, Layout, Platform, Source, Tri } from '../../moments/types';

const deny = () => toast.error('You do not have permission to change moments.');
const audit = (action: string, resource: string, detail?: string) => mutate('content.manage', { action, resource, detail }, () => {});
const nowIso = () => new Date().toISOString();
const slug = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function blankType(layout?: CardLayout): CardType {
  const t = nowIso();
  const c: CardType = {
    id: uid('ct'), key: '', name: tri(), category: 'scheduled', slot: 'moment', layout: 'image-full-dark', source: 'manual-schedule',
    definition: { defaults: { title: tri(), subtitle: tri(), image: '', badge: 'none', cta: { type: 'none', target: '', label: tri() } } },
    hospital_editable: ['active', 'platforms', 'title', 'subtitle', 'image', 'cta', 'schedule'],
    platforms_allowed: ['bedside', 'tv'], status: 'draft', version: 0, created_at: t, updated_at: t,
  };
  applySource(c, 'manual-schedule');
  if (layout) applyLayout(c, layout);
  return c;
}

/** Copy a card layout's design onto a card. */
function applyLayout(d: CardType, l: CardLayout) {
  d.layout_id = l.id;
  d.layout = l.layout;
  if (l.layout === 'designed' && l.design) d.design = structuredClone(l.design); else delete d.design;
  if (l.platforms_allowed?.length) d.platforms_allowed = d.source === 'his' ? l.platforms_allowed.filter(p => p !== 'signage') : [...l.platforms_allowed];
  if (isTimed(l.layout)) {
    applySource(d, 'recurrence');
    const name = TIMED_NAME[l.layout]!;
    if (!d.name.en) d.name = { ...name };
    d.definition = { slots: d.definition.slots?.length ? d.definition.slots : [newSlot()], defaults: { title: { ...name }, subtitle: tri(), image: '', badge: 'none', cta: { type: 'none', target: '', label: tri() } } };
  } else if (d.definition.slots) { delete d.definition.slots; applySource(d, d.source); }
  if (l.hospital_editable) d.hospital_editable = [...new Set([...l.hospital_editable, 'image' as const])].filter(e => !(e === 'schedule' && (d.source === 'his' || d.source === 'external-feed')));
  if (l.layout === 'people' && !d.definition.people?.length)
    d.definition.people = [
      { name: tri('{nurseName}', '{nurseName}', ''), role: tri('Your nurse', 'ممرضتك', ''), image: '{nurseImage}' },
      { name: tri('{doctorName}', '{doctorName}', ''), role: tri('Your doctor', 'طبيبك', ''), image: '{doctorImage}' },
    ];
  if (l.layout === 'journey-stepper' && !d.definition.steps?.length)
    d.definition.steps = [{ key: 'pre-op', label: tri('Preparing', 'التحضير', 'تیاری') }, { key: 'in-surgery', label: tri('In surgery', 'في العملية', 'آپریشن میں') }];
}

/** CareInn's address an outside system posts its items to (one per External API). */
const pushUrl = (feedId: string) => `${(import.meta as unknown as { env: Record<string, string | undefined> }).env.VITE_POC_SUPABASE_URL ?? 'https://<careinn-backend>'}/functions/v1/moments-webhook?feed=${feedId}`;

/** Cards of a group listed together, where the group's first card stands. */
export function byGroup<T extends { group?: string }>(list: T[]): T[] {
  const out: T[] = [];
  for (const c of list) if (!out.includes(c)) out.push(...(c.group ? list.filter(x => x.group === c.group) : [c]));
  return out;
}

/** Set a card's source, and fill what that source needs. */
export function applySource(d: CardType, source: Source) {
  d.source = source;
  d.category = source === 'his' || source === 'external-feed' || source === 'adhan-api' || source === 'third-party' ? 'automatic' : 'scheduled';
  if (source === 'third-party') {
    d.hospital_editable = d.hospital_editable.filter(e => e !== 'schedule');
    d.definition.api ??= { api_id: getMomentsDb().apis[0]?.id ?? '', time_var: '', offset_min: -10, show_for_min: 20 };
  } else delete d.definition.api;
  if (source === 'his') d.platforms_allowed = d.platforms_allowed.filter(p => p !== 'signage');
  if (source === 'his' || source === 'external-feed') d.hospital_editable = d.hospital_editable.filter(e => e !== 'schedule');
  if ((source === 'his' || source === 'external-feed') && d.layout !== 'journey-stepper' && !d.definition.trigger)
    d.definition.trigger = { his_event: 'A01', delay: '00:00', period: { mode: 'duration', value: '24:00' }, cancel_on: [], conditions: { patientClass: [] }, start: 'event' };
  if ((source === 'recurrence' || source === 'manual-schedule') && !d.definition.timing)
    d.definition.timing = { time: '10:00', days_of_week: [0, 1, 2, 3, 4, 5, 6], show_before_min: 0, show_for_min: 30 };
  if (source !== 'external-feed') delete d.feed_id;
}

export default function MomentsCreatorPage() {
  const db = useMomentsDb();
  const [tab, setTab] = useState('cards');
  const [editing, setEditing] = useState<{ type: CardType; isNew: boolean } | null>(null);
  const [layout, setLayout] = useState<{ l: CardLayout; isNew: boolean } | null>(null);
  const [addFeed, setAddFeed] = useState(false);
  useEffect(() => { refreshIfStale(getMomentsDb().apis ?? []); }, []);
  // Older saves kept one layout per look and source; fold them into one per look and keep that.
  useEffect(() => { if (mergeLayouts(structuredClone(getMomentsDb()))) updateMoments(d => { mergeLayouts(d); }); }, []);
  const [picking, setPicking] = useState(false);
  const [pickedLayout, setPickedLayout] = useState<CardLayout | null>(null);
  const startCard = (l: CardLayout) => { setPickedLayout(l); setPicking(false); setEditing({ type: blankType(l), isNew: true }); };
  return (
    <div className="h-full flex flex-col">
      <PageHeader icon={<Sparkles size={18} />} title="Moments Creator"
        actions={tab === 'cards' ? <Btn perm="content.manage" onClick={() => setPicking(true)}><Plus size={16} />New card</Btn>
          : tab === 'layouts' ? <Btn perm="content.manage" onClick={() => setLayout({ l: blankLayout(), isNew: true })}><Plus size={16} />New card layout</Btn>
          : <Btn perm="content.manage" onClick={() => setAddFeed(true)}><Plus size={16} />Add API</Btn>}>
        <PillTabs tabs={[{ id: 'layouts', label: 'Card layouts' }, { id: 'cards', label: 'Card list' }, { id: 'feeds', label: 'External APIs' }]} activeTab={tab} onChange={setTab} />
      </PageHeader>
      <PageBody>
        {tab === 'layouts' && <LayoutsTab onEdit={l => setLayout({ l: structuredClone(l), isNew: false })} />}
        {tab === 'cards' && <CardsTab onEdit={(type, isNew = false) => setEditing({ type: structuredClone(type), isNew })} />}
        {tab === 'feeds' && <FeedsTab adding={addFeed} onAdded={() => setAddFeed(false)} />}
      </PageBody>
      {picking && !layout && <LayoutPicker selected={pickedLayout?.id} onPick={startCard} onNew={() => setLayout({ l: blankLayout(), isNew: true })} onClose={() => setPicking(false)} />}
      {editing && <CardTypeEditor initial={editing.type} isNew={editing.isNew} onClose={() => setEditing(null)}
        onBack={editing.isNew ? () => { setEditing(null); setPicking(true); } : undefined} />}
      {layout && <LayoutDialog initial={layout.l} isNew={layout.isNew} onClose={() => setLayout(null)} onSaved={picking ? startCard : undefined} />}
    </div>
  );
}

// ── Card layouts ─────────────────────────────────────────────────────────────
function blankLayout(): CardLayout {
  return { id: uid('cl'), name: '', layout: 'designed', platforms_allowed: ['bedside', 'tv'], hospital_editable: ['active', 'platforms', 'title', 'subtitle', 'image', 'cta', 'schedule'], updated_at: nowIso() };
}

function LayoutsTab({ onEdit }: { onEdit: (l: CardLayout) => void }) {
  const db = useMomentsDb();
  const [deleting, setDeleting] = useState<CardLayout | null>(null);
  const cards = (id: string) => db.cardTypes.filter(c => c.layout_id === id && !c.hospital_id).length;
  const columns: Column<CardLayout>[] = [
    { key: 'name', header: 'Card layout', sort: l => l.name, render: l => (
      <span className="inline-flex items-center gap-3"><span className="w-12 shrink-0"><LayoutGlyph l={l.layout} /></span><span className="font-medium">{l.name}</span>{l.standard && <StatusBadge tone="gray">Standard</StatusBadge>}</span>
    ) },
    { key: 'look', header: 'Look', sort: l => layoutLabel(l.layout), render: l => layoutLabel(l.layout) },
    { key: 'screens', header: 'Screens', render: l => (l.platforms_allowed ?? []).map(p => PLATFORMS.find(x => x.value === p)?.label).join(' · ') },
    { key: 'hospital', header: 'Hospitals can use', sort: l => (l.hospital_use !== false ? 1 : 0), render: l => l.hospital_use !== false && !l.standard && l.layout !== 'people' && l.layout !== 'journey-stepper' ? <StatusBadge tone="green">For recurring moments</StatusBadge> : <span className="text-[#9CA3AF]">—</span> },
    { key: 'cards', header: 'Cards', sort: l => cards(l.id), render: l => cards(l.id) },
    { key: 'act', header: '', className: 'text-end', render: l => (
      <span onClick={e => e.stopPropagation()}>
        <IconBtn label={l.standard || isTimed(l.layout) ? 'Standard layouts stay' : cards(l.id) ? 'Cards use this layout' : 'Delete'} tone="danger" perm="content.manage"
          disabled={!!l.standard || isTimed(l.layout) || cards(l.id) > 0} onClick={() => setDeleting(l)}><Trash2 size={15} /></IconBtn>
      </span>
    ) },
  ];
  return (
    <>
      <DataTable rows={db.layouts} columns={columns} rowKey={l => l.id} search={l => l.name} itemLabel="card layouts" onRowClick={onEdit} emptyTitle="No card layouts yet" />
      {deleting && (
        <ConfirmDialog title={`Delete “${deleting.name}”?`} danger confirmLabel="Delete" onClose={() => setDeleting(null)}
          onConfirm={() => { if (!audit('Card layout deleted', `Card layout: ${deleting.name}`)) return deny(); updateMoments(d => { d.layouts = d.layouts.filter(x => x.id !== deleting.id); }); toast.success('Card layout deleted'); }}
          message="No card uses this layout. It will be removed." />
      )}
    </>
  );
}

function LayoutDialog({ initial, isNew, onClose, onSaved }: { initial: CardLayout; isNew: boolean; onClose: () => void; onSaved?: (l: CardLayout) => void }) {
  const db = useMomentsDb();
  const [l, setL] = useState(initial);
  const [brand] = useBrand();
  const ctx = useMemo(() => sampleContext(), []);
  const [view, setView] = useState<'card' | 'screen'>('card');
  const [started, setStarted] = useState(!isNew);
  const locked = !!l.standard;
  const sample = sampleCard(l.design, l.layout);
  const used = db.cardTypes.filter(c => c.layout_id === l.id).length;
  const save = () => {
    if (!l.name.trim()) return toast.error('Enter a name.');
    if (db.layouts.some(x => x.id !== l.id && x.name.trim().toLowerCase() === l.name.trim().toLowerCase())) return toast.error('A card layout with this name already exists.');
    const next: CardLayout = { ...l, name: l.name.trim(), updated_at: nowIso() };
    if (next.layout !== 'designed') delete next.design;
    if (!next.platforms_allowed?.length) return toast.error('Pick at least one screen.');
    next.hospital_editable = [...new Set([...(next.hospital_editable ?? []), 'image' as const])];
    delete next.source;
    if (!audit(isNew ? 'Card layout created' : 'Card layout updated', `Card layout: ${next.name}`)) return deny();
    updateMoments(d => {
      const i = d.layouts.findIndex(x => x.id === next.id);
      if (i >= 0) d.layouts[i] = next; else d.layouts.push(next);
      // Cards made from this layout follow its design.
      d.cardTypes.filter(c => c.layout_id === next.id).forEach(c => applyLayout(c, next));
    });
    toast.success(isNew ? 'Card layout created' : used ? `Saved · ${used} card${used > 1 ? 's' : ''} updated` : 'Saved');
    onClose();
    onSaved?.(next);
  };
  if (!started) return (
    <Modal title="New card layout" width="max-w-5xl" onClose={onClose} footer={<Btn variant="ghost" onClick={onClose}>Cancel</Btn>}>
      <div className="space-y-3">
        <div className="text-[13px] font-semibold text-[#16274D]">Start from a template</div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {DESIGN_TEMPLATES.map(x => (
            <button key={x.key} type="button" onClick={() => { setL({ ...l, layout: 'designed', design: structuredClone(x.design), name: l.name || x.label }); setStarted(true); }}
              className="text-left rounded-xl border-2 border-gray-200 hover:border-[#4EBEE3] overflow-hidden transition-colors">
              <div className="bg-[#5E86B0] p-2"><Fit w={CARD_W} h={CARD_H}><MomentCard type={sampleCard(x.design, 'designed')} lang="en" platform="bedside" brand={brand} ctx={ctx} /></Fit></div>
              <div className="p-2.5 text-[13px] font-medium text-[#16274D]">{x.label}</div>
            </button>
          ))}
        </div>
        <div className="text-[13px] font-semibold text-[#16274D] pt-2">Or</div>
        <button type="button" onClick={() => { setL({ ...l, layout: 'designed', design: structuredClone(BLANK_DESIGN) }); setStarted(true); }}
          className="inline-flex items-center gap-2 h-[40px] px-4 rounded-lg border-2 border-dashed border-[#4EBEE3] text-[#4EBEE3] text-[13px] font-medium hover:bg-[#4EBEE3]/5">
          <Plus size={16} />New design
        </button>
      </div>
    </Modal>
  );
  return (
    <Modal title={isNew ? 'New card layout' : l.name} width={l.layout === 'designed' ? 'max-w-[1160px]' : 'max-w-4xl'} onClose={onClose}
      titleExtra={locked ? <StatusBadge tone="gray">Standard · not editable</StatusBadge> : undefined}
      footer={locked ? <Btn variant="ghost" onClick={onClose}>Close</Btn> : <><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn perm="content.manage" onClick={save}>Save</Btn></>}>
      <fieldset disabled={locked} className="space-y-4 min-w-0">
        <Field label="Name"><input className={inputCls} value={l.name} placeholder="e.g. Full image · HIS" onChange={e => setL({ ...l, name: e.target.value })} /></Field>
        {l.layout !== 'designed' && <Field label="Look"><div className="h-[38px] flex items-center gap-2"><StatusBadge tone="gray">{layoutLabel(l.layout)} · built in</StatusBadge></div></Field>}
        {l.layout === 'designed' && l.design && !locked && (
          <Field label="Design — drag each piece where you want it">
            <Designer design={l.design} onChange={design => setL({ ...l, design })} brand={brand} ctx={ctx} />
          </Field>
        )}
        <Field label="Preview">
          <div className="space-y-2">
            {!isTimed(l.layout) && <Segmented size="sm" value={view} onChange={setView} options={[{ value: 'card', label: 'Card' }, { value: 'screen', label: 'On the screen' }]} />}
            {isTimed(l.layout) ? <TimedImagesPreview slots={[]} layout={l.layout} /> : view === 'card'
              ? <div className="rounded-xl bg-[#5E86B0] p-3 max-w-[560px]"><Fit w={CARD_W} h={CARD_H}><MomentCard type={sample} lang="en" platform="bedside" brand={brand} ctx={ctx} /></Fit></div>
              : <ScreenPreview platform="bedside" lang="en" brand={brand} ctx={ctx} hospital="CareInn Hospital" card={<MomentCard type={sample} lang="en" platform="bedside" brand={brand} ctx={ctx} />} />}
          </div>
        </Field>
        {!isTimed(l.layout) && <><Field label="Screens allowed">
          <Chips options={PLATFORMS.map(p => ({ value: p.value, label: p.label }))} value={l.platforms_allowed ?? []} onChange={(v: Platform[]) => setL({ ...l, platforms_allowed: v })} />
        </Field>
        <Field label="Hospital may change">
          <Chips options={EDITABLE.filter(e => e.value !== 'wards').map(e => ({ value: e.value, label: e.label }))} value={l.hospital_editable ?? []} onChange={v => setL({ ...l, hospital_editable: v })} />
        </Field></>}
        {!locked && (
          <label className="inline-flex items-center gap-2 cursor-pointer text-[13px] text-[#16274D]">
            <BoxCheck checked={l.hospital_use !== false} onChange={v => setL({ ...l, hospital_use: v })} />
            Hospitals can use this layout for their own recurring moments
          </label>
        )}
      </fieldset>
    </Modal>
  );
}

/** Step 1 of a new card: use a card layout, or make a new one. */
/** hospital: the hospital dashboard's New card — only the layouts CareInn opened to hospitals, and no new layout. */
export function LayoutPicker({ selected, onPick, onNew, onClose, hospital }: { selected?: string; onPick: (l: CardLayout) => void; onNew?: () => void; onClose: () => void; hospital?: boolean }) {
  const db = useMomentsDb();
  const [brand] = useBrand();
  const ctx = useMemo(() => sampleContext(), []);
  const layouts = db.layouts.filter(l => !l.standard && (!hospital || (l.hospital_use !== false && l.layout !== 'people' && l.layout !== 'journey-stepper')));
  return (
    <Modal title="New card · choose a card layout" width="max-w-5xl" onClose={onClose}
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn></>}>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        {layouts.map(l => (
          <button key={l.id} type="button" onClick={() => onPick(l)}
            className={cx('text-left rounded-xl border-2 overflow-hidden transition-colors', selected === l.id ? 'border-[#4EBEE3]' : 'border-gray-200 hover:border-[#4EBEE3]')}>
            <div className="bg-[#5E86B0] p-2"><Fit w={CARD_W} h={CARD_H}><MomentCard type={sampleCard(l.design, l.layout)} lang="en" platform="bedside" brand={brand} ctx={ctx} /></Fit></div>
            <div className="p-2.5 flex items-center justify-between">
              <div><div className="text-[13px] font-medium text-[#16274D]">{l.name}</div><div className="text-[12px] text-[#6B7280]">{(l.platforms_allowed ?? []).map(p => PLATFORMS.find(x => x.value === p)?.label).join(' · ')}</div></div>
              <ChevronRight size={18} className="text-[#4EBEE3]" />
            </div>
          </button>
        ))}
        {hospital && !layouts.length && <p className="col-span-full text-[13px] text-[#6B7280]">No card layouts are open to hospitals yet. CareInn opens them in Moments Creator.</p>}
        {onNew && <button type="button" onClick={onNew}
          className="rounded-xl border-2 border-dashed border-[#4EBEE3] text-[#4EBEE3] text-[13px] font-medium flex flex-col items-center justify-center gap-2 min-h-[160px] hover:bg-[#4EBEE3]/5">
          <Plus size={22} />New card layout
        </button>}
      </div>
    </Modal>
  );
}

// ── Card list ────────────────────────────────────────────────────────────────
function CardsTab({ onEdit }: { onEdit: (t: CardType, isNew?: boolean) => void }) {
  const db = useMomentsDb();
  const [layoutF, setLayoutF] = useState('');
  const [statusF, setStatusF] = useState('');
  const [deleting, setDeleting] = useState<CardType | null>(null);
  const [brand] = useBrand();
  const ctx = useMemo(() => sampleContext(), []);
  const layoutName = (id?: string) => db.layouts.find(l => l.id === id)?.name ?? '—';
  const inUse = (id: string) => db.moments.filter(m => m.card_type_id === id).length;
  const rows = byGroup(db.cardTypes.filter(t => !t.hospital_id && (!layoutF || t.layout_id === layoutF) && (!statusF || t.status === statusF)));

  const duplicate = (t: CardType) => {
    const copy: CardType = { ...structuredClone(t), id: uid('ct'), key: `${t.key}-copy`, name: { ...t.name, en: `${t.name.en} (copy)` }, status: 'draft', version: 0, created_at: nowIso(), updated_at: nowIso() };
    if (!audit('Card duplicated', `Card: ${t.name.en}`)) return deny();
    updateMoments(d => { d.cardTypes.push(copy); });
    toast.success('Duplicated as a draft');
  };
  const remove = (t: CardType) => {
    if (!audit('Card deleted', `Card: ${t.name.en}`)) return deny();
    updateMoments(d => { d.cardTypes = d.cardTypes.filter(x => x.id !== t.id); d.integrations = d.integrations.filter(x => x.card_type_id !== t.id); });
    toast.success('Card deleted');
  };
  const [open, setOpen] = useState<string[]>([]);
  const [grouping, setGrouping] = useState<{ ids: string[]; clear: () => void } | null>(null);
  type Entry = { key: string; t: CardType; child?: boolean } | { key: string; group: string; cards: CardType[] };
  /** One row per group (open it to see its cards), then cards with no group. */
  const entries: Entry[] = [];
  for (const t of rows) {
    if (!t.group) { entries.push({ key: t.id, t }); continue; }
    if (entries.some(e => 'group' in e && e.group === t.group)) continue;
    const cards = rows.filter(x => x.group === t.group);
    entries.push({ key: `g:${t.group}`, group: t.group, cards });
    if (open.includes(t.group)) cards.forEach(c => entries.push({ key: c.id, t: c, child: true }));
  }
  const setGroup = (ids: string[], group: string | undefined) => updateMoments(d => { d.cardTypes.forEach(c => { if (ids.includes(c.id)) { c.group = group; c.updated_at = nowIso(); } }); });
  const cardIds = (keys: string[]) => keys.flatMap(k => k.startsWith('g:') ? rows.filter(c => c.group === k.slice(2)).map(c => c.id) : [k]);
  const thumb = (t: CardType) => <div className="w-[116px] rounded-md overflow-hidden bg-[#5E86B0] p-1"><Fit w={CARD_W} h={CARD_H}><MomentCard type={t} lang="en" platform="tv" brand={brand} ctx={ctx} /></Fit></div>;
  const status = (t: CardType) => t.source === 'adhan-api' ? <StatusBadge tone="gray">Standard</StatusBadge> : t.status === 'published' ? <StatusBadge tone="green">Published v{t.version}</StatusBadge> : <StatusBadge tone="gray">Draft</StatusBadge>;
  const columns: Column<Entry>[] = [
    { key: 'look', header: '', className: 'w-[132px]', render: e => 'group' in e ? (
      <div className="relative w-[116px] h-[66px]">
        {e.cards.slice(0, 3).reverse().map((c, i, all) => <div key={c.id} className="absolute" style={{ left: (all.length - 1 - i) * 6, top: (all.length - 1 - i) * 4, transform: 'scale(0.9)', transformOrigin: 'top left' }}>{thumb(c)}</div>)}
      </div>
    ) : <div className={e.child ? 'pl-4' : ''}>{thumb(e.t)}</div> },
    { key: 'name', header: 'Card', sort: e => 'group' in e ? e.group : `${e.t.group ?? e.t.name.en} ${e.t.name.en}`, render: e => 'group' in e ? (
      <button type="button" onClick={ev => { ev.stopPropagation(); setOpen(o => o.includes(e.group) ? o.filter(x => x !== e.group) : [...o, e.group]); }} className="inline-flex items-center gap-1.5 font-medium text-[#16274D]">
        <ChevronRight size={15} className={cx('transition-transform', open.includes(e.group) && 'rotate-90')} />{e.group}<StatusBadge tone="navy">{e.cards.length} cards</StatusBadge>
      </button>
    ) : <span className={cx('font-medium', e.child && 'pl-5')}>{e.t.name.en}</span> },
    { key: 'layout', header: 'Card layout', render: e => 'group' in e ? [...new Set(e.cards.map(c => layoutName(c.layout_id)))].join(', ') : layoutName(e.t.layout_id) },
    { key: 'source', header: 'Source', render: e => { const t = 'group' in e ? e.cards[0] : e.t; return (
      <span className="inline-flex items-center gap-1.5"><StatusBadge tone="blue">{sourceLabel(t.source)}</StatusBadge>{t.feed_id && <span className="text-[12px] text-[#6B7280]">{db.feeds.find(f => f.id === t.feed_id)?.name}</span>}</span>
    ); } },
    { key: 'when', header: 'When it shows', render: e => 'group' in e ? <span className="text-[12.5px] text-[#6B7280]">{e.cards.length} cards</span> : <span className="text-[12.5px] text-[#6B7280]">{whenText(e.t)}</span> },
    { key: 'status', header: 'Status', render: e => 'group' in e ? status(e.cards[0]) : status(e.t) },
    { key: 'act', header: '', className: 'text-end', render: e => 'group' in e ? (
      <span className="inline-flex" onClick={ev => ev.stopPropagation()}>
        <IconBtn label="Ungroup" tone="muted" perm="content.manage" onClick={() => { setGroup(e.cards.map(c => c.id), undefined); toast.success(`${e.group} ungrouped`); }}><Unlink size={15} /></IconBtn>
      </span>
    ) : (
      <span className="inline-flex" onClick={ev => ev.stopPropagation()}>
        <IconBtn label="Edit" perm="content.manage" onClick={() => onEdit(e.t)}><Pencil size={15} /></IconBtn>
        {e.t.group && <IconBtn label={`Take out of ${e.t.group}`} tone="muted" perm="content.manage" onClick={() => { setGroup([e.t.id], undefined); toast.success('Taken out of the group'); }}><Unlink size={15} /></IconBtn>}
        {e.t.source !== 'adhan-api' && <IconBtn label="Duplicate" tone="muted" perm="content.manage" onClick={() => duplicate(e.t)}><Copy size={15} /></IconBtn>}
        <IconBtn label={e.t.source === 'adhan-api' ? 'Standard cards stay' : inUse(e.t.id) ? 'In use by hospitals — unpublish instead' : 'Delete'} tone="danger" perm="content.manage"
          disabled={e.t.source === 'adhan-api' || inUse(e.t.id) > 0} onClick={() => setDeleting(e.t)}><Trash2 size={15} /></IconBtn>
      </span>
    ) },
  ];
  return (
    <>
      <DataTable rows={entries} columns={columns} rowKey={e => e.key} itemLabel="cards" selectable
        search={e => 'group' in e ? `${e.group} ${e.cards.map(c => c.name.en).join(' ')}` : `${e.t.name.en} ${layoutName(e.t.layout_id)}`}
        onRowClick={e => 'group' in e ? setOpen(o => o.includes(e.group) ? o.filter(x => x !== e.group) : [...o, e.group]) : onEdit(e.t)}
        bulk={(sel, clear) => (
          <Btn perm="content.manage" disabled={cardIds(sel).length < 2} onClick={() => setGrouping({ ids: cardIds(sel), clear })}><Layers size={15} />Group</Btn>
        )}
        emptyTitle={db.cardTypes.length ? 'No cards match the filters' : 'No cards yet'}
        toolbar={<>
          <FilterSelect label="Card layout" value={layoutF} onChange={setLayoutF} options={db.layouts.map(l => ({ value: l.id, label: l.name }))} />
          <FilterSelect label="Status" value={statusF} onChange={setStatusF} options={[{ value: 'published', label: 'Published' }, { value: 'draft', label: 'Draft' }]} />
        </>} />
      {grouping && <GroupDialog groups={[...new Set(db.cardTypes.map(c => c.group).filter(Boolean) as string[])]} count={grouping.ids.length} onClose={() => setGrouping(null)}
        onSave={name => { setGroup(grouping.ids, name); setOpen(o => [...new Set([...o, name])]); grouping.clear(); setGrouping(null); toast.success(`Grouped as ${name}`); }} />}
      {deleting && (
        <ConfirmDialog title={`Delete “${deleting.name.en}”?`} danger confirmLabel="Delete" onClose={() => setDeleting(null)} onConfirm={() => remove(deleting)}
          message="No hospital uses this card. It will be removed." />
      )}
    </>
  );
}

/** Name the group for the selected cards: a new name, or an existing group to add them to. */
function GroupDialog({ groups, count, onSave, onClose }: { groups: string[]; count: number; onSave: (name: string) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  const ok = () => { const n = name.trim(); if (!n) return toast.error('Enter a group name.'); onSave(n); };
  return (
    <Modal title={`Group ${count} cards`} onClose={onClose} footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn onClick={ok}>Group</Btn></>}>
      <Field label="Group name">
        <input autoFocus className={inputCls} list="card-group-names" value={name} placeholder="e.g. Prayer times" onChange={e => setName(e.target.value)} onKeyDown={e => e.key === 'Enter' && ok()} />
        <datalist id="card-group-names">{groups.map(g => <option key={g} value={g} />)}</datalist>
      </Field>
    </Modal>
  );
}

// ── Card type editor ─────────────────────────────────────────────────────────
const IMAGE_LAYOUTS: Layout[] = ['image-full-dark', 'image-left-gradient'];

/**
 * hospital: the hospital dashboard's New card. Same editor; the source is Recurring and fixed, the card belongs to that
 * hospital, and saving publishes it and adds it to the hospital's scheduled moments, switched on.
 */
export function CardTypeEditor({ initial, isNew, onClose, onBack, hospital }: { initial: CardType; isNew: boolean; onClose: () => void; onBack?: () => void; hospital?: string }) {
  const db = useMomentsDb();
  const [t, setT] = useState<CardType>(initial);
  const ctx = useMemo(() => sampleContext(), []);
  const set = (fn: (d: CardType) => void) => setT(prev => { const d = structuredClone(prev); fn(d); return d; });
  const def = t.definition;
  const isHis = t.source === 'his';
  const journey = t.layout === 'journey-stepper';
  const timed = isTimed(t.layout);
  const [slot, setSlot] = useState<string | undefined>();
  /** The prayer card is standard: shown, never edited. */
  const locked = t.source === 'adhan-api';

  const isApi = t.source === 'external-feed';
  const pickLayout = (id: string) => { const l = db.layouts.find(x => x.id === id); if (l) set(d => applyLayout(d, l)); };

  const validate = (): string | null => {
    if (!t.name.en.trim()) return 'Enter a name.';
    const key = (t.key || slug(t.name.en));
    if (!key) return 'Use letters or numbers in the name.';
    if (db.cardTypes.some(x => x.key === key && x.id !== t.id)) return 'A card with this name already exists.';
    if (isTimed(t.layout)) return slotsError(def.slots);
    if (isApi && !t.feed_id) return 'Pick the API this card reads.';
    if (t.source === 'third-party' && (!def.api?.api_id || !def.api.time_var)) return 'Pick the API and the variable that holds the time.';
    if (def.defaults.badge === 'name' && !t.name.ar?.trim()) return 'Enter the Arabic name too: the badge shows it.';
    if (!def.defaults.title.en.trim()) return 'Enter the English title.';
    if (!t.platforms_allowed.length) return 'Allow at least one screen.';
    if (journey && (def.steps ?? []).length < 2) return 'A journey needs at least two steps.';
    if (t.layout === 'people' && !(def.people ?? []).some(p => p.name.en.trim())) return 'Add at least one person with a name.';
    const known = allParams(db.feeds);
    const bad = [def.defaults.title.en, def.defaults.title.ar, def.defaults.subtitle.en, def.defaults.subtitle.ar, def.trigger?.condition ?? '', ...(def.people ?? []).flatMap(p => [p.name.en, p.name.ar, p.role.en, p.role.ar, p.image]), def.trigger?.cancel_condition ?? '']
      .flatMap(x => unknownParams(x ?? '', known));
    if (bad.length) return `Unknown value {${bad[0]}}. Type { to pick from the list.`;
    const cond = def.trigger?.condition?.trim();
    if (cond && !conditionOk(cond)) return 'Check the condition: each part needs a value, a comparison and a result, joined by & or |.';
    const cancelCond = def.trigger?.cancel_condition?.trim();
    if (cancelCond && !conditionOk(cancelCond)) return 'Check the “Cancel if” condition.';
    if (def.trigger && (def.trigger.start ?? 'event') === 'event' && !journey) { const { h, m } = toHM(def.trigger.period.value); if (!h && !m) return 'Pick how long the card shows.'; if (m > 59) return 'Minutes go up to 59.'; }
    if (def.trigger?.start === 'time' && def.trigger.repeat === 'weekly' && !def.trigger.days?.length) return 'Pick at least one day.';
    if (def.trigger?.start === 'time' && def.trigger.repeat === 'date' && (!def.trigger.date || !def.trigger.date_end)) return 'Pick the start and end dates.';
    if (def.trigger?.start === 'time' && def.trigger.repeat === 'date' && def.trigger.date_end! < def.trigger.date!) return 'The end date must be on or after the start date.';
    if (def.trigger?.start === 'time' && (def.trigger.end ?? '') <= (def.trigger.at ?? '')) return 'The end time must be after the start time.';
    if (journey && (def.steps ?? []).some(s => !s.key.trim() || !s.label.en.trim())) return 'Each step needs a key and an English label.';
    const stepBad = (def.steps ?? []).find(s => s.condition?.trim() && !conditionOk(s.condition.trim()));
    if (journey && stepBad) return `Check the condition of step “${stepBad.label.en}”.`;
    if (def.defaults.cta.type !== 'none' && !def.defaults.cta.target.trim()) return 'Fill in the action, or switch it off.';
    return null;
  };

  const save = (status: 'draft' | 'published') => {
    const err = validate(); if (err) return toast.error(err);
    const wasPublished = initial.status === 'published' && !isNew;
    const next: CardType = { ...t, key: t.key || slug(t.name.en), status, updated_at: nowIso(), version: status === 'published' ? t.version + 1 : t.version };
    const action = status === 'published' ? `Card published v${next.version}` : wasPublished ? 'Card unpublished' : isNew ? 'Card created' : 'Card updated';
    if (!hospital && !audit(action, `Card: ${next.name.en}`)) return deny();
    if (hospital) next.hospital_id = hospital;
    updateMoments(d => {
      const i = d.cardTypes.findIndex(x => x.id === next.id);
      if (i >= 0) d.cardTypes[i] = next; else d.cardTypes.push(next);
      if (hospital && !d.moments.some(m => m.hospital_id === hospital && m.card_type_id === next.id)) {
        const m = newMoment(next, hospital); m.active = true; d.moments.push(m);
      }
    });
    toast.success(status === 'published' ? `Published v${next.version}` : wasPublished ? 'Unpublished' : 'Saved as draft');
    onClose();
  };

  const published = initial.status === 'published' && !isNew;
  return (
    <Modal title={isNew ? 'New card' : `Edit ${initial.name.en}`} width="max-w-[1240px]" onClose={onClose}
      titleExtra={locked ? <StatusBadge tone="gray">Standard · not editable</StatusBadge> : !isNew && (published ? <StatusBadge tone="green">Published v{initial.version}</StatusBadge> : <StatusBadge tone="gray">Draft</StatusBadge>)}
      footer={locked ? <Btn variant="ghost" onClick={onClose}>Close</Btn> : <>
        {onBack && <Btn variant="ghost" onClick={onBack}><ChevronLeft size={16} />Back to card layout</Btn>}
        <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
        {!hospital && <Btn variant="secondary" perm="content.manage" onClick={() => save('draft')}>{published ? 'Unpublish' : 'Save draft'}</Btn>}
        <Btn perm={hospital ? undefined : 'content.manage'} onClick={() => save('published')}>{hospital ? 'Save' : published ? `Publish v${t.version + 1}` : 'Publish'}</Btn>
      </>}>
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-6 items-start">
        <fieldset disabled={locked} className="space-y-4 min-w-0">
          <Section title="Card">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Name (English)"><input className={inputCls} value={t.name.en} placeholder="e.g. Care team" onChange={e => set(d => { d.name = { ...d.name, en: e.target.value }; })} /></Field>
              <Field label="Name (Arabic)"><input dir="rtl" className={inputCls} value={t.name.ar ?? ''} placeholder="مثال: فريق الرعاية" onChange={e => set(d => { d.name = { ...d.name, ar: e.target.value }; })} /></Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Card layout">
                <Select value={t.layout_id ?? ''} onChange={pickLayout}
                  options={db.layouts.filter(l => l.id === t.layout_id || (!l.standard && (!hospital || (l.hospital_use !== false && l.layout !== 'people' && l.layout !== 'journey-stepper')))).map(l => ({ value: l.id, label: l.name }))} />
              </Field>
              <Field label="Look"><div className="h-[38px] flex items-center gap-1.5"><StatusBadge tone="gray">{layoutLabel(t.layout)}</StatusBadge></div></Field>
            </div>
            {!timed && <Field label="Source">
              <Select value={t.source} onChange={v => set(d => applySource(d, v as Source))}
                options={(locked ? SOURCES.filter(x => x.value === 'adhan-api') : hospital ? SOURCES.filter(x => x.value === 'recurrence') : PICKABLE_SOURCES).map(x => ({ value: x.value, label: x.label }))} />
            </Field>}
            {isApi && (
              <Field label="API">
                {db.feeds.length
                  ? <Select value={t.feed_id ?? ''} onChange={v => set(d => { d.feed_id = v; })} options={[{ value: '', label: 'Pick an API' }, ...db.feeds.map(f => ({ value: f.id, label: f.name }))]} />
                  : <span className="text-[13px] text-[#6B7280]">Add an API under External APIs first.</span>}
              </Field>
            )}
            {t.source === 'third-party' && def.api && (() => {
              const api = def.api; const vars = db.apis.find(a => a.id === api.api_id)?.variables ?? [];
              const when = api.offset_min < 0 ? 'before' : api.offset_min > 0 ? 'after' : 'at';
              const setApi = (p: Partial<typeof api>) => set(d => { d.definition.api = { ...d.definition.api!, ...p }; });
              return (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="API">
                      {db.apis.length
                        ? <Select value={api.api_id} onChange={v => setApi({ api_id: v, time_var: '' })} options={[{ value: '', label: 'Pick an API' }, ...db.apis.map(a => ({ value: a.id, label: a.name }))]} />
                        : <span className="text-[13px] text-[#6B7280]">Add one under Third-Party Services → APIs first.</span>}
                    </Field>
                    <Field label="Time">
                      <input className={cx(inputCls, 'font-mono text-[12.5px]')} list="api-time-vars" placeholder="{data.timings.Isha} or 19:30"
                        value={api.time_var ? `{${api.time_var}}` : ''} onChange={e => setApi({ time_var: e.target.value.trim().replace(/^\{|\}$/g, '') })} />
                      <datalist id="api-time-vars">{vars.map(v => <option key={v} value={`{${v}}`} />)}</datalist>
                    </Field>
                  </div>
                  <div className="grid grid-cols-[110px_150px_1fr] gap-3 items-end">
                    <Field label="Start"><input type="number" min={0} className={inputCls} disabled={when === 'at'} value={Math.abs(api.offset_min)}
                      onChange={e => { const n = Math.max(0, +e.target.value || 0); setApi({ offset_min: when === 'before' ? -n : n }); }} /></Field>
                    <Field label=" "><Select value={when} onChange={v => setApi({ offset_min: v === 'at' ? 0 : (v === 'before' ? -1 : 1) * (Math.abs(api.offset_min) || 10) })}
                      options={[{ value: 'before', label: 'minutes before' }, { value: 'at', label: 'at the time' }, { value: 'after', label: 'minutes after' }]} /></Field>
                    <Field label="Show for (minutes)"><input type="number" min={1} className={inputCls} value={api.show_for_min} onChange={e => setApi({ show_for_min: Math.max(1, +e.target.value || 1) })} /></Field>
                  </div>
                </>
              );
            })()}
          </Section>

          {timed && <Section title="Images"><TimedImagesField value={def.slots ?? []} onChange={v => set(d => { d.definition.slots = v; })} selected={slot} onSelect={setSlot} /></Section>}

          {!timed && <Section defaultOpen={false} title="Default content" right={<Tokens />}>
            <Field label="Title"><TriInput value={def.defaults.title} required onChange={v => set(d => { d.definition.defaults.title = { ...d.definition.defaults.title, ...v } as Tri; })} /></Field>
            <Field label="Subtitle"><TriInput multiline value={def.defaults.subtitle} onChange={v => set(d => { d.definition.defaults.subtitle = { ...d.definition.defaults.subtitle, ...v } as Tri; })} /></Field>
            {t.layout === 'designed' && t.design?.background === 'video' && (
              <Field label="Video"><VideoField value={def.defaults.video ?? ''} onChange={v => set(d => { d.definition.defaults.video = v; })} /></Field>
            )}
            {t.layout === 'designed' && t.design?.boxes.some(b => b.key === 'badge' && b.show) && (
              <Field label="Badge">
                <Segmented value={def.defaults.badge} onChange={v => set(d => { d.definition.defaults.badge = v; })}
                  options={[{ value: 'none', label: 'None' }, { value: 'today', label: 'Today' }, { value: 'event-date', label: 'Event date' }, { value: 'time', label: 'Time' }, { value: 'name', label: 'Card name' }]} />
              </Field>
            )}
            {t.layout === 'image-full-dark' && (
              <Field label="Badge">
                <Segmented value={def.defaults.badge} onChange={v => set(d => { d.definition.defaults.badge = v; })}
                  options={[{ value: 'none', label: 'None' }, { value: 'event-date', label: 'Event date' }, { value: 'today', label: 'Today' }, { value: 'time', label: 'Scheduled time' }, { value: 'name', label: 'Card name' }]} />
              </Field>
            )}
            <Field label="Action"><CtaEditor value={def.defaults.cta} onChange={c => set(d => { d.definition.defaults.cta = c; })} /></Field>
          </Section>}

          {(IMAGE_LAYOUTS.includes(t.layout) || (t.layout === 'designed' && t.design?.background === 'image')) && (
            <Section title="Images" defaultOpen={false}>
              <ImagesField value={def.defaults.images ?? (def.defaults.image ? { '16:9': def.defaults.image } : {})}
                onChange={v => set(d => { d.definition.defaults.images = v; d.definition.defaults.image = pickImage(v, '16:9').src; })} />
            </Section>
          )}

          {(isHis || isApi) && !journey && def.trigger && (
            <Section defaultOpen={false} title={isApi ? 'When the API sends an item' : 'Hospital system trigger'}>
              <Field label="Show">
                <Segmented value={def.trigger.start ?? 'event'} onChange={v => set(d => { const tr = d.definition.trigger!; tr.start = v; if (v === 'time') { tr.at ||= '10:00'; tr.end ||= '10:10'; } })}
                  options={[{ value: 'event', label: isApi ? 'New item' : 'Event' }, { value: 'time', label: 'Time' }]} />
              </Field>
              {(def.trigger.start ?? 'event') === 'event' ? (
                <div className="grid grid-cols-3 gap-3">
                  {!isApi && <Field label="Event"><Select value={def.trigger.his_event} onChange={v => set(d => { d.definition.trigger!.his_event = v; })} options={HIS_EVENTS.map(e => ({ value: e.code, label: e.label }))} /></Field>}
                  <Field label="Show for (hh:mm)">
                    <HMInput value={def.trigger.period.value} onChange={v => set(d => { d.definition.trigger!.period = { mode: 'duration', value: v }; })} />
                  </Field>
                  <Field label="Delay (hh:mm)">
                    <HMInput value={/^\d+:\d+$/.test(def.trigger.delay) ? def.trigger.delay : fromHM(toHM(def.trigger.delay).h, toHM(def.trigger.delay).m)} onChange={v => set(d => { d.definition.trigger!.delay = v; })} />
                  </Field>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Repeat">
                    <Select value={def.trigger.repeat ?? 'daily'} options={REPEATS.map(r => ({ ...r }))}
                      onChange={v => set(d => { const x = d.definition.trigger!; x.repeat = v as typeof x.repeat; if (v === 'weekly' && !x.days?.length) x.days = [0, 1, 2, 3, 4]; if (v === 'date' && !x.date) { x.date = new Date().toISOString().slice(0, 10); x.date_end = x.date; } })} />
                  </Field>
                  <Field label={def.trigger.repeat === 'weekly' ? 'Days' : def.trigger.repeat === 'date' ? 'Dates' : ' '}>
                    {def.trigger.repeat === 'weekly' ? (
                      <div className="flex gap-1">{DAYS.map((dn, i) => { const on = def.trigger!.days?.includes(i); return (
                        <button key={dn} type="button" onClick={() => set(d => { const x = d.definition.trigger!; x.days = on ? (x.days ?? []).filter(k => k !== i) : [...(x.days ?? []), i].sort(); })}
                          className={cx('h-[30px] w-[40px] rounded-lg border-2 text-[12px] font-medium', on ? 'border-[#4EBEE3] bg-[#4EBEE3] text-white' : 'border-gray-200 text-[#6B7280]')}>{dn}</button>); })}</div>
                    ) : def.trigger.repeat === 'date' ? (
                      <div className="flex items-center gap-1.5">
                        <input type="date" className={inputCls} value={def.trigger.date ?? ''} onChange={e => set(d => { d.definition.trigger!.date = e.target.value; })} aria-label="Start date" />
                        <span className="text-[#6B7280]">–</span>
                        <input type="date" className={inputCls} value={def.trigger.date_end ?? ''} min={def.trigger.date} onChange={e => set(d => { d.definition.trigger!.date_end = e.target.value; })} aria-label="End date" />
                      </div>
                    ) : def.trigger.repeat === 'once' ? <span className="text-[12px] text-[#6B7280] leading-[32px]">One time per patient stay</span> : <span />}
                  </Field>
                  <Field label="From"><input type="time" className={inputCls} value={def.trigger.at ?? '10:00'} onChange={e => set(d => { d.definition.trigger!.at = e.target.value; })} /></Field>
                  <Field label="Until"><input type="time" className={inputCls} value={def.trigger.end ?? '10:10'} onChange={e => set(d => { d.definition.trigger!.end = e.target.value; })} /></Field>
                </div>
              )}
              <Field label="Conditions">
                <ParamInput mono value={def.trigger.condition ?? ''} placeholder="{dischargeInDays} = 1 & {gender} = F"
                  onChange={v => set(d => { d.definition.trigger!.condition = v; })} />
                <span className="block mt-1 text-[11.5px] text-[#6B7280]">Type {'{'} for a value · & and · | or · = != &gt; &lt; · ( ) to group · empty = always</span>
              </Field>
              {isHis && (() => {
                const tr = def.trigger!;
                const on = tr.cancel_on.length > 0;
                const unused = (cur: string) => HIS_EVENTS.filter(e => e.code === cur || !tr.cancel_on.includes(e.code));
                return (
                  <div className={cx('space-y-2', on && 'rounded-lg border-2 border-[#4EBEE3]/40 p-3')}>
                    <label className="inline-flex items-center gap-2 cursor-pointer text-[13px] text-[#16274D]">
                      <BoxCheck checked={on}
                        onChange={v => set(d => { const x = d.definition.trigger!; x.cancel_on = v ? ['A03'] : []; if (!v) x.cancel_condition = ''; })} />
                      Cancel if
                    </label>
                    {on && (
                      <div className="space-y-2">
                        {tr.cancel_on.map((code, i) => (
                          <div key={i} className="flex items-center gap-2">
                            <span className="w-[44px] text-[12px] text-[#6B7280]">{i === 0 ? 'Event' : 'or'}</span>
                            <div className="flex-1"><Select value={code} onChange={v => set(d => { d.definition.trigger!.cancel_on[i] = v; })} options={unused(code).map(e => ({ value: e.code, label: e.label }))} /></div>
                            {tr.cancel_on.length > 1 && <IconBtn label="Remove event" tone="danger" onClick={() => set(d => { d.definition.trigger!.cancel_on.splice(i, 1); })}><Trash2 size={15} /></IconBtn>}
                          </div>
                        ))}
                        {tr.cancel_on.length < HIS_EVENTS.length && (
                          <button type="button" onClick={() => set(d => { const x = d.definition.trigger!; const next = HIS_EVENTS.find(e => !x.cancel_on.includes(e.code)); if (next) x.cancel_on.push(next.code); })}
                            className="ml-[52px] inline-flex items-center gap-1.5 h-[30px] px-3 rounded-lg border-2 border-dashed border-[#4EBEE3] text-[#4EBEE3] text-[12.5px] font-medium hover:bg-[#4EBEE3]/5">
                            <Plus size={14} />Add event
                          </button>
                        )}
                        <Field label="And only if">
                          <ParamInput mono value={tr.cancel_condition ?? ''} placeholder="{patientClass} = O · empty = always" onChange={v => set(d => { d.definition.trigger!.cancel_condition = v; })} />
                        </Field>
                      </div>
                    )}
                  </div>
                );
              })()}
              <p className="text-[12px] text-[#6B7280]">Hospitals see: “{whenText(t)}”</p>
            </Section>
          )}

          {t.layout === 'people' && (
            <Section defaultOpen={false} title="People" right={(def.people?.length ?? 0) < 2 ? <Btn variant="ghost" className="h-[30px]" onClick={() => set(d => { d.definition.people = [...(d.definition.people ?? []), { name: tri(), role: tri(), image: '' }]; })}><Plus size={14} />Person</Btn> : undefined}>
              {(def.people ?? []).map((p, i) => (
                <div key={i} className="rounded-lg border border-gray-200 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[12.5px] font-semibold text-[#16274D]">Person {i + 1}</span>
                    <span className="inline-flex">
                      {i > 0 && <IconBtn label="Show first" tone="muted" onClick={() => set(d => { const a = d.definition.people!; [a[i - 1], a[i]] = [a[i], a[i - 1]]; })}><ArrowUp size={15} /></IconBtn>}
                      <IconBtn label="Remove person" tone="danger" onClick={() => set(d => { d.definition.people!.splice(i, 1); })}><Trash2 size={15} /></IconBtn>
                    </span>
                  </div>
                  <Field label="Name"><TriInput value={p.name} placeholder={{ en: '{nurseName}', ar: '{nurseName}' }} onChange={v => set(d => { d.definition.people![i].name = { ...d.definition.people![i].name, ...v } as Tri; })} /></Field>
                  <Field label="Role"><TriInput value={p.role} placeholder={{ en: 'Your nurse', ar: 'ممرضتك' }} onChange={v => set(d => { d.definition.people![i].role = { ...d.definition.people![i].role, ...v } as Tri; })} /></Field>
                  <Field label="Photo"><ParamInput mono value={p.image} placeholder="{nurseImage} · empty shows initials" onChange={v => set(d => { d.definition.people![i].image = v; })} /></Field>
                </div>
              ))}
              {!(def.people ?? []).length && <p className="text-[12.5px] text-[#6B7280]">Add up to two people.</p>}
            </Section>
          )}

          {journey && (
            <Section defaultOpen={false} title="Journey steps" right={<Btn variant="ghost" className="h-[30px]" onClick={() => set(d => { d.definition.steps = [...(d.definition.steps ?? []), { key: '', label: tri() }]; })}><Plus size={14} />Step</Btn>}>
              {(def.steps ?? []).map((s, i) => (
                <div key={i} className="rounded-lg border border-gray-200 p-3 space-y-2">
                  <div className="grid grid-cols-[110px_1fr_1fr_auto] gap-2 items-center">
                    <input className={inputCls} placeholder="key" value={s.key} onChange={e => set(d => { d.definition.steps![i].key = slug(e.target.value); })} />
                    <input className={inputCls} placeholder="English" value={s.label.en} onChange={e => set(d => { d.definition.steps![i].label.en = e.target.value; })} />
                    <input className={inputCls} dir="rtl" placeholder="العربية" value={s.label.ar} onChange={e => set(d => { d.definition.steps![i].label.ar = e.target.value; })} />
                    <IconBtn label="Remove step" tone="danger" onClick={() => set(d => { d.definition.steps!.splice(i, 1); })}><Trash2 size={15} /></IconBtn>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-2">
                    {isApi
                      ? <input className={cx(inputCls, 'font-mono text-[12.5px]')} placeholder="GET https://api…/status" value={s.url ?? ''} onChange={e => set(d => { d.definition.steps![i].url = e.target.value.trim(); })} />
                      : <Select value={s.event ?? ''} onChange={v => set(d => { d.definition.steps![i].event = v || undefined; })}
                          options={[{ value: '', label: 'Set by the nurse' }, ...HIS_EVENTS.map(e => ({ value: e.code, label: e.label }))]} />}
                    <ParamInput mono value={s.condition ?? ''} placeholder="Only if, e.g. {surgeryToday} = yes" onChange={v => set(d => { d.definition.steps![i].condition = v; })} />
                  </div>
                </div>
              ))}
            </Section>
          )}

          {t.source === 'adhan-api' && def.prayer && (
            <Section defaultOpen={false} title="Prayer timing">
              <Field label="Prayers"><Chips options={PRAYERS.map(p => ({ value: p.key, label: p.name.en }))} value={def.prayer.prayers} onChange={v => set(d => { d.definition.prayer!.prayers = v; })} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Minutes before"><input type="number" min={0} className={inputCls} value={def.prayer.show_before_min} onChange={e => set(d => { d.definition.prayer!.show_before_min = Math.max(0, +e.target.value); })} /></Field>
                <Field label="Minutes after"><input type="number" min={0} className={inputCls} value={def.prayer.show_for_min} onChange={e => set(d => { d.definition.prayer!.show_for_min = Math.max(0, +e.target.value); })} /></Field>
              </div>
            </Section>
          )}

          {t.category === 'scheduled' && def.timing && (
            <Section defaultOpen={false} title="Default timing">
              <div className="grid grid-cols-3 gap-3">
                <Field label="Time"><input type="time" className={inputCls} value={def.timing.time} onChange={e => set(d => { d.definition.timing!.time = e.target.value; })} /></Field>
                <Field label="Min before"><input type="number" min={0} className={inputCls} value={def.timing.show_before_min} onChange={e => set(d => { d.definition.timing!.show_before_min = Math.max(0, +e.target.value); })} /></Field>
                <Field label="Min shown"><input type="number" min={1} className={inputCls} value={def.timing.show_for_min} onChange={e => set(d => { d.definition.timing!.show_for_min = Math.max(1, +e.target.value); })} /></Field>
              </div>
              <Field label="Days"><Chips options={DAYS.map((x, i) => ({ value: i, label: x }))} value={def.timing.days_of_week} onChange={v => set(d => { d.definition.timing!.days_of_week = [...v].sort(); })} /></Field>
            </Section>
          )}

        </fieldset>

        <div className="lg:sticky lg:top-0">
          {timed ? <TimedImagesPreview slots={def.slots ?? []} layout={t.layout} selected={slot} />
            : <PreviewPanel type={t} ctx={ctx} hospital="CareInn Hospital" platforms={t.platforms_allowed} initialPlatform="tv" />}
        </div>
      </div>
    </Modal>
  );
}

function LayoutGlyph({ l }: { l: Layout }) {
  const box = 'mx-auto mb-1.5 w-12 h-7 rounded-[4px] overflow-hidden flex bg-[#2C3440]';
  if (l === 'people') return <div className={box}><div className="w-[45%] bg-[#E21F26] flex flex-col items-center justify-center gap-0.5"><span className="w-2 h-2 rounded-full bg-white" /><span className="w-2 h-2 rounded-full bg-white" /></div></div>;
  if (l === 'image-full-dark') return <div className={cx(box, 'bg-gradient-to-t from-[#111827] to-[#7EA6CF] items-end p-1')}><span className="h-1 w-6 bg-white rounded" /></div>;
  if (l === 'image-left-gradient') return <div className={box}><div className="w-[55%] bg-gradient-to-r from-[#7EA6CF] to-[#2C3440]" /></div>;
  if (isTimed(l)) return <div className={cx(box, 'bg-gradient-to-br from-[#7EA6CF] to-[#B8CBDD]')} />;
  if (l === 'countdown') return <div className={box}><div className="w-[40%] bg-[#E21F26] text-white text-[9px] font-bold flex items-center justify-center">12</div></div>;
  return <div className={cx(box, 'items-center justify-center gap-1')}>{[0, 1, 2].map(i => <span key={i} className={cx('w-2 h-2 rounded-full', i === 1 ? 'bg-[#E21F26]' : 'bg-white/50')} />)}</div>;
}

// ── External APIs ───────────────────────────────────────────────────────────
function FeedsTab({ adding, onAdded }: { adding: boolean; onAdded: () => void }) {
  const db = useMomentsDb();
  const admin = useAdminDb();
  const [editing, setEditing] = useState<ExternalFeed | null>(null);
  const [deleting, setDeleting] = useState<ExternalFeed | null>(null);
  const orgName = (id: string | null) => (id ? admin.organizations.find(o => o.id === id)?.name ?? id : 'All hospitals');
  const patch = (f: ExternalFeed, p: Partial<ExternalFeed>, action: string) => {
    if (!audit(action, `API: ${f.name}`)) return deny();
    updateMoments(d => { const x = d.feeds.find(y => y.id === f.id); if (x) Object.assign(x, p); });
    toast.success('Updated successfully');
  };
  const columns: Column<ExternalFeed>[] = [
    { key: 'name', header: 'API', sort: f => f.name, render: f => <span className="font-medium">{f.name}</span> },
    { key: 'hospital', header: 'Hospital', sort: f => orgName(f.hospital_id), render: f => orgName(f.hospital_id) },
    { key: 'cards', header: 'Cards', render: f => db.cardTypes.filter(t => t.feed_id === f.id).length },
    { key: 'endpoint', header: 'Endpoint', render: f => f.endpoint_url ? <span className="font-mono text-[12px] truncate inline-block max-w-[220px] align-middle">{f.endpoint_url}</span> : <span className="text-[#9CA3AF]">Webhook only</span> },
    { key: 'secret', header: 'Secret', render: f => f.webhook_secret_set ? <StatusBadge tone="green">Set</StatusBadge> : <StatusBadge tone="gray">Not set</StatusBadge> },
    { key: 'sync', header: 'Last sync', render: f => f.last_error ? <StatusBadge tone="red">{f.last_error}</StatusBadge> : f.last_sync_at ? new Date(f.last_sync_at).toLocaleString() : <span className="text-[#6B7280]">Never</span> },
    { key: 'active', header: 'Active', render: f => <Checkbox label="Active" checked={f.active} onChange={v => patch(f, { active: v }, v ? 'Feed activated' : 'Feed deactivated')} /> },
    { key: 'act', header: '', className: 'text-end', render: f => (
      <span onClick={e => e.stopPropagation()}><IconBtn label="Delete" tone="danger" perm="content.manage" onClick={() => setDeleting(f)}><Trash2 size={15} /></IconBtn></span>
    ) },
  ];
  const blank: ExternalFeed = { id: uid('feed'), hospital_id: null, name: '', card_type_id: '', endpoint_url: '', webhook_secret_set: false, field_mapping: {}, active: false, last_sync_at: null, last_error: null };
  const form = adding ? blank : editing;
  return (
    <>
      <DataTable rows={db.feeds} columns={columns} rowKey={f => f.id} search={f => f.name} itemLabel="APIs" onRowClick={f => setEditing(f)}
        emptyTitle="No external APIs" />
      {form && <FeedDialog feed={form} isNew={adding} orgs={admin.organizations} onClose={() => { setEditing(null); onAdded(); }} />}
      {deleting && (
        <ConfirmDialog title={`Delete “${deleting.name}”?`} danger confirmLabel="Delete" onClose={() => setDeleting(null)}
          onConfirm={() => { if (!audit('API deleted', `API: ${deleting.name}`)) return deny(); updateMoments(d => { d.feeds = d.feeds.filter(x => x.id !== deleting.id); d.cardTypes.forEach(c => { if (c.feed_id === deleting.id) delete c.feed_id; }); }); toast.success('API deleted'); }}
          message="Cards that read this API stop showing until another API is picked." />
      )}
    </>
  );
}

function FeedDialog({ feed, isNew, orgs, onClose }: { feed: ExternalFeed; isNew: boolean; orgs: { id: string; name: string }[]; onClose: () => void }) {
  const [f, setF] = useState(feed);
  const [secret, setSecret] = useState('');
  const [mapping, setMapping] = useState<Record<string, string>>({ ...feed.field_mapping });
  const save = () => {
    if (!f.name.trim()) return toast.error('Enter a name.');
    if (f.endpoint_url && !/^https:\/\//.test(f.endpoint_url)) return toast.error('The endpoint must use https://.');
    if (!f.endpoint_url && !f.webhook_secret_set && !secret) return toast.error('Add the GET endpoint, or a webhook secret for push.');
    const field_mapping = Object.fromEntries(Object.entries(mapping).map(([k, v]) => [k, String(v).trim()]).filter(([, v]) => v));
    if (!field_mapping.title) return toast.error('Map at least the title.');
    // TODO(backend): send the secret to the server; the browser only remembers that one is set.
    const next = { ...f, name: f.name.trim(), field_mapping, webhook_secret_set: f.webhook_secret_set || !!secret };
    if (!audit(isNew ? 'API added' : 'API updated', `API: ${next.name}`)) return deny();
    updateMoments(d => { const i = d.feeds.findIndex(x => x.id === next.id); if (i >= 0) d.feeds[i] = next; else d.feeds.push(next); });
    toast.success(isNew ? 'API added' : 'API saved');
    onClose();
  };
  return (
    <Modal title={isNew ? 'Add API' : f.name} width="max-w-xl" onClose={onClose}
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn perm="content.manage" onClick={save}>Save</Btn></>}>
      <div className="space-y-3">
        <Field label="Name"><input className={inputCls} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
        <div className="grid grid-cols-1 gap-3">
          <Field label="Hospital">
            <select className={inputCls} value={f.hospital_id ?? ''} onChange={e => setF({ ...f, hospital_id: e.target.value || null })}>
              <option value="">All hospitals</option>{orgs.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Their system posts to">
          <div className="flex gap-2">
            <input readOnly className={cx(inputCls, 'font-mono text-[12px] bg-gray-50')} value={pushUrl(f.id)} onFocus={e => e.currentTarget.select()} />
            <Btn variant="secondary" onClick={() => { void navigator.clipboard?.writeText(pushUrl(f.id)); toast.success('Copied'); }}><Copy size={15} />Copy</Btn>
          </div>
        </Field>
        <Field label="Webhook secret (push)"><input type="password" autoComplete="new-password" className={inputCls} placeholder={f.webhook_secret_set ? '•••••••• (set — type to replace)' : 'Not set'} value={secret} onChange={e => setSecret(e.target.value)} /></Field>
        <Field label="Field mapping">
          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <div className="grid grid-cols-[150px_1fr] bg-[#F8FAFC] border-b border-gray-200 text-[12px] font-semibold text-[#16274D]">
              <span className="px-3 py-2">CareInn field</span><span className="px-3 py-2">Their field</span>
            </div>
            {FEED_KEYS.map(k => (
              <div key={k.key} className="grid grid-cols-[150px_1fr] items-center border-b last:border-b-0 border-gray-100">
                <span className="px-3 py-1.5 text-[13px] text-[#16274D]"><span className="font-mono">{`{feed.${k.key}}`}</span><span className="block text-[11px] text-[#6B7280]">{k.label}</span></span>
                <div className="px-2 py-1.5"><input className={cx(inputCls, 'font-mono text-[12.5px]')} placeholder={`e.g. ${k.example}`} value={mapping[k.key] ?? ''} onChange={e => setMapping({ ...mapping, [k.key]: e.target.value })} /></div>
              </div>
            ))}
          </div>
        </Field>
      </div>
    </Modal>
  );
}

/** A condition is parts like "{value} = 1" joined by & or |, optionally in brackets. */
function conditionOk(c: string): boolean {
  const flat = c.replace(/[()]/g, ' ');
  if ((c.match(/\(/g) ?? []).length !== (c.match(/\)/g) ?? []).length) return false;
  return flat.split(/[&|]/).every(p => /^\s*\{[\w.]+\}\s*(=|!=|>=|<=|>|<)\s*[^\s&|]+(\s+[^\s&|]+)*\s*$/.test(p));
}

/** Hours and minutes, kept as "HH:MM". */
function HMInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { h, m } = toHM(value);
  return (
    <div className="flex items-center gap-1.5">
      <input type="number" min={0} max={999} className={cx(inputCls, 'w-[76px] text-center')} value={h} onChange={e => onChange(fromHM(Math.max(0, +e.target.value || 0), m))} aria-label="Hours" />
      <span className="text-[#6B7280] font-semibold">:</span>
      <input type="number" min={0} max={59} className={cx(inputCls, 'w-[76px] text-center')} value={String(m).padStart(2, '0')} onChange={e => onChange(fromHM(h, Math.min(59, Math.max(0, +e.target.value || 0))))} aria-label="Minutes" />
    </div>
  );
}
