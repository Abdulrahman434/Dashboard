/**
 * Moments Creator — CareInn designs card types, maps them per hospital and connects external feeds.
 * Hospitals then switch them on in the dashboard (Content Manager → Moments). See docs/moments-strategy.md.
 */
import { useMemo, useState } from 'react';
import { Copy, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import PillTabs from '../../components/PillTabs';
import { mutate, useAdminDb } from '../store/adminStore';
import {
  Btn, Checkbox, ConfirmDialog, DataTable, EmptyState, FilterSelect, IconBtn, Modal, PageBody, PageHeader, StatusBadge, type Column,
} from '../ui';
import { CARD_H, CARD_W, Fit, MomentCard } from '../../moments/MomentCard';
import {
  CTA_TARGETS, DAYS, EDITABLE, HIS_EVENTS, LAYOUTS, PATIENT_CLASSES, PLATFORMS, PRAYERS, SOURCES, WARDS, layoutLabel, sampleContext, sourceLabel, tri, whenText,
} from '../../moments/catalog';
import { Chips, Field, ImageField, PreviewPanel, Section, Segmented, Select, Tokens, TriInput, cx, inputCls, useBrand } from '../../moments/fields';
import { integrationFor, uid, updateMoments, useMomentsDb } from '../../moments/store';
import type { CardType, Category, ExternalFeed, HospitalIntegration, Layout, Platform, Source, Tri } from '../../moments/types';

const deny = () => toast.error('You do not have permission to change moments.');
const audit = (action: string, resource: string, detail?: string) => mutate('content.manage', { action, resource, detail }, () => {});
const nowIso = () => new Date().toISOString();
const slug = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function blankType(): CardType {
  const t = nowIso();
  return {
    id: uid('ct'), key: '', name: tri(), category: 'scheduled', slot: 'moment', layout: 'image-full-dark', source: 'manual-schedule',
    definition: {
      timing: { time: '10:00', days_of_week: [0, 1, 2, 3, 4, 5, 6], show_before_min: 0, show_for_min: 30, max_per_day: 1 },
      defaults: { title: tri(), subtitle: tri(), image: '', badge: 'none', cta: { type: 'none', target: '', label: tri() } },
    },
    hospital_editable: ['active', 'priority', 'wards', 'platforms', 'title', 'subtitle', 'image', 'cta', 'schedule'],
    platforms_allowed: ['bedside', 'tv'], status: 'draft', version: 0, created_at: t, updated_at: t,
  };
}

export default function MomentsCreatorPage() {
  const [tab, setTab] = useState('types');
  const [editing, setEditing] = useState<{ type: CardType; isNew: boolean } | null>(null);
  const [addFeed, setAddFeed] = useState(false);
  return (
    <div className="h-full flex flex-col">
      <PageHeader icon={<Sparkles size={18} />} title="Moments Creator"
        actions={tab === 'types' ? <Btn perm="content.manage" onClick={() => setEditing({ type: blankType(), isNew: true })}><Plus size={16} />New card type</Btn>
          : tab === 'feeds' ? <Btn perm="content.manage" onClick={() => setAddFeed(true)}><Plus size={16} />Add feed</Btn> : null}>
        <PillTabs tabs={[{ id: 'types', label: 'Card types' }, { id: 'mapping', label: 'Hospital mapping' }, { id: 'feeds', label: 'External feeds' }]} activeTab={tab} onChange={setTab} />
      </PageHeader>
      <PageBody>
        {tab === 'types' && <CardTypesTab onEdit={(type, isNew = false) => setEditing({ type: structuredClone(type), isNew })} />}
        {tab === 'mapping' && <MappingTab />}
        {tab === 'feeds' && <FeedsTab adding={addFeed} onAdded={() => setAddFeed(false)} />}
      </PageBody>
      {editing && <CardTypeEditor initial={editing.type} isNew={editing.isNew} onClose={() => setEditing(null)} />}
    </div>
  );
}

// ── Card types ───────────────────────────────────────────────────────────────
function CardTypesTab({ onEdit }: { onEdit: (t: CardType, isNew?: boolean) => void }) {
  const db = useMomentsDb();
  const [category, setCategory] = useState('');
  const [source, setSource] = useState('');
  const [status, setStatus] = useState('');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<CardType | null>(null);
  const [brand] = useBrand();
  const ctx = useMemo(() => sampleContext(), []);

  const rows = db.cardTypes.filter(t => (!category || t.category === category) && (!source || t.source === source) && (!status || t.status === status));
  const hospitals = (id: string) => db.integrations.filter(i => i.card_type_id === id && i.available).length;
  const inUse = (id: string) => hospitals(id) + db.moments.filter(m => m.card_type_id === id).length;

  const rename = (t: CardType, en: string) => {
    setRenaming(null);
    const v = en.trim();
    if (!v || v === t.name.en) return;
    if (!audit('Card type renamed', `Card type: ${t.name.en}`, `${t.name.en} → ${v}`)) return deny();
    updateMoments(d => { const x = d.cardTypes.find(y => y.id === t.id); if (x) { x.name.en = v; x.updated_at = nowIso(); } });
    toast.success('Updated successfully');
  };
  const duplicate = (t: CardType) => {
    const copy: CardType = { ...structuredClone(t), id: uid('ct'), key: `${t.key}-copy`, name: { ...t.name, en: `${t.name.en} (copy)` }, status: 'draft', version: 0, created_at: nowIso(), updated_at: nowIso() };
    if (!audit('Card type duplicated', `Card type: ${t.name.en}`)) return deny();
    updateMoments(d => { d.cardTypes.push(copy); });
    toast.success('Duplicated as a draft');
  };
  const remove = (t: CardType) => {
    if (!audit('Card type deleted', `Card type: ${t.name.en}`)) return deny();
    updateMoments(d => {
      d.cardTypes = d.cardTypes.filter(x => x.id !== t.id);
      d.integrations = d.integrations.filter(x => x.card_type_id !== t.id);
    });
    toast.success('Card type deleted');
  };

  return (
    <>
      <div className="flex items-center gap-2 flex-wrap">
        <div className="flex-1" />
        <FilterSelect label="Category" value={category} onChange={setCategory} options={[{ value: 'automatic', label: 'Automatic' }, { value: 'scheduled', label: 'Scheduled' }]} />
        <FilterSelect label="Source" value={source} onChange={setSource} options={SOURCES.map(s => ({ value: s.value, label: s.label }))} />
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[{ value: 'published', label: 'Published' }, { value: 'draft', label: 'Draft' }]} />
      </div>
      {rows.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200"><EmptyState title={db.cardTypes.length ? 'No card types match the filters' : 'No card types yet'} /></div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {rows.map(t => {
            const n = hospitals(t.id);
            return (
              <div key={t.id} className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden flex flex-col">
                <button onClick={() => onEdit(t)} className="block bg-[#5E86B0] p-3 text-start" aria-label={`Edit ${t.name.en}`}>
                  <Fit w={CARD_W} h={CARD_H}><MomentCard type={t} lang="ar" platform="tv" brand={brand} ctx={ctx} /></Fit>
                </button>
                <div className="p-4 flex-1 flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    {renaming === t.id ? (
                      <input autoFocus defaultValue={t.name.en} className={cx(inputCls, 'h-[30px]')}
                        onBlur={e => rename(t, e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setRenaming(null); }} />
                    ) : (
                      <h3 className="text-[14px] font-semibold text-[#16274D] cursor-text" title="Double-click to rename" onDoubleClick={() => setRenaming(t.id)}>
                        {t.name.en} <span className="font-normal text-[#6B7280]" dir="rtl">· {t.name.ar}</span>
                      </h3>
                    )}
                    {t.status === 'published' ? <StatusBadge tone="green">Published v{t.version}</StatusBadge> : <StatusBadge tone="gray">Draft</StatusBadge>}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <StatusBadge tone="navy">{t.category === 'automatic' ? 'Automatic' : 'Scheduled'}</StatusBadge>
                    <StatusBadge tone="blue">{sourceLabel(t.source)}</StatusBadge>
                    <StatusBadge tone="gray">{layoutLabel(t.layout)}</StatusBadge>
                  </div>
                  <p className="text-[12px] text-[#6B7280] flex-1">{whenText(t)}</p>
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] text-[#16274D]">
                      {t.platforms_allowed.map(p => PLATFORMS.find(x => x.value === p)?.label).join(' · ')} · {n ? `${n} hospital${n > 1 ? 's' : ''}` : 'No hospitals'}
                    </span>
                    <div className="flex">
                      <IconBtn label="Edit" perm="content.manage" onClick={() => onEdit(t)}><Pencil size={15} /></IconBtn>
                      <IconBtn label="Duplicate" tone="muted" perm="content.manage" onClick={() => duplicate(t)}><Copy size={15} /></IconBtn>
                      <IconBtn label={inUse(t.id) ? 'In use by hospitals — unpublish instead' : 'Delete'} tone="danger" perm="content.manage"
                        disabled={inUse(t.id) > 0} onClick={() => setDeleting(t)}><Trash2 size={15} /></IconBtn>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {deleting && (
        <ConfirmDialog title={`Delete “${deleting.name.en}”?`} danger confirmLabel="Delete" onClose={() => setDeleting(null)} onConfirm={() => remove(deleting)}
          message="No hospital uses this card type. It will be removed from the library." />
      )}
    </>
  );
}

