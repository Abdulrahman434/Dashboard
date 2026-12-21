/**
 * Helpers shared by the Organization Workspace tabs (local to admin/org).
 */
import type { ReactNode } from 'react';
import { cx, StatusBadge } from '../ui';
import type { AdminDb, DeviceType, ID, Organization, SoftwareVersion, SyncState } from '../store/types';

export const DEVICE_TYPES: DeviceType[] = ['bedside', 'nurse-station', 'tv', 'set-top-box', 'signage'];

export interface OrgTabProps { org: Organization; db: AdminDb }

export const nowIso = () => new Date().toISOString();

/** Compare dotted version strings ("1.20.0" vs "1.19.2"). Pre-release suffixes sort before the release. */
export function cmpVersion(a: string, b: string): number {
  const split = (v: string) => { const [main, pre] = v.split('-'); return { nums: main.split('.').map(n => Number(n) || 0), pre }; };
  const x = split(a), y = split(b);
  for (let i = 0; i < Math.max(x.nums.length, y.nums.length); i++) {
    const d = (x.nums[i] ?? 0) - (y.nums[i] ?? 0);
    if (d) return d;
  }
  if (x.pre && !y.pre) return -1;
  if (!x.pre && y.pre) return 1;
  return 0;
}

/** Software product that runs on a device type. */
export const productForType = (t: DeviceType) => (t === 'nurse-station' ? 'nurse-station' : 'careinn');

export function latestStable(db: AdminDb, t: DeviceType): SoftwareVersion | null {
  const list = db.software.filter(s => s.product === productForType(t) && s.channel === 'stable');
  return list.sort((a, b) => b.versionCode - a.versionCode)[0] ?? null;
}

export const orgDevices = (db: AdminDb, orgId: ID) => db.devices.filter(d => d.orgId === orgId);
export const orgGroups = (db: AdminDb, orgId: ID) => db.groups.filter(g => g.orgId === orgId);

export function SyncBadge({ state }: { state: SyncState }) {
  const tone = state === 'applied' ? 'green' : state === 'failed' ? 'red' : state === 'delivered' ? 'blue' : 'amber';
  const label = { pending: 'Pending', delivered: 'Delivered', applied: 'Applied', failed: 'Failed' }[state];
  return <StatusBadge tone={tone} dot>{label}</StatusBadge>;
}

export function SubStatusBadge({ status }: { status: 'active' | 'expiring' | 'expired' | 'none' }) {
  if (status === 'active') return <StatusBadge tone="green" dot>Active</StatusBadge>;
  if (status === 'expiring') return <StatusBadge tone="amber" dot>Expiring soon</StatusBadge>;
  if (status === 'expired') return <StatusBadge tone="red" dot>Expired</StatusBadge>;
  return <StatusBadge tone="gray">No subscription</StatusBadge>;
}

/** Small secondary tab strip used inside a workspace section (Devices, Services). */
export function SubTabs<T extends string>({ tabs, active, onChange }: { tabs: { id: T; label: string }[]; active: T; onChange: (id: T) => void }) {
  return (
    <div role="tablist" className="inline-flex flex-wrap gap-1 p-1 bg-white rounded-xl border border-gray-200">
      {tabs.map(t => (
        <button key={t.id} role="tab" aria-selected={active === t.id} onClick={() => onChange(t.id)}
          className={cx('px-4 py-1.5 rounded-lg text-[13px] font-medium transition-colors',
            active === t.id ? 'bg-[#16274D] text-white' : 'text-[#16274D] hover:bg-gray-100')}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function StatRow({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">{children}</div>;
}

/** Move an item one step within a list (returns a new array). */
export function moveItem<T>(list: T[], index: number, delta: -1 | 1): T[] {
  const j = index + delta;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[index], next[j]] = [next[j], next[index]];
  return next;
}

export const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
