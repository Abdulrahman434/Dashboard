import { useEffect, useState } from 'react';
import { DEVICE_TYPE_LABEL, DataTable, FilterSelect, InfoBanner, StatusBadge, fmtAgo, type Column } from '../../../ui';
import type { Device } from '../../../store/types';
import { DEVICE_TYPES, orgDevices, type OrgTabProps } from '../../shared';

const connection = (d: Device) => (d.online ? 'online' : d.lastSeen ? 'offline' : 'never');

export default function LiveAssets({ org, db }: OrgTabProps) {
  const [, setTick] = useState(0);
  const [conn, setConn] = useState('');
  const [type, setType] = useState('');
  const [reg, setReg] = useState('');

  // Re-render every 15 s so the "last seen" text stays current without a reload.
  useEffect(() => {
    const t = setInterval(() => setTick(n => n + 1), 15_000);
    return () => clearInterval(t);
  }, []);

  const devices = orgDevices(db, org.id);
  const rows = devices.filter(d => (!conn || connection(d) === conn) && (!type || d.type === type) && (!reg || (reg === 'yes') === d.registered));
  const online = devices.filter(d => d.online).length;

  const columns: Column<Device>[] = [
    { key: 'conn', header: 'Connection', sort: d => connection(d), render: d => {
      const c = connection(d);
      return c === 'online' ? <StatusBadge tone="green" dot>Online</StatusBadge> : c === 'offline' ? <StatusBadge tone="red" dot>Offline</StatusBadge> : <StatusBadge tone="gray">Never connected</StatusBadge>;
    } },
    { key: 'seen', header: 'Last seen', sort: d => (d.lastSeen ? new Date(d.lastSeen).getTime() : 0), render: d => fmtAgo(d.lastSeen) },
    { key: 'id', header: 'Device ID', sort: d => d.deviceId, render: d => <span className="font-medium">{d.deviceId}</span> },
    { key: 'type', header: 'Type', sort: d => d.type, render: d => DEVICE_TYPE_LABEL[d.type] },
    { key: 'ver', header: 'Version', sort: d => d.careinnVersion, render: d => d.careinnVersion || '—' },
    { key: 'room', header: 'Room / Bed', sort: d => d.room, render: d => [d.room, d.bed].filter(Boolean).join(' / ') || '—' },
    { key: 'reg', header: 'Registration', render: d => d.registered ? <StatusBadge tone="blue">Registered</StatusBadge> : <StatusBadge tone="gray">Unregistered</StatusBadge> },
  ];

  return (
    <>
      <InfoBanner title={`${online} of ${devices.length} devices online`}>
        Connection status and last seen come from device heartbeats (TODO backend: live heartbeat feed). This view refreshes its times every 15 seconds.
      </InfoBanner>
      <DataTable rows={rows} columns={columns} rowKey={d => d.id} itemLabel="devices" pageSize={25}
        search={d => `${d.deviceId} ${d.room} ${d.bed} ${d.careinnVersion}`}
        emptyTitle={devices.length ? 'No devices match the filters' : 'No devices in this organization'}
        toolbar={
          <>
            <FilterSelect label="Connection" value={conn} onChange={setConn}
              options={[{ value: 'online', label: 'Online' }, { value: 'offline', label: 'Offline' }, { value: 'never', label: 'Never connected' }]} />
            <FilterSelect label="Type" value={type} onChange={setType} options={DEVICE_TYPES.map(t => ({ value: t, label: DEVICE_TYPE_LABEL[t] }))} />
            <FilterSelect label="Registration" value={reg} onChange={setReg} options={[{ value: 'yes', label: 'Registered' }, { value: 'no', label: 'Unregistered' }]} />
          </>
        } />
    </>
  );
}
