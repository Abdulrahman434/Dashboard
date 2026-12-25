import { Users } from 'lucide-react';
import { useAdminDb } from '../admin/store/adminStore';
import GroupsTab from '../admin/org/tabs/GroupsTab';
import { getAccess } from '../backend/sync';

/** Site Configuration → Groupings: the hospital's device groups (e.g. Kids, Adults, VIP), picked per tablet in CareInn15. */
export default function GroupingsPage() {
  const db = useAdminDb();
  const siteId = getAccess()?.orgId ?? localStorage.getItem('careinn-hospital-id') ?? 'org-demo';
  const org = db.organizations.find(o => o.id === siteId);
  return (
    <div className="h-full overflow-auto p-8">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 bg-[#4EBEE3]/10 rounded-lg flex items-center justify-center">
          <Users size={20} className="text-[#4EBEE3]" strokeWidth={2} />
        </div>
        <div>
          <h2 className="text-[24px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">Groupings</h2>
          <p className="text-[14px] text-[#6B7280] font-['Poppins',sans-serif]">The device groups of this hospital: every device is in Default until you move it</p>
        </div>
      </div>
      {org ? <GroupsTab org={org} db={db} /> : <div className="text-[14px] text-[#6B7280]">This site is not set up yet.</div>}
    </div>
  );
}
