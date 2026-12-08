import { useState } from 'react';
import { KeyRound, Trash2, UserPlus } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { mutate, uid } from '../../store/adminStore';
import { Btn, ConfirmDialog, DataTable, FormDrawer, IconBtn, type Column } from '../../ui';
import type { PortalUser } from '../../store/types';
import type { OrgTabProps } from '../shared';

interface Form { username: string; email: string; password: string }

export default function UsersTab({ org, db }: OrgTabProps) {
  const [creating, setCreating] = useState(false);
  const [resetting, setResetting] = useState<PortalUser | null>(null);
  const [removing, setRemoving] = useState<PortalUser | null>(null);
  const users = db.users.filter(u => u.orgIds.includes(org.id));
  const deny = () => toast.error('You do not have permission to manage users.');

  const create = (v: Form) => {
    const email = v.email.trim().toLowerCase();
    const ok = mutate('users.manage', { action: 'User added', resource: `User ${email}`, orgId: org.id }, d => {
      d.users.push({ id: uid('u'), username: v.username.trim(), email, password: v.password, name: v.username.trim(),
        orgIds: [org.id], role: 'org-admin', active: true, invitedAt: new Date().toISOString() });
    });
    if (!ok) return deny();
    toast.success(`${v.username.trim()} added`);
    setCreating(false);
  };

  const setPassword = (u: PortalUser, password: string) => {
    const ok = mutate('users.manage', { action: 'User password changed', resource: `User ${u.email}`, orgId: org.id }, d => {
      const x = d.users.find(y => y.id === u.id); if (x) x.password = password;
    });
    if (!ok) return deny();
    toast.success('Password changed');
    setResetting(null);
  };

  const removeFromOrg = (u: PortalUser) => {
    const ok = mutate('users.manage', { action: 'User removed from organization', resource: `User ${u.email}`, orgId: org.id }, d => {
      const x = d.users.find(y => y.id === u.id); if (x) x.orgIds = x.orgIds.filter(o => o !== org.id);
    });
    if (!ok) deny(); else toast.success(`${u.email} removed`);
  };

  const columns: Column<PortalUser>[] = [
    { key: 'username', header: 'Username', sort: u => u.username ?? u.name, render: u => <span className="font-medium">{u.username ?? u.name}</span> },
    { key: 'email', header: 'Email', sort: u => u.email, render: u => u.email },
    { key: 'password', header: 'Password', render: u => <span className="tracking-widest text-[#6B7280]">••••••••</span> },
    { key: 'act', header: '', className: 'text-end', render: u => (
      <span className="whitespace-nowrap">
        <IconBtn label="Change password" perm="users.manage" onClick={() => setResetting(u)}><KeyRound size={15} /></IconBtn>
        <IconBtn label="Remove" tone="danger" perm="users.manage" onClick={() => setRemoving(u)}><Trash2 size={15} /></IconBtn>
      </span>
    ) },
  ];

  return (
    <>
      <DataTable rows={users} columns={columns} rowKey={u => u.id} itemLabel="users" search={u => `${u.username ?? ''} ${u.email}`}
        emptyTitle="No users"
        toolbar={<div className="ms-auto"><Btn perm="users.manage" onClick={() => setCreating(true)}><UserPlus size={15} />New User</Btn></div>} />

      {creating && (
        <FormDrawer<Form> title="New user" initial={{ username: '', email: '', password: '' }}
          fields={[
            { name: 'username', label: 'Username', required: true },
            { name: 'email', label: 'Email', required: true },
            { name: 'password', label: 'Password', kind: 'password', required: true },
          ]}
          validate={v => {
            const email = v.email.trim().toLowerCase();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Enter a valid email address.';
            if (db.users.some(u => u.email.toLowerCase() === email)) return 'A user with this email already exists.';
            if (db.users.some(u => (u.username ?? '').toLowerCase() === v.username.trim().toLowerCase())) return 'This username is taken.';
            if (v.password.length < 8) return 'Password must be at least 8 characters.';
            return null;
          }}
          onSave={create} onClose={() => setCreating(false)} />
      )}

      {resetting && (
        <FormDrawer<{ password: string }> title={`Change password: ${resetting.username ?? resetting.email}`} initial={{ password: '' }}
          fields={[{ name: 'password', label: 'New password', kind: 'password', required: true }]}
          validate={v => v.password.length < 8 ? 'Password must be at least 8 characters.' : null}
          onSave={v => setPassword(resetting, v.password)} onClose={() => setResetting(null)} />
      )}

      {removing && (
        <ConfirmDialog title="Remove user?" danger confirmLabel="Remove" onConfirm={() => removeFromOrg(removing)} onClose={() => setRemoving(null)}
          message={<><b>{removing.email}</b> loses access to {org.name}.</>} />
      )}
    </>
  );
}
