import { useState } from 'react';
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { can, mutate, uid } from '../../store/adminStore';
import { Btn, Card, ConfirmDialog, EmptyState, FormDrawer, IconBtn, InfoBanner, StatusBadge, Toggle } from '../../ui';
import type { TourStep } from '../../store/types';
import type { OrgTabProps } from '../shared';

interface Form { titleEn: string; titleAr: string; bodyEn: string; mediaUrl: string; active: boolean }

export default function TourTab({ org, db }: OrgTabProps) {
  const [editing, setEditing] = useState<TourStep | 'new' | null>(null);
  const [deleting, setDeleting] = useState<TourStep | null>(null);
  const steps = db.tourSteps.filter(s => s.orgId === org.id).sort((a, b) => a.order - b.order);
  const deny = () => toast.error('You do not have permission to manage content.');
  const editable = can('content.manage');

  /** Rewrite `order` 1..n for this org's steps in the given id order. */
  const reorder = (ids: string[], label: string) => {
    const ok = mutate('content.manage', { action: 'Tour reordered', resource: label, orgId: org.id }, d => {
      ids.forEach((id, i) => { const s = d.tourSteps.find(x => x.id === id && x.orgId === org.id); if (s) s.order = i + 1; });
    });
    if (!ok) deny();
  };
  const move = (i: number, delta: -1 | 1) => {
    const ids = steps.map(s => s.id);
    const j = i + delta;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    reorder(ids, `Tour step ${steps[i].titleEn}`);
  };

  const save = (v: Form) => {
    const isNew = editing === 'new';
    const ok = mutate('content.manage', { action: isNew ? 'Tour step added' : 'Tour step updated', resource: `Tour step ${v.titleEn.trim()}`, orgId: org.id }, d => {
      const data = { titleEn: v.titleEn.trim(), titleAr: v.titleAr.trim(), bodyEn: v.bodyEn.trim(), mediaUrl: v.mediaUrl.trim(), active: v.active };
      if (isNew) d.tourSteps.push({ id: uid('tour'), orgId: org.id, order: steps.length + 1, ...data });
      else if (editing) { const s = d.tourSteps.find(x => x.id === editing.id && x.orgId === org.id); if (s) Object.assign(s, data); }
    });
    if (!ok) return deny();
    toast.success('Tour step saved');
    setEditing(null);
  };

  const remove = (step: TourStep) => {
    const ok = mutate('content.manage', { action: 'Tour step deleted', resource: `Tour step ${step.titleEn}`, orgId: org.id }, d => {
      d.tourSteps = d.tourSteps.filter(x => x.id !== step.id);
      d.tourSteps.filter(x => x.orgId === org.id).sort((a, b) => a.order - b.order).forEach((x, i) => { x.order = i + 1; });
    });
    if (!ok) deny(); else toast.success('Tour step deleted');
  };

  const setActive = (step: TourStep, active: boolean) => {
    const ok = mutate('content.manage', { action: active ? 'Tour step activated' : 'Tour step deactivated', resource: `Tour step ${step.titleEn}`, orgId: org.id }, d => {
      const s = d.tourSteps.find(x => x.id === step.id && x.orgId === org.id); if (s) s.active = active;
    });
    if (!ok) deny();
  };

  return (
    <>
      <InfoBanner title="Onboarding tour shown to new patients" tone="warn">
        Steps are stored per organization. The device-side tour player has not been verified against this list yet (TODO).
      </InfoBanner>
      <Card pad={false} title={`Tour steps (${steps.length})`} actions={<Btn perm="content.manage" onClick={() => setEditing('new')}><Plus size={15} />Add step</Btn>}>
        {!steps.length ? <EmptyState title="No tour steps" hint="Add the first step of the onboarding tour." /> : (
          <ol className="divide-y divide-gray-100">
            {steps.map((s, i) => (
              <li key={s.id} className="px-5 py-3 flex items-center gap-3 text-[13px] text-[#16274D]">
                <span className="w-6 text-[#6B7280]">{i + 1}.</span>
                <div className="flex-1 min-w-0">
                  <div className="font-medium">{s.titleEn} <span dir="rtl" className="font-normal text-[#6B7280] ms-1">{s.titleAr}</span></div>
                  <div className="text-[12px] text-[#6B7280] truncate">{s.bodyEn || '—'}{s.mediaUrl && ` · media: ${s.mediaUrl}`}</div>
                </div>
                {s.active ? <StatusBadge tone="green">Active</StatusBadge> : <StatusBadge tone="gray">Hidden</StatusBadge>}
                <Toggle label={`Show ${s.titleEn}`} checked={s.active} disabled={!editable} onChange={v => setActive(s, v)} />
                <IconBtn label="Move up" tone="muted" disabled={!editable || i === 0} onClick={() => move(i, -1)}><ArrowUp size={15} /></IconBtn>
                <IconBtn label="Move down" tone="muted" disabled={!editable || i === steps.length - 1} onClick={() => move(i, 1)}><ArrowDown size={15} /></IconBtn>
                <IconBtn label="Edit" perm="content.manage" onClick={() => setEditing(s)}><Pencil size={15} /></IconBtn>
                <IconBtn label="Delete" tone="danger" perm="content.manage" onClick={() => setDeleting(s)}><Trash2 size={15} /></IconBtn>
              </li>
            ))}
          </ol>
        )}
      </Card>
      {editing && (
        <FormDrawer<Form> title={editing === 'new' ? 'Add tour step' : 'Edit tour step'}
          initial={editing === 'new'
            ? { titleEn: '', titleAr: '', bodyEn: '', mediaUrl: '', active: true }
            : { titleEn: editing.titleEn, titleAr: editing.titleAr, bodyEn: editing.bodyEn, mediaUrl: editing.mediaUrl, active: editing.active }}
          fields={[
            { name: 'titleEn', label: 'Title (English)', required: true },
            { name: 'titleAr', label: 'Title (Arabic)', required: true, dir: 'rtl' },
            { name: 'bodyEn', label: 'Text (English)', kind: 'textarea' },
            { name: 'mediaUrl', label: 'Media URL', kind: 'url', placeholder: 'Optional image or video link' },
            { name: 'active', label: 'Active', kind: 'checkbox' },
          ]}
          validate={v => (v.mediaUrl && !/^https?:\/\//i.test(v.mediaUrl.trim()) ? 'Media URL must start with http:// or https://' : null)}
          onSave={save} onClose={() => setEditing(null)} />
      )}
      {deleting && (
        <ConfirmDialog title="Delete tour step?" danger confirmLabel="Delete" onConfirm={() => remove(deleting)} onClose={() => setDeleting(null)}
          message={<>“{deleting.titleEn}” is removed from {org.name}'s tour. The remaining steps are renumbered.</>} />
      )}
    </>
  );
}
