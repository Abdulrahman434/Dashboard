import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { can, mutate, uid } from '../../store/adminStore';
import { Btn, Card, ConfirmDialog, EmptyState, FormDrawer, IconBtn, StatusBadge, Toggle, fmtAgo } from '../../ui';
import type { Server } from '../../store/types';
import type { OrgTabProps } from '../shared';

type Kind = Server['kind'];
interface Form { name: string; role: string; host: string; port: number | ''; priority: number | ''; active: boolean }

const healthBadge = (h: Server['health']) =>
  h === 'up' ? <StatusBadge tone="green" dot>Up</StatusBadge> : h === 'down' ? <StatusBadge tone="red" dot>Down</StatusBadge> : <StatusBadge tone="gray">Not checked</StatusBadge>;

export default function InfrastructureTab({ org, db }: OrgTabProps) {
  const [editing, setEditing] = useState<{ kind: Kind; server: Server | null } | null>(null);
  const [deleting, setDeleting] = useState<Server | null>(null);
  const servers = db.servers.filter(s => s.orgId === org.id);
  const deny = () => toast.error('You do not have permission to manage infrastructure.');
  const serverKeys = new Set(db.configDefs.filter(c => c.kind === 'reference' && c.reference === 'server').map(c => c.key));
  const refs = (s: Server) => db.orgConfigs.filter(c => c.orgId === org.id && serverKeys.has(c.key) && c.value === s.id);

  const save = (v: Form) => {
    if (!editing) return;
    const { kind, server } = editing;
    const data = { name: v.name.trim(), role: v.role.trim(), host: v.host.trim(), port: v.port === '' ? null : Number(v.port),
      priority: kind === 'backup' ? Number(v.priority || 1) : 1, active: v.active };
    const ok = mutate('infra.manage', { action: server ? 'Server updated' : 'Server added', resource: `Server ${data.name}`, orgId: org.id,
      detail: `${kind} ${data.host}${data.port ? `:${data.port}` : ''}` }, d => {
      if (server) { const s = d.servers.find(x => x.id === server.id && x.orgId === org.id); if (s) Object.assign(s, data); }
      else d.servers.push({ id: uid('srv'), orgId: org.id, kind, health: 'unknown', lastCheck: null, ...data });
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

  const card = (kind: Kind, title: string, intro: string) => {
    const list = servers.filter(s => s.kind === kind).sort((a, b) => a.priority - b.priority);
    return (
      <Card pad={false} title={title} actions={<Btn perm="infra.manage" onClick={() => setEditing({ kind, server: null })}><Plus size={15} />Add</Btn>}>
        <p className="px-5 pt-3 text-[13px] text-[#6B7280]">{intro}</p>
        {!list.length ? <EmptyState title={`No ${kind === 'backup' ? 'backup' : 'on-premise'} servers`} hint={`Add one for ${org.name}.`} /> : (
          <table className="w-full text-[13px] mt-2">
            <thead className="bg-[#F8FAFC] border-y border-gray-200 text-[#16274D]">
              <tr>
                {kind === 'backup' && <th className="px-5 py-2 text-start font-semibold">Priority</th>}
                <th className="px-5 py-2 text-start font-semibold">Name</th>
                <th className="px-5 py-2 text-start font-semibold">Host</th>
                <th className="px-5 py-2 text-start font-semibold">Health</th>
                <th className="px-5 py-2 text-start font-semibold">Active</th>
                <th className="px-5 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-[#16274D]">
              {list.map(s => (
                <tr key={s.id}>
                  {kind === 'backup' && <td className="px-5 py-2.5">{s.priority}</td>}
                  <td className="px-5 py-2.5"><div className="font-medium">{s.name}</div><div className="text-[11px] text-[#6B7280]">{s.role}</div></td>
                  <td className="px-5 py-2.5 font-mono text-[12px]">{s.host}{s.port ? `:${s.port}` : ''}</td>
                  <td className="px-5 py-2.5">{healthBadge(s.health)}<div className="text-[11px] text-[#6B7280]">{s.lastCheck ? fmtAgo(s.lastCheck) : 'TODO(backend): health probe'}</div></td>
                  <td className="px-5 py-2.5"><Toggle label={`Activate ${s.name}`} checked={s.active} disabled={!can('infra.manage')} onChange={v => setActive(s, v)} /></td>
                  <td className="px-5 py-2.5 text-end whitespace-nowrap">
                    <IconBtn label="Edit" perm="infra.manage" onClick={() => setEditing({ kind, server: s })}><Pencil size={15} /></IconBtn>
                    <IconBtn label="Delete" tone="danger" perm="infra.manage" onClick={() => setDeleting(s)}><Trash2 size={15} /></IconBtn>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    );
  };

  return (
    <>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
        {card('on-premise', 'On-Premise servers', 'Servers inside the hospital network (proxy, local services). The active one is used for proxy device registration.')}
        {card('backup', 'Backup servers', 'Service failover: devices switch to these, lowest priority number first, when the primary is unreachable. This is not data backup — patient and configuration data backups are handled by the backend.')}
      </div>

      {editing && (
        <FormDrawer<Form> title={`${editing.server ? 'Edit' : 'Add'} ${editing.kind === 'backup' ? 'backup' : 'on-premise'} server`}
          initial={editing.server
            ? { name: editing.server.name, role: editing.server.role, host: editing.server.host, port: editing.server.port ?? '', priority: editing.server.priority, active: editing.server.active }
            : { name: '', role: editing.kind === 'backup' ? 'Service failover' : 'Proxy', host: '', port: '', priority: 1, active: true }}
          fields={[
            { name: 'name', label: 'Name', required: true },
            { name: 'role', label: 'Role', required: true },
            { name: 'host', label: 'Host (IP or name)', required: true },
            { name: 'port', label: 'Port', kind: 'number' },
            { name: 'priority', label: 'Priority (1 = first)', kind: 'number', required: true, show: () => editing.kind === 'backup' },
            { name: 'active', label: 'Active', kind: 'checkbox' },
          ]}
          validate={v => {
            if (!/^[A-Za-z0-9.-]+$/.test(v.host.trim())) return 'Host may only contain letters, numbers, dots and dashes.';
            if (v.port !== '' && (!Number.isInteger(Number(v.port)) || Number(v.port) < 1 || Number(v.port) > 65535)) return 'Port must be between 1 and 65535.';
            if (editing.kind === 'backup' && (!Number.isInteger(Number(v.priority)) || Number(v.priority) < 1)) return 'Priority must be a whole number of at least 1.';
            return null;
          }}
          onSave={save} onClose={() => setEditing(null)} />
      )}

      {deleting && (
        <ConfirmDialog title={`Delete ${deleting.name}?`} danger confirmLabel="Delete" onConfirm={() => remove(deleting)} onClose={() => setDeleting(null)}
          message={<>
            <p>The server <b>{deleting.name}</b> ({deleting.host}) is removed from {org.name}.</p>
            {refs(deleting).length > 0 && <p className="mt-2">{refs(deleting).length} configuration setting(s) point at it and will fall back to the global default.</p>}
            {deleting.kind === 'on-premise' && deleting.active && <p className="mt-2">It is an active on-premise server; proxy registration needs another active one.</p>}
          </>} />
      )}
    </>
  );
}
