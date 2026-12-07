/**
 * Sites — list of organizations (hospitals). Opening a row enters the
 * organization workspace. TODO(backend): POST/DELETE /organizations.
 */
import { useState } from 'react';
import { Building2, Plus, Trash2, LayoutList, LayoutGrid } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { useAdminDb, mutate, uid, orgDeviceStats, subscriptionStatus } from '../store/adminStore';
import type { Organization, DeploymentType, Group } from '../store/types';
import {
  PageHeader, PageBody, Btn, IconBtn, DataTable, StatusBadge, Meter, FormDrawer, ConfirmDialog, EmptyState, cx, fmtDate,
  type Column, type FormField,
} from '../ui';
import { navigate } from '../router';

const STATUS_TONE = { active: 'green', trial: 'blue', suspended: 'red' } as const;
const SUB_TONE = { active: 'green', expiring: 'amber', expired: 'red', none: 'gray' } as const;
const SUB_LABEL = { active: 'Active', expiring: 'Expiring soon', expired: 'Expired', none: 'No license' } as const;
const DEPLOY_LABEL: Record<DeploymentType, string> = { cloud: 'Cloud', 'on-premise': 'On-premise', hybrid: 'Hybrid' };

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join('');

function Logo({ name }: { name: string }) {
  return <div className="w-8 h-8 rounded-lg bg-[#16274D] text-white text-[12px] font-semibold flex items-center justify-center shrink-0">{initials(name)}</div>;
}

interface NewOrg { name: string; nameAr: string; code: string; city: string; deploymentType: string; status: string }

const DEFAULT_GROUPS = [
  { code: 'GEN', name: 'General', description: 'Default group for all devices' },
  { code: 'INP', name: 'Inpatient', description: 'Inpatient wards' },
  { code: 'VIP', name: 'VIP', description: 'VIP suites' },
  { code: 'NS', name: 'Nurse Station', description: 'Nurse station terminals' },
];

