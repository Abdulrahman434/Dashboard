/**
 * CareInn Central Administration — entry for /admin.
 * Navy chrome = central administration; organization workspaces add a cyan
 * organization bar so admins always see which hospital they are configuring.
 */
import { useEffect, useState, type ReactNode } from 'react';
import {
  Gauge, Building2, MonitorSmartphone, Package, LayoutGrid, Tv, Palette, Plug,
  Rocket, Server, SlidersHorizontal, ScrollText, BookOpen, ChevronLeft, ChevronRight, LogOut, UserCog,
  ArrowLeftRight, Home, ShoppingBag, Globe2, Sparkles, FileCode2, Utensils,
} from 'lucide-react';
import { navigate, useAdminPath } from './router';
import { cx } from './ui';
import { can, getDb, getSession, mutate } from './store/adminStore';
import { alignRegistry } from './lib/deviceLink';
import { FormDrawer } from './ui';
import { toast } from 'sonner@2.0.3';
import OverviewPage from './pages/OverviewPage';
import OrganizationsPage from './pages/OrganizationsPage';
import DevicesPage from './pages/DevicesPage';
import AssetsPage from './pages/AssetsPage';
import HomePage from './pages/HomePage';
// Same screens as the hospital dashboard (dashboard.careinn.com) — reused, not redesigned.
import ChannelsPage from '../components/ChannelsPage';
import FoodManagementPage from './pages/FoodManagementPage';
import TemplatesPage from './pages/TemplatesPage';
import MomentsCreatorPage from './pages/MomentsCreatorPage';
import ThirdPartyPage from './pages/ThirdPartyPage';
import SoftwarePage from './pages/SoftwarePage';
import InstallerPage from './pages/InstallerPage';
import InfrastructurePage from './pages/InfrastructurePage';
import ControlPanelPage from './pages/ControlPanelPage';
import LogsPage from './pages/LogsPage';
import VisitorsPage from './pages/VisitorsPage';
import DocsPage from './pages/DocsPage';
import MomentsGuidePage from './pages/MomentsGuidePage';
import OrgWorkspace from './org/OrgWorkspace';
import logo from 'figma:asset/1527704e7ade377192f897bbb5d87c3293623da3.png';

interface NavItem { id: string; en: string; icon: typeof Gauge; render: () => ReactNode }
interface NavGroup { en: string; items: NavItem[]; hidden?: boolean }

const NAV: NavGroup[] = [
  { en: 'Overview', items: [
    { id: '', en: 'Home', icon: Home, render: () => null },
    { id: 'performance', en: 'Performance Indicator', icon: Gauge, render: () => <OverviewPage /> },
  ] },
  { en: 'Sites', items: [
    { id: 'organizations', en: 'Sites', icon: Building2, render: () => <OrganizationsPage /> },
    { id: 'devices', en: 'Device Inventory', icon: MonitorSmartphone, render: () => <DevicesPage /> },
    { id: 'control-panel', en: 'Control Panel', icon: SlidersHorizontal, render: () => <ControlPanelPage /> },
  ] },
  { en: 'Content & Services', items: [
    { id: 'assets', en: 'Asset Manager', icon: Package, render: () => <AssetsPage /> },
    { id: 'channels', en: 'Channels', icon: Tv, render: () => <Legacy><ChannelsPage /></Legacy> },
    { id: 'food', en: 'Food Management', icon: Utensils, render: () => <FoodManagementPage /> },
    { id: 'moments', en: 'Moments Creator', icon: Sparkles, render: () => <MomentsCreatorPage /> },
    { id: 'templates', en: 'Templates & Themes', icon: Palette, render: () => <TemplatesPage /> },
    { id: 'third-party', en: 'Third-Party Services', icon: Plug, render: () => <ThirdPartyPage /> },
  ] },
  { en: 'CareInn Management', items: [
    { id: 'store', en: 'Store Manager', icon: ShoppingBag, render: () => <SoftwarePage /> },
    { id: 'installer', en: 'CareInn Installer', icon: Rocket, render: () => <InstallerPage /> },
  ] },
  { en: 'Monitoring & Logs', items: [
    { id: 'logs', en: 'Logs Manager', icon: ScrollText, render: () => <LogsPage /> },
    { id: 'visitors', en: 'Web Visitors', icon: Globe2, render: () => <VisitorsPage /> },
  ] },
  { en: 'Documentation', items: [
    { id: 'docs', en: 'CareInn Documentation', icon: BookOpen, render: () => <DocsPage /> },
    { id: 'moments-guide', en: 'Moments Developer Guide', icon: FileCode2, render: () => <MomentsGuidePage /> },
  ] },
  // Reachable from the Home tiles only.
  { en: 'Hidden', hidden: true, items: [
    { id: 'infrastructure', en: 'On-Premise Services', icon: Server, render: () => <InfrastructurePage /> },
  ] },
];

