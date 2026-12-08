/**
 * Organization Workspace — /admin/organizations/<orgId>/<section>.
 * Every tab reads and writes rows for this organization only. Global resources are referenced, never modified here.
 */
import type { ReactNode } from 'react';
import { ArrowLeft, Building2 } from 'lucide-react';
import PillTabs from '../../components/PillTabs';
import { navigate } from '../router';
import { useAdminDb } from '../store/adminStore';
import { Btn, EmptyState, PageBody, PageHeader } from '../ui';
import type { AdminDb, Organization } from '../store/types';
import OverviewTab from './tabs/OverviewTab';
import SubscriptionTab from './tabs/SubscriptionTab';
import VersionsTab from './tabs/VersionsTab';
import DevicesTab from './tabs/DevicesTab';
import ServicesTab from './tabs/ServicesTab';
import ChannelsTab from './tabs/ChannelsTab';
import TemplatesTab from './tabs/TemplatesTab';
import PatientProfileTab from './tabs/PatientProfileTab';
import GroupsTab from './tabs/GroupsTab';
import InfrastructureTab from './tabs/InfrastructureTab';
import UsersTab from './tabs/UsersTab';

type TabRender = (org: Organization, db: AdminDb) => ReactNode;

const SECTIONS: { id: string; label: string; render: TabRender }[] = [
  { id: 'overview', label: 'Overview', render: (o, d) => <OverviewTab org={o} db={d} /> },
  { id: 'subscription', label: 'Subscription', render: (o, d) => <SubscriptionTab org={o} db={d} /> },
  { id: 'versions', label: 'Asset Version', render: (o, d) => <VersionsTab org={o} db={d} /> },
  { id: 'devices', label: 'Devices', render: (o, d) => <DevicesTab org={o} db={d} /> },
  { id: 'services', label: 'Services', render: (o, d) => <ServicesTab org={o} db={d} /> },
  { id: 'channels', label: 'Channels', render: (o, d) => <ChannelsTab org={o} db={d} /> },
  { id: 'templates', label: 'Templates', render: (o, d) => <TemplatesTab org={o} db={d} /> },
  { id: 'patient-profile', label: 'Patient Profile', render: (o, d) => <PatientProfileTab org={o} db={d} /> },
  { id: 'groups', label: 'Groups', render: (o, d) => <GroupsTab org={o} db={d} /> },
  { id: 'infrastructure', label: 'Infrastructure', render: (o, d) => <InfrastructureTab org={o} db={d} /> },
  { id: 'users', label: 'Users', render: (o, d) => <UsersTab org={o} db={d} /> },
];

export default function OrgWorkspace({ orgId, section }: { orgId: string; section: string }) {
  const db = useAdminDb();
  const org = db.organizations.find(o => o.id === orgId);

  if (!org) {
    return (
      <PageBody>
        <EmptyState title="Organization not found"
          hint={`There is no organization with the id "${orgId}". It may have been removed, or the link is wrong.`}
          action={<Btn onClick={() => navigate('/admin/organizations')}><ArrowLeft size={15} />Back to Sites</Btn>} />
      </PageBody>
    );
  }

  const active = SECTIONS.find(s => s.id === section) ?? SECTIONS[0];

  return (
    <div className="h-full flex flex-col min-h-0">
      <PageHeader icon={<Building2 size={18} />} title={org.name} subtitle={org.nameAr}>
        <PillTabs tabs={SECTIONS.map(s => ({ id: s.id, label: s.label }))} activeTab={active.id}
          onChange={id => navigate(`/admin/organizations/${org.id}/${id}`)} />
      </PageHeader>

      <PageBody>
        <div key={`${org.id}:${active.id}`} className="space-y-4">{active.render(org, db)}</div>
      </PageBody>
    </div>
  );
}
