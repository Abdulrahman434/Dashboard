/**
 * CareInn Central Administration — entry for /admin.
 * Navy chrome = central administration; organization workspaces add a cyan
 * organization bar so admins always see which hospital they are configuring.
 */
import { useState, type ReactNode } from 'react';
import {
  Gauge, Building2, MonitorSmartphone, Package, LayoutGrid, Tv, Palette, Plug,
  Rocket, Server, SlidersHorizontal, ScrollText, BookOpen, ChevronLeft, ChevronRight, LogOut, UserCog,
  ArrowLeftRight, Home, ShoppingBag, Globe2,
} from 'lucide-react';
import { navigate, useAdminPath } from './router';
import { cx } from './ui';
import { getSession } from './store/adminStore';
import { FormDrawer } from './ui';
import { toast } from 'sonner@2.0.3';
import OverviewPage from './pages/OverviewPage';
import OrganizationsPage from './pages/OrganizationsPage';
import DevicesPage from './pages/DevicesPage';
import AssetsPage from './pages/AssetsPage';
import HomePage from './pages/HomePage';
// Same screens as the hospital dashboard (dashboard.careinn.com) — reused, not redesigned.
import ChannelsPage from '../components/ChannelsPage';
import TemplatesPage from './pages/TemplatesPage';
import ThirdPartyPage from './pages/ThirdPartyPage';
import SoftwarePage from './pages/SoftwarePage';
import InstallerPage from './pages/InstallerPage';
import InfrastructurePage from './pages/InfrastructurePage';
import ControlPanelPage from './pages/ControlPanelPage';
import LogsPage from './pages/LogsPage';
import VisitorsPage from './pages/VisitorsPage';
import DocsPage from './pages/DocsPage';
import OrgWorkspace from './org/OrgWorkspace';
import logo from 'figma:asset/1527704e7ade377192f897bbb5d87c3293623da3.png';

interface NavItem { id: string; en: string; icon: typeof Gauge; render: () => ReactNode }
interface NavGroup { en: string; items: NavItem[] }

const NAV: NavGroup[] = [
  { en: 'Overview', items: [
    { id: '', en: 'Home', icon: Home, render: () => null },
    { id: 'performance', en: 'Performance Indicator', icon: Gauge, render: () => <OverviewPage /> },
  ] },
  { en: 'Organizations', items: [
    { id: 'organizations', en: 'Sites', icon: Building2, render: () => <OrganizationsPage /> },
  ] },
  { en: 'Device Management', items: [
    { id: 'devices', en: 'Device Inventory', icon: MonitorSmartphone, render: () => <DevicesPage /> },
  ] },
  { en: 'Content & Services', items: [
    { id: 'assets', en: 'Asset Manager', icon: Package, render: () => <AssetsPage /> },
    { id: 'channels', en: 'Channels', icon: Tv, render: () => <Legacy><ChannelsPage /></Legacy> },
    { id: 'templates', en: 'Templates & Themes', icon: Palette, render: () => <TemplatesPage /> },
    { id: 'third-party', en: 'Third-Party Services', icon: Plug, render: () => <ThirdPartyPage /> },
    { id: 'store', en: 'Store Manager', icon: ShoppingBag, render: () => <SoftwarePage /> },
  ] },
  { en: 'Software Management', items: [
    { id: 'installer', en: 'CareInn Installer', icon: Rocket, render: () => <InstallerPage /> },
  ] },
  { en: 'Infrastructure', items: [
    { id: 'infrastructure', en: 'On-Premise Services', icon: Server, render: () => <InfrastructurePage /> },
    { id: 'control-panel', en: 'Control Panel', icon: SlidersHorizontal, render: () => <ControlPanelPage /> },
  ] },
  { en: 'Monitoring & Logs', items: [
    { id: 'logs', en: 'Logs Manager', icon: ScrollText, render: () => <LogsPage /> },
    { id: 'visitors', en: 'Web Visitors', icon: Globe2, render: () => <VisitorsPage /> },
  ] },
  { en: 'Documentation', items: [
    { id: 'docs', en: 'CareInn Documentation', icon: BookOpen, render: () => <DocsPage /> },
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

  const section = seg[0] ?? '';
  const inOrg = section === 'organizations' && !!seg[1];
  const all = NAV.flatMap(g => g.items);
  const active = all.find(i => i.id === section) ?? all[0];

  return (
    <div className="h-screen flex bg-[#F5F7FA] font-['Poppins',sans-serif] text-[#16274D]">
      <aside className={cx('h-full flex flex-col bg-[#16274D] text-white transition-all shrink-0', collapsed ? 'w-[68px]' : 'w-[248px]')}>
        <div className="h-[64px] flex items-center gap-2 px-4 border-b border-white/10">
          <img src={logo} alt="CareInn" className="h-8 w-auto bg-white rounded-md p-0.5 shrink-0" />
          {!collapsed && (
            <div className="leading-tight min-w-0">
              <div className="text-[13px] font-semibold truncate">Central Administration</div>
              <div className="text-[11px] text-white/60">CareInn</div>
            </div>
          )}
        </div>
        <nav className="flex-1 overflow-y-auto py-3" aria-label="Admin navigation">
          {NAV.map(g => (
            <div key={g.en} className="mb-2">
              {!collapsed && <div className="px-4 pt-2 pb-1 text-[10px] uppercase tracking-wider text-white/45">{g.en}</div>}
              {g.items.map(item => {
                const Icon = item.icon;
                const on = item.id === active.id;
                return (
                  <button key={item.id} onClick={() => navigate(`/admin${item.id ? `/${item.id}` : ''}`)}
                    title={collapsed ? item.en : undefined}
                    aria-current={on ? 'page' : undefined}
                    className={cx('w-full flex items-center gap-3 px-4 py-2 text-[13px] transition-colors text-start',
                      on ? 'bg-[#4EBEE3] text-white' : 'text-white/80 hover:bg-white/10')}>
                    <Icon size={17} className="shrink-0" />
                    {!collapsed && <span className="truncate">{item.en}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="border-t border-white/10 p-2 space-y-1">
          <button onClick={() => { window.location.href = '/'; }} className="w-full flex items-center gap-3 px-2 py-2 rounded-md text-[13px] text-white/80 hover:bg-white/10" title="Hospital dashboard">
            <ArrowLeftRight size={16} />{!collapsed && 'Hospital dashboard'}
          </button>
          <button onClick={() => setAccount(true)} className="w-full flex items-center gap-3 px-2 py-2 rounded-md text-[13px] text-white/80 hover:bg-white/10" title="My account">
            <UserCog size={16} />{!collapsed && 'My account'}
          </button>
          <button onClick={onLogout} className="w-full flex items-center gap-3 px-2 py-2 rounded-md text-[13px] text-white/80 hover:bg-white/10">
            <LogOut size={16} />{!collapsed && 'Log out'}
          </button>
          <button onClick={() => setCollapsed(c => !c)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-full flex items-center justify-center py-1.5 rounded-md text-white/60 hover:bg-white/10">
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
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
