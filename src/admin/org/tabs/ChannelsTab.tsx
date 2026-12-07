import { useState } from 'react';
import { ListPlus, ListX, Minus, Plus } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { can, mutate } from '../../store/adminStore';
import { Btn, ConfirmDialog, DataTable, FilterSelect, InfoBanner, Kpi, StatusBadge, Toggle, type Column } from '../../ui';
import type { Channel } from '../../store/types';
import { StatRow, pct, type OrgTabProps } from '../shared';

export default function ChannelsTab({ org, db }: OrgTabProps) {
  const [cat, setCat] = useState('');
  const [assigned, setAssigned] = useState('');
  const [confirm, setConfirm] = useState<'add' | 'remove' | null>(null);

  const orgRows = db.orgChannels.filter(c => c.orgId === org.id);
  const assignment = (id: string) => orgRows.find(c => c.channelId === id);
  const available = db.channels.filter(c => c.available);
  // Show globally available channels plus any assigned channel that was later withdrawn globally.
  const listed = db.channels.filter(c => c.available || assignment(c.id));
  const activeCount = orgRows.filter(r => r.active && db.channels.some(c => c.id === r.channelId && c.available)).length;
  const toAdd = available.filter(c => !assignment(c.id));

  const rows = listed.filter(c => (!cat || c.category === cat) && (!assigned || (assigned === 'yes') === !!assignment(c.id)));

  const deny = () => toast.error('You do not have permission to manage content.');

  const setActive = (c: Channel, active: boolean) => {
    const ok = mutate('content.manage', { action: active ? 'Channel activated' : 'Channel deactivated', resource: `Channel ${c.nameEn}`, orgId: org.id }, d => {
      const r = d.orgChannels.find(x => x.orgId === org.id && x.channelId === c.id);
      if (r) r.active = active;
    });
    if (!ok) deny();
  };
  const add = (c: Channel) => {
    const ok = mutate('content.manage', { action: 'Channel added to organization', resource: `Channel ${c.nameEn}`, orgId: org.id }, d => {
      if (!d.orgChannels.some(x => x.orgId === org.id && x.channelId === c.id)) d.orgChannels.push({ orgId: org.id, channelId: c.id, active: true });
    });
    if (!ok) deny(); else toast.success(`${c.nameEn} added`);
  };
  const remove = (c: Channel) => {
    const ok = mutate('content.manage', { action: 'Channel removed from organization', resource: `Channel ${c.nameEn}`, orgId: org.id }, d => {
      d.orgChannels = d.orgChannels.filter(x => !(x.orgId === org.id && x.channelId === c.id));
    });
    if (!ok) deny(); else toast.success(`${c.nameEn} removed from ${org.name}`);
  };
  const addAll = () => {
    const ids = toAdd.map(c => c.id);
    const ok = mutate('content.manage', { action: 'All channels added to organization', resource: 'Channels', orgId: org.id, detail: `${ids.length} channel(s)` }, d => {
      ids.forEach(id => { if (!d.orgChannels.some(x => x.orgId === org.id && x.channelId === id)) d.orgChannels.push({ orgId: org.id, channelId: id, active: true }); });
    });
    if (!ok) deny(); else toast.success(`${ids.length} channel(s) added`);
  };
  const removeAll = () => {
    const n = orgRows.length;
    const ok = mutate('content.manage', { action: 'All channels removed from organization', resource: 'Channels', orgId: org.id, detail: `${n} assignment(s)` }, d => {
      d.orgChannels = d.orgChannels.filter(x => x.orgId !== org.id);
    });
    if (!ok) deny(); else toast.success(`${n} channel assignment(s) removed`);
  };

  const columns: Column<Channel>[] = [
    { key: 'logo', header: 'Logo', render: c => <span className="text-[20px]">{c.logo}</span> },
    { key: 'name', header: 'Name', sort: c => c.nameEn, render: c => (
      <div><div className="font-medium">{c.nameEn}</div><div dir="rtl" className="text-[12px] text-[#6B7280] text-start">{c.nameAr}</div>
        {!c.available && <StatusBadge tone="amber">Withdrawn globally</StatusBadge>}</div>
    ) },
    { key: 'type', header: 'Type', sort: c => c.category, render: c => c.category },
    { key: 'url', header: 'IP / URL', render: c => <span className="font-mono text-[12px]">{c.streamUrl}</span> },
    { key: 'active', header: 'Activation', render: c => {
      const a = assignment(c.id);
      return a ? <Toggle label={`Activate ${c.nameEn}`} checked={a.active} disabled={!can('content.manage')} onChange={v => setActive(c, v)} />
        : <span className="text-[12px] text-[#6B7280]">Not in organization</span>;
    } },
    { key: 'act', header: 'Action', className: 'text-end', render: c => assignment(c.id)
      ? <Btn variant="ghost" perm="content.manage" className="h-[30px] px-2 text-[12px] text-red-600" onClick={() => remove(c)}><Minus size={13} />Remove from org</Btn>
      : <Btn variant="secondary" perm="content.manage" className="h-[30px] px-3 text-[12px]" disabled={!c.available} onClick={() => add(c)}><Plus size={13} />Add to org</Btn> },
  ];

  return (
    <>
      <StatRow>
        <Kpi label="Available channels" value={available.length} hint="In the global repository" />
        <Kpi label="Active channels" value={activeCount} hint={`${orgRows.length} assigned to ${org.name}`} />
        <Kpi label="Activation" value={`${pct(activeCount, available.length)}%`} hint="Active ÷ available" />
      </StatRow>
      <InfoBanner title="Only this organization's assignments change here">
        The global channel repository is managed in Channels and is never modified from this workspace.
      </InfoBanner>
      <DataTable rows={rows} columns={columns} rowKey={c => c.id} itemLabel="channels" pageSize={25}
        search={c => `${c.nameEn} ${c.nameAr} ${c.streamUrl}`}
        emptyTitle={listed.length ? 'No channels match the filters' : 'No channels available globally'}
        toolbar={
          <>
            <FilterSelect label="Channel Types" value={cat} onChange={setCat} options={db.channelCategories.map(c => ({ value: c, label: c }))} />
            <FilterSelect label="Assignment" value={assigned} onChange={setAssigned} options={[{ value: 'yes', label: 'In organization' }, { value: 'no', label: 'Not in organization' }]} />
            <div className="ms-auto flex gap-2">
              <Btn variant="secondary" perm="content.manage" disabled={!toAdd.length} onClick={() => setConfirm('add')}><ListPlus size={15} />Add All</Btn>
              <Btn variant="danger" perm="content.manage" disabled={!orgRows.length} onClick={() => setConfirm('remove')}><ListX size={15} />Remove All</Btn>
            </div>
          </>
        } />
      {confirm === 'add' && (
        <ConfirmDialog title="Add all channels?" confirmLabel={`Add ${toAdd.length}`} onConfirm={addAll} onClose={() => setConfirm(null)}
          message={<><b>{toAdd.length}</b> available channel(s) not yet in {org.name} will be added and activated. Only this organization's assignments change.</>} />
      )}
      {confirm === 'remove' && (
        <ConfirmDialog title="Remove all channels?" danger confirmLabel={`Remove ${orgRows.length}`} onConfirm={removeAll} onClose={() => setConfirm(null)}
          message={<><b>{orgRows.length}</b> channel assignment(s) will be removed from {org.name}. Only this organization's assignments change — the global channels stay in the repository.</>} />
      )}
    </>
  );
}
