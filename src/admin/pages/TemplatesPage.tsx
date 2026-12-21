/**
 * Templates & Themes — global layout library (db.templates). Organizations
 * activate templates in their workspace (orgTemplates).
 */
import { useMemo, useState } from 'react';
import { Palette, Plus, Pencil, Trash2, Eye, ImageOff } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import PillTabs from '../../components/PillTabs';
import { mutate, uid, useAdminDb } from '../store/adminStore';
import type { DeviceType, Template } from '../store/types';
import {
  Btn, ConfirmDialog, DEVICE_TYPE_LABEL, EmptyState, FormDrawer, IconBtn, Modal, PageBody, PageHeader, StatusBadge,
  type FormField,
} from '../ui';
import { isHttpUrl, plural } from './content/shared';

const TYPES: DeviceType[] = ['bedside', 'nurse-station', 'tv', 'set-top-box', 'signage'];
type TplForm = { name: string; deviceType: string; description: string; thumbnail: string };

function Thumb({ src, className }: { src: string; className: string }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) return <div className={`${className} flex items-center justify-center bg-gray-100 text-gray-400`}><ImageOff size={22} /></div>;
  return <img src={src} alt="" className={`${className} bg-gray-100`} onError={() => setBroken(true)} />;
}

export default function TemplatesPage() {
  const db = useAdminDb();
  const [tab, setTab] = useState<string>('all');
  const [editing, setEditing] = useState<Template | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Template | null>(null);
  const [preview, setPreview] = useState<Template | null>(null);
  const deny = () => toast.error('You do not have permission to change templates.');

  const rows = useMemo(() => db.templates.filter(t => tab === 'all' || t.deviceType === tab), [db.templates, tab]);
  const usedBy = (id: string) => db.orgTemplates.filter(x => x.templateId === id && x.active).length;
  const assigned = (id: string) => db.orgTemplates.filter(x => x.templateId === id).length;

  const save = (v: TplForm) => {
    const isNew = editing === 'new';
    const id = isNew ? uid('tpl') : (editing as Template).id;
    const rec: Template = { id, name: v.name.trim(), deviceType: v.deviceType as DeviceType, description: v.description.trim(), thumbnail: v.thumbnail.trim() };
    const ok = mutate('content.manage', { action: isNew ? 'Template created' : 'Template updated', resource: `Template: ${rec.name}` }, d => {
      if (isNew) d.templates.push(rec);
      else { const i = d.templates.findIndex(t => t.id === id); if (i >= 0) d.templates[i] = rec; }
    });
    if (!ok) return deny();
    toast.success(isNew ? 'Template added' : 'Template updated');
    setEditing(null);
  };

  const remove = (t: Template) => {
    if (assigned(t.id)) return toast.error('Template is assigned to organizations — unassign it first.');
    mutate('content.manage', { action: 'Template deleted', resource: `Template: ${t.name}` }, d => {
      d.templates = d.templates.filter(x => x.id !== t.id);
    }) ? toast.success('Template deleted') : deny();
  };

  const initial: TplForm = editing && editing !== 'new'
    ? { name: editing.name, deviceType: editing.deviceType, description: editing.description, thumbnail: editing.thumbnail }
    : { name: '', deviceType: tab === 'all' ? 'bedside' : tab, description: '', thumbnail: '' };
  const fields: FormField<TplForm>[] = [
    { name: 'name', label: 'Name', required: true },
    { name: 'deviceType', label: 'Device type', kind: 'select', required: true, options: TYPES.map(t => ({ value: t, label: DEVICE_TYPE_LABEL[t] })) },
    { name: 'description', label: 'Description', kind: 'textarea' },
    { name: 'thumbnail', label: 'Thumbnail URL', kind: 'url', placeholder: 'https://…', hint: 'TODO(backend): allow uploading the thumbnail image.' },
  ];
  const validate = (v: TplForm) => {
    const t = v.thumbnail.trim();
    // Bundled thumbnails are site-relative paths; new ones must be http(s).
    if (t && !isHttpUrl(t) && !(editing !== 'new' && editing && t === editing.thumbnail)) return 'Thumbnail must be an http:// or https:// URL.';
    return null;
  };

  return (
    <div className="h-full flex flex-col">
      <PageHeader icon={<Palette size={18} />} title="Templates & Themes" subtitle="Global layout library. Organizations choose which templates to use."
        actions={<Btn perm="content.manage" onClick={() => setEditing('new')}><Plus size={16} />Add template</Btn>}>
        <PillTabs tabs={[{ id: 'all', label: 'All' }, ...TYPES.map(t => ({ id: t, label: DEVICE_TYPE_LABEL[t] }))]} activeTab={tab} onChange={setTab} />
      </PageHeader>
      <PageBody>
        {rows.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-200"><EmptyState title="No templates for this device type" hint="Add a template to make it available to organizations." /></div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
            {rows.map(t => {
              const n = usedBy(t.id);
              const a = assigned(t.id);
              return (
                <div key={t.id} className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden flex flex-col">
                  <button onClick={() => setPreview(t)} className="block" aria-label={`Preview ${t.name}`}>
                    <Thumb src={t.thumbnail} className="w-full aspect-video object-cover" />
                  </button>
                  <div className="p-4 flex-1 flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-[14px] font-semibold text-[#16274D]">{t.name}</h3>
                      <StatusBadge tone="blue">{DEVICE_TYPE_LABEL[t.deviceType]}</StatusBadge>
                    </div>
                    <p className="text-[12px] text-[#6B7280] line-clamp-2 flex-1">{t.description || 'No description'}</p>
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] text-[#16274D]">{n ? `Used by ${plural(n, 'organization')}` : 'Not in use'}</span>
                      <div className="flex">
                        <IconBtn label="Preview" tone="muted" onClick={() => setPreview(t)}><Eye size={15} /></IconBtn>
                        <IconBtn label="Edit" perm="content.manage" onClick={() => setEditing(t)}><Pencil size={15} /></IconBtn>
                        <IconBtn label={a ? `Assigned to ${plural(a, 'organization')} — cannot delete` : 'Delete'} tone="danger" perm="content.manage"
                          disabled={a > 0} onClick={() => setDeleting(t)}><Trash2 size={15} /></IconBtn>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </PageBody>

      {editing && (
        <FormDrawer title={editing === 'new' ? 'Add template' : 'Edit template'}
          initial={initial} fields={fields} validate={validate} onSave={save} onClose={() => setEditing(null)} />
      )}
      {deleting && (
        <ConfirmDialog title={`Delete “${deleting.name}”?`} danger confirmLabel="Delete" onClose={() => setDeleting(null)} onConfirm={() => remove(deleting)}
          message="No organization uses this template. It will be removed from the global library." />
      )}
      {preview && (
        <Modal title={preview.name} subtitle={DEVICE_TYPE_LABEL[preview.deviceType]} onClose={() => setPreview(null)} width="max-w-5xl">
          <Thumb src={preview.thumbnail} className="w-full rounded-lg max-h-[70vh] object-contain" />
          {preview.description && <p className="text-[13px] text-[#6B7280] mt-3">{preview.description}</p>}
        </Modal>
      )}
    </div>
  );
}
