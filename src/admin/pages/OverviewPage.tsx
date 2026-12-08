import { useLiveDb } from '../lib/deviceLink';
/**
 * Performance Indicator — central overview across all organizations (or one).
 * Numbers come from the admin store. TODO(backend): replace with aggregated API queries.
 */
import { useMemo, useState } from 'react';
import { Gauge, ExternalLink } from 'lucide-react';
import { useAdminDb, orgName, daysUntil } from '../store/adminStore';
import type { DeploymentDeviceStatus } from '../store/types';
import { PageHeader, PageBody, Card, Kpi, Meter, StatusBadge, EmptyState, FilterSelect, fmtDate, fmtAgo, PRODUCT_LABEL, DEVICE_TYPE_LABEL } from '../ui';
import { navigate } from '../router';

const PENDING: DeploymentDeviceStatus[] = ['pending', 'queued', 'waiting-connection'];
const ACKED: DeploymentDeviceStatus[] = ['downloading', 'installing', 'successful', 'failed'];

export default function OverviewPage() {
  const db = useLiveDb(useAdminDb());
  const [org, setOrg] = useState('');

  const s = useMemo(() => {
    const inOrg = <T extends { orgId: string | null }>(rows: T[]) => (org ? rows.filter(r => r.orgId === org) : rows);
    const devices = inOrg(db.devices);
    const registered = devices.filter(d => d.orgId && d.registered);
    // Unregistered is a global notion: not yet attached to an org, or not registered.
    const unregistered = (org ? devices : db.devices).filter(d => !d.orgId || !d.registered);
    const subs = org ? db.subscriptions.filter(x => x.orgId === org) : db.subscriptions;
    const licensed = subs.reduce((n, x) => n + x.allowedDevices, 0);

    const assetIds = org ? new Set(db.orgAssets.filter(a => a.orgId === org && a.active).map(a => a.assetId)) : null;
    const assets = db.assets.filter(a => (assetIds ? assetIds.has(a.id) : true));
    const channelAssignments = inOrg(db.orgChannels).filter(c => c.active);

    const licenses = subs
      .map(x => ({ ...x, days: daysUntil(x.expiryDate) ?? 0 }))
      .filter(x => x.days <= 30)
      .sort((a, b) => a.days - b.days);

    const versions = new Map<string, number>();
    devices.forEach(d => versions.set(d.careinnVersion, (versions.get(d.careinnVersion) ?? 0) + 1));
    const versionRows = [...versions.entries()].sort((a, b) => b[1] - a[1]);

    const deployments = inOrg(db.deployments).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6);
    const audit = inOrg(db.audit).slice(0, 8);

    return {
      orgs: org ? 1 : db.organizations.length,
      devices, registered, unregistered, licensed, licenses, versionRows, deployments, audit,
      online: devices.filter(d => d.online).length,
      offline: devices.filter(d => !d.online).length,
      apps: assets.filter(a => a.type === 'android-app' || a.type === 'apk').length,
      pdfs: assets.filter(a => a.type === 'pdf').length,
      urls: assets.filter(a => a.type === 'url' || a.type === 'web-app').length,
      channelsAvailable: db.channels.filter(c => c.available).length,
      channelAssignments: channelAssignments.length,
    };
  }, [db, org]);

  const toDevices = (status?: string) => {
    const p = new URLSearchParams();
    if (org) p.set('org', org);
    if (status) p.set('status', status);
    const q = p.toString();
    navigate('/admin/devices' + (q ? `?${q}` : ''));
  };

  const expiring = s.licenses.filter(l => l.days >= 0).length;
  const expired = s.licenses.filter(l => l.days < 0).length;

  return (
    <div className="h-full flex flex-col">
      <PageHeader icon={<Gauge size={18} />} title="Performance Indicator" subtitle="Fleet, licenses and content across all organizations"
        actions={<FilterSelect label="Organization" value={org} onChange={setOrg}
          options={db.organizations.map(o => ({ value: o.id, label: o.name }))} />} />
      <PageBody>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          <Kpi label="Organizations" value={s.orgs} onClick={() => navigate(org ? `/admin/organizations/${org}` : '/admin/organizations')} />
          <Kpi label="Registered devices" value={s.registered.length} hint={`${s.devices.length} assigned in total`} onClick={() => toDevices()} />
          <Kpi label="Online" value={s.online} tone="green" onClick={() => toDevices('online')} />
          <Kpi label="Offline" value={s.offline} tone={s.offline ? 'amber' : undefined} onClick={() => toDevices('offline')} />
          <Kpi label="Unregistered" value={s.unregistered.length} hint={org ? 'In this organization' : 'Unassigned or not registered'} onClick={() => toDevices('unregistered')} />
          <Kpi label="Licenses ≤ 30 days / expired" value={`${expiring} / ${expired}`} tone={expired ? 'red' : expiring ? 'amber' : undefined} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card title="Device utilization">
            <p className="text-[13px] text-[#6B7280] mb-2">{s.devices.length} devices of {s.licensed} licensed</p>
            <Meter value={s.devices.length} max={s.licensed} />
          </Card>
          <Card title="Digital assets">
            <dl className="grid grid-cols-3 gap-2 text-center">
              {[['Apps / APKs', s.apps], ['PDFs', s.pdfs], ['URLs / web apps', s.urls]].map(([l, v]) => (
                <div key={l as string}><dt className="text-[12px] text-[#6B7280]">{l}</dt><dd className="text-[20px] font-semibold text-[#16274D]">{v}</dd></div>
              ))}
            </dl>
            {org && <p className="text-[12px] text-[#6B7280] mt-2">Active assignments for this organization.</p>}
          </Card>
          <Card title="Channels">
            <dl className="grid grid-cols-2 gap-2 text-center">
              <div><dt className="text-[12px] text-[#6B7280]">Available</dt><dd className="text-[20px] font-semibold text-[#16274D]">{s.channelsAvailable}</dd></div>
              <div><dt className="text-[12px] text-[#6B7280]">Active assignments</dt><dd className="text-[20px] font-semibold text-[#16274D]">{s.channelAssignments}</dd></div>
            </dl>
          </Card>
        </div>

        <Card title="Licenses expiring within 30 days or expired" pad={false}>
          {s.licenses.length === 0 ? <EmptyState title="No licenses need attention" /> : (
            <table className="w-full text-[13px]">
              <thead className="bg-[#F8FAFC] text-[#16274D]"><tr>
                <th className="px-4 py-2 text-start font-semibold">Organization</th>
                <th className="px-4 py-2 text-start font-semibold">Product</th>
                <th className="px-4 py-2 text-start font-semibold">Expiry</th>
                <th className="px-4 py-2 text-start font-semibold">Status</th>
                <th className="px-4 py-2" />
              </tr></thead>
              <tbody className="divide-y divide-gray-100 text-[#16274D]">
                {s.licenses.map(l => (
                  <tr key={l.id}>
                    <td className="px-4 py-2">{orgName(db, l.orgId)}</td>
                    <td className="px-4 py-2">{DEVICE_TYPE_LABEL[l.product] ?? l.product}</td>
                    <td className="px-4 py-2">{fmtDate(l.expiryDate)}</td>
                    <td className="px-4 py-2">{l.days < 0
                      ? <StatusBadge tone="red">Expired {-l.days} d ago</StatusBadge>
                      : <StatusBadge tone="amber">{l.days} d left</StatusBadge>}</td>
                    <td className="px-4 py-2 text-end">
                      <button className="inline-flex items-center gap-1 text-[#4EBEE3] hover:underline" onClick={() => navigate(`/admin/organizations/${l.orgId}/subscription`)}>
                        Open <ExternalLink size={12} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card title="Software version distribution" pad={false}>
            {s.versionRows.length === 0 ? <EmptyState title="No devices" /> : (
              <table className="w-full text-[13px]">
                <thead className="bg-[#F8FAFC] text-[#16274D]"><tr>
                  <th className="px-4 py-2 text-start font-semibold">Version</th>
                  <th className="px-4 py-2 text-start font-semibold">Devices</th>
                  <th className="px-4 py-2 text-start font-semibold w-1/2">Share</th>
                </tr></thead>
                <tbody className="divide-y divide-gray-100 text-[#16274D]">
                  {s.versionRows.map(([v, n]) => (
                    <tr key={v}>
                      <td className="px-4 py-2 font-mono">{v || '—'}</td>
                      <td className="px-4 py-2">{n}</td>
                      <td className="px-4 py-2"><Meter value={n} max={s.devices.length} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>

          <Card title="Recent deployments" pad={false}>
            {s.deployments.length === 0 ? <EmptyState title="No deployments yet" hint="Deployments created in CareInn Installer appear here." /> : (
              <ul className="divide-y divide-gray-100 text-[13px]">
                {s.deployments.map(d => {
                  const v = db.software.find(x => x.id === d.versionId);
                  const pending = d.targets.filter(t => PENDING.includes(t.status)).length;
                  const acked = d.targets.filter(t => ACKED.includes(t.status)).length;
                  return (
                    <li key={d.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-medium text-[#16274D] truncate">{v ? `${PRODUCT_LABEL[v.product] ?? v.product} ${v.versionName}` : 'Unknown version'}{d.pilot && ' · pilot'}</div>
                        <div className="text-[12px] text-[#6B7280]">{orgName(db, d.orgId)} · {fmtAgo(d.createdAt)} · {d.targets.length} devices</div>
                      </div>
                      <div className="flex gap-1.5 shrink-0">
                        <StatusBadge tone="amber">{pending} pending</StatusBadge>
                        <StatusBadge tone="green">{acked} acknowledged</StatusBadge>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        <Card title="Recent activity" pad={false} actions={<button className="text-[13px] text-[#4EBEE3] hover:underline" onClick={() => navigate('/admin/logs')}>All logs</button>}>
          {s.audit.length === 0 ? <EmptyState title="No activity yet" /> : (
            <ul className="divide-y divide-gray-100 text-[13px]">
              {s.audit.map(a => (
                <li key={a.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[#16274D] truncate"><span className="font-medium">{a.action}</span> · {a.resource}</div>
                    <div className="text-[12px] text-[#6B7280]">{a.actor} · {a.orgId ? orgName(db, a.orgId) : 'Central'} · {fmtAgo(a.at)}</div>
                  </div>
                  <StatusBadge tone={a.result === 'success' ? 'green' : 'red'}>{a.result}</StatusBadge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </PageBody>
    </div>
  );
}
