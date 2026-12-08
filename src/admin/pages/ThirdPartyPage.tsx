/**
 * Third-Party Services (global integrations) + Terminal Tour (org-scoped
 * onboarding steps). Secrets are never kept in the browser — only `hasSecret`.
 */
import { useState } from 'react';
import { Plug, Plus, Pencil, Trash2, Activity, Loader2, CheckCircle2, XCircle, Copy } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import PillTabs from '../../components/PillTabs';
import { mutate, uid, useAdminDb, can } from '../store/adminStore';
import type { ThirdPartyService } from '../store/types';
import {
  Btn, ConfirmDialog, DataTable, FormDrawer, IconBtn, Modal, PageBody, PageHeader, StatusBadge, fmtAgo,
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
  const [report, setReport] = useState<Report | null>(null);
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
    const urls = candidateUrls(s.endpoint);
    const results: ProbeResult[] = await Promise.all(urls.map(async url => {
      const t0 = performance.now();
      const ok = await probeUrl(url, 6000);
      return { url, ok, ms: Math.round(performance.now() - t0) };
    }));
    setTesting(t => t.filter(x => x !== s.id));
    const main = results[0];
    const ok = !!main?.ok;
    const active = results.filter(r => r.ok).length;
    mutate('infra.manage', { action: 'Service connection tested', resource: `Service: ${s.name}`,
      detail: `${ok ? 'Endpoint reachable' : 'Endpoint unreachable'} · ${active}/${results.length} endpoints answered` }, d => {
      const x = d.services.find(y => y.id === s.id);
      if (!x) return;
      x.connection = ok ? 'ok' : 'failed';
      if (ok) x.lastSuccess = new Date().toISOString();
    });
    setReport({ service: s, at: new Date().toISOString(), results });
  };

  const columns: Column<ThirdPartyService>[] = [
    { key: 'name', header: 'Name', sort: s => s.name.toLowerCase(), render: s => <span className="font-medium">{s.name}</span> },
    { key: 'endpoint', header: 'Endpoint', render: s => <span className="block max-w-[220px] truncate font-mono text-[12px]" title={s.endpoint}>{s.endpoint}</span> },
    { key: 'auth', header: 'Auth', render: s => AUTH_LABEL[s.authType] },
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
    { name: 'endpoint', label: 'Endpoint URL', kind: 'url', required: true, placeholder: 'https://api.example.com/…' },
    { name: 'authType', label: 'Authentication', kind: 'select', required: true, options: Object.entries(AUTH_LABEL).map(([value, label]) => ({ value, label })) },
    { name: 'secret', label: hadSecret ? 'Replace secret' : 'Secret', placeholder: hadSecret ? '•••••• (stored on server) — type to replace' : 'Enter API key / password / client secret',
      show: v => v.authType !== 'none', hint: 'Write-only. The value is sent to the server secret store and never shown again. TODO(backend): secret store — the value is discarded in this demo.' },
    { name: 'clearSecret', label: 'Remove stored secret', kind: 'checkbox', show: v => hadSecret && v.authType !== 'none' && !v.secret },
  ];

  return (
    <>
      <DataTable rows={db.services} columns={columns} rowKey={s => s.id} itemLabel="services"
        search={s => `${s.name} ${s.endpoint}`} emptyTitle="No third-party services" emptyHint="Add an integration such as weather or prayer times." />

      {open && (
        <FormDrawer title={open === 'new' ? 'Add service' : 'Edit service'} initial={initial} fields={fields}
          validate={v => (isHttpUrl(v.endpoint) ? null : 'Endpoint must be a valid http:// or https:// URL.')} onSave={save} onClose={close} />
      )}
      {report && <ReportModal report={report} onClose={() => setReport(null)} onRetest={() => { const sv = db.services.find(x => x.id === report.service.id); setReport(null); if (sv) test(sv); }} />}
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


type ProbeResult = { url: string; ok: boolean; ms: number };
type Report = { service: ThirdPartyService; at: string; results: ProbeResult[] };

/** The configured endpoint first, then common health / API paths on the same host. */
function candidateUrls(endpoint: string): string[] {
  const list = [endpoint.trim()];
  try {
    const u = new URL(endpoint.trim());
    const base = u.origin;
    const firstSeg = u.pathname.split('/').filter(Boolean)[0];
    [base + '/', base + '/health', base + '/status', base + '/api', firstSeg ? `${base}/${firstSeg}` : '', base + '/v1']
      .filter(Boolean).forEach(x => { if (!list.includes(x)) list.push(x); });
  } catch { /* invalid URL: only the endpoint itself is reported */ }
  return list;
}

function ReportModal({ report, onClose, onRetest }: { report: Report; onClose: () => void; onRetest: () => void }) {
  const { service, results, at } = report;
  const main = results[0];
  const active = results.filter(r => r.ok);
  const text = [
    `Connection report — ${service.name}`,
    `Tested: ${new Date(at).toLocaleString()}`,
    `Endpoint: ${service.endpoint} — ${main?.ok ? 'reachable' : 'no response'}${main ? ` (${main.ms} ms)` : ''}`,
    `Responding endpoints: ${active.length} of ${results.length}`,
    ...results.map(r => `  ${r.ok ? '✓' : '✗'} ${r.url} — ${r.ok ? `${r.ms} ms` : 'no response'}`),
  ].join('\n');
  const copy = async () => { try { await navigator.clipboard.writeText(text); toast.success('Report copied'); } catch { toast.error('Could not copy the report.'); } };

  return (
    <Modal title="Connection report" subtitle={`${service.name} · ${new Date(at).toLocaleString()}`} onClose={onClose} width="max-w-2xl"
      footer={<>
        <Btn variant="ghost" onClick={copy}><Copy size={15} />Copy report</Btn>
        <Btn variant="ghost" onClick={onRetest}><Activity size={15} />Test again</Btn>
        <Btn onClick={onClose}>Done</Btn>
      </>}>
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <div className={`rounded-xl p-3 ${main?.ok ? 'bg-green-50' : 'bg-red-50'}`}>
            <div className="text-[12px] text-[#6B7280]">Status</div>
            <div className={`text-[16px] font-semibold ${main?.ok ? 'text-green-700' : 'text-red-600'}`}>{main?.ok ? 'Reachable' : 'Not reachable'}</div>
          </div>
          <div className="rounded-xl p-3 bg-[#F5F7FA]">
            <div className="text-[12px] text-[#6B7280]">Response time</div>
            <div className="text-[16px] font-semibold text-[#16274D]">{main?.ok ? `${main.ms} ms` : '—'}</div>
          </div>
          <div className="rounded-xl p-3 bg-[#F5F7FA]">
            <div className="text-[12px] text-[#6B7280]">Active endpoints</div>
            <div className="text-[16px] font-semibold text-[#16274D]">{active.length} of {results.length}</div>
          </div>
        </div>
        <div className="rounded-xl border border-gray-200 divide-y divide-gray-100">
          {results.map((r, i) => (
            <div key={r.url} className="flex items-center gap-3 px-4 py-2.5">
              {r.ok ? <CheckCircle2 size={16} className="text-green-600 shrink-0" /> : <XCircle size={16} className="text-red-500 shrink-0" />}
              <span className="flex-1 min-w-0 truncate font-mono text-[12px]" title={r.url}>{r.url}</span>
              {i === 0 && <StatusBadge tone="blue">Configured</StatusBadge>}
              <span className={`text-[12px] w-24 text-end ${r.ok ? 'text-[#16274D]' : 'text-[#6B7280]'}`}>{r.ok ? `${r.ms} ms` : 'No response'}</span>
            </div>
          ))}
        </div>
        <p className="text-[12px] text-[#6B7280]">Checked from this browser: shows which addresses answer, not whether the credentials work.</p>
      </div>
    </Modal>
  );
}
