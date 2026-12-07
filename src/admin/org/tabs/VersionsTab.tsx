import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { mutate } from '../../store/adminStore';
import { Btn, Card, DEVICE_TYPE_LABEL, EmptyState, InfoBanner, Modal, StatusBadge, fmtAgo, cx } from '../../ui';
import type { AdminDb, Device, DeviceType } from '../../store/types';
import { DEVICE_TYPES, cmpVersion, latestStable, orgDevices, type OrgTabProps } from '../shared';

const RETRIEVAL_ACTION = 'Version retrieval requested';

interface TypeSummary {
  type: DeviceType;
  devices: Device[];
  versions: { version: string; devices: Device[] }[];
  latest: string | null;
  outdated: Device[];
}

export function versionSummary(db: AdminDb, orgId: string): TypeSummary[] {
  const devs = orgDevices(db, orgId);
  return DEVICE_TYPES.map(type => {
    const list = devs.filter(d => d.type === type);
    const map = new Map<string, Device[]>();
    list.forEach(d => map.set(d.careinnVersion || 'Unknown', [...(map.get(d.careinnVersion || 'Unknown') ?? []), d]));
    const versions = [...map.entries()].map(([version, devices]) => ({ version, devices })).sort((a, b) => cmpVersion(b.version, a.version));
    const latest = latestStable(db, type)?.versionName ?? null;
    const outdated = latest ? list.filter(d => cmpVersion(d.careinnVersion || '0', latest) < 0) : [];
    return { type, devices: list, versions, latest, outdated };
  }).filter(s => s.devices.length > 0);
}

/** Compact per-type summary for the Overview tab. */
export function VersionSummaryList({ db, orgId }: { db: AdminDb; orgId: string }) {
  const rows = versionSummary(db, orgId);
  if (!rows.length) return <p className="text-[13px] text-[#6B7280] py-4">No devices in this organization yet.</p>;
  return (
    <ul className="divide-y divide-gray-100">
      {rows.map(r => (
        <li key={r.type} className="py-2.5 flex items-center justify-between gap-3 text-[13px]">
          <div>
            <div className="font-medium text-[#16274D]">{DEVICE_TYPE_LABEL[r.type]}</div>
            <div className="text-[#6B7280]">{r.versions.map(v => `${v.version} (${v.devices.length})`).join(' · ')}</div>
          </div>
          <div className="text-end">
            <div className="text-[12px] text-[#6B7280]">Latest stable {r.latest ?? '—'}</div>
            {r.outdated.length
              ? <StatusBadge tone="amber">{r.outdated.length} need update</StatusBadge>
              : <StatusBadge tone="green">Up to date</StatusBadge>}
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function VersionsTab({ org, db }: OrgTabProps) {
  const [open, setOpen] = useState<{ title: string; devices: Device[] } | null>(null);
  const rows = versionSummary(db, org.id);
  const lastRequest = db.audit.find(a => a.orgId === org.id && a.action === RETRIEVAL_ACTION && a.result === 'success');

  const requestVersions = () => {
    const ok = mutate('device.manage', { action: RETRIEVAL_ACTION, resource: 'Device versions', orgId: org.id,
      detail: 'Asked devices to report installed versions' }, () => { /* request only — TODO(backend): push to devices */ });
    if (!ok) return toast.error('You do not have permission to request device versions.');
    toast.success('Requested — waiting for devices to report');
  };

  return (
    <>
      <InfoBanner title="Versions as last reported by each device">
        Licensing is managed separately in Subscription. Latest stable comes from the Service Manager (CareInn for bedside, TV and signage; Nurse Station for nurse stations).
      </InfoBanner>
      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="flex items-center gap-3">
          {lastRequest && (
            <span className="text-[12px] text-[#6B7280]">Requested {fmtAgo(lastRequest.at)} — waiting for devices to report</span>
          )}
          <Btn perm="device.manage" onClick={requestVersions}><RefreshCw size={15} />Get Version</Btn>
        </div>
      </div>

      {!rows.length && <Card><EmptyState title="No devices in this organization" hint="Add devices from Devices → Register Assets." /></Card>}

      {rows.map(r => (
        <Card key={r.type} pad={false} title={DEVICE_TYPE_LABEL[r.type]}
          actions={
            <div className="flex items-center gap-2 text-[12px]">
              <span className="text-[#6B7280]">Latest stable: <b className="text-[#16274D]">{r.latest ?? 'none published'}</b></span>
              {r.outdated.length > 0
                ? <button onClick={() => setOpen({ title: `${DEVICE_TYPE_LABEL[r.type]} — needing update`, devices: r.outdated })}>
                    <StatusBadge tone="amber">{r.outdated.length} need update</StatusBadge>
                  </button>
                : <StatusBadge tone="green">All up to date</StatusBadge>}
            </div>
          }>
          <table className="w-full text-[13px]">
            <thead className="bg-[#F8FAFC] border-b border-gray-200 text-[#16274D]">
              <tr>
                <th className="px-5 py-2.5 text-start font-semibold">Deployed version</th>
                <th className="px-5 py-2.5 text-start font-semibold">Devices</th>
                <th className="px-5 py-2.5 text-start font-semibold">State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-[#16274D]">
              {r.versions.map(v => {
                const cmp = r.latest ? cmpVersion(v.version, r.latest) : 0;
                return (
                  <tr key={v.version} onClick={() => setOpen({ title: `${DEVICE_TYPE_LABEL[r.type]} on ${v.version}`, devices: v.devices })}
                    className="hover:bg-[#F8FAFC] cursor-pointer">
                    <td className="px-5 py-2.5 font-medium">{v.version}</td>
                    <td className="px-5 py-2.5">{v.devices.length}</td>
                    <td className="px-5 py-2.5">
                      {!r.latest ? <StatusBadge tone="gray">No stable reference</StatusBadge>
                        : cmp < 0 ? <StatusBadge tone="amber">Needs update</StatusBadge>
                        : cmp === 0 ? <StatusBadge tone="green">Latest stable</StatusBadge>
                        : <StatusBadge tone="blue">Newer than stable</StatusBadge>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      ))}

      {open && (
        <Modal title={open.title} subtitle={`${open.devices.length} device(s)`} onClose={() => setOpen(null)} width="max-w-2xl">
          <table className="w-full text-[13px]">
            <thead className="border-b border-gray-200 text-[#16274D]">
              <tr>
                <th className="py-2 text-start font-semibold">Device ID</th>
                <th className="py-2 text-start font-semibold">Version</th>
                <th className="py-2 text-start font-semibold">Room / Bed</th>
                <th className="py-2 text-start font-semibold">Last seen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-[#16274D]">
              {open.devices.map(d => (
                <tr key={d.id}>
                  <td className="py-2 font-medium">{d.deviceId}</td>
                  <td className="py-2">{d.careinnVersion || '—'}</td>
                  <td className="py-2">{[d.room, d.bed].filter(Boolean).join(' / ') || '—'}</td>
                  <td className={cx('py-2', !d.online && 'text-[#6B7280]')}>{fmtAgo(d.lastSeen)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Modal>
      )}
    </>
  );
}
