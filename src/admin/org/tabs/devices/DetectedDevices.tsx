import { useState } from 'react';
import { Check, EyeOff, Radar } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { mutate, uid } from '../../../store/adminStore';
import { Btn, DataTable, fmtAgo, type Column } from '../../../ui';
import type { AdminDb, Organization } from '../../../store/types';
import { setRegistryStatus, useRegistry, type RegistryDevice } from '../../../lib/deviceLink';

/**
 * Devices running the CareInn APK that reported themselves for this site but are not
 * registered here yet. One click registers them with the info they sent.
 */
export default function DetectedDevices({ org, db }: { org: Organization; db: AdminDb }) {
  const { rows, reload } = useRegistry(org.id);
  const [busy, setBusy] = useState<string | null>(null);
  const known = new Set(db.devices.map(d => d.serial.toLowerCase()));
  const detected = rows.filter(r => r.status === 'detected' && r.info.app !== 'browser-test' && !/^CT-TEST-/i.test(r.serial) && !known.has(r.serial.toLowerCase()));
  if (!detected.length) return null;

  const register = async (r: RegistryDevice) => {
    setBusy(r.serial);
    const ok = mutate('device.manage', { action: 'Detected device registered', resource: `Device ${r.serial}`, orgId: org.id,
      detail: [r.info.manufacturer, r.info.model, r.info.appVersion && `app ${r.info.appVersion}`].filter(Boolean).join(' · ') }, draft => {
      draft.devices.push({
        id: uid('dev'), deviceId: r.serial, serial: r.serial,
        // The type follows the app the device runs: CareInn TV on a set-top box, the CareInn APK on a bedside terminal.
        type: r.info.app === 'com.careinn.tv' ? 'set-top-box' : 'bedside', typeKnown: r.info.app === 'com.careinn.bedside' || r.info.app === 'com.careinn.tv',
        model: r.info.model ?? '', androidVersion: '', careinnVersion: r.info.appVersion || r.info.uiVersion || '', ip: r.info.ip ?? '',
        orgId: org.id, registered: true, online: false, proxyRegistered: false, lastSeen: r.last_seen,
        building: '', floor: '', room: '', bed: '', groupIds: [],
      });
    });
    if (!ok) { setBusy(null); return toast.error('You do not have permission to manage devices.'); }
    await setRegistryStatus(r.serial, 'registered');
    setBusy(null); reload();
    toast.success(`${r.serial} registered`);
  };

  const ignore = async (r: RegistryDevice) => {
    setBusy(r.serial);
    await setRegistryStatus(r.serial, 'ignored');
    setBusy(null); reload();
    toast.success(`${r.serial} hidden from detected devices`);
  };

  const columns: Column<RegistryDevice>[] = [
    { key: 'serial', header: 'Serial number', sort: r => r.serial, render: r => <span className="font-medium font-mono text-[13px]">{r.serial}</span> },
    { key: 'model', header: 'Device', render: r => [r.info.manufacturer, r.info.model].filter(Boolean).join(' ') || '—' },
    { key: 'app', header: 'App', render: r => r.info.appVersion ? `${r.info.app === 'com.careinn.tv' ? 'CareInn TV' : 'CareInn'} ${r.info.appVersion}` : (r.info.app === 'browser-test' ? 'Browser test' : '—') },
    { key: 'ip', header: 'IP address', render: r => r.info.ip || '—' },
    { key: 'first', header: 'First seen', sort: r => r.first_seen, render: r => fmtAgo(r.first_seen) },
    { key: 'last', header: 'Last seen', sort: r => r.last_seen, render: r => fmtAgo(r.last_seen) },
    { key: 'act', header: '', className: 'text-end whitespace-nowrap', render: r => (
      <span className="inline-flex gap-2">
        <Btn perm="device.manage" className="h-[32px]" disabled={busy === r.serial} onClick={() => register(r)}><Check size={14} />Register</Btn>
        <Btn variant="ghost" perm="device.manage" className="h-[32px]" disabled={busy === r.serial} onClick={() => ignore(r)}><EyeOff size={14} />Ignore</Btn>
      </span>
    ) },
  ];

  return (
    <div className="mb-5">
      <div className="flex items-center gap-2 mb-2 text-[14px] font-semibold text-[#16274D]">
        <Radar size={16} className="text-[#4EBEE3]" />Detected devices ({detected.length})
      </div>
      <DataTable rows={detected} columns={columns} rowKey={r => r.serial} itemLabel="detected devices" pageSize={10} />
    </div>
  );
}
