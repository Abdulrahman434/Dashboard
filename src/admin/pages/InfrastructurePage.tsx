/**
 * On-Premise Services — on-premise and service-failover (backup) servers
 * across organizations (db.servers). Each server belongs to one organization.
 */
import { useMemo, useState } from 'react';
import { Server as ServerIcon, Plus, Pencil, Trash2, Activity, Loader2 } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import PillTabs from '../../components/PillTabs';
import { mutate, uid, useAdminDb, can, orgName } from '../store/adminStore';
import type { Server } from '../store/types';
import {
  Btn, ConfirmDialog, DataTable, FilterSelect, FormDrawer, IconBtn, InfoBanner, PageBody, PageHeader, StatusBadge, Toggle, fmtAgo,
  type Column, type FormField,
} from '../ui';
import { isHostname, isHttpUrl, isIPv4, probeUrl } from './content/shared';

type Kind = Server['kind'];
type SrvForm = { orgId: string; name: string; role: string; host: string; port: number | ''; priority: number | ''; active: boolean };

const validHost = (h: string) => isIPv4(h) || isHostname(h) || isHttpUrl(h);

/** Build the probe URL: full URLs are used as-is (with port if given), bare hosts get http(s)://. */
function probeTarget(s: Server) {
  if (isHttpUrl(s.host)) {
    const u = new URL(s.host);
    if (s.port) u.port = String(s.port);
    return u.toString();
  }
  const scheme = s.port === 443 || s.port === 8443 ? 'https' : 'http';
  return `${scheme}://${s.host}${s.port ? `:${s.port}` : ''}/`;
}

