import { useState } from 'react';
import { UserMinus, UserPlus } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { ROLE_LABELS, can, mutate, uid } from '../../store/adminStore';
import { Btn, ConfirmDialog, DataTable, FilterSelect, FormDrawer, IconBtn, InfoBanner, Toggle, fmtDate, type Column } from '../../ui';
import type { PortalUser, Role } from '../../store/types';
import type { OrgTabProps } from '../shared';

const ORG_ROLES = (Object.keys(ROLE_LABELS) as Role[]).filter(r => r !== 'super-admin');
interface Form { email: string; name: string; role: string }

export default function UsersTab({ org, db }: OrgTabProps) {
  const [role, setRole] = useState('');
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState<PortalUser | null>(null);
  const users = db.users.filter(u => u.orgIds.includes(org.id));
  const rows = users.filter(u => !role || u.role === role);
  const editable = can('users.manage');
  const deny = () => toast.error('You do not have permission to manage users.');

  const update = (u: PortalUser, patch: Partial<PortalUser>, action: string) => {
    const ok = mutate('users.manage', { action, resource: `User ${u.email}`, orgId: org.id,
      detail: patch.role ? ROLE_LABELS[patch.role] : undefined }, d => {
      const x = d.users.find(y => y.id === u.id && y.orgIds.includes(org.id)); if (x) Object.assign(x, patch);
    });
    if (!ok) deny();
  };

  const removeFromOrg = (u: PortalUser) => {
    const ok = mutate('users.manage', { action: 'User removed from organization', resource: `User ${u.email}`, orgId: org.id }, d => {
      const x = d.users.find(y => y.id === u.id); if (x) x.orgIds = x.orgIds.filter(o => o !== org.id);
    });
    if (!ok) deny(); else toast.success(`${u.email} removed from ${org.name}`);
  };

  const invite = (v: Form) => {
    const email = v.email.trim().toLowerCase();
    const ok = mutate('users.manage', { action: 'User invited', resource: `User ${email}`, orgId: org.id, detail: ROLE_LABELS[v.role as Role] }, d => {
      d.users.push({ id: uid('u'), email, name: v.name.trim(), orgIds: [org.id], role: v.role as Role, active: true, invitedAt: new Date().toISOString() });
    });
    if (!ok) return deny();
    toast.success(`Invitation recorded for ${email}`, { description: 'The invitation email is sent by the backend — TODO.' });
    setCreating(false);
  };

  const columns: Column<PortalUser>[] = [
    { key: 'email', header: 'Email', sort: u => u.email, render: u => <span className="font-medium">{u.email}</span> },
    { key: 'name', header: 'Name', sort: u => u.name, render: u => u.name },
    { key: 'role', header: 'Role', sort: u => u.role, render: u => u.role === 'super-admin' ? ROLE_LABELS[u.role] : (
      <select aria-label={`Role of ${u.email}`} value={u.role} disabled={!editable}
        onChange={e => update(u, { role: e.target.value as Role }, 'User role changed')}
        className="h-[32px] px-2 border-2 border-gray-200 rounded-lg text-[13px] bg-white focus:outline-none focus:border-[#4EBEE3] disabled:bg-gray-50">
        {ORG_ROLES.map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
      </select>
    ) },
    { key: 'active', header: 'Active', render: u => (
      <Toggle label={`Activate ${u.email}`} checked={u.active} disabled={!editable} onChange={v => update(u, { active: v }, v ? 'User activated' : 'User deactivated')} />
    ) },
    { key: 'invited', header: 'Invited', sort: u => u.invitedAt, render: u => fmtDate(u.invitedAt) },
    { key: 'act', header: '', className: 'text-end', render: u => (
      <IconBtn label="Remove from this organization" tone="danger" perm="users.manage" onClick={() => setRemoving(u)}><UserMinus size={15} /></IconBtn>
    ) },
  ];

  return (
    <>
      <InfoBanner title="Portal users with access to this organization">
        Roles shown here are applied in the portal; authorization is enforced by the backend. Central Super Administrators are managed centrally.
      </InfoBanner>
      <DataTable rows={rows} columns={columns} rowKey={u => u.id} itemLabel="users" search={u => u.email}
        emptyTitle={users.length ? 'No users match the filter' : 'No users for this organization'}
        emptyHint={users.length ? undefined : 'Invite the first user with New User.'}
        toolbar={
          <>
            <FilterSelect label="Role" value={role} onChange={setRole} options={ORG_ROLES.map(r => ({ value: r, label: ROLE_LABELS[r] }))} />
            <div className="ms-auto"><Btn perm="users.manage" onClick={() => setCreating(true)}><UserPlus size={15} />New User</Btn></div>
          </>
        } />

      {creating && (
        <FormDrawer<Form> title={`Invite user to ${org.name}`} saveLabel="Send invitation"
          initial={{ email: '', name: '', role: 'read-only' }}
          fields={[
            { name: 'email', label: 'Email', required: true, placeholder: 'name@hospital.example' },
            { name: 'name', label: 'Full name', required: true },
            { name: 'role', label: 'Role', kind: 'select', required: true, options: ORG_ROLES.map(r => ({ value: r, label: ROLE_LABELS[r] })) },
          ]}
          validate={v => {
            const email = v.email.trim().toLowerCase();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Enter a valid email address.';
            if (db.users.some(u => u.email.toLowerCase() === email)) return 'A portal user with this email already exists.';
            if (v.role === 'super-admin') return 'Super Administrator cannot be assigned here.';
            return null;
          }}
          extra={() => <p className="text-[12px] text-[#6B7280]">The user is created active. The invitation email is sent by the backend — TODO.</p>}
          onSave={invite} onClose={() => setCreating(false)} />
      )}

      {removing && (
        <ConfirmDialog title="Remove user from this organization?" danger confirmLabel="Remove" onConfirm={() => removeFromOrg(removing)} onClose={() => setRemoving(null)}
          message={<>
            <b>{removing.email}</b> loses access to {org.name}.
            {removing.orgIds.length > 1 ? ' Access to their other organizations is unchanged.' : ' The user account itself is kept.'}
          </>} />
      )}
    </>
  );
}
