import { useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { can, mutate, uid } from '../../store/adminStore';
import { Btn, ConfirmDialog, DataTable, EmptyState, DEVICE_TYPE_LABEL, FormDrawer, IconBtn, Modal, Toggle, cx, type Column } from '../../ui';
import type { Group } from '../../store/types';
import { orgGroups, type OrgTabProps } from '../shared';
import { useTerminals } from '../../../components/DashboardHome';
import { setTabletGroups, useTabletFields } from '../../../usage/overrides';
import { useSiteDevices } from '../../../usage/siteDevices';
import { groupNameOf, isDefaultGroup } from '../../../services/deviceGroups';

interface Form { name: string; active: boolean }

export default function GroupsTab({ org, db }: OrgTabProps) {
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState<Group | null>(null);
  const [managing, setManaging] = useState<{ group: Group; sel: string[] } | null>(null);
  const groups = orgGroups(db, org.id);
  // Every screen of the site: tablets, TVs and door signs. Each is in one group, kept by name in the same place
  // Device Manager keeps it; Default is kept as nothing (services/deviceGroups.ts).
  const { terminals: tablets } = useTerminals();
  const siteDevices = useSiteDevices(org.id), fields = useTabletFields();
  const terminals = [
    ...tablets.map(t => ({ serial: t.serial, room: t.room, group: t.group, type: '' })),
    ...siteDevices.filter(d => d.registered && !tablets.some(t => t.serial === d.serial)).map(d => ({
      serial: d.serial, room: fields[d.serial]?.roomNo || d.inventory?.room || '', group: groupNameOf(db, org.id, fields[d.serial]?.group), type: DEVICE_TYPE_LABEL[d.type],
    })),
  ];
  const inGroup = (g: Group) => terminals.filter(t => t.group === g.name).map(t => t.serial);
  const count = (g: Group) => inGroup(g).length;
  const moveAll = (serials: string[], group: string) => setTabletGroups(Object.fromEntries(serials.map(s => [s, group])));
  const deny = () => toast.error('You do not have permission to manage devices.');
  const nameTaken = (name: string, except?: string) =>
    groups.some(g => g.name.trim().toLowerCase() === name.trim().toLowerCase() && g.id !== except);

  const create = (v: Form) => {
    const name = v.name.trim();
    const ok = mutate('device.manage', { action: 'Group created', resource: `Group ${name}`, orgId: org.id }, d => {
      // The code is internal only; keep it unique without asking for it.
      d.groups.push({ id: uid('grp'), orgId: org.id, code: uid('G').toUpperCase(), name, description: '', active: v.active });
    });
    if (!ok) return deny();
    toast.success('Group created');
    setCreating(false);
  };

  const rename = () => {
    if (!renaming) return;
    const name = renaming.name.trim();
    const g = groups.find(x => x.id === renaming.id);
    setRenaming(null);
    if (!g || !name || name === g.name) return;
    if (nameTaken(name, g.id)) { toast.error(`A group named ${name} already exists.`); return; }
    const members = inGroup(g);
    const ok = mutate('device.manage', { action: 'Group renamed', resource: `Group ${name}`, orgId: org.id }, d => {
      const x = d.groups.find(y => y.id === g.id && y.orgId === org.id); if (x) x.name = name;
    });
    if (!ok) deny(); else moveAll(members, name);
  };

  const remove = (g: Group) => {
    const members = inGroup(g);
    const ok = mutate('device.manage', { action: 'Group deleted', resource: `Group ${g.name}`, orgId: org.id, detail: `Removed from ${members.length} device(s)` }, d => {
      d.groups = d.groups.filter(x => x.id !== g.id);
      d.devices.forEach(dv => { if (dv.orgId === org.id) dv.groupIds = dv.groupIds.filter(x => x !== g.id); });
      d.orgTemplates.forEach(t => {
        if (t.orgId !== org.id || !t.groupIds.includes(g.id)) return;
        t.groupIds = t.groupIds.filter(x => x !== g.id);
        // An empty list means "all groups" — deactivate instead of silently widening the template's scope.
        if (!t.groupIds.length) t.active = false;
      });
    });
    if (!ok) return deny();
    moveAll(members, '');
    toast.success(`${g.name} deleted`);
  };

  const setActive = (g: Group, active: boolean) => {
    const ok = mutate('device.manage', { action: active ? 'Group activated' : 'Group deactivated', resource: `Group ${g.name}`, orgId: org.id }, d => {
      const x = d.groups.find(y => y.id === g.id && y.orgId === org.id); if (x) x.active = active;
    });
    if (!ok) deny();
  };

  const saveMembers = () => {
    if (!managing) return;
    const { group, sel } = managing;
    const ok = mutate('device.manage', { action: 'Group devices updated', resource: `Group ${group.name}`, orgId: org.id, detail: `${sel.length} device(s)` }, () => {});
    if (!ok) return deny();
    const before = inGroup(group);
    setTabletGroups(Object.fromEntries([
      ...before.filter(s => !sel.includes(s)).map(s => [s, '']),
      ...sel.filter(s => !before.includes(s)).map(s => [s, isDefaultGroup(group) ? '' : group.name]),
    ]));
    toast.success('Group devices saved');
    setManaging(null);
  };

  const openDevices = (g: Group) => {
    if (!can('device.manage')) return deny();
    setManaging({ group: g, sel: inGroup(g) });
  };

  const columns: Column<Group>[] = [
    { key: 'name', header: 'Name', sort: g => g.name, render: g => renaming?.id === g.id ? (
      <input autoFocus value={renaming.name} aria-label="Group name"
        onChange={e => setRenaming({ id: g.id, name: e.target.value })}
        onBlur={rename}
        onKeyDown={e => { if (e.key === 'Enter') rename(); if (e.key === 'Escape') setRenaming(null); }}
        className="h-[32px] px-2 border-2 border-[#4EBEE3] rounded-lg text-[13px] focus:outline-none" />
    ) : isDefaultGroup(g) ? (
      <span className="font-medium" title="Every device that is in no other group">{g.name}</span>
    ) : (
      <span className="font-medium cursor-text select-none" title="Double-click to rename"
        onDoubleClick={() => (can('device.manage') ? setRenaming({ id: g.id, name: g.name }) : deny())}>{g.name}</span>
    ) },
    { key: 'count', header: 'Devices', sort: g => count(g), render: g => (
      <button onClick={() => openDevices(g)} title="Choose devices"
        className="min-w-[36px] px-2.5 py-1 rounded-lg text-[13px] font-semibold text-[#4EBEE3] bg-[#4EBEE3]/10 hover:bg-[#4EBEE3]/20">
        {count(g)}
      </button>
    ) },
    { key: 'status', header: 'Status', render: g => (
      <div className="flex items-center gap-2"><Toggle label={`Activate ${g.name}`} checked={g.active} disabled={isDefaultGroup(g) || !can('device.manage')} onChange={v => setActive(g, v)} />
        <span className="text-[12px]">{g.active ? 'Active' : 'Inactive'}</span></div>
    ) },
    { key: 'act', header: '', className: 'text-end whitespace-nowrap', render: g => !isDefaultGroup(g) && (
      <IconBtn label="Delete" tone="danger" perm="device.manage" onClick={() => setDeleting(g)}><Trash2 size={15} /></IconBtn>
    ) },
  ];

  return (
    <>
      <DataTable rows={groups} columns={columns} rowKey={g => g.id} itemLabel="groups" search={g => g.name}
        emptyTitle="No groups yet"
        toolbar={<div className="ms-auto"><Btn perm="device.manage" onClick={() => setCreating(true)}><Plus size={15} />New group</Btn></div>} />

      {creating && (
        <FormDrawer<Form> title="New group" initial={{ name: '', active: true }}
          fields={[
            { name: 'name', label: 'Name', required: true },
            { name: 'active', label: 'Active', kind: 'checkbox' },
          ]}
          validate={v => (nameTaken(v.name) ? 'A group with this name already exists.' : null)}
          onSave={create} onClose={() => setCreating(false)} />
      )}

      {deleting && (
        <ConfirmDialog title={`Delete ${deleting.name}?`} danger confirmLabel="Delete group" onConfirm={() => remove(deleting)} onClose={() => setDeleting(null)}
          message={<>
            <p>The group <b>{deleting.name}</b> is deleted from {org.name}.</p>
            <p className="mt-2">{count(deleting)
              ? <>Its <b>{count(deleting)}</b> device(s) move to the group Default.</>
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
        <Modal title={`Devices in ${managing.group.name}`} subtitle={`${managing.sel.length} of ${terminals.length} selected`} width="max-w-2xl" onClose={() => setManaging(null)}
          footer={<><Btn variant="ghost" onClick={() => setManaging(null)}>Cancel</Btn><Btn perm="device.manage" onClick={saveMembers}>Save</Btn></>}>
          {!terminals.length ? <EmptyState title="No devices registered yet" /> : (
            <>
              <div className="flex gap-2 mb-3">
                <Btn variant="ghost" className="h-[30px] text-[12px]" onClick={() => setManaging(m => m && ({ ...m, sel: terminals.map(t => t.serial) }))}>Select all</Btn>
                <Btn variant="ghost" className="h-[30px] text-[12px]" onClick={() => setManaging(m => m && ({ ...m, sel: isDefaultGroup(m.group) ? inGroup(m.group) : [] }))}>Clear</Btn>
              </div>
              <ul className="space-y-2 max-h-[420px] overflow-y-auto pe-1">
                {terminals.map(t => {
                  const on = managing.sel.includes(t.serial);
                  // A device leaves Default by being put in another group.
                  const stays = isDefaultGroup(managing.group) && t.group === managing.group.name;
                  return (
                    <li key={t.serial}>
                      <button type="button" aria-pressed={on} disabled={stays} title={stays ? 'To move it, open the other group and choose it there' : undefined}
                        onClick={() => setManaging(m => m && ({ ...m, sel: on ? m.sel.filter(x => x !== t.serial) : [...m.sel, t.serial] }))}
                        className={cx('w-full flex items-center gap-3 px-4 py-3 rounded-xl border-2 text-start text-[13px] text-[#16274D] transition-colors',
                          on ? 'border-[#4EBEE3] bg-[#4EBEE3]/10' : 'border-gray-200 hover:border-[#4EBEE3]/50')}>
                        <span className={cx('w-5 h-5 shrink-0 rounded-md border-2 flex items-center justify-center',
                          on ? 'bg-[#4EBEE3] border-[#4EBEE3] text-white' : 'border-gray-300 bg-white')}>
                          {on && <Check size={14} strokeWidth={3} />}
                        </span>
                        <span className="font-medium">{t.serial}</span>
                        <span className="text-[#6B7280]">{[t.type, t.room ? `Room ${t.room}` : 'No room'].filter(Boolean).join(' · ')}</span>
                        {t.group && t.group !== managing.group.name && (
                          <span className="ms-auto text-[11px] text-[#6B7280]">{on ? `moves from ${t.group}` : `in ${t.group}`}</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
