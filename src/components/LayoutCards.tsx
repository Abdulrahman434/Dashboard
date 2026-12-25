/**
 * The layouts of one device type as cards, with one active: a green "Active" on it and "Activate" on the others.
 * Used by Templates in the hospital dashboard and in admin → organization, over the same data (services/homeLayouts.ts).
 */
import { useState, type ReactNode } from 'react';
import { Check, Eye, Undo2, X } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { useAdminDb } from '../admin/store/adminStore';
import { DEVICE_TYPES, type DeviceTemplate, type DeviceType } from '../data/deviceTemplates';
import { isDefaultGroup, siteGroups } from '../services/deviceGroups';
import { FOLLOWS, layoutFor, layoutName, layoutsFor, layoutsOf, setLayout } from '../services/homeLayouts';
import PillTabs from './PillTabs';

const font = "font-['Poppins',sans-serif]";
const btn = `flex-1 h-[40px] px-4 rounded-lg flex items-center justify-center gap-2 transition-colors duration-200 ${font} font-medium text-[14px]`;

/** `header` gets the tabs (all screens, then each group), so a page can put them in its title area. */
export default function LayoutCards({ site, header, extra, className = '' }:
  { site: string; header: (tabs: ReactNode) => ReactNode; /** More buttons on the active card. */ extra?: (t: DeviceTemplate) => ReactNode; className?: string }) {
  const db = useAdminDb();
  const [device, setDevice] = useState<DeviceType>('tv');
  const [tab, setTab] = useState('all');
  const [preview, setPreview] = useState<DeviceTemplate | null>(null);
  const groups = siteGroups(db, site).filter(g => g.active).sort((a, b) => Number(isDefaultGroup(b)) - Number(isDefaultGroup(a)));
  const at = tab === 'all' || groups.some(g => g.id === tab) ? tab : 'all';
  const map = layoutsOf(db, site, device), now = layoutFor(map, device, at), layouts = layoutsFor(device);
  const all = device === 'tv' ? 'All TVs' : 'All screens';

  const activate = (layout: string | null) => {
    if (!setLayout(site, device, at, layout)) { toast.error('You do not have permission to change templates.'); return; }
    const who = at === 'all' ? all.toLowerCase().replace('tvs', 'TVs') : `the group ${groups.find(g => g.id === at)?.name}`;
    toast.success(layout ? `${layoutName(layout)} is active for ${who}` : `${groups.find(g => g.id === at)?.name} follows ${all.toLowerCase().replace('tvs', 'TVs')} again`,
      { description: FOLLOWS[device] ? 'The TVs change within a minute. A TV with its own template keeps it.' : 'Saved. The bedside app does not follow it yet.' });
  };

  return (
    <>
      {header(<PillTabs tabs={[{ id: 'all', label: all }, ...groups.map(g => ({ id: g.id, label: g.name }))]} activeTab={at} onChange={setTab} />)}
      <div className={className}>
        <div className="inline-flex rounded-lg border-2 border-[#4EBEE3] overflow-hidden mb-6" role="group" aria-label="Device type">
          {[...DEVICE_TYPES].sort((a, b) => Number(b.id === 'tv') - Number(a.id === 'tv')).map(d => (
            <button key={d.id} onClick={() => setDevice(d.id)} aria-pressed={device === d.id}
              className={`px-5 py-2 ${font} text-[13px] font-medium transition-colors ${device === d.id ? 'bg-[#4EBEE3] text-white' : 'bg-white text-[#4EBEE3] hover:bg-[#4EBEE3]/5'}`}>
              {d.label}
            </button>
          ))}
        </div>
        {!layouts.length && <p className={`text-[14px] text-[#6B7280] ${font}`}>No layouts for this device type yet.</p>}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {layouts.map(t => {
            const active = t.id === now, own = at !== 'all' && !!map[at];
            return (
              <div key={t.id} data-layout={t.id} className={`bg-white rounded-xl border overflow-hidden hover:shadow-lg transition-shadow duration-200 ${active ? 'border-[#4EBEE3] ring-2 ring-[#4EBEE3]/30' : 'border-gray-200'}`}>
                <div className="relative aspect-video bg-gray-100 overflow-hidden group">
                  <img src={t.thumbnail} alt={t.name} className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors duration-200 flex items-center justify-center">
                    <button onClick={() => setPreview(t)} className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity duration-200 px-4 py-2 bg-white rounded-lg flex items-center gap-2 hover:bg-gray-50">
                      <Eye size={18} strokeWidth={2} className="text-[#16274D]" />
                      <span className={`${font} font-medium text-[14px] text-[#16274D]`}>Preview</span>
                    </button>
                  </div>
                </div>
                <div className="p-5">
                  <h3 className={`${font} font-semibold text-[16px] text-[#16274D] mb-2`}>{t.name}</h3>
                  <p className={`${font} text-[13px] text-gray-600 mb-4 line-clamp-2`}>{t.description}</p>
                  <div className="flex gap-2">
                    {active ? (
                      <div className={`${btn} bg-green-50 text-green-700`}><Check size={18} strokeWidth={2} />Active</div>
                    ) : (
                      <button onClick={() => activate(t.id)} className={`${btn} bg-[#4ebee3] hover:bg-[#3da5ca] text-white`}>Activate</button>
                    )}
                    {active && extra?.(t)}
                    {active && own && (
                      <button onClick={() => activate(null)} title={`Use the layout of ${all} for this group again`} className={`${btn} border border-gray-300 text-[#16274D] hover:bg-gray-50`}>
                        <Undo2 size={16} strokeWidth={2} />Same as {all}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {preview && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={() => setPreview(null)}>
          <div role="dialog" aria-label={preview.name} className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full max-h-[90vh] overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h2 className={`${font} font-semibold text-[18px] text-[#16274D]`}>{preview.name}</h2>
              <button onClick={() => setPreview(null)} aria-label="Close" className="p-2 hover:bg-gray-100 rounded-lg"><X size={20} className="text-[#16274D]" /></button>
            </div>
            <img src={preview.thumbnail} alt={preview.name} className="w-full max-h-[75vh] object-contain bg-gray-100" />
          </div>
        </div>
      )}
    </>
  );
}