// ── Card type editor ─────────────────────────────────────────────────────────
const IMAGE_LAYOUTS: Layout[] = ['image-full-dark', 'image-left-gradient'];

function CardTypeEditor({ initial, isNew, onClose }: { initial: CardType; isNew: boolean; onClose: () => void }) {
  const db = useMomentsDb();
  const [t, setT] = useState<CardType>(initial);
  const ctx = useMemo(() => sampleContext(), []);
  const set = (fn: (d: CardType) => void) => setT(prev => { const d = structuredClone(prev); fn(d); return d; });
  const def = t.definition;
  const isHis = t.source === 'his';
  const journey = t.layout === 'journey-stepper';

  const setCategory = (c: Category) => set(d => {
    d.category = c;
    if (SOURCES.find(s => s.value === d.source)?.category !== c) d.source = SOURCES.find(s => s.category === c)!.value;
    applySource(d);
  });
  const applySource = (d: CardType) => {
    if (d.source === 'his' && !d.definition.trigger && d.layout !== 'journey-stepper')
      d.definition.trigger = { his_event: 'A01', delay: '0m', period: { mode: 'until_event', value: 'A03' }, cancel_on: [], conditions: { patientClass: ['IP'] } };
    if (d.source === 'adhan-api' && !d.definition.prayer) d.definition.prayer = { prayers: PRAYERS.map(p => p.key), show_before_min: 15, show_for_min: 10 };
    if ((d.source === 'recurrence' || d.source === 'manual-schedule') && !d.definition.timing)
      d.definition.timing = { time: '10:00', days_of_week: [0, 1, 2, 3, 4, 5, 6], show_before_min: 0, show_for_min: 30, max_per_day: 1 };
    if (d.source === 'his') d.platforms_allowed = d.platforms_allowed.filter(p => p !== 'signage');
    if (d.category === 'automatic') d.hospital_editable = d.hospital_editable.filter(e => e !== 'schedule');
  };
  const setLayout = (l: Layout) => set(d => {
    d.layout = l;
    if (l === 'journey-stepper' && !d.definition.steps?.length)
      d.definition.steps = [{ key: 'pre-op', label: tri('Preparing', 'التحضير', 'تیاری') }, { key: 'in-surgery', label: tri('In surgery', 'في العملية', 'آپریشن میں') }];
  });

  const validate = (): string | null => {
    if (!t.name.en.trim() || !t.name.ar.trim()) return 'Enter the name in English and Arabic.';
    const key = (t.key || slug(t.name.en));
    if (!key) return 'Enter a key.';
    if (db.cardTypes.some(x => x.key === key && x.id !== t.id)) return `Key “${key}” is already used.`;
    if (!def.defaults.title.en.trim()) return 'Enter the English title.';
    if (!t.platforms_allowed.length) return 'Allow at least one screen.';
    if (journey && (def.steps ?? []).length < 2) return 'A journey needs at least two steps.';
    if (journey && (def.steps ?? []).some(s => !s.key.trim() || !s.label.en.trim())) return 'Each step needs a key and an English label.';
    if (def.defaults.cta.type === 'url' && !/^https?:\/\//.test(def.defaults.cta.target)) return 'The action URL must start with http:// or https://.';
    return null;
  };

  const save = (status: 'draft' | 'published') => {
    const err = validate(); if (err) return toast.error(err);
    const wasPublished = initial.status === 'published' && !isNew;
    const next: CardType = { ...t, key: t.key || slug(t.name.en), status, updated_at: nowIso(), version: status === 'published' ? t.version + 1 : t.version };
    const action = status === 'published' ? `Card type published v${next.version}` : wasPublished ? 'Card type unpublished' : isNew ? 'Card type created' : 'Card type updated';
    if (!audit(action, `Card type: ${next.name.en}`)) return deny();
    updateMoments(d => {
      const i = d.cardTypes.findIndex(x => x.id === next.id);
      if (i >= 0) d.cardTypes[i] = next; else d.cardTypes.push(next);
    });
    const n = db.integrations.filter(i => i.card_type_id === next.id && i.available).length;
    toast.success(status === 'published' ? `Published v${next.version}${n ? ` to ${n} hospital${n > 1 ? 's' : ''}` : ''}`
      : wasPublished ? `Unpublished${n ? ` — hidden from ${n} hospital${n > 1 ? 's' : ''}` : ''}` : 'Saved as draft');
    onClose();
  };

  const published = initial.status === 'published' && !isNew;
  return (
    <Modal title={isNew ? 'New card type' : `Edit ${initial.name.en}`} width="max-w-[1240px]" onClose={onClose}
      titleExtra={!isNew && (published ? <StatusBadge tone="green">Published v{initial.version}</StatusBadge> : <StatusBadge tone="gray">Draft</StatusBadge>)}
      footer={<>
        <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
        <Btn variant="secondary" perm="content.manage" onClick={() => save('draft')}>{published ? 'Unpublish' : 'Save draft'}</Btn>
        <Btn perm="content.manage" onClick={() => save('published')}>{published ? `Publish v${t.version + 1}` : 'Publish'}</Btn>
      </>}>
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-6 items-start">
        <div className="space-y-4">
          <Section title="Card">
            <Field label="Name"><TriInput value={t.name} required onChange={v => set(d => { d.name = { ...d.name, ...v } as Tri; })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Key"><input className={inputCls} value={t.key} disabled={!isNew} placeholder={slug(t.name.en) || 'e.g. care-team'} onChange={e => set(d => { d.key = slug(e.target.value); })} /></Field>
              <Field label="Category"><Segmented value={t.category} onChange={setCategory} options={[{ value: 'automatic', label: 'Automatic' }, { value: 'scheduled', label: 'Scheduled' }]} /></Field>
            </div>
            <Field label="Source">
              <Select value={t.source} onChange={(v: Source) => set(d => { d.source = v; applySource(d); })}
                options={SOURCES.filter(s => s.category === t.category).map(s => ({ value: s.value, label: s.label }))} />
            </Field>
            <Field label="Layout">
              <div className="grid grid-cols-5 gap-2">
                {LAYOUTS.map(l => (
                  <button key={l.value} type="button" title={l.hint} onClick={() => setLayout(l.value)}
                    className={cx('rounded-lg border-2 px-2 py-2 text-[12px] font-medium text-center leading-tight',
                      t.layout === l.value ? 'border-[#4EBEE3] bg-[#4EBEE3]/10 text-[#1E6F8C]' : 'border-gray-200 text-[#16274D] hover:border-[#4EBEE3]/60')}>
                    <LayoutGlyph l={l.value} />{l.label}
                  </button>
                ))}
              </div>
            </Field>
          </Section>

          <Section title="Default content" right={<Tokens />}>
            <Field label="Title"><TriInput value={def.defaults.title} required onChange={v => set(d => { d.definition.defaults.title = { ...d.definition.defaults.title, ...v } as Tri; })} /></Field>
            <Field label="Subtitle"><TriInput multiline value={def.defaults.subtitle} onChange={v => set(d => { d.definition.defaults.subtitle = { ...d.definition.defaults.subtitle, ...v } as Tri; })} /></Field>
            {IMAGE_LAYOUTS.includes(t.layout) && (
              <Field label="Image"><ImageField value={def.defaults.image} onChange={v => set(d => { d.definition.defaults.image = v; })} /></Field>
            )}
            {t.layout === 'image-full-dark' && (
              <Field label="Badge">
                <Segmented value={def.defaults.badge} onChange={v => set(d => { d.definition.defaults.badge = v; })}
                  options={[{ value: 'none', label: 'None' }, { value: 'event-date', label: 'Event date' }, { value: 'today', label: 'Today' }, { value: 'prayer', label: 'Prayer time' }, { value: 'time', label: 'Scheduled time' }]} />
              </Field>
            )}
            <Field label="Action">
              <div className="flex items-center gap-2 flex-wrap">
                <Segmented value={def.defaults.cta.type} onChange={v => set(d => { d.definition.defaults.cta.type = v; if (v === 'screen' && !d.definition.defaults.cta.target) d.definition.defaults.cta.target = 'my-stay'; if (v === 'url') d.definition.defaults.cta.target = ''; })}
                  options={[{ value: 'none', label: 'None' }, { value: 'screen', label: 'Open screen' }, { value: 'url', label: 'Open link' }]} />
                {def.defaults.cta.type === 'screen' && (
                  <div className="w-[200px]"><Select value={def.defaults.cta.target} onChange={v => set(d => { d.definition.defaults.cta.target = v; })} options={CTA_TARGETS} /></div>
                )}
                {def.defaults.cta.type === 'url' && (
                  <input className={cx(inputCls, 'w-[260px]')} placeholder="https://…" value={def.defaults.cta.target} onChange={e => set(d => { d.definition.defaults.cta.target = e.target.value; })} />
                )}
              </div>
            </Field>
            {def.defaults.cta.type !== 'none' && (
              <Field label="Action label"><TriInput value={def.defaults.cta.label} onChange={v => set(d => { d.definition.defaults.cta.label = { ...d.definition.defaults.cta.label, ...v } as Tri; })} /></Field>
            )}
          </Section>

          {isHis && !journey && def.trigger && (
            <Section title="Hospital system trigger">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Show on event"><Select value={def.trigger.his_event} onChange={v => set(d => { d.definition.trigger!.his_event = v; })} options={HIS_EVENTS.map(e => ({ value: e.code, label: e.label }))} /></Field>
                <Field label="Delay"><input className={inputCls} value={def.trigger.delay} placeholder="0m, 30m, 2h" onChange={e => set(d => { d.definition.trigger!.delay = e.target.value; })} /></Field>
              </div>
              <Field label="Show until">
                <div className="flex items-center gap-2 flex-wrap">
                  <Segmented value={def.trigger.period.mode} onChange={v => set(d => { d.definition.trigger!.period = { mode: v, value: v === 'until_event' ? 'A03' : v === 'duration' ? '24h' : '' }; })}
                    options={[{ value: 'until_event', label: 'An event' }, { value: 'duration', label: 'A duration' }, { value: 'once', label: 'Shown once' }]} />
                  {def.trigger.period.mode === 'until_event' && (
                    <div className="w-[220px]"><Select value={def.trigger.period.value} onChange={v => set(d => { d.definition.trigger!.period.value = v; })} options={HIS_EVENTS.map(e => ({ value: e.code, label: e.label }))} /></div>
                  )}
                  {def.trigger.period.mode === 'duration' && (
                    <input className={cx(inputCls, 'w-[120px]')} value={def.trigger.period.value} placeholder="24h" onChange={e => set(d => { d.definition.trigger!.period.value = e.target.value; })} />
                  )}
                </div>
              </Field>
              <Field label="Cancel on"><Chips options={HIS_EVENTS.map(e => ({ value: e.code, label: e.code, title: e.label }))} value={def.trigger.cancel_on} onChange={v => set(d => { d.definition.trigger!.cancel_on = v; })} /></Field>
              <Field label="Patient class"><Chips options={PATIENT_CLASSES} value={def.trigger.conditions.patientClass} onChange={v => set(d => { d.definition.trigger!.conditions.patientClass = v; })} /></Field>
              <p className="text-[12px] text-[#6B7280]">Hospitals see: “{whenText(t)}”</p>
            </Section>
          )}

          {journey && (
            <Section title="Journey steps" right={<Btn variant="ghost" className="h-[30px]" onClick={() => set(d => { d.definition.steps = [...(d.definition.steps ?? []), { key: '', label: tri() }]; })}><Plus size={14} />Step</Btn>}>
              {(def.steps ?? []).map((s, i) => (
                <div key={i} className="grid grid-cols-[110px_1fr_1fr_auto] gap-2 items-center">
                  <input className={inputCls} placeholder="key" value={s.key} onChange={e => set(d => { d.definition.steps![i].key = slug(e.target.value); })} />
                  <input className={inputCls} placeholder="English" value={s.label.en} onChange={e => set(d => { d.definition.steps![i].label.en = e.target.value; })} />
                  <input className={inputCls} dir="rtl" placeholder="العربية" value={s.label.ar} onChange={e => set(d => { d.definition.steps![i].label.ar = e.target.value; })} />
                  <IconBtn label="Remove step" tone="danger" onClick={() => set(d => { d.definition.steps!.splice(i, 1); })}><Trash2 size={15} /></IconBtn>
                </div>
              ))}
              <p className="text-[12px] text-[#6B7280]">Each hospital maps the steps to its HIS codes in Hospital mapping, or lets the nurse set them.</p>
            </Section>
          )}

          {t.source === 'adhan-api' && def.prayer && (
            <Section title="Prayer timing">
              <Field label="Prayers"><Chips options={PRAYERS.map(p => ({ value: p.key, label: p.name.en }))} value={def.prayer.prayers} onChange={v => set(d => { d.definition.prayer!.prayers = v; })} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Minutes before"><input type="number" min={0} className={inputCls} value={def.prayer.show_before_min} onChange={e => set(d => { d.definition.prayer!.show_before_min = Math.max(0, +e.target.value); })} /></Field>
                <Field label="Minutes after"><input type="number" min={0} className={inputCls} value={def.prayer.show_for_min} onChange={e => set(d => { d.definition.prayer!.show_for_min = Math.max(0, +e.target.value); })} /></Field>
              </div>
            </Section>
          )}

          {t.category === 'scheduled' && def.timing && (
            <Section title="Default timing">
              <div className="grid grid-cols-4 gap-3">
                <Field label="Time"><input type="time" className={inputCls} value={def.timing.time} onChange={e => set(d => { d.definition.timing!.time = e.target.value; })} /></Field>
                <Field label="Min before"><input type="number" min={0} className={inputCls} value={def.timing.show_before_min} onChange={e => set(d => { d.definition.timing!.show_before_min = Math.max(0, +e.target.value); })} /></Field>
                <Field label="Min shown"><input type="number" min={1} className={inputCls} value={def.timing.show_for_min} onChange={e => set(d => { d.definition.timing!.show_for_min = Math.max(1, +e.target.value); })} /></Field>
                <Field label="Max per day"><input type="number" min={1} className={inputCls} value={def.timing.max_per_day} onChange={e => set(d => { d.definition.timing!.max_per_day = Math.max(1, +e.target.value); })} /></Field>
              </div>
              <Field label="Days"><Chips options={DAYS.map((x, i) => ({ value: i, label: x }))} value={def.timing.days_of_week} onChange={v => set(d => { d.definition.timing!.days_of_week = [...v].sort(); })} /></Field>
            </Section>
          )}

          <Section title="Hospitals">
            <Field label="Screens allowed">
              <Chips options={PLATFORMS.map(p => ({ value: p.value, label: p.label, disabled: p.value === 'signage' && isHis, title: p.value === 'signage' && isHis ? 'Personal cards never show on signage' : undefined }))}
                value={t.platforms_allowed} onChange={(v: Platform[]) => set(d => { d.platforms_allowed = v; })} />
            </Field>
            <Field label="Hospital may change">
              <Chips options={EDITABLE.filter(e => e.value !== 'schedule' || t.category === 'scheduled').map(e => ({ value: e.value, label: e.label }))}
                value={t.hospital_editable} onChange={v => set(d => { d.hospital_editable = v; })} />
            </Field>
          </Section>
        </div>

        <div className="lg:sticky lg:top-0">
          <PreviewPanel type={t} ctx={ctx} hospital="CareInn Hospital" platforms={t.platforms_allowed} initialPlatform="tv" />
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
  if (l === 'countdown') return <div className={box}><div className="w-[40%] bg-[#E21F26] text-white text-[9px] font-bold flex items-center justify-center">12</div></div>;
  return <div className={cx(box, 'items-center justify-center gap-1')}>{[0, 1, 2].map(i => <span key={i} className={cx('w-2 h-2 rounded-full', i === 1 ? 'bg-[#E21F26]' : 'bg-white/50')} />)}</div>;
}

// ── Hospital mapping ─────────────────────────────────────────────────────────
function MappingTab() {
  const db = useMomentsDb();
  const admin = useAdminDb();
  const orgs = admin.organizations.filter(o => !(o as any).hidden);
  const [hospital, setHospital] = useState(orgs[0]?.id ?? 'org-demo');
  const [open, setOpen] = useState<CardType | null>(null);
  const [notesFor, setNotesFor] = useState<string | null>(null);
  const hName = orgs.find(o => o.id === hospital)?.name ?? hospital;

  const upsert = (t: CardType, patch: Partial<HospitalIntegration>, action: string) => {
    if (!mutate('content.manage', { action, resource: `Card type: ${t.name.en}`, orgId: hospital }, () => {})) return deny();
    updateMoments(d => {
      let i = d.integrations.find(x => x.hospital_id === hospital && x.card_type_id === t.id);
      if (!i) { i = { hospital_id: hospital, card_type_id: t.id, available: false, event_mapping: {}, conditions_override: { wards: [], patientClass: [] }, fallback: 'none', notes: '', updated_at: nowIso() }; d.integrations.push(i); }
      Object.assign(i, patch, { updated_at: nowIso() });
    });
  };

  const columns: Column<CardType>[] = [
    { key: 'name', header: 'Card type', sort: t => t.name.en, render: t => (
      <div><div className="font-medium">{t.name.en}</div><div className="text-[12px] text-[#6B7280]">{layoutLabel(t.layout)}{t.status === 'draft' && ' · draft, not visible yet'}</div></div>
    ) },
    { key: 'source', header: 'Source', sort: t => t.source, render: t => sourceLabel(t.source) },
    { key: 'available', header: 'Available', sort: t => (integrationFor(db, hospital, t.id)?.available ? 1 : 0), render: t => {
      const on = !!integrationFor(db, hospital, t.id)?.available;
      return <Checkbox label={`Available at ${hName}`} checked={on} onChange={v => { upsert(t, { available: v }, v ? 'Card type made available' : 'Card type made unavailable'); toast.success(v ? `Available at ${hName}` : `Removed from ${hName}`); }} />;
    } },
    { key: 'events', header: 'HIS mapping', render: t => {
      if (t.source !== 'his') return <span className="text-[#9CA3AF]">—</span>;
      const m = integrationFor(db, hospital, t.id)?.event_mapping ?? {};
      const keys = Object.keys(m);
      if (!keys.length) return <span className="text-[#6B7280]">{t.definition.trigger ? `${t.definition.trigger.his_event} (default)` : 'Not mapped'}</span>;
      return <span className="font-mono text-[12px]">{keys.slice(0, 2).map(k => `${k} → ${m[k]}`).join(', ')}{keys.length > 2 ? ` +${keys.length - 2}` : ''}</span>;
    } },
    { key: 'cond', header: 'Wards / patients', render: t => {
      const c = integrationFor(db, hospital, t.id)?.conditions_override;
      const parts = [...(c?.wards ?? []), ...(c?.patientClass ?? [])];
      return parts.length ? parts.join(', ') : <span className="text-[#6B7280]">Default</span>;
    } },
    { key: 'fallback', header: 'Fallback', render: t => t.source !== 'his' ? <span className="text-[#9CA3AF]">—</span> : (
      <select aria-label="Fallback" value={integrationFor(db, hospital, t.id)?.fallback ?? 'none'} onClick={e => e.stopPropagation()}
        onChange={e => { upsert(t, { fallback: e.target.value as 'nurse' | 'none' }, 'Fallback changed'); toast.success('Updated successfully'); }}
        className="h-[30px] px-2 border-2 border-gray-200 rounded-lg text-[12.5px] bg-white focus:outline-none focus:border-[#4EBEE3]">
        <option value="none">None</option><option value="nurse">Nurse sets it</option>
      </select>
    ) },
    { key: 'notes', header: 'Notes', render: t => {
      const n = integrationFor(db, hospital, t.id)?.notes ?? '';
      if (notesFor === t.id) return (
        <input autoFocus defaultValue={n} className={cx(inputCls, 'h-[30px] min-w-[200px]')} onClick={e => e.stopPropagation()}
          onBlur={e => { setNotesFor(null); if (e.target.value !== n) { upsert(t, { notes: e.target.value }, 'Integration notes changed'); toast.success('Updated successfully'); } }}
          onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setNotesFor(null); }} />
      );
      return <span className="inline-block max-w-[240px] truncate align-middle cursor-text" title="Double-click to edit"
        onClick={e => e.stopPropagation()} onDoubleClick={() => setNotesFor(t.id)}>{n || <span className="text-[#9CA3AF]">Add notes</span>}</span>;
    } },
  ];

  return (
    <>
      <DataTable rows={db.cardTypes} columns={columns} rowKey={t => t.id} search={t => `${t.name.en} ${t.name.ar} ${t.key}`} itemLabel="card types"
        onRowClick={t => setOpen(t)}
        toolbar={<div className="ms-auto"><select aria-label="Hospital" value={hospital} onChange={e => setHospital(e.target.value)}
          className="h-[38px] px-2.5 border-2 border-gray-200 rounded-lg text-[13px] text-[#16274D] bg-white focus:outline-none focus:border-[#4EBEE3]">
          {orgs.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select></div>} />
      {open && <MappingDialog type={open} hospital={hospital} hospitalName={hName} onClose={() => setOpen(null)} onSave={(p) => { upsert(open, p, 'Hospital mapping changed'); toast.success('Mapping saved'); setOpen(null); }} />}
    </>
  );
}

function MappingDialog({ type, hospital, hospitalName, onClose, onSave }: {
  type: CardType; hospital: string; hospitalName: string; onClose: () => void; onSave: (p: Partial<HospitalIntegration>) => void;
}) {
  const db = useMomentsDb();
  const cur = integrationFor(db, hospital, type.id);
  const [available, setAvailable] = useState(cur?.available ?? false);
  const [mapping, setMapping] = useState<Record<string, string>>(cur?.event_mapping ?? {});
  const [wards, setWards] = useState<string[]>(cur?.conditions_override.wards ?? []);
  const [classes, setClasses] = useState<string[]>(cur?.conditions_override.patientClass ?? []);
  const [fallback, setFallback] = useState<'nurse' | 'none'>(cur?.fallback ?? 'none');
  const [notes, setNotes] = useState(cur?.notes ?? '');
  const keys = type.layout === 'journey-stepper' ? (type.definition.steps ?? []).map(s => ({ key: s.key, label: s.label.en, def: '' }))
    : type.source === 'his' ? [{ key: 'trigger', label: 'Show on event', def: type.definition.trigger?.his_event ?? '' }] : [];
  return (
    <Modal title={`${type.name.en} at ${hospitalName}`} width="max-w-2xl" onClose={onClose}
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn perm="content.manage" onClick={() => {
        const clean: Record<string, string> = Object.fromEntries(Object.entries(mapping).map(([k, v]) => [k, String(v).trim().toUpperCase()]).filter(([, v]) => v));
        if (Object.values(clean).some(v => !/^[A-Z]\d{2}(:[A-Z0-9_-]+)?$/.test(v))) return toast.error('Use HL7 codes like A16 or A10:PACU.');
        onSave({ available, event_mapping: clean, conditions_override: { wards, patientClass: classes }, fallback, notes: notes.trim() });
      }}>Save</Btn></>}>
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Checkbox label="Available" checked={available} onChange={setAvailable} />
          <span className="text-[13.5px] text-[#16274D]">Available to this hospital</span>
        </div>
        {keys.length > 0 && (
          <Field label="HIS event mapping">
            <div className="space-y-2">
              {keys.map(k => (
                <div key={k.key} className="grid grid-cols-[180px_1fr] gap-2 items-center">
                  <span className="text-[13px] text-[#16274D]">{k.label}</span>
                  <input className={cx(inputCls, 'font-mono')} placeholder={k.def ? `${k.def} (default)` : 'e.g. A10:PACU'} value={mapping[k.key] ?? ''}
                    onChange={e => setMapping(m => ({ ...m, [k.key]: e.target.value }))} />
                </div>
              ))}
            </div>
          </Field>
        )}
        {type.source === 'his' && (
          <>
            <Field label="Only these wards (empty = all)"><Chips options={WARDS.map(w => ({ value: w, label: w }))} value={wards} onChange={setWards} /></Field>
            <Field label="Patient class override (empty = card type default)"><Chips options={PATIENT_CLASSES} value={classes} onChange={setClasses} /></Field>
            <Field label="When the HIS does not send the event">
              <Segmented value={fallback} onChange={setFallback} options={[{ value: 'none', label: 'Do not show' }, { value: 'nurse', label: 'Nurse sets it' }]} />
            </Field>
          </>
        )}
        <Field label="Integration notes"><textarea rows={3} className={cx(inputCls, 'h-auto py-2')} value={notes} onChange={e => setNotes(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

// ── External feeds ───────────────────────────────────────────────────────────
function FeedsTab({ adding, onAdded }: { adding: boolean; onAdded: () => void }) {
  const db = useMomentsDb();
  const admin = useAdminDb();
  const [editing, setEditing] = useState<ExternalFeed | null>(null);
  const [deleting, setDeleting] = useState<ExternalFeed | null>(null);
  const feedTypes = db.cardTypes.filter(t => t.source === 'external-feed');
  const orgName = (id: string | null) => (id ? admin.organizations.find(o => o.id === id)?.name ?? id : 'All hospitals');
  const patch = (f: ExternalFeed, p: Partial<ExternalFeed>, action: string) => {
    if (!audit(action, `Feed: ${f.name}`)) return deny();
    updateMoments(d => { const x = d.feeds.find(y => y.id === f.id); if (x) Object.assign(x, p); });
    toast.success('Updated successfully');
  };
  const columns: Column<ExternalFeed>[] = [
    { key: 'name', header: 'Feed', sort: f => f.name, render: f => <span className="font-medium">{f.name}</span> },
    { key: 'hospital', header: 'Hospital', sort: f => orgName(f.hospital_id), render: f => orgName(f.hospital_id) },
    { key: 'type', header: 'Card type', render: f => db.cardTypes.find(t => t.id === f.card_type_id)?.name.en ?? '—' },
    { key: 'endpoint', header: 'Endpoint', render: f => f.endpoint_url ? <span className="font-mono text-[12px] truncate inline-block max-w-[220px] align-middle">{f.endpoint_url}</span> : <span className="text-[#9CA3AF]">Webhook only</span> },
    { key: 'secret', header: 'Secret', render: f => f.webhook_secret_set ? <StatusBadge tone="green">Set</StatusBadge> : <StatusBadge tone="gray">Not set</StatusBadge> },
    { key: 'sync', header: 'Last sync', render: f => f.last_error ? <StatusBadge tone="red">{f.last_error}</StatusBadge> : f.last_sync_at ? new Date(f.last_sync_at).toLocaleString() : <span className="text-[#6B7280]">Never</span> },
    { key: 'active', header: 'Active', render: f => <Checkbox label="Active" checked={f.active} onChange={v => patch(f, { active: v }, v ? 'Feed activated' : 'Feed deactivated')} /> },
    { key: 'act', header: '', className: 'text-end', render: f => (
      <span onClick={e => e.stopPropagation()}><IconBtn label="Delete" tone="danger" perm="content.manage" onClick={() => setDeleting(f)}><Trash2 size={15} /></IconBtn></span>
    ) },
  ];
  const blank: ExternalFeed = { id: uid('feed'), hospital_id: null, name: '', card_type_id: feedTypes[0]?.id ?? '', endpoint_url: '', webhook_secret_set: false, field_mapping: {}, active: false, last_sync_at: null, last_error: null };
  const form = adding ? blank : editing;
  return (
    <>
      <DataTable rows={db.feeds} columns={columns} rowKey={f => f.id} search={f => f.name} itemLabel="feeds" onRowClick={f => setEditing(f)}
        emptyTitle="No external feeds" />
      {form && <FeedDialog feed={form} isNew={adding} types={feedTypes} orgs={admin.organizations} onClose={() => { setEditing(null); onAdded(); }} />}
      {deleting && (
        <ConfirmDialog title={`Delete “${deleting.name}”?`} danger confirmLabel="Delete" onClose={() => setDeleting(null)}
          onConfirm={() => { if (!audit('Feed deleted', `Feed: ${deleting.name}`)) return deny(); updateMoments(d => { d.feeds = d.feeds.filter(x => x.id !== deleting.id); }); toast.success('Feed deleted'); }}
          message="Items from this feed stop showing on screens." />
      )}
    </>
  );
}

function FeedDialog({ feed, isNew, types, orgs, onClose }: { feed: ExternalFeed; isNew: boolean; types: CardType[]; orgs: { id: string; name: string }[]; onClose: () => void }) {
  const [f, setF] = useState(feed);
  const [secret, setSecret] = useState('');
  const [mapping, setMapping] = useState(Object.entries(feed.field_mapping).map(([k, v]) => `${k}=${v}`).join('\n'));
  const save = () => {
    if (!f.name.trim()) return toast.error('Enter a name.');
    if (!f.card_type_id) return toast.error('Create an external-feed card type first.');
    if (f.endpoint_url && !/^https:\/\//.test(f.endpoint_url)) return toast.error('The endpoint must use https://.');
    const field_mapping = Object.fromEntries(mapping.split('\n').map(l => l.split('=').map(s => s.trim())).filter(p => p[0] && p[1]));
    // TODO(backend): send the secret to the server; the browser only remembers that one is set.
    const next = { ...f, name: f.name.trim(), field_mapping, webhook_secret_set: f.webhook_secret_set || !!secret };
    if (!audit(isNew ? 'Feed added' : 'Feed updated', `Feed: ${next.name}`)) return deny();
    updateMoments(d => { const i = d.feeds.findIndex(x => x.id === next.id); if (i >= 0) d.feeds[i] = next; else d.feeds.push(next); });
    toast.success(isNew ? 'Feed added' : 'Feed saved');
    onClose();
  };
  return (
    <Modal title={isNew ? 'Add feed' : f.name} width="max-w-xl" onClose={onClose}
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn perm="content.manage" onClick={save}>Save</Btn></>}>
      <div className="space-y-3">
        <Field label="Name"><input className={inputCls} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Hospital">
            <select className={inputCls} value={f.hospital_id ?? ''} onChange={e => setF({ ...f, hospital_id: e.target.value || null })}>
              <option value="">All hospitals</option>{orgs.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </Field>
          <Field label="Card type">
            <select className={inputCls} value={f.card_type_id} onChange={e => setF({ ...f, card_type_id: e.target.value })}>
              {types.length ? types.map(t => <option key={t.id} value={t.id}>{t.name.en}</option>) : <option value="">No external-feed card types</option>}
            </select>
          </Field>
        </div>
        <Field label="Endpoint URL (pull)"><input className={inputCls} placeholder="https://…" value={f.endpoint_url} onChange={e => setF({ ...f, endpoint_url: e.target.value.trim() })} /></Field>
        <Field label="Webhook secret (push)"><input type="password" autoComplete="new-password" className={inputCls} placeholder={f.webhook_secret_set ? '•••••••• (set — type to replace)' : 'Not set'} value={secret} onChange={e => setSecret(e.target.value)} /></Field>
        <Field label="Field mapping (ours=theirs, one per line)"><textarea rows={4} className={cx(inputCls, 'h-auto py-2 font-mono text-[12.5px]')} value={mapping} onChange={e => setMapping(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}