export default function OrganizationsPage() {
  const db = useAdminDb();
  const [view, setView] = useState<'table' | 'cards'>('table');
  const [adding, setAdding] = useState(false);
  const [toDelete, setToDelete] = useState<Organization | null>(null);
  const [blocked, setBlocked] = useState<{ org: Organization; count: number } | null>(null);

  const open = (o: Organization) => navigate('/admin/organizations/' + o.id);

  const askDelete = (o: Organization) => {
    const count = db.devices.filter(d => d.orgId === o.id).length;
    if (count) setBlocked({ org: o, count }); else setToDelete(o);
  };

  const doDelete = (o: Organization) => {
    const ok = mutate('org.manage', { action: 'Delete organization', resource: `Organization ${o.code}`, orgId: o.id }, d => {
      const id = o.id;
      d.organizations = d.organizations.filter(x => x.id !== id);
      d.subscriptions = d.subscriptions.filter(x => x.orgId !== id);
      d.orgAssets = d.orgAssets.filter(x => x.orgId !== id);
      d.orgCategories = d.orgCategories.filter(x => x.orgId !== id);
      d.orgChannels = d.orgChannels.filter(x => x.orgId !== id);
      d.orgServices = d.orgServices.filter(x => x.orgId !== id);
      d.orgTemplates = d.orgTemplates.filter(x => x.orgId !== id);
      d.orgConfigs = d.orgConfigs.filter(x => x.orgId !== id);
      d.orgPatientSettings = d.orgPatientSettings.filter(x => x.orgId !== id);
      d.tourSteps = d.tourSteps.filter(x => x.orgId !== id);
      d.servers = d.servers.filter(x => x.orgId !== id);
      d.groups = d.groups.filter(x => x.orgId !== id);
      d.deployments = d.deployments.filter(x => x.orgId !== id);
      d.users = d.users.map(u => ({ ...u, orgIds: u.orgIds.filter(x => x !== id) }));
    });
    if (ok) toast.success(`${o.name} deleted`); else toast.error('You do not have permission to delete organizations');
  };

  const create = (v: NewOrg) => {
    const id = uid('org');
    const code = v.code.trim().toUpperCase();
    const ok = mutate('org.manage', { action: 'Create organization', resource: `Organization ${code}`, orgId: id, detail: `${v.name} · 4 default groups` }, d => {
      d.organizations.push({
        id, code, name: v.name.trim(), nameAr: v.nameAr.trim(), city: v.city.trim(),
        status: v.status as Organization['status'], deploymentType: v.deploymentType as DeploymentType,
        createdAt: new Date().toISOString(),
      });
      const groups: Group[] = DEFAULT_GROUPS.map(g => ({ id: uid('grp'), orgId: id, code: g.code, name: g.name, description: g.description, active: true }));
      d.groups.push(...groups);
    });
    if (ok) { toast.success(`${v.name} created`); setAdding(false); } else toast.error('You do not have permission to create organizations');
  };

  const stats = (o: Organization) => orgDeviceStats(db, o.id);

  const columns: Column<Organization>[] = [
    { key: 'name', header: 'Organization', sort: o => o.name, render: o => (
      <div className="flex items-center gap-3"><Logo name={o.name} />
        <div className="min-w-0"><div className="font-medium">{o.name}</div><div className="text-[12px] text-[#6B7280]" dir="rtl">{o.nameAr}</div></div>
      </div>) },
    { key: 'code', header: 'Code', sort: o => o.code, render: o => <span className="font-mono">{o.code}</span> },
    { key: 'status', header: 'Status', sort: o => o.status, render: o => <StatusBadge tone={STATUS_TONE[o.status]} dot>{o.status}</StatusBadge> },
    { key: 'deploy', header: 'Deployment', sort: o => o.deploymentType, render: o => DEPLOY_LABEL[o.deploymentType] },
    { key: 'sub', header: 'Subscription', render: o => { const st = subscriptionStatus(stats(o).expiry); return <StatusBadge tone={SUB_TONE[st]}>{SUB_LABEL[st]}</StatusBadge>; } },
    { key: 'devices', header: 'Allowed / Registered / Active', sort: o => stats(o).registered, render: o => { const s = stats(o); return (
      <div className="space-y-1"><div className="text-[12px]">{s.allowed} / {s.registered} / {s.online}</div><Meter value={s.registered} max={s.allowed} /></div>); } },
    { key: 'expiry', header: 'License expiry', sort: o => stats(o).expiry ?? '', render: o => fmtDate(stats(o).expiry) },
    { key: 'actions', header: '', className: 'w-10', render: o => (
      <span onClick={e => e.stopPropagation()}>
        <IconBtn label={`Delete ${o.name}`} tone="danger" perm="org.manage" onClick={() => askDelete(o)}><Trash2 size={15} /></IconBtn>
      </span>) },
  ];

  const fields: FormField<NewOrg>[] = [
    { name: 'name', label: 'Name (English)', required: true },
    { name: 'nameAr', label: 'Name (Arabic)', required: true, dir: 'rtl' },
    { name: 'code', label: 'Code', required: true, placeholder: 'e.g. NMH', hint: 'Short unique code, letters/digits/dash.' },
    { name: 'city', label: 'City', required: true },
    { name: 'deploymentType', label: 'Deployment type', kind: 'select', required: true,
      options: (Object.keys(DEPLOY_LABEL) as DeploymentType[]).map(k => ({ value: k, label: DEPLOY_LABEL[k] })) },
    { name: 'status', label: 'Status', kind: 'select', required: true,
      options: [{ value: 'active', label: 'Active' }, { value: 'trial', label: 'Trial' }, { value: 'suspended', label: 'Suspended' }] },
  ];

  const validate = (v: NewOrg) => {
    const code = v.code.trim().toUpperCase();
    if (!/^[A-Z0-9-]{2,12}$/.test(code)) return 'Code must be 2–12 letters, digits or dashes.';
    if (db.organizations.some(o => o.code.toUpperCase() === code)) return `Code ${code} is already used.`;
    return null;
  };

  return (
    <div className="h-full flex flex-col">
      <PageHeader icon={<Building2 size={18} />} title="Sites" subtitle={`${db.organizations.length} organizations`}
        actions={<Btn perm="org.manage" onClick={() => setAdding(true)}><Plus size={15} />Add New Site</Btn>} />
      <PageBody>
        {view === 'table' ? (
          <DataTable rows={db.organizations} columns={columns} rowKey={o => o.id} itemLabel="organizations"
            search={o => `${o.name} ${o.nameAr} ${o.code} ${o.city}`} onRowClick={open}
            emptyTitle="No organizations yet" emptyHint="Add a site to start registering devices."
            toolbar={<ViewToggle view={view} onChange={setView} />} />
        ) : (
          <>
            <div className="flex justify-end"><ViewToggle view={view} onChange={setView} /></div>
            {db.organizations.length === 0 ? <EmptyState title="No organizations yet" /> : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {db.organizations.map(o => {
                  const s = stats(o); const st = subscriptionStatus(s.expiry);
                  return (
                    <button key={o.id} onClick={() => open(o)} className="text-start bg-white rounded-xl border border-gray-200 shadow-sm p-4 hover:border-[#4EBEE3] transition-colors">
                      <div className="flex items-center gap-3 mb-3"><Logo name={o.name} />
                        <div className="min-w-0 flex-1"><div className="font-medium text-[#16274D] truncate">{o.name}</div><div className="text-[12px] text-[#6B7280]">{o.code} · {o.city}</div></div>
                        <StatusBadge tone={STATUS_TONE[o.status]} dot>{o.status}</StatusBadge>
                      </div>
                      <div className="flex items-center justify-between text-[12px] text-[#6B7280] mb-1">
                        <span>{DEPLOY_LABEL[o.deploymentType]}</span><StatusBadge tone={SUB_TONE[st]}>{SUB_LABEL[st]}</StatusBadge>
                      </div>
                      <div className="text-[12px] text-[#16274D] mb-1">{s.registered} registered · {s.online} active · {s.allowed} allowed</div>
                      <Meter value={s.registered} max={s.allowed} />
                      <div className="text-[12px] text-[#6B7280] mt-2">License expiry: {fmtDate(s.expiry)}</div>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}
      </PageBody>

      {adding && (
        <FormDrawer<NewOrg> title="Add New Site" saveLabel="Create site" fields={fields} validate={validate}
          initial={{ name: '', nameAr: '', code: '', city: '', deploymentType: 'cloud', status: 'trial' }}
          onSave={create} onClose={() => setAdding(false)}
          extra={() => <p className="text-[12px] text-[#6B7280]">Default groups General, Inpatient, VIP and Nurse Station are created automatically. Licenses are added in the organization workspace.</p>} />
      )}
      {toDelete && (
        <ConfirmDialog danger title="Delete organization" confirmLabel="Delete"
          message={<>Delete <b>{toDelete.name}</b> ({toDelete.code})? Its licenses, groups, content assignments, configuration and servers are removed. Global assets, channels and templates are not affected. This cannot be undone.</>}
          onConfirm={() => doDelete(toDelete)} onClose={() => setToDelete(null)} />
      )}
      {blocked && (
        <ConfirmDialog title="Cannot delete organization" confirmLabel="Open device inventory"
          message={<><b>{blocked.org.name}</b> still has {blocked.count} device{blocked.count === 1 ? '' : 's'} assigned. Reassign or remove them first.</>}
          onConfirm={() => navigate('/admin/devices?org=' + encodeURIComponent(blocked.org.id))} onClose={() => setBlocked(null)} />
      )}
    </div>
  );
}

function ViewToggle({ view, onChange }: { view: 'table' | 'cards'; onChange: (v: 'table' | 'cards') => void }) {
  return (
    <div className="ms-auto inline-flex rounded-lg border-2 border-gray-200 overflow-hidden" role="group" aria-label="View">
      {([['table', LayoutList, 'Table view'], ['cards', LayoutGrid, 'Card view']] as const).map(([id, Icon, label]) => (
        <button key={id} aria-label={label} aria-pressed={view === id} title={label} onClick={() => onChange(id)}
          className={cx('px-2.5 h-[34px] flex items-center', view === id ? 'bg-[#4EBEE3] text-white' : 'bg-white text-[#16274D] hover:bg-gray-50')}>
          <Icon size={16} />
        </button>
      ))}
    </div>
  );
}
