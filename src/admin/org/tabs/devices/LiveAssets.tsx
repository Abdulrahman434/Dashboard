import { useEffect, useState } from 'react';
import { MonitorPlay } from 'lucide-react';
import { DataTable, FilterSelect, IconBtn, StatusBadge, fmtAgo, type Column } from '../../../ui';
import type { Device } from '../../../store/types';
import { orgDevices, type OrgTabProps } from '../../shared';
import RemoteControl from './RemoteControl';
import { recentlySeen, useLiveAcross, useRegistry } from '../../../lib/deviceLink';

const connection = (d: Device) => (d.online ? 'online' : d.lastSeen ? 'offline' : 'never');

const ConnBadge = ({ d }: { d: Device }) => {
  const c = connection(d);
  return c === 'online' ? <StatusBadge tone="green" dot>Online</StatusBadge>
    : c === 'offline' ? <StatusBadge tone="red" dot>Offline</StatusBadge>
    : <StatusBadge tone="gray">Never connected</StatusBadge>;
};

export default function LiveAssets({ org, db }: OrgTabProps) {
  const [, setTick] = useState(0);
  const [conn, setConn] = useState('');
  const [control, setControl] = useState<Device | null>(null);

  // Re-render every 15 s so the "last seen" text stays current without a reload.
  useEffect(() => {
    const t = setInterval(() => setTick(n => n + 1), 15_000);
    return () => clearInterval(t);
  }, []);

  // POC: devices connected to the live channel override the stored online / last-seen values.
  // A device moved in the inventory may still connect on its old site's channel, so listen on every site.
  const live = useLiveAcross(db.organizations.map(o => o.id));
  // Registered terminals only: this site's devices, plus ones registered from another browser.
  // The inventory assignment wins over the site the device reported.
  const { rows: registry } = useRegistry('*');
  const inInventory = new Set(db.devices.map(d => d.serial.toLowerCase()));
  const stored = orgDevices(db, org.id).filter(d => d.registered);
  const fromRegistry: Device[] = registry.filter(r => r.site === org.id && r.status === 'registered' && !inInventory.has(r.serial.toLowerCase())).map(r => ({
    id: `reg-${r.serial}`, deviceId: r.serial, serial: r.serial, type: r.info.app === 'com.careinn.tv' ? 'set-top-box' : 'bedside', model: r.info.model || '', androidVersion: '',
    careinnVersion: r.info.uiVersion || '', ip: r.info.ip || '', orgId: org.id, registered: true, online: false,
    proxyRegistered: false, lastSeen: r.last_seen, building: '', floor: '', room: '', bed: '',
  } as unknown as Device));
  const devices = [...stored, ...fromRegistry].map(d => {
    const l = live[d.serial];
    if (l) return { ...d, online: true, lastSeen: l.at || new Date().toISOString(), ip: l.ip || d.ip, live: true };
    // Devices that report to the registry instead of keeping a live connection (CareInn TV boxes).
    const r = registry.find(x => x.serial.toLowerCase() === d.serial.toLowerCase());
    return r && recentlySeen(r.last_seen) ? { ...d, online: true, lastSeen: r.last_seen, ip: r.info.ip || d.ip } : d;
  });
  const rows = devices.filter(d => (!conn || connection(d) === conn));

  const columns: Column<Device>[] = [
    { key: 'conn', header: 'Connection', sort: d => connection(d), render: d => <ConnBadge d={d} /> },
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
              options={[{ value: 'online', label: 'Online' }, { value: 'offline', label: 'Offline' }, { value: 'never', label: 'Never connected' }]} />
          </>
        } />
      {control && <RemoteControl device={devices.find(x => x.id === control.id) ?? control} live={live[control.serial]} orgId={live[control.serial]?.site ?? org.id} onClose={() => setControl(null)} />}
    </>
  );
}
