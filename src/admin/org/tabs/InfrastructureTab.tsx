import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { can, mutate, uid } from '../../store/adminStore';
import { Btn, Card, ConfirmDialog, EmptyState, FormDrawer, IconBtn, Toggle } from '../../ui';
import type { Server } from '../../store/types';
import type { OrgTabProps } from '../shared';

type Kind = Server['kind'];
interface Form { host: string; kind: string; active: boolean }
const KIND_LABEL: Record<Kind, string> = { 'on-premise': 'On-premise', backup: 'Backup' };

export default function InfrastructureTab({ org, db }: OrgTabProps) {
  const [editing, setEditing] = useState<{ server: Server | null } | null>(null);
  const [deleting, setDeleting] = useState<Server | null>(null);
  const servers = db.servers.filter(s => s.orgId === org.id);
  const deny = () => toast.error('You do not have permission to manage infrastructure.');
  const serverKeys = new Set(db.configDefs.filter(c => c.kind === 'reference' && c.reference === 'server').map(c => c.key));

  const save = (v: Form) => {
    if (!editing) return;
    const { server } = editing;
    const host = v.host.trim();
    const data = { name: host, host, kind: v.kind as Kind, active: v.active };
    const ok = mutate('infra.manage', { action: server ? 'Server updated' : 'Server added', resource: `Server ${host}`, orgId: org.id, detail: v.kind }, d => {
      if (server) { const s = d.servers.find(x => x.id === server.id && x.orgId === org.id); if (s) Object.assign(s, data); }
      else d.servers.push({ id: uid('srv'), orgId: org.id, role: '', port: null, priority: 1, health: 'unknown', lastCheck: null, ...data });
    });
    if (!ok) return deny();
    toast.success('Server saved');
    setEditing(null);
  };

  const remove = (s: Server) => {
    const ok = mutate('infra.manage', { action: 'Server deleted', resource: `Server ${s.name}`, orgId: org.id }, d => {
      d.servers = d.servers.filter(x => x.id !== s.id);
      // Configuration overrides pointing at this server fall back to the global default.
      d.orgConfigs = d.orgConfigs.filter(c => !(c.orgId === org.id && serverKeys.has(c.key) && c.value === s.id));
    });
    if (!ok) deny(); else toast.success(`${s.name} deleted`);
  };

  const setActive = (s: Server, active: boolean) => {
    const ok = mutate('infra.manage', { action: active ? 'Server activated' : 'Server deactivated', resource: `Server ${s.name}`, orgId: org.id }, d => {
      const x = d.servers.find(y => y.id === s.id && y.orgId === org.id); if (x) x.active = active;
    });
    if (!ok) deny();
  };

  const list = [...servers].sort((a, b) => a.kind.localeCompare(b.kind) || a.host.localeCompare(b.host));

  return (
    <>
      <Card pad={false} title="Servers" actions={<Btn perm="infra.manage" onClick={() => setEditing({ server: null })}><Plus size={15} />Add</Btn>}>
        {!list.length ? <EmptyState title="No servers" /> : (
          <table className="w-full text-[13px]">
            <thead className="bg-[#F8FAFC] border-b border-gray-200 text-[#16274D]">
              <tr>
                <th className="px-5 py-2 text-start font-semibold">Host IP</th>
                <th className="px-5 py-2 text-start font-semibold">Server type</th>
                <th className="px-5 py-2 text-start font-semibold">Active</th>
                <th className="px-5 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-[#16274D]">
              {list.map(s => (
                <tr key={s.id}>
                  <td className="px-5 py-2.5 font-mono text-[12px]">{s.host}</td>
                  <td className="px-5 py-2.5">{KIND_LABEL[s.kind]}</td>
                  <td className="px-5 py-2.5"><Toggle label={`Activate ${s.host}`} checked={s.active} disabled={!can('infra.manage')} onChange={v => setActive(s, v)} /></td>
                  <td className="px-5 py-2.5 text-end whitespace-nowrap">
                    <IconBtn label="Edit" perm="infra.manage" onClick={() => setEditing({ server: s })}><Pencil size={15} /></IconBtn>
                    <IconBtn label="Delete" tone="danger" perm="infra.manage" onClick={() => setDeleting(s)}><Trash2 size={15} /></IconBtn>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {editing && (
        <FormDrawer<Form> title={editing.server ? 'Edit server' : 'Add server'}
          initial={editing.server
            ? { host: editing.server.host, kind: editing.server.kind, active: editing.server.active }
            : { host: '', kind: 'on-premise', active: true }}
          fields={[
            { name: 'host', label: 'Host IP', required: true },
            { name: 'kind', label: 'Server type', kind: 'select', required: true, options: [{ value: 'on-premise', label: 'On-premise' }, { value: 'backup', label: 'Backup' }] },
            { name: 'active', label: 'Active', kind: 'checkbox' },
          ]}
          validate={v => /^[A-Za-z0-9.:-]+$/.test(v.host.trim()) ? null : 'Enter a valid host IP.'}
          onSave={save} onClose={() => setEditing(null)} />
      )}

      {deleting && (
        <ConfirmDialog title={`Delete ${deleting.host}?`} danger confirmLabel="Delete" onConfirm={() => remove(deleting)} onClose={() => setDeleting(null)}
          message={<p><b>{deleting.host}</b> is removed from {org.name}.</p>} />
      )}
    </>
  );
}