/** Hosts a hospital-dashboard screen unchanged (white page, own header and scrolling). */
function Legacy({ children }: { children: ReactNode }) {
  return <div dir="ltr" className="flex-1 min-h-0 overflow-auto bg-white">{children}</div>;
}

export default function AdminApp({ onLogout }: { onLogout: () => void }) {
  const seg = useAdminPath();
  const [collapsed, setCollapsed] = useState(false);
  const [account, setAccount] = useState(false);
  const session = getSession();
  // Devices already placed at a site here, but not yet in the list the hospital and the devices read.
  useEffect(() => {
    if (!can('device.manage')) return;
    void alignRegistry(getDb()).then(serials => {
      if (serials.length) mutate('device.manage', { action: 'Devices put at their site', resource: `${serials.length} device(s)`, detail: serials.join(', ') }, () => {});
    });
  }, []);

  const section = seg[0] ?? '';
  const inOrg = section === 'organizations' && !!seg[1];
  const all = NAV.flatMap(g => g.items);
  const active = all.find(i => i.id === section) ?? all[0];

  return (
    <div className="h-screen flex bg-[#F5F7FA] font-['Poppins',sans-serif] text-[#16274D]">
      <aside className={cx('h-full flex flex-col bg-[#16274D] text-white transition-all shrink-0', collapsed ? 'w-[60px]' : 'w-[220px]')}>
        <div className={cx('h-[52px] flex items-center gap-2 border-b border-white/10', collapsed ? 'justify-center' : 'px-3')}>
          <img src={logo} alt="CareInn" className="h-7 w-auto bg-white rounded-md p-0.5 shrink-0" />
          {!collapsed && <div className="text-[13px] font-semibold truncate">Central Admin</div>}
        </div>
        <nav className="flex-1 overflow-y-auto py-2 px-2" aria-label="Admin navigation">
          {NAV.filter(g => !g.hidden).map((g, i) => (
            <div key={g.en} className={i ? 'mt-3' : ''}>
              {!collapsed && <div className="px-2 pb-1 text-[10px] font-medium uppercase tracking-wider text-white/40">{g.en}</div>}
              {g.items.map(item => {
                const Icon = item.icon;
                const on = item.id === active.id;
                return (
                  <button key={item.id} onClick={() => navigate(`/admin${item.id ? `/${item.id}` : ''}`)}
                    title={collapsed ? item.en : undefined}
                    aria-current={on ? 'page' : undefined}
                    className={cx('w-full flex items-center gap-2.5 h-[32px] rounded-lg text-[12.5px] transition-colors text-start',
                      collapsed ? 'justify-center' : 'px-2.5',
                      on ? 'bg-[#4EBEE3] text-white font-medium shadow-sm' : 'text-white/75 hover:bg-white/[0.08] hover:text-white')}>
                    <Icon size={16} className="shrink-0" />
                    {!collapsed && <span className="truncate">{item.en}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="border-t border-white/10 p-2 space-y-0.5">
          {[
            { icon: ArrowLeftRight, label: 'Hospital dashboard', onClick: () => { window.location.href = '/'; } },
            { icon: UserCog, label: 'My account', onClick: () => setAccount(true) },
            { icon: LogOut, label: 'Log out', onClick: onLogout },
          ].map(b => (
            <button key={b.label} onClick={b.onClick} title={collapsed ? b.label : undefined}
              className={cx('w-full flex items-center gap-2.5 h-[30px] rounded-lg text-[12.5px] text-white/75 hover:bg-white/[0.08] hover:text-white', collapsed ? 'justify-center' : 'px-2.5')}>
              <b.icon size={15} className="shrink-0" />{!collapsed && b.label}
            </button>
          ))}
          <button onClick={() => setCollapsed(c => !c)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-full flex items-center justify-center h-[26px] rounded-lg text-white/50 hover:bg-white/[0.08]">
            {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0 h-full flex flex-col">
        <div className="flex-1 min-h-0 flex flex-col">
          {inOrg ? <OrgWorkspace orgId={seg[1]} section={seg[2] ?? 'overview'} /> : active.id === '' ? <HomePage isRTL={false} /> : active.render()}
        </div>
      </main>

      {account && (
        <FormDrawer<{ current: string; next: string; confirm: string }> title="My account" saveLabel="Change password"
          initial={{ current: '', next: '', confirm: '' }}
          fields={[
            { name: 'current', label: 'Current password', kind: 'password', required: true },
            { name: 'next', label: 'New password', kind: 'password', required: true },
            { name: 'confirm', label: 'Confirm new password', kind: 'password', required: true },
          ]}
          extra={() => <p className="text-[13px] text-[#6B7280]">{session.email}</p>}
          validate={v => v.next.length < 8 ? 'New password must be at least 8 characters.' : v.next !== v.confirm ? 'Passwords do not match.' : null}
          // TODO(backend): send to the account API; the portal has no backend for this yet.
          onSave={() => { toast.success('Password changed'); setAccount(false); }}
          onClose={() => setAccount(false)} />
      )}
    </div>
  );
}
