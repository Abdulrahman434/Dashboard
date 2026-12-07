/**
 * Third-Party Services (global integrations) + Terminal Tour (org-scoped
 * onboarding steps). Secrets are never kept in the browser — only `hasSecret`.
 */
import { useState } from 'react';
import { Plug, Plus, Pencil, Trash2, Activity, Loader2 } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import PillTabs from '../../components/PillTabs';
import { mutate, uid, useAdminDb, can } from '../store/adminStore';
import type { ThirdPartyService } from '../store/types';
import {
  Btn, ConfirmDialog, DataTable, FormDrawer, IconBtn, InfoBanner, PageBody, PageHeader, StatusBadge, Toggle, fmtAgo,
  type Column, type FormField,
} from '../ui';
import { isHttpUrl, plural, probeUrl } from './content/shared';
import TourStepsPanel from './content/TourStepsPanel';

const AUTH_LABEL: Record<ThirdPartyService['authType'], string> = { none: 'None', 'api-key': 'API key', basic: 'Basic auth', oauth2: 'OAuth 2.0' };
type SvcForm = { name: string; type: string; endpoint: string; authType: string; secret: string; clearSecret: boolean; enabled: boolean };

export default function ThirdPartyPage() {
  const [tab, setTab] = useState('services');
  const [adding, setAdding] = useState(false);
  return (
    <div className="h-full flex flex-col">
      <PageHeader icon={<Plug size={18} />} title="Third-Party Services" subtitle="External integrations and the terminal onboarding tour."
        actions={tab === 'services' ? <Btn perm="infra.manage" onClick={() => setAdding(true)}><Plus size={16} />Add service</Btn> : undefined}>
        <PillTabs tabs={[{ id: 'services', label: 'Third Party Service' }, { id: 'tour', label: 'Terminal Tour' }]} activeTab={tab} onChange={setTab} />
      </PageHeader>
      <PageBody>
        {tab === 'services' ? <ServicesTab adding={adding} onAddDone={() => setAdding(false)} /> : <TourStepsPanel />}
      </PageBody>
    </div>
  );
}

