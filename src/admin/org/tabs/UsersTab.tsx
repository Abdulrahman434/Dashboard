/** Users of a site: their dashboard.careinn.com logins, real accounts in Supabase. Passwords are only ever sent, never kept here. */
import { useCallback, useEffect, useState } from 'react';
import { KeyRound, Trash2, UserPlus } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { backendOn } from '../../../backend/sync';
import { createSiteUser, listSiteUsers, removeSiteUser, setSiteUserPassword, type SiteUser } from '../../../backend/siteUsers';
import { mutate } from '../../store/adminStore';
import { Btn, Card, ConfirmDialog, DataTable, EmptyState, FormDrawer, IconBtn, LoadingState, type Column } from '../../ui';
import type { OrgTabProps } from '../shared';

interface Form { username: string; email: string; password: string }
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export default function UsersTab({ org }: OrgTabProps) {
  const [users, setUsers] = useState<SiteUser[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [resetting, setResetting] = useState<SiteUser | null>(null);
  const [removing, setRemoving] = useState<SiteUser | null>(null);

  const load = useCallback(async () => {
    setFailed(null);
    try { setUsers(await listSiteUsers(org.id)); } catch (e) { setFailed(message(e)); }
  }, [org.id]);
  useEffect(() => { if (backendOn) void load(); }, [load]);

  /** Does it on the server first; says so, and writes it in the audit log, only when the server confirmed. */
  const run = async (doing: () => Promise<unknown>, audit: string, email: string, done: string, close: () => void) => {
    if (busy) return;
    setBusy(true);
    try {
      await doing();
      mutate('users.manage', { action: audit, resource: `User ${email}`, orgId: org.id }, () => {});
      toast.success(done);
      close();
      await load();
    } catch (e) { toast.error(message(e)); }
    finally { setBusy(false); }
  };

  const create = (v: Form) => {
    const email = v.email.trim().toLowerCase();
    void run(() => createSiteUser(org.id, { name: v.username.trim(), email, password: v.password }),
      'User added', email, `${email} can now sign in to ${org.name}`, () => setCreating(false));
  };

  const columns: Column<SiteUser>[] = [
    { key: 'username', header: 'Username', sort: u => u.name || u.email, render: u => <span className="font-medium">{u.name || u.email.split('@')[0]}</span> },
    { key: 'email', header: 'Email', sort: u => u.email, render: u => u.email },
    { key: 'password', header: 'Password', render: () => <span className="tracking-widest text-[#6B7280]">••••••••</span> },
    { key: 'act', header: '', className: 'text-end', render: u => (
      <span className="whitespace-nowrap">
        <IconBtn label="Change password" perm="users.manage" onClick={() => setResetting(u)}><KeyRound size={15} /></IconBtn>
        <IconBtn label="Remove" tone="danger" perm="users.manage" onClick={() => setRemoving(u)}><Trash2 size={15} /></IconBtn>
      </span>
    ) },
  ];

  if (!backendOn) return <Card><EmptyState title="Users need the server" hint="This copy of the dashboard runs without it, so it has no logins to manage." /></Card>;
  if (failed) return <Card><EmptyState title="Could not load the users" hint={failed} action={<Btn onClick={() => void load()}>Try again</Btn>} /></Card>;
  if (!users) return <Card><LoadingState /></Card>;

  return (
    <>
      <DataTable rows={users} columns={columns} rowKey={u => u.id} itemLabel="users" search={u => `${u.name} ${u.email}`}
        emptyTitle="No users"
        toolbar={<div className="ms-auto"><Btn perm="users.manage" onClick={() => setCreating(true)}><UserPlus size={15} />New User</Btn></div>} />

      {creating && (
        <FormDrawer<Form> title="New user" saveLabel={busy ? 'Saving…' : 'Save'} initial={{ username: '', email: '', password: '' }}
          fields={[
            { name: 'username', label: 'Username', required: true },
            { name: 'email', label: 'Email', required: true },
            { name: 'password', label: 'Password', kind: 'password', required: true },
          ]}
          validate={v => {
            const email = v.email.trim().toLowerCase();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Enter a valid email address.';
            if (users.some(u => u.email.toLowerCase() === email)) return 'A user with this email already exists.';
            if (v.password.length < 8) return 'Password must be at least 8 characters.';
            return null;
          }}
          onSave={create} onClose={() => setCreating(false)} />
      )}

      {resetting && (
        <FormDrawer<{ password: string }> title={`Change password: ${resetting.name || resetting.email}`} saveLabel={busy ? 'Saving…' : 'Save'} initial={{ password: '' }}
          fields={[{ name: 'password', label: 'New password', kind: 'password', required: true }]}
          validate={v => v.password.length < 8 ? 'Password must be at least 8 characters.' : null}
          onSave={v => void run(() => setSiteUserPassword(org.id, resetting.id, v.password), 'User password changed', resetting.email, 'Password changed', () => setResetting(null))}
          onClose={() => setResetting(null)} />
      )}

      {removing && (
        <ConfirmDialog title="Remove user?" danger confirmLabel="Remove" onClose={() => setRemoving(null)}
          onConfirm={() => void run(() => removeSiteUser(org.id, removing.id), 'User removed', removing.email, `${removing.email} removed`, () => {})}
          message={<>The login <b>{removing.email}</b> is deleted and can no longer sign in to {org.name}. This cannot be undone.</>} />
      )}
    </>
  );
}
