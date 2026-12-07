import { useState } from 'react';
import { toast } from 'sonner@2.0.3';
import { can, mutate } from '../../../store/adminStore';
import { DataTable, FilterSelect, InfoBanner, StatusBadge, Toggle, type Column } from '../../../ui';
import type { Asset } from '../../../store/types';
import type { OrgTabProps } from '../../shared';

const TYPE_LABEL: Record<Asset['type'], string> = { 'android-app': 'Android app', apk: 'APK', pdf: 'PDF', url: 'URL', 'web-app': 'Web app' };

export default function AssetsConfiguration({ org, db }: OrgTabProps) {
  const [type, setType] = useState('');
  const [state, setState] = useState('');
  const isActive = (id: string) => !!db.orgAssets.find(a => a.orgId === org.id && a.assetId === id)?.active;
  const available = db.assets.filter(a => a.available);
  const rows = available.filter(a => (!type || a.type === type) && (!state || (state === 'on') === isActive(a.id)));

  const setActive = (a: Asset, active: boolean) => {
    const ok = mutate('content.manage', { action: active ? 'Asset activated for organization' : 'Asset deactivated for organization',
      resource: `Asset ${a.nameEn}`, orgId: org.id }, d => {
      const row = d.orgAssets.find(x => x.orgId === org.id && x.assetId === a.id);
      if (row) row.active = active;
      else d.orgAssets.push({ orgId: org.id, assetId: a.id, active });
    });
    if (!ok) return toast.error('You do not have permission to manage content.');
    toast.success(`${a.nameEn} ${active ? 'activated' : 'deactivated'} for ${org.name}`);
  };

  const columns: Column<Asset>[] = [
    { key: 'icon', header: '', render: a => <span className="text-[20px]">{a.icon}</span> },
    { key: 'name', header: 'Asset', sort: a => a.nameEn, render: a => (
      <div><div className="font-medium">{a.nameEn} <span dir="rtl" className="text-[#6B7280] font-normal ms-1">{a.nameAr}</span></div>
        <div className="text-[11px] text-[#6B7280]">{a.description}</div></div>
    ) },
    { key: 'type', header: 'Type', sort: a => a.type, render: a => TYPE_LABEL[a.type] },
    { key: 'ver', header: 'Version', render: a => a.version ?? '—' },
    { key: 'state', header: 'Status', render: a => isActive(a.id) ? <StatusBadge tone="green">Active</StatusBadge> : <StatusBadge tone="gray">Inactive</StatusBadge> },
    { key: 'toggle', header: 'Active for this organization', render: a => (
      <Toggle label={`Activate ${a.nameEn}`} checked={isActive(a.id)} disabled={!can('content.manage')} onChange={v => setActive(a, v)} />
    ) },
  ];

  return (
    <>
      <InfoBanner title="Assets come from the global Asset Manager">
        Only assets marked available globally are listed. Deactivating an asset here only affects {org.name}; the global asset is never deleted.
      </InfoBanner>
      <DataTable rows={rows} columns={columns} rowKey={a => a.id} itemLabel="assets"
        search={a => `${a.nameEn} ${a.nameAr} ${a.description}`}
        emptyTitle={available.length ? 'No assets match the filters' : 'No globally available assets'}
        toolbar={
          <>
            <FilterSelect label="Type" value={type} onChange={setType} options={Object.entries(TYPE_LABEL).map(([value, label]) => ({ value, label }))} />
            <FilterSelect label="Status" value={state} onChange={setState} options={[{ value: 'on', label: 'Active' }, { value: 'off', label: 'Inactive' }]} />
          </>
        } />
    </>
  );
}
