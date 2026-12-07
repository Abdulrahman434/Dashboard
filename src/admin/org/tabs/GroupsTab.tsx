import { useState } from 'react';
import { MonitorSmartphone, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { can, mutate, uid } from '../../store/adminStore';
import { Btn, ConfirmDialog, DEVICE_TYPE_LABEL, DataTable, EmptyState, FormDrawer, IconBtn, InfoBanner, Modal, Toggle, type Column } from '../../ui';
import type { Group } from '../../store/types';
import { orgDevices, orgGroups, type OrgTabProps } from '../shared';

interface Form { code: string; name: string; description: string; active: boolean }

export default function GroupsTab({ org, db }: OrgTabProps) {
  const [editing, setEditing] = useState<Group | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Group | null>(null);
  const [managing, setManaging] = useState<{ group: Group; sel: string[] } | null>(null);
  const groups = orgGroups(db, org.id);
  const devices = orgDevices(db, org.id);
  const count = (g: Group) => devices.filter(d => d.groupIds.includes(g.id)).length;
  const deny = () => toast.error('You do not have permission to manage devices.');

  const save = (v: Form) => {
    const isNew = editing === 'new';
    const data = { code: v.code.trim().toUpperCase(), name: v.name.trim(), description: v.description.trim(), active: v.active };
    const ok = mutate('device.manage', { action: isNew ? 'Group created' : 'Group updated', resource: `Group ${data.code}`, orgId: org.id }, d => {
      if (isNew) d.groups.push({ id: uid('grp'), orgId: org.id, ...data });
      else if (editing) { const g = d.groups.find(x => x.id === editing.id && x.orgId === org.id); if (g) Object.assign(g, data); }
    });
    if (!ok) return deny();
    toast.success('Group saved');
    setEditing(null);
  };

  const remove = (g: Group) => {
    const n = count(g);
    const ok = mutate('device.manage', { action: 'Group deleted', resource: `Group ${g.code}`, orgId: org.id, detail: `Removed from ${n} device(s)` }, d => {
      d.groups = d.groups.filter(x => x.id !== g.id);
      d.devices.forEach(dv => { if (dv.orgId === org.id) dv.groupIds = dv.groupIds.filter(x => x !== g.id); });
      d.orgTemplates.forEach(t => {
        if (t.orgId !== org.id || !t.groupIds.includes(g.id)) return;
        t.groupIds = t.groupIds.filter(x => x !== g.id);
        // An empty list means "all groups" — deactivate instead of silently widening the template's scope.
        if (!t.groupIds.length) t.active = false;
      });
    });
    if (!ok) deny(); else toast.success(`Group ${g.code} deleted`);
  };

  const setActive = (g: Group, active: boolean) => {
    const ok = mutate('device.manage', { action: active ? 'Group activated' : 'Group deactivated', resource: `Group ${g.code}`, orgId: org.id }, d => {
      const x = d.groups.find(y => y.id === g.id && y.orgId === org.id); if (x) x.active = active;
    });
    if (!ok) deny();
  };

  const saveMembers = () => {
    if (!managing) return;
    const { group, sel } = managing;
    const ok = mutate('device.manage', { action: 'Group devices updated', resource: `Group ${group.code}`, orgId: org.id, detail: `${sel.length} device(s)` }, d => {
      d.devices.forEach(dv => {
        if (dv.orgId !== org.id) return;
        const has = dv.groupIds.includes(group.id);
        if (sel.includes(dv.id) && !has) dv.groupIds = [...dv.groupIds, group.id];
        if (!sel.includes(dv.id) && has) dv.groupIds = dv.groupIds.filter(x => x !== group.id);
      });
    });
    if (!ok) return deny();
    toast.success('Group devices saved');
    setManaging(null);
  };

  const columns: Column<Group>[] = [
    { key: 'code', header: 'Code', sort: g => g.code, render: g => <span className="font-mono font-medium">{g.code}</span> },
    { key: 'name', header: 'Name', sort: g => g.name, render: g => g.name },
    { key: 'desc', header: 'Description', render: g => g.description || <span className="text-[#6B7280]">—</span> },
    { key: 'count', header: 'Devices', sort: g => count(g), render: g => count(g) },
    { key: 'status', header: 'Status', render: g => (
      <div className="flex items-center gap-2"><Toggle label={`Activate ${g.name}`} checked={g.active} disabled={!can('device.manage')} onChange={v => setActive(g, v)} />
        <span className="text-[12px]">{g.active ? 'Active' : 'Inactive'}</span></div>
    ) },
    { key: 'act', header: '', className: 'text-end whitespace-nowrap', render: g => (
      <>
        <Btn variant="ghost" perm="device.manage" className="h-[30px] px-2 text-[12px]"
          onClick={() => setManaging({ group: g, sel: devices.filter(d => d.groupIds.includes(g.id)).map(d => d.id) })}>
          <MonitorSmartphone size={13} />Manage devices
        </Btn>
        <IconBtn label="Edit" perm="device.manage" onClick={() => setEditing(g)}><Pencil size={15} /></IconBtn>
        <IconBtn label="Delete" tone="danger" perm="device.manage" onClick={() => setDeleting(g)}><Trash2 size={15} /></IconBtn>
      </>
    ) },
  ];

  return (
    <>
      <InfoBanner title="Devices can belong to several groups">
        When groups would give a device conflicting settings, the workspace refuses to save ambiguous template assignments (see Templates). Other per-group settings are not implemented yet.
      </InfoBanner>
      <DataTable rows={groups} columns={columns} rowKey={g => g.id} itemLabel="groups" search={g => `${g.code} ${g.name} ${g.description}`}
        emptyTitle="No groups yet" emptyHint="Create groups to organize devices and target templates."
        toolbar={<div className="ms-auto"><Btn perm="device.manage" onClick={() => setEditing('new')}><Plus size={15} />New group</Btn></div>} />

      {editing && (
        <FormDrawer<Form> title={editing === 'new' ? 'New group' : `Edit ${editing.code}`}
          initial={editing === 'new' ? { code: '', name: '', description: '', active: true }
            : { code: editing.code, name: editing.name, description: editing.description, active: editing.active }}
          fields={[
            { name: 'code', label: 'Code', required: true, hint: 'Unique within this organization.' },
            { name: 'name', label: 'Name', required: true },
            { name: 'description', label: 'Description', kind: 'textarea' },
            { name: 'active', label: 'Active', kind: 'checkbox' },
          ]}
          validate={v => {
            const code = v.code.trim().toUpperCase();
            if (!/^[A-Z0-9_-]{1,16}$/.test(code)) return 'Code may use letters, numbers, - and _ (max 16).';
            if (groups.some(g => g.code.toUpperCase() === code && (editing === 'new' || g.id !== editing.id))) return `Code ${code} is already used in this organization.`;
            return null;
          }}
          onSave={save} onClose={() => setEditing(null)} />
      )}

      {deleting && (
        <ConfirmDialog title={`Delete group ${deleting.code}?`} danger confirmLabel="Delete group" onConfirm={() => remove(deleting)} onClose={() => setDeleting(null)}
          message={<>
            <p>The group <b>{deleting.name}</b> is deleted from {org.name}.</p>
            <p className="mt-2">{count(deleting)
              ? <>It is removed from <b>{count(deleting)}</b> device(s); the devices themselves stay in the organization.</>
              : 'No devices are in this group.'}</p>
            {(() => {
              const only = db.orgTemplates.filter(t => t.orgId === org.id && t.groupIds.length === 1 && t.groupIds[0] === deleting.id);
              const names = only.map(t => db.templates.find(x => x.id === t.templateId)?.name ?? t.templateId);
              return names.length
                ? <p className="mt-2">Template(s) that target only this group are deactivated: <b>{names.join(', ')}</b>.</p>
                : null;
            })()}
          </>} />
      )}

      {managing && (
        <Modal title={`Devices in ${managing.group.name}`} subtitle={`${managing.sel.length} of ${devices.length} selected`} width="max-w-2xl" onClose={() => setManaging(null)}
          footer={<><Btn variant="ghost" onClick={() => setManaging(null)}>Cancel</Btn><Btn perm="device.manage" onClick={saveMembers}>Save</Btn></>}>
          {!devices.length ? <EmptyState title="No devices in this organization" /> : (
            <>
              <div className="flex gap-2 mb-2">
                <Btn variant="ghost" className="h-[30px] text-[12px]" onClick={() => setManaging(m => m && ({ ...m, sel: devices.map(d => d.id) }))}>Select all</Btn>
                <Btn variant="ghost" className="h-[30px] text-[12px]" onClick={() => setManaging(m => m && ({ ...m, sel: [] }))}>Clear</Btn>
              </div>
              <ul className="divide-y divide-gray-100 max-h-[420px] overflow-y-auto">
                {devices.map(d => (
                  <li key={d.id}>
                    <label className="flex items-center gap-3 py-2 text-[13px] cursor-pointer text-[#16274D]">
                      <input type="checkbox" className="w-4 h-4 accent-[#4EBEE3]" checked={managing.sel.includes(d.id)}
                        onChange={() => setManaging(m => m && ({ ...m, sel: m.sel.includes(d.id) ? m.sel.filter(x => x !== d.id) : [...m.sel, d.id] }))} />
                      <span className="font-medium">{d.deviceId}</span>
                      <span className="text-[#6B7280]">{DEVICE_TYPE_LABEL[d.type]} · {[d.room && `Room ${d.room}`, d.bed && `Bed ${d.bed}`].filter(Boolean).join(' · ') || 'No location'}</span>
                      {d.groupIds.filter(g => g !== managing.group.id).length > 0 && (
                        <span className="text-[11px] text-[#6B7280]">also in {d.groupIds.filter(g => g !== managing.group.id).map(g => groups.find(x => x.id === g)?.name ?? '?').join(', ')}</span>
                      )}
                    </label>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