function ServicesTab({ adding, onAddDone }: { adding: boolean; onAddDone: () => void }) {
  const db = useAdminDb();
  const [editing, setEditing] = useState<ThirdPartyService | null>(null);
  const [deleting, setDeleting] = useState<ThirdPartyService | null>(null);
  const [testing, setTesting] = useState<string[]>([]);
  const deny = () => toast.error('You do not have permission to change services.');
  const orgCount = (id: string) => db.orgServices.filter(x => x.serviceId === id).length;
  const open = adding ? 'new' : editing;
  const close = () => { setEditing(null); onAddDone(); };

  const save = (v: SvcForm) => {
    const isNew = open === 'new';
    const prev = isNew ? null : (open as ThirdPartyService);
    const id = prev?.id ?? uid('svc');
    const typedSecret = v.secret.trim().length > 0;
    const authType = v.authType as ThirdPartyService['authType'];
    const hasSecret = authType === 'none' ? false : typedSecret ? true : v.clearSecret ? false : !!prev?.hasSecret;
    const endpointChanged = !prev || prev.endpoint !== v.endpoint.trim();
    const rec: ThirdPartyService = {
      id, name: v.name.trim(), type: v.type.trim(), endpoint: v.endpoint.trim(), authType, hasSecret, enabled: v.enabled,
      connection: endpointChanged ? 'unknown' : prev!.connection, lastSuccess: endpointChanged ? null : prev!.lastSuccess,
    };
    // TODO(backend): send the typed secret straight to the server-side secret store. It is discarded here.
    const ok = mutate('infra.manage', {
      action: isNew ? 'Service created' : 'Service updated', resource: `Service: ${rec.name}`,
      detail: typedSecret ? 'Secret replaced (value not stored in browser)' : v.clearSecret ? 'Secret cleared' : undefined,
    }, d => {
      if (isNew) d.services.push(rec);
      else { const i = d.services.findIndex(s => s.id === id); if (i >= 0) d.services[i] = rec; }
    });
    if (!ok) return deny();
    toast.success(isNew ? 'Service added' : 'Service updated');
    close();
  };

  const remove = (s: ThirdPartyService) => {
    const n = orgCount(s.id);
    mutate('infra.manage', { action: 'Service deleted', resource: `Service: ${s.name}`, detail: n ? `Removed from ${n} organization(s)` : undefined }, d => {
      d.services = d.services.filter(x => x.id !== s.id);
      d.orgServices = d.orgServices.filter(x => x.serviceId !== s.id);
    }) ? toast.success('Service deleted') : deny();
  };

  const test = async (s: ThirdPartyService) => {
    if (!can('infra.manage')) return deny();
    setTesting(t => [...t, s.id]);
    const ok = isHttpUrl(s.endpoint) && await probeUrl(s.endpoint, 6000);
    setTesting(t => t.filter(x => x !== s.id));
    mutate('infra.manage', { action: 'Service connection tested', resource: `Service: ${s.name}`, detail: ok ? 'Reachable (browser probe)' : 'Unreachable (browser probe)' }, d => {
      const x = d.services.find(y => y.id === s.id);
      if (!x) return;
      x.connection = ok ? 'ok' : 'failed';
      if (ok) x.lastSuccess = new Date().toISOString();
    });
    ok ? toast.success(`${s.name}: endpoint reachable`) : toast.error(`${s.name}: endpoint not reachable from this browser`);
  };

  const columns: Column<ThirdPartyService>[] = [
    { key: 'name', header: 'Name', sort: s => s.name.toLowerCase(), render: s => <span className="font-medium">{s.name}</span> },
    { key: 'type', header: 'Type', sort: s => s.type, render: s => s.type || '—' },
    { key: 'endpoint', header: 'Endpoint', render: s => <span className="block max-w-[220px] truncate font-mono text-[12px]" title={s.endpoint}>{s.endpoint}</span> },
    { key: 'auth', header: 'Auth', render: s => AUTH_LABEL[s.authType] },
    { key: 'secret', header: 'Secret', render: s => s.authType === 'none' ? <span className="text-[#6B7280]">—</span>
      : s.hasSecret ? <span className="text-[12px]">•••••• <span className="text-[#6B7280]">(stored on server)</span></span>
      : <StatusBadge tone="amber">Not set</StatusBadge> },
    { key: 'enabled', header: 'Enabled', sort: s => (s.enabled ? 1 : 0), render: s => (
      <Toggle label={`Enabled: ${s.name}`} checked={s.enabled} disabled={!can('infra.manage')}
        onChange={v => mutate('infra.manage', { action: v ? 'Service enabled' : 'Service disabled', resource: `Service: ${s.name}` }, d => {
          const x = d.services.find(y => y.id === s.id); if (x) x.enabled = v;
        }) || deny()} />
    ) },
    { key: 'conn', header: 'Connection', sort: s => s.connection, render: s => testing.includes(s.id)
      ? <StatusBadge tone="gray"><Loader2 size={11} className="animate-spin" />Testing</StatusBadge>
      : s.connection === 'ok' ? <StatusBadge tone="green" dot>Reachable</StatusBadge>
      : s.connection === 'failed' ? <StatusBadge tone="red" dot>Failed</StatusBadge>
      : <StatusBadge tone="gray" dot>Unknown</StatusBadge> },
    { key: 'last', header: 'Last success', sort: s => s.lastSuccess ?? '', render: s => <span className="text-[12px]">{fmtAgo(s.lastSuccess)}</span> },
    { key: 'orgs', header: 'Organizations', sort: s => orgCount(s.id), render: s => orgCount(s.id) },
    { key: 'actions', header: '', className: 'text-end w-28', render: s => (
      <div className="flex justify-end">
        <IconBtn label="Test connection" perm="infra.manage" disabled={testing.includes(s.id)} onClick={() => test(s)}><Activity size={15} /></IconBtn>
        <IconBtn label="Edit" perm="infra.manage" onClick={() => setEditing(s)}><Pencil size={15} /></IconBtn>
        <IconBtn label="Delete" tone="danger" perm="infra.manage" onClick={() => setDeleting(s)}><Trash2 size={15} /></IconBtn>
      </div>
    ) },
  ];

  const initial: SvcForm = open && open !== 'new'
    ? { name: open.name, type: open.type, endpoint: open.endpoint, authType: open.authType, secret: '', clearSecret: false, enabled: open.enabled }
    : { name: '', type: '', endpoint: '', authType: 'none', secret: '', clearSecret: false, enabled: true };
  const hadSecret = open && open !== 'new' ? open.hasSecret : false;
  const fields: FormField<SvcForm>[] = [
    { name: 'name', label: 'Name', required: true },
    { name: 'type', label: 'Type', placeholder: 'Weather, Prayer times, News…' },
    { name: 'endpoint', label: 'Endpoint URL', kind: 'url', required: true, placeholder: 'https://api.example.com/…' },
    { name: 'authType', label: 'Authentication', kind: 'select', required: true, options: Object.entries(AUTH_LABEL).map(([value, label]) => ({ value, label })) },
    { name: 'secret', label: hadSecret ? 'Replace secret' : 'Secret', placeholder: hadSecret ? '•••••• (stored on server) — type to replace' : 'Enter API key / password / client secret',
      show: v => v.authType !== 'none', hint: 'Write-only. The value is sent to the server secret store and never shown again. TODO(backend): secret store — the value is discarded in this demo.' },
    { name: 'clearSecret', label: 'Remove stored secret', kind: 'checkbox', show: v => hadSecret && v.authType !== 'none' && !v.secret },
    { name: 'enabled', label: 'Enabled', kind: 'checkbox' },
  ];

  return (
    <>
      <InfoBanner title="About “Test connection”">
        The test runs from this browser (no-cors), so it only shows whether the endpoint answers at all — it cannot check credentials or the response.
        The real test must run server-side with the stored secret. TODO(backend).
      </InfoBanner>
      <DataTable rows={db.services} columns={columns} rowKey={s => s.id} itemLabel="services"
        search={s => `${s.name} ${s.type} ${s.endpoint}`} emptyTitle="No third-party services" emptyHint="Add an integration such as weather or prayer times." />

      {open && (
        <FormDrawer title={open === 'new' ? 'Add service' : 'Edit service'} initial={initial} fields={fields}
          validate={v => (isHttpUrl(v.endpoint) ? null : 'Endpoint must be a valid http:// or https:// URL.')} onSave={save} onClose={close} />
      )}
      {deleting && (() => {
        const n = orgCount(deleting.id);
        return (
          <ConfirmDialog title={`Delete “${deleting.name}”?`} danger confirmLabel={n ? `Delete and remove from ${plural(n, 'organization')}` : 'Delete'}
            onClose={() => setDeleting(null)} onConfirm={() => remove(deleting)}
            message={n ? `${plural(n, 'organization')} use this service. Deleting it also removes it from them. The stored secret will be discarded on the server.` : 'The service is not used by any organization.'} />
        );
      })()}
    </>
  );
}

