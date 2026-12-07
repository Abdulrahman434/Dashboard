/**
 * Organization Workspace — /admin/organizations/<orgId>/<section>.
 * Everything below the cyan organization bar reads and writes rows for this
 * organization only. Global resources are referenced, never modified here.
 */
import type { ReactNode } from 'react';
import { ArrowLeft, Building2 } from 'lucide-react';
import PillTabs from '../../components/PillTabs';
import { navigate } from '../router';
import { useAdminDb } from '../store/adminStore';
import { Btn, EmptyState, PageBody } from '../ui';
import type { AdminDb, Organization } from '../store/types';
import OverviewTab from './tabs/OverviewTab';
import SubscriptionTab from './tabs/SubscriptionTab';
import VersionsTab from './tabs/VersionsTab';
import DevicesTab from './tabs/DevicesTab';
import ServicesTab from './tabs/ServicesTab';
import ChannelsTab from './tabs/ChannelsTab';
import TemplatesTab from './tabs/TemplatesTab';
import TourTab from './tabs/TourTab';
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
  { id: 'tour', label: 'Tour', render: (o, d) => <TourTab org={o} db={d} /> },
  { id: 'patient-profile', label: 'Patient Profile', render: (o, d) => <PatientProfileTab org={o} db={d} /> },
  { id: 'groups', label: 'Groups', render: (o, d) => <GroupsTab org={o} db={d} /> },
  { id: 'infrastructure', label: 'Infrastructure', render: (o, d) => <InfrastructureTab org={o} db={d} /> },
  { id: 'users', label: 'Users', render: (o, d) => <UsersTab org={o} db={d} /> },
];

const STATUS_STYLE: Record<Organization['status'], string> = {
  active: 'bg-emerald-100 text-emerald-800',
  trial: 'bg-amber-100 text-amber-800',
  suspended: 'bg-red-100 text-red-800',
};
const DEPLOY_LABEL: Record<Organization['deploymentType'], string> = { cloud: 'Cloud', 'on-premise': 'On-premise', hybrid: 'Hybrid' };

function OrganizationSelector({ orgs, value, section }: { orgs: Organization[]; value: string; section: string }) {
  return (
    <label className="flex items-center gap-2 text-[12px] text-white/90">
      <span className="whitespace-nowrap">Switch organization</span>
      <select aria-label="Switch organization" value={value}
        onChange={e => navigate(`/admin/organizations/${e.target.value}/${section}`)}
        className="h-[34px] px-2.5 rounded-lg text-[13px] text-[#16274D] bg-white border-0 focus:outline-none focus:ring-2 focus:ring-white/70 max-w-[240px]">
        {orgs.map(o => <option key={o.id} value={o.id}>{o.name} ({o.code})</option>)}
      </select>
    </label>
  );
}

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
      {/* Organization bar — cyan so the selected hospital is unmistakable */}
      <div className="bg-[#4EBEE3] text-white px-6 py-3 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-white/20 flex items-center justify-center shrink-0"><Building2 size={20} /></div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-3">
                <h1 className="text-[19px] font-semibold leading-tight truncate">{org.name}</h1>
                <span dir="rtl" lang="ar" className="text-[15px] text-white/90">{org.nameAr}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-1 text-[12px]">
                <span className="px-2 py-0.5 rounded-full bg-white/20 font-medium">Code {org.code}</span>
                <span className={`px-2 py-0.5 rounded-full font-medium capitalize ${STATUS_STYLE[org.status]}`}>{org.status}</span>
                <span className="px-2 py-0.5 rounded-full bg-[#16274D] text-white">{DEPLOY_LABEL[org.deploymentType]}</span>
                {org.city && <span className="text-white/85">{org.city}</span>}
                {org.demo && <span className="text-white/85">· Demo organization</span>}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <OrganizationSelector orgs={db.organizations} value={org.id} section={active.id} />
            <button onClick={() => navigate('/admin/organizations')}
              className="inline-flex items-center gap-1.5 h-[34px] px-3 rounded-lg bg-white/15 hover:bg-white/25 text-[13px] font-medium">
              <ArrowLeft size={15} className="rtl:rotate-180" />Back to Sites
            </button>
          </div>
        </div>
      </div>

      <div className="bg-white shrink-0">
        <PillTabs tabs={SECTIONS.map(s => ({ id: s.id, label: s.label }))} activeTab={active.id}
          onChange={id => navigate(`/admin/organizations/${org.id}/${id}`)} />
      </div>

      {/* key resets tab-local state (drafts, filters) when switching organization */}
      <PageBody>
        <div key={`${org.id}:${active.id}`} className="space-y-4">{active.render(org, db)}</div>
      </PageBody>
    </div>
  );
}
