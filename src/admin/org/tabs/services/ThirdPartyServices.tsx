import { toast } from 'sonner@2.0.3';
import { can, mutate } from '../../../store/adminStore';
import { DataTable, InfoBanner, StatusBadge, Toggle, type Column } from '../../../ui';
import type { ThirdPartyService } from '../../../store/types';
import type { OrgTabProps } from '../../shared';

export default function ThirdPartyServices({ org, db }: OrgTabProps) {
  const enabledFor = (id: string) => !!db.orgServices.find(s => s.orgId === org.id && s.serviceId === id)?.enabled;

  const setEnabled = (s: ThirdPartyService, enabled: boolean) => {
    const ok = mutate('content.manage', { action: enabled ? 'Service enabled for organization' : 'Service disabled for organization',
      resource: `Service ${s.name}`, orgId: org.id }, d => {
      const row = d.orgServices.find(x => x.orgId === org.id && x.serviceId === s.id);
      if (row) row.enabled = enabled;
      else d.orgServices.push({ orgId: org.id, serviceId: s.id, enabled });
    });
    if (!ok) return toast.error('You do not have permission to manage content.');
    toast.success(`${s.name} ${enabled ? 'enabled' : 'disabled'} for ${org.name}`);
  };

  const columns: Column<ThirdPartyService>[] = [
    { key: 'name', header: 'Service', sort: s => s.name, render: s => <div><div className="font-medium">{s.name}</div><div className="text-[11px] text-[#6B7280]">{s.type}</div></div> },
    { key: 'endpoint', header: 'Endpoint', render: s => <span className="font-mono text-[12px] break-all">{s.endpoint}</span> },
    { key: 'cred', header: 'Credentials', render: s => s.authType === 'none' ? 'None' : s.hasSecret ? '••••••• (stored on server)' : <span className="text-amber-700">Not set</span> },
    { key: 'global', header: 'Global status', render: s => s.enabled ? <StatusBadge tone="green">Enabled globally</StatusBadge> : <StatusBadge tone="gray">Disabled globally</StatusBadge> },
    { key: 'org', header: 'Enabled for this organization', render: s => (
      <div className="flex items-center gap-2">
        <Toggle label={`Enable ${s.name}`} checked={enabledFor(s.id)} disabled={!can('content.manage') || (!s.enabled && !enabledFor(s.id))} onChange={v => setEnabled(s, v)} />
        {!s.enabled && <span className="text-[11px] text-[#6B7280]">Enable globally first</span>}
      </div>
    ) },
  ];

  return (
    <>
      <InfoBanner title="Third-party services are configured globally">
        Endpoints and credentials are managed in Third-Party Services; secrets are never shown in the browser. Here you only choose which services {org.name} uses.
      </InfoBanner>
      <DataTable rows={db.services} columns={columns} rowKey={s => s.id} itemLabel="services" search={s => `${s.name} ${s.type}`}
        emptyTitle="No third-party services defined" />
    </>
  );
}
