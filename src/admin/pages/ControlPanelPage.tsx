/**
 * Control Panel — users and user roles, using the same screens as the hospital
 * dashboard (UsersPage / UserRolesPage) so both behave identically.
 */
import { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import PillTabs from '../../components/PillTabs';
import { UsersPage } from '../../components/UsersPage';
import { UserRolesPage } from '../../components/UserRolesPage';
import { PageHeader } from '../ui';

const TABS = [
  { id: 'users', label: 'Users' },
  { id: 'roles', label: 'User Roles' },
];

export default function ControlPanelPage() {
  const [tab, setTab] = useState('users');
  return (
    <div className="h-full flex flex-col">
      <PageHeader icon={<SlidersHorizontal size={18} />} title="Control Panel" subtitle="Users and user roles.">
        <PillTabs tabs={TABS} activeTab={tab} onChange={setTab} />
      </PageHeader>
      <div dir="ltr" className="flex-1 min-h-0 overflow-auto bg-white">
        {tab === 'users' ? <UsersPage scope="admin" /> : <UserRolesPage scope="admin" />}
      </div>
    </div>
  );
}
