import { useLiveDb } from '../../lib/deviceLink';
import { navigate } from '../../router';
import { orgDeviceStats } from '../../store/adminStore';
import { Btn, Card, Kpi, fmtDate } from '../../ui';
import type { OrgTabProps } from '../shared';
import { SubscriptionTable } from './SubscriptionTab';
import { VersionSummaryList } from './VersionsTab';

export default function OverviewTab({ org, db: stored }: OrgTabProps) {
  const db = useLiveDb(stored);
  const s = orgDeviceStats(db, org.id);
  const go = (section: string) => navigate(`/admin/organizations/${org.id}/${section}`);
  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi label="Devices in organization" value={s.total} onClick={() => go('devices')} />
        <Kpi label="Registered" value={s.registered} hint={`of ${s.allowed.toLocaleString()} licensed`} />
        <Kpi label="Online (last heartbeat)" value={s.online} tone={s.online < s.registered ? 'amber' : 'green'} />
        <Kpi label="Earliest expiry" value={<span className="text-[18px]">{fmtDate(s.expiry)}</span>} onClick={() => go('subscription')} />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card title="App Version" actions={<Btn variant="ghost" className="h-[30px] text-[12px]" onClick={() => go('versions')}>Open</Btn>}>
          <VersionSummaryList db={db} orgId={org.id} />
        </Card>
        <Card title="Subscription" pad={false} actions={<Btn variant="ghost" className="h-[30px] text-[12px]" onClick={() => go('subscription')}>Open</Btn>}>
          <SubscriptionTable db={db} orgId={org.id} compact />
        </Card>
      </div>
    </>
  );
}
