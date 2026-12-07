/**
 * Deployments list — per-deployment status counts, per-device statuses,
 * Cancel and Retry failed. Statuses only advance when devices acknowledge.
 */
import { useState } from 'react';
import { ChevronDown, ChevronRight, RotateCcw, XCircle } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { mutate, useAdminDb, orgName } from '../../store/adminStore';
import type { Deployment, DeploymentDeviceStatus } from '../../store/types';
import { Btn, ConfirmDialog, EmptyState, FilterSelect, InfoBanner, PRODUCT_LABEL, StatusBadge, fmtAgo, fmtDate } from '../../ui';
import { plural } from './shared';
import { FINAL_STATUSES, STATUS_LABEL, STATUS_TONE } from './software';

const ORDER: DeploymentDeviceStatus[] = ['queued', 'waiting-connection', 'pending', 'downloading', 'installing', 'successful', 'failed', 'cancelled'];

export default function DeploymentsList() {
  const db = useAdminDb();
  const [open, setOpen] = useState<string[]>([]);
  const [org, setOrg] = useState('');
  const [confirm, setConfirm] = useState<{ dep: Deployment; kind: 'cancel' | 'retry' } | null>(null);
  const deps = db.deployments.filter(d => !org || d.orgId === org);

  const label = (d: Deployment) => {
    const v = db.software.find(s => s.id === d.versionId);
    return v ? `${v.appName} ${v.versionName}` : 'Deleted version';
  };

  const apply = (dep: Deployment, kind: 'cancel' | 'retry') => {
    const now = new Date().toISOString();
    const n = kind === 'cancel'
      ? dep.targets.filter(t => !FINAL_STATUSES.includes(t.status)).length
      : dep.targets.filter(t => t.status === 'failed').length;
    const ok = mutate('deploy', {
      action: kind === 'cancel' ? 'Deployment cancelled' : 'Deployment retried (failed devices)',
      resource: `Deployment: ${label(dep)}`, orgId: dep.orgId, detail: `${n} device(s)`,
    }, d => {
      const x = d.deployments.find(y => y.id === dep.id && y.orgId === dep.orgId);
      x?.targets.forEach(t => {
        if (kind === 'cancel' && !FINAL_STATUSES.includes(t.status)) { t.status = 'cancelled'; t.updatedAt = now; }
        if (kind === 'retry' && t.status === 'failed') { t.status = 'queued'; t.updatedAt = now; delete t.error; }
      });
    });
    if (!ok) return toast.error('You do not have permission to manage deployments.');
    toast.success(kind === 'cancel' ? `${plural(n, 'device')} cancelled` : `${plural(n, 'device')} queued again`);
  };

  return (
    <div className="space-y-4">
      <InfoBanner title="No device bridge yet">
        Statuses change only when devices acknowledge the deployment. Until then targets stay queued or waiting for connection. TODO(backend): device acknowledgement channel.
      </InfoBanner>
      <div className="flex items-center gap-2">
        <FilterSelect label="Organization" value={org} onChange={setOrg} options={db.organizations.map(o => ({ value: o.id, label: o.name }))} />
        <span className="text-[13px] text-[#6B7280]">{plural(deps.length, 'deployment')}</span>
      </div>
      {deps.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200"><EmptyState title="No deployments yet" hint="Create one from the New deployment tab." /></div>
      ) : deps.map(dep => {
        const v = db.software.find(s => s.id === dep.versionId);
        const counts = ORDER.map(s => [s, dep.targets.filter(t => t.status === s).length] as const).filter(([, n]) => n > 0);
        const activeN = dep.targets.filter(t => !FINAL_STATUSES.includes(t.status)).length;
        const failedN = dep.targets.filter(t => t.status === 'failed').length;
        const isOpen = open.includes(dep.id);
        return (
          <div key={dep.id} className="bg-white rounded-xl border border-gray-200 shadow-sm">
            <div className="flex flex-wrap items-center gap-3 px-4 py-3">
              <button aria-label={isOpen ? 'Collapse' : 'Expand'} onClick={() => setOpen(o => (isOpen ? o.filter(x => x !== dep.id) : [...o, dep.id]))}
                className="p-1 rounded hover:bg-gray-100 text-[#16274D]">{isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}</button>
              <div className="min-w-[220px]">
                <div className="text-[14px] font-semibold text-[#16274D] flex items-center gap-2">
                  {label(dep)} {v && <span className="text-[12px] font-normal text-[#6B7280]">{PRODUCT_LABEL[v.product]}</span>}
                  {dep.pilot && <StatusBadge tone="amber">Pilot</StatusBadge>}
                </div>
                <div className="text-[12px] text-[#6B7280]">
                  {orgName(db, dep.orgId)} · {fmtAgo(dep.createdAt)} by {dep.createdBy}
                  {dep.scheduledFor && ` · scheduled ${fmtDate(dep.scheduledFor)} ${new Date(dep.scheduledFor).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 flex-1">
                {counts.map(([s, n]) => <span key={s}><StatusBadge tone={STATUS_TONE[s]}>{STATUS_LABEL[s]}: {n}</StatusBadge></span>)}
              </div>
              <div className="flex gap-2">
                <Btn variant="secondary" perm="deploy" disabled={!failedN} onClick={() => setConfirm({ dep, kind: 'retry' })}><RotateCcw size={14} />Retry failed</Btn>
                <Btn variant="ghost" perm="deploy" disabled={!activeN} onClick={() => setConfirm({ dep, kind: 'cancel' })}><XCircle size={14} />Cancel</Btn>
              </div>
            </div>
            {isOpen && (
              <div className="border-t border-gray-100 overflow-x-auto">
                <table className="w-full text-[13px] text-[#16274D]">
                  <thead className="bg-[#F8FAFC]">
                    <tr>{['Device ID', 'Type', 'Room', 'Status', 'Updated', 'Error'].map(h => <th key={h} className="px-4 py-2 text-start font-semibold">{h}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {dep.targets.map(t => {
                      const dv = db.devices.find(x => x.id === t.deviceId);
                      return (
                        <tr key={t.deviceId}>
                          <td className="px-4 py-2 font-mono text-[12px]">{dv?.deviceId ?? `${t.deviceId} (removed)`}</td>
                          <td className="px-4 py-2">{dv?.type ?? '—'}</td>
                          <td className="px-4 py-2">{dv?.room || '—'}</td>
                          <td className="px-4 py-2"><StatusBadge tone={STATUS_TONE[t.status]}>{STATUS_LABEL[t.status]}</StatusBadge></td>
                          <td className="px-4 py-2 text-[12px]">{fmtAgo(t.updatedAt)}</td>
                          <td className="px-4 py-2 text-[12px] text-red-600">{t.error ?? ''}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}

      {confirm && (() => {
        const { dep, kind } = confirm;
        const n = kind === 'cancel' ? dep.targets.filter(t => !FINAL_STATUSES.includes(t.status)).length : dep.targets.filter(t => t.status === 'failed').length;
        return (
          <ConfirmDialog title={kind === 'cancel' ? 'Cancel deployment?' : 'Retry failed devices?'} danger={kind === 'cancel'}
            confirmLabel={kind === 'cancel' ? 'Cancel deployment' : 'Retry'} onClose={() => setConfirm(null)} onConfirm={() => apply(dep, kind)}
            message={kind === 'cancel'
              ? `${plural(n, 'device')} that have not finished will be marked Cancelled. Devices that already succeeded or failed are not changed.`
              : `${plural(n, 'failed device')} will be queued again. Other devices are not changed.`} />
        );
      })()}
    </div>
  );
}
