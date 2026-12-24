import { useState } from 'react';
import { MonitorPlay } from 'lucide-react';
import { DataTable, FilterSelect, IconBtn, StatusBadge, fmtAgo, type Column } from '../../../ui';
import type { Device } from '../../../store/types';
import type { OrgTabProps } from '../../shared';
import RemoteControl from './RemoteControl';
import { useFleet } from '../../../lib/fleet';

export const ConnBadge = ({ online }: { online: boolean }) =>
  online ? <StatusBadge tone="green" dot>Online</StatusBadge> : <StatusBadge tone="red" dot>Offline</StatusBadge>;

export default function LiveAssets({ org, db }: OrgTabProps) {
  const [conn, setConn] = useState('');
  const [control, setControl] = useState<Device | null>(null);
  // Registered terminals only: this site's devices, plus ones registered from another browser.
  const { devices: fleet, live } = useFleet(db);
  const devices = fleet.filter(d => d.orgId === org.id && d.registered);
  const rows = devices.filter(d => !conn || (conn === 'online') === d.online);

  const columns: Column<Device>[] = [
    { key: 'conn', header: 'Connection', sort: d => (d.online ? 0 : 1), render: d => <ConnBadge online={d.online} /> },
    { key: 'seen', header: 'Last seen', sort: d => (d.lastSeen ? new Date(d.lastSeen).getTime() : 0),
      render: d => <span title="Last heartbeat received from the device">{fmtAgo(d.lastSeen)}</span> },
    { key: 'serial', header: 'Serial number', sort: d => d.serial, render: d => <span className="font-medium font-mono text-[13px]">{d.serial}</span> },
    { key: 'room', header: 'Room / Bed', sort: d => d.room, render: d => [d.room, d.bed].filter(Boolean).join(' / ') || '—' },
    { key: 'act', header: '', className: 'text-end', render: d => (
      <IconBtn label="Remote control" perm="device.manage" onClick={() => setControl(d)}><MonitorPlay size={16} /></IconBtn>
    ) },
  ];

  return (
    <>
      <DataTable rows={rows} columns={columns} rowKey={d => d.id} itemLabel="devices" pageSize={25}
        search={d => `${d.serial} ${d.room} ${d.bed}`}
        emptyTitle={devices.length ? 'No devices match the filters' : 'No registered devices yet — register a detected device in Registration'}
        toolbar={
          <>
            <FilterSelect label="Connection" value={conn} onChange={setConn}
              options={[{ value: 'online', label: 'Online' }, { value: 'offline', label: 'Offline' }]} />
          </>
        } />
      {control && <RemoteControl device={devices.find(x => x.id === control.id) ?? control} live={live[control.serial]} orgId={live[control.serial]?.site ?? org.id} onClose={() => setControl(null)} />}
    </>
  );
}
