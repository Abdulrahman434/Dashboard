/**
 * CareInn Installer — 3-step deployment wizard (app → devices → apply) plus
 * the deployments list. No device bridge exists yet: deployments are created
 * as queued / waiting-connection and only change when devices acknowledge.
 */
import { useState } from 'react';
import { Rocket } from 'lucide-react';
import PillTabs from '../../components/PillTabs';
import { useAdminDb } from '../store/adminStore';
import { PageBody, PageHeader } from '../ui';
import InstallerWizard, { emptyWizard, type WizardState } from './content/InstallerWizard';
import DeploymentsList from './content/DeploymentsList';

export default function InstallerPage() {
  const db = useAdminDb();
  const [tab, setTab] = useState('new');
  // Wizard state lives here so it survives switching to the Deployments tab and back.
  const [wiz, setWiz] = useState<WizardState>(emptyWizard);
  const active = db.deployments.filter(d => d.targets.some(t => !['successful', 'failed', 'cancelled'].includes(t.status))).length;

  return (
    <div className="h-full flex flex-col">
      <PageHeader icon={<Rocket size={18} />} title="CareInn Installer" subtitle="Deploy a software version to selected devices of one organization.">
        <PillTabs tabs={[{ id: 'new', label: 'New deployment' }, { id: 'list', label: `Deployments${active ? ` (${active} active)` : ''}` }]}
          activeTab={tab} onChange={setTab} />
      </PageHeader>
      <PageBody>
        {tab === 'new'
          ? <InstallerWizard state={wiz} setState={setWiz} onCreated={() => { setWiz(emptyWizard); setTab('list'); }} />
          : <DeploymentsList />}
      </PageBody>
    </div>
  );
}
