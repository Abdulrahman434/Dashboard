/**
 * Terminal Tour — per-organization onboarding steps shown on first use.
 * Strictly org-scoped: reads and writes only tourSteps with the selected orgId.
 */
import { useMemo, useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { mutate, uid, useAdminDb, can } from '../../store/adminStore';
import type { TourStep } from '../../store/types';
import { Btn, Card, ConfirmDialog, EmptyState, FormDrawer, IconBtn, StatusBadge, Toggle, inputCls, type FormField } from '../../ui';
import { FieldLabel, isHttpUrl, moveItem, ReorderBtns } from './shared';

type StepForm = { titleEn: string; titleAr: string; bodyEn: string; mediaUrl: string; active: boolean };

export default function TourStepsPanel() {
  const db = useAdminDb();
  const [orgId, setOrgId] = useState(db.organizations[0]?.id ?? '');
  const [editing, setEditing] = useState<TourStep | 'new' | null>(null);
  const [deleting, setDeleting] = useState<TourStep | null>(null);
  const allowed = can('content.manage');
  const deny = () => toast.error('You do not have permission to change the terminal tour.');
  const steps = useMemo(() => db.tourSteps.filter(s => s.orgId === orgId).sort((a, b) => a.order - b.order), [db.tourSteps, orgId]);

  const renumber = (list: TourStep[]) => (d: { tourSteps: TourStep[] }) => {
    list.forEach((s, i) => { const x = d.tourSteps.find(y => y.id === s.id && y.orgId === orgId); if (x) x.order = i + 1; });
  };

  const save = (v: StepForm) => {
    const isNew = editing === 'new';
    const id = isNew ? uid('tour') : (editing as TourStep).id;
    const ok = mutate('content.manage', { action: isNew ? 'Tour step created' : 'Tour step updated', resource: `Tour step: ${v.titleEn.trim()}`, orgId }, d => {
      const fields = { titleEn: v.titleEn.trim(), titleAr: v.titleAr.trim(), bodyEn: v.bodyEn.trim(), mediaUrl: v.mediaUrl.trim(), active: v.active };
      if (isNew) d.tourSteps.push({ id, orgId, order: steps.length + 1, ...fields });
      else { const x = d.tourSteps.find(s => s.id === id && s.orgId === orgId); if (x) Object.assign(x, fields); }
    });
    if (!ok) return deny();
    toast.success(isNew ? 'Step added' : 'Step updated');
    setEditing(null);
  };

  const remove = (s: TourStep) => {
    const rest = steps.filter(x => x.id !== s.id);
    mutate('content.manage', { action: 'Tour step deleted', resource: `Tour step: ${s.titleEn}`, orgId }, d => {
      d.tourSteps = d.tourSteps.filter(x => !(x.id === s.id && x.orgId === orgId));
      renumber(rest)(d);
    }) ? toast.success('Step deleted') : deny();
  };

  const move = (i: number, delta: number) => {
    const next = moveItem<TourStep>(steps, i, delta);
    mutate('content.manage', { action: 'Tour steps reordered', resource: `Tour step: ${steps[i].titleEn}`, orgId }, renumber(next)) || deny();
  };

  const initial: StepForm = editing && editing !== 'new'
    ? { titleEn: editing.titleEn, titleAr: editing.titleAr, bodyEn: editing.bodyEn, mediaUrl: editing.mediaUrl, active: editing.active }
    : { titleEn: '', titleAr: '', bodyEn: '', mediaUrl: '', active: true };
  const fields: FormField<StepForm>[] = [
    { name: 'titleEn', label: 'Title (English)', required: true },
    { name: 'titleAr', label: 'Title (Arabic)', required: true, dir: 'rtl' },
    { name: 'bodyEn', label: 'Body', kind: 'textarea' },
    { name: 'mediaUrl', label: 'Media URL', kind: 'url', placeholder: 'https://… (image or video)' },
    { name: 'active', label: 'Active', kind: 'checkbox' },
  ];

  return (
    <>
      <div className="max-w-sm">
        <FieldLabel label="Organization" required>
          <select className={inputCls} value={orgId} onChange={e => setOrgId(e.target.value)}>
            {db.organizations.length === 0 && <option value="">No organizations</option>}
            {db.organizations.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </FieldLabel>
      </div>
      <Card title={`Tour steps (${steps.length})`} pad={false}
        actions={<Btn perm="content.manage" disabled={!orgId} onClick={() => setEditing('new')}><Plus size={15} />Add step</Btn>}>
        {!orgId ? <EmptyState title="Select an organization" /> : steps.length === 0 ? (
          <EmptyState title="No tour steps for this organization" hint="Add steps to guide patients the first time they use the terminal." />
        ) : (
          <ul className="divide-y divide-gray-100">
            {steps.map((s, i) => (
              <li key={s.id} className="flex items-center gap-3 px-4 py-2.5 text-[13px] text-[#16274D]">
                <ReorderBtns index={i} count={steps.length} disabled={!allowed} onMove={dl => move(i, dl)} />
                <span className="w-6 text-center font-semibold text-[#4EBEE3]">{s.order}</span>
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">{s.titleEn} <span className="text-[#6B7280] font-normal" dir="rtl">· {s.titleAr}</span></div>
                  <div className="text-[12px] text-[#6B7280] truncate">{s.bodyEn || '—'}</div>
                </div>
                {s.mediaUrl && <StatusBadge tone="blue">Media</StatusBadge>}
                <Toggle label={`Active: ${s.titleEn}`} checked={s.active} disabled={!allowed}
                  onChange={v => mutate('content.manage', { action: v ? 'Tour step activated' : 'Tour step deactivated', resource: `Tour step: ${s.titleEn}`, orgId }, d => {
                    const x = d.tourSteps.find(y => y.id === s.id && y.orgId === orgId); if (x) x.active = v;
                  }) || deny()} />
                <IconBtn label="Edit" perm="content.manage" onClick={() => setEditing(s)}><Pencil size={15} /></IconBtn>
                <IconBtn label="Delete" tone="danger" perm="content.manage" onClick={() => setDeleting(s)}><Trash2 size={15} /></IconBtn>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {editing && (
        <FormDrawer title={editing === 'new' ? 'Add tour step' : 'Edit tour step'} initial={initial} fields={fields}
          validate={v => (v.mediaUrl.trim() && !isHttpUrl(v.mediaUrl) ? 'Media URL must be http:// or https://.' : null)}
          onSave={save} onClose={() => setEditing(null)} />
      )}
      {deleting && (
        <ConfirmDialog title={`Delete step “${deleting.titleEn}”?`} danger confirmLabel="Delete" onClose={() => setDeleting(null)} onConfirm={() => remove(deleting)}
          message="The step is removed from this organization's tour and the remaining steps are renumbered." />
      )}
    </>
  );
}