export default function InfrastructurePage() {
  const db = useAdminDb();
  const [kind, setKind] = useState<Kind>('on-premise');
  const [org, setOrg] = useState('');
  const [editing, setEditing] = useState<Server | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Server | null>(null);
  const [testing, setTesting] = useState<string[]>([]);
  const allowed = can('infra.manage');
  const deny = () => toast.error('You do not have permission to manage servers.');

  const rows = useMemo(() => db.servers.filter(s => s.kind === kind && (!org || s.orgId === org)).sort((a, b) => a.priority - b.priority), [db.servers, kind, org]);

  const save = (v: SrvForm) => {
    const isNew = editing === 'new';
    const prev = isNew ? null : (editing as Server);
    const host = v.host.trim();
    const port = v.port === '' ? null : Number(v.port);
    const changedTarget = !prev || prev.host !== host || prev.port !== port;
    const rec: Server = {
      id: prev?.id ?? uid('srv'), orgId: v.orgId, kind, name: v.name.trim(), role: v.role.trim(), host, port, active: v.active,
      priority: v.priority === '' ? 1 : Number(v.priority),
      health: changedTarget ? 'unknown' : prev!.health, lastCheck: changedTarget ? null : prev!.lastCheck,
    };
    const ok = mutate('infra.manage', { action: isNew ? 'Server added' : 'Server updated', resource: `Server: ${rec.name}`, orgId: rec.orgId, detail: `${rec.host}${port ? `:${port}` : ''}` }, d => {
      if (isNew) d.servers.push(rec);
      else { const i = d.servers.findIndex(s => s.id === rec.id); if (i >= 0) d.servers[i] = rec; }
    });
    if (!ok) return deny();
    toast.success(isNew ? 'Server added' : 'Server updated');
    setEditing(null);
  };

  const remove = (s: Server) => {
    const refs = db.orgConfigs.filter(c => c.orgId === s.orgId && c.value === s.id).length;
    mutate('infra.manage', { action: 'Server deleted', resource: `Server: ${s.name}`, orgId: s.orgId, detail: refs ? `Cleared ${refs} configuration reference(s)` : undefined }, d => {
      d.servers = d.servers.filter(x => x.id !== s.id);
      d.orgConfigs.forEach(c => { if (c.orgId === s.orgId && c.value === s.id) { c.value = null; c.version += 1; c.updatedAt = new Date().toISOString(); c.sync = 'pending'; } });
    }) ? toast.success('Server deleted') : deny();
  };

  const test = async (s: Server) => {
    if (!allowed) return deny();
    setTesting(t => [...t, s.id]);
    let up = false;
    try { up = await probeUrl(probeTarget(s), 6000); } catch { up = false; }
    setTesting(t => t.filter(x => x !== s.id));
    mutate('infra.manage', { action: 'Server health checked', resource: `Server: ${s.name}`, orgId: s.orgId, detail: up ? 'Reachable (browser probe)' : 'Unreachable (browser probe)' }, d => {
      const x = d.servers.find(y => y.id === s.id);
      if (x) { x.health = up ? 'up' : 'down'; x.lastCheck = new Date().toISOString(); }
    });
    up ? toast.success(`${s.name} answered`) : toast.error(`${s.name} did not answer from this browser`);
  };

  const columns: Column<Server>[] = [
    { key: 'name', header: 'Name', sort: s => s.name.toLowerCase(), render: s => <span className="font-medium">{s.name}</span> },
    { key: 'role', header: 'Role', sort: s => s.role, render: s => s.role || '—' },
    { key: 'host', header: 'Host', render: s => <span className="font-mono text-[12px]">{s.host}</span> },
    { key: 'port', header: 'Port', render: s => s.port ?? '—' },
    { key: 'org', header: 'Organization', sort: s => orgName(db, s.orgId), render: s => orgName(db, s.orgId) },
    { key: 'active', header: 'Active', sort: s => (s.active ? 1 : 0), render: s => (
      <Toggle label={`Active: ${s.name}`} checked={s.active} disabled={!allowed}
        onChange={v => mutate('infra.manage', { action: v ? 'Server activated' : 'Server deactivated', resource: `Server: ${s.name}`, orgId: s.orgId }, d => {
          const x = d.servers.find(y => y.id === s.id); if (x) x.active = v;
        }) || deny()} />
    ) },
    ...(kind === 'backup' ? [{ key: 'priority', header: 'Priority', sort: (s: Server) => s.priority, render: (s: Server) => s.priority }] : []),
    { key: 'health', header: 'Health', sort: s => s.health, render: s => testing.includes(s.id)
      ? <StatusBadge tone="gray"><Loader2 size={11} className="animate-spin" />Checking</StatusBadge>
      : s.health === 'up' ? <StatusBadge tone="green" dot>Up</StatusBadge>
      : s.health === 'down' ? <StatusBadge tone="red" dot>Down</StatusBadge>
      : <StatusBadge tone="gray" dot>Unknown</StatusBadge> },
    { key: 'last', header: 'Last check', sort: s => s.lastCheck ?? '', render: s => <span className="text-[12px]">{fmtAgo(s.lastCheck)}</span> },
    { key: 'actions', header: '', className: 'text-end w-28', render: s => (
      <div className="flex justify-end">
        <IconBtn label="Test" perm="infra.manage" disabled={testing.includes(s.id)} onClick={() => test(s)}><Activity size={15} /></IconBtn>
        <IconBtn label="Edit" perm="infra.manage" onClick={() => setEditing(s)}><Pencil size={15} /></IconBtn>
        <IconBtn label="Delete" tone="danger" perm="infra.manage" onClick={() => setDeleting(s)}><Trash2 size={15} /></IconBtn>
      </div>
    ) },
  ];

  const initial: SrvForm = editing && editing !== 'new'
    ? { orgId: editing.orgId, name: editing.name, role: editing.role, host: editing.host, port: editing.port ?? '', priority: editing.priority, active: editing.active }
    : { orgId: org, name: '', role: kind === 'backup' ? 'Service failover' : 'Proxy', host: '', port: '', priority: kind === 'backup' ? 2 : 1, active: true };
  const fields: FormField<SrvForm>[] = [
    { name: 'orgId', label: 'Organization', kind: 'select', required: true, options: db.organizations.map(o => ({ value: o.id, label: o.name })) },
    { name: 'name', label: 'Name', required: true },
    { name: 'role', label: 'Role', placeholder: kind === 'backup' ? 'Service failover' : 'Proxy, HL7 gateway, IPTV head-end…' },
    { name: 'host', label: 'Host', required: true, placeholder: '10.0.0.5, server.local or https://…', hint: 'IPv4 address, hostname or URL.' },
    { name: 'port', label: 'Port', kind: 'number', placeholder: '8443', hint: 'Optional, 1–65535.' },
    ...(kind === 'backup' ? [{ name: 'priority' as const, label: 'Priority', kind: 'number' as const, required: true, hint: 'Lower numbers are tried first.' }] : []),
    { name: 'active', label: 'Active', kind: 'checkbox' },
  ];
  const validate = (v: SrvForm) => {
    if (!validHost(v.host.trim())) return 'Host must be an IPv4 address, a hostname or an http(s) URL.';
    if (v.port !== '' && (!Number.isInteger(Number(v.port)) || Number(v.port) < 1 || Number(v.port) > 65535)) return 'Port must be a whole number between 1 and 65535.';
    if (kind === 'backup' && v.priority !== '' && (!Number.isInteger(Number(v.priority)) || Number(v.priority) < 1)) return 'Priority must be a whole number of 1 or more.';
    return null;
  };

  return (
    <div className="h-full flex flex-col">
      <PageHeader icon={<ServerIcon size={18} />} title="On-Premise Services" subtitle="On-premise and failover servers for every organization."
        actions={<Btn perm="infra.manage" onClick={() => setEditing('new')}><Plus size={16} />Add server</Btn>}>
        <PillTabs tabs={[{ id: 'on-premise', label: 'On-premise servers' }, { id: 'backup', label: 'Backup servers' }]} activeTab={kind} onChange={id => setKind(id as Kind)} />
      </PageHeader>
      <PageBody>
        {kind === 'backup' ? (
          <InfoBanner title="Service failover, not data backup">
            Backup servers here are <b>service failover</b> targets: terminals switch to them (by priority) when the primary server stops answering.
            Data backup and disaster recovery (database snapshots, off-site copies) are handled separately by the hospital IT / hosting team and are not configured on this page.
          </InfoBanner>
        ) : (
          <InfoBanner title="About the “Test” button">
            The test runs from this browser (no-cors), so it only shows whether the address answers from your network. Real health checks belong on the server. TODO(backend).
          </InfoBanner>
        )}
        <DataTable rows={rows} columns={columns} rowKey={s => s.id} itemLabel="servers" search={s => `${s.name} ${s.role} ${s.host} ${orgName(db, s.orgId)}`}
          toolbar={<FilterSelect label="Organization" value={org} onChange={setOrg} options={db.organizations.map(o => ({ value: o.id, label: o.name }))} />}
          emptyTitle={kind === 'backup' ? 'No backup servers' : 'No on-premise servers'} emptyHint="Add a server and assign it to an organization." />
      </PageBody>

      {editing && (
        <FormDrawer title={editing === 'new' ? `Add ${kind === 'backup' ? 'backup' : 'on-premise'} server` : 'Edit server'}
          initial={initial} fields={fields} validate={validate} onSave={save} onClose={() => setEditing(null)} />
      )}
      {deleting && (() => {
        const refs = db.orgConfigs.filter(c => c.orgId === deleting.orgId && c.value === deleting.id).length;
        return (
          <ConfirmDialog title={`Delete “${deleting.name}”?`} danger confirmLabel="Delete" onClose={() => setDeleting(null)} onConfirm={() => remove(deleting)}
            message={<>
              <p>{deleting.host}{deleting.port ? `:${deleting.port}` : ''} will be removed from {orgName(db, deleting.orgId)}.</p>
              {refs > 0 && <p className="mt-2 text-amber-700">It is referenced by {refs} configuration setting(s); those will be cleared and re-sent to devices.</p>}
            </>} />
        );
      })()}
    </div>
  );
}
