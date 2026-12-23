/**
 * Food Management — the dishes, lists and weekly menus every site uses. The same screens as the hospital dashboard:
 * what is saved here is what each hospital's Kitchen and screens read.
 */
import { useState } from 'react';
import PillTabs from '../../components/PillTabs';
import FoodLibraryPage from '../../components/food/FoodLibraryPage';
import MenuSetsPage from '../../components/food/MenuSetsPage';

export default function FoodManagementPage() {
  const [tab, setTab] = useState('dishes');
  return (
    <div dir="ltr" className="flex-1 min-h-0 overflow-auto bg-white">
      <PillTabs
        tabs={[{ id: 'dishes', label: 'Menu Dishes' }, { id: 'reflists', label: 'Reference Lists' }, { id: 'sets', label: 'Menu Sets' }]}
        activeTab={tab}
        onChange={setTab}
        className="px-6 pt-4"
      />
      {tab === 'sets' ? <MenuSetsPage /> : <FoodLibraryPage mode={tab as 'dishes' | 'reflists'} />}
    </div>
  );
}
