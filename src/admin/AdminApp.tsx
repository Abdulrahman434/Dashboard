/**
 * CareInn Central Administration — entry for /admin.
 * Navy chrome = central administration; organization workspaces add a cyan
 * organization bar so admins always see which hospital they are configuring.
 */
import { useState, type ReactNode } from 'react';
import {
  Gauge, Building2, MonitorSmartphone, Package, LayoutGrid, Tv, Palette, Plug, HardDriveDownload,
  Rocket, Server, SlidersHorizontal, ScrollText, BookOpen, ChevronLeft, ChevronRight, LogOut, Languages,
  ArrowLeftRight, Home, Database, ShoppingBag,
} from 'lucide-react';
import { navigate, useAdminPath } from './router';
import { cx } from './ui';
import { getSession, ROLE_LABELS, useAdminDb } from './store/adminStore';
import OverviewPage from './pages/OverviewPage';
import OrganizationsPage from './pages/OrganizationsPage';
import DevicesPage from './pages/DevicesPage';
import AssetsPage from './pages/AssetsPage';
import HomePage from './pages/HomePage';
// Same screens as the hospital dashboard (dashboard.careinn.com) — reused, not redesigned.
import ChannelsPage from '../components/ChannelsPage';
import ContentLibraryPage from '../components/ContentLibraryPage';
import ApplicationsManagerPage from '../components/ApplicationsManagerPage';
import EmptyState from '../components/EmptyState';
import TemplatesPage from './pages/TemplatesPage';
import ThirdPartyPage from './pages/ThirdPartyPage';
import SoftwarePage from './pages/SoftwarePage';
import InstallerPage from './pages/InstallerPage';
import InfrastructurePage from './pages/InfrastructurePage';
import ControlPanelPage from './pages/ControlPanelPage';
import LogsPage from './pages/LogsPage';
import DocsPage from './pages/DocsPage';
import OrgWorkspace from './org/OrgWorkspace';
import logo from 'figma:asset/1527704e7ade377192f897bbb5d87c3293623da3.png';

type Lang = 'en' | 'ar';

interface NavItem { id: string; en: string; ar: string; icon: typeof Gauge; render: () => ReactNode }
interface NavGroup { en: string; ar: string; items: NavItem[] }

const NAV: NavGroup[] = [
  { en: 'Overview', ar: 'نظرة عامة', items: [
    { id: '', en: 'Home', ar: 'الرئيسية', icon: Home, render: () => null },
    { id: 'performance', en: 'Performance Indicator', ar: 'مؤشرات الأداء', icon: Gauge, render: () => <OverviewPage /> },
  ] },
  { en: 'Organizations', ar: 'الجهات', items: [
    { id: 'organizations', en: 'Sites', ar: 'المواقع', icon: Building2, render: () => <OrganizationsPage /> },
  ] },
  { en: 'Device Management', ar: 'إدارة الأجهزة', items: [
    { id: 'devices', en: 'Device Inventory', ar: 'مخزون الأجهزة', icon: MonitorSmartphone, render: () => <DevicesPage /> },
  ] },
  { en: 'Content & Services', ar: 'المحتوى والخدمات', items: [
    { id: 'assets-hub', en: 'Assets', ar: 'الأصول', icon: Database, render: () => <Legacy><ContentLibraryPage /></Legacy> },
    { id: 'assets', en: 'Asset Manager', ar: 'مدير الأصول', icon: Package, render: () => <AssetsPage /> },
    { id: 'builder', en: 'Asset Builder', ar: 'منشئ الخدمات', icon: LayoutGrid, render: () => <Legacy><ApplicationsManagerPage /></Legacy> },
    { id: 'channels', en: 'Channels', ar: 'القنوات', icon: Tv, render: () => <Legacy><ChannelsPage /></Legacy> },
    { id: 'templates', en: 'Templates & Themes', ar: 'القوالب والسمات', icon: Palette, render: () => <TemplatesPage /> },
    { id: 'third-party', en: 'Third-Party Services', ar: 'خدمات الطرف الثالث', icon: Plug, render: () => <ThirdPartyPage /> },
    { id: 'store', en: 'Store Manager', ar: 'مدير المتجر', icon: ShoppingBag, render: () => <Legacy><EmptyState title="Store Manager" /></Legacy> },
  ] },
  { en: 'Software Management', ar: 'إدارة البرمجيات', items: [
    { id: 'software', en: 'Service Manager', ar: 'مدير الإصدارات', icon: HardDriveDownload, render: () => <SoftwarePage /> },
    { id: 'installer', en: 'CareInn Installer', ar: 'مثبّت كير إن', icon: Rocket, render: () => <InstallerPage /> },
  ] },
  { en: 'Infrastructure', ar: 'البنية التحتية', items: [
    { id: 'infrastructure', en: 'On-Premise Services', ar: 'الخدمات المحلية', icon: Server, render: () => <InfrastructurePage /> },
    { id: 'control-panel', en: 'Control Panel', ar: 'لوحة التحكم', icon: SlidersHorizontal, render: () => <ControlPanelPage /> },
  ] },
  { en: 'Monitoring & Logs', ar: 'المراقبة والسجلات', items: [
    { id: 'logs', en: 'Logs Manager', ar: 'مدير السجلات', icon: ScrollText, render: () => <LogsPage /> },
  ] },
  { en: 'Documentation', ar: 'التوثيق', items: [
    { id: 'docs', en: 'CareInn Documentation', ar: 'توثيق كير إن', icon: BookOpen, render: () => <DocsPage /> },
  ] },
];

/** Hosts a hospital-dashboard screen unchanged (white page, own header and scrolling). */
function Legacy({ children }: { children: ReactNode }) {
  return <div dir="ltr" className="flex-1 min-h-0 overflow-auto bg-white">{children}</div>;
}

const LANG_KEY = 'careinn_admin_lang';

export default function AdminApp({ onLogout }: { onLogout: () => void }) {
  useAdminDb(); // re-render on role/session change
  const seg = useAdminPath();
  const [collapsed, setCollapsed] = useState(false);
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem(LANG_KEY) === 'ar' ? 'ar' : 'en'));
  const session = getSession();
  const isRTL = lang === 'ar';

  const section = seg[0] ?? '';
  const inOrg = section === 'organizations' && !!seg[1];
  const all = NAV.flatMap(g => g.items);
  const active = all.find(i => i.id === section) ?? all[0];

  const toggleLang = () => {
    const next = lang === 'en' ? 'ar' : 'en';
    localStorage.setItem(LANG_KEY, next);
    setLang(next);
  };

  return (
    <div dir={isRTL ? 'rtl' : 'ltr'} className="h-screen flex bg-[#F5F7FA] font-['Poppins',sans-serif] text-[#16274D]">
      <aside className={cx('h-full flex flex-col bg-[#16274D] text-white transition-all shrink-0', collapsed ? 'w-[68px]' : 'w-[248px]')}>
        <div className="h-[64px] flex items-center gap-2 px-4 border-b border-white/10">
          <img src={logo} alt="CareInn" className="h-8 w-auto bg-white rounded-md p-0.5 shrink-0" />
          {!collapsed && (
            <div className="leading-tight min-w-0">
              <div className="text-[13px] font-semibold truncate">{isRTL ? 'الإدارة المركزية' : 'Central Administration'}</div>
              <div className="text-[11px] text-white/60">CareInn</div>
            </div>
          )}
        </div>
        <nav className="flex-1 overflow-y-auto py-3" aria-label="Admin navigation">
          {NAV.map(g => (
            <div key={g.en} className="mb-2">
              {!collapsed && <div className="px-4 pt-2 pb-1 text-[10px] uppercase tracking-wider text-white/45">{isRTL ? g.ar : g.en}</div>}
              {g.items.map(item => {
                const Icon = item.icon;
                const on = item.id === active.id;
                return (
                  <button key={item.id} onClick={() => navigate(`/admin${item.id ? `/${item.id}` : ''}`)}
                    title={collapsed ? (isRTL ? item.ar : item.en) : undefined}
                    aria-current={on ? 'page' : undefined}
                    className={cx('w-full flex items-center gap-3 px-4 py-2 text-[13px] transition-colors text-start',
                      on ? 'bg-[#4EBEE3] text-white' : 'text-white/80 hover:bg-white/10')}>
                    <Icon size={17} className="shrink-0" />
                    {!collapsed && <span className="truncate">{isRTL ? item.ar : item.en}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="border-t border-white/10 p-2 space-y-1">
          <button onClick={() => { window.location.href = '/'; }} className="w-full flex items-center gap-3 px-2 py-2 rounded-md text-[13px] text-white/80 hover:bg-white/10" title="Hospital dashboard">
            <ArrowLeftRight size={16} />{!collapsed && (isRTL ? 'لوحة المستشفى' : 'Hospital dashboard')}
          </button>
          <button onClick={toggleLang} className="w-full flex items-center gap-3 px-2 py-2 rounded-md text-[13px] text-white/80 hover:bg-white/10">
            <Languages size={16} />{!collapsed && (isRTL ? 'English' : 'العربية')}
          </button>
          <button onClick={onLogout} className="w-full flex items-center gap-3 px-2 py-2 rounded-md text-[13px] text-white/80 hover:bg-white/10">
            <LogOut size={16} />{!collapsed && (isRTL ? 'تسجيل الخروج' : 'Log out')}
          </button>
          <button onClick={() => setCollapsed(c => !c)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-full flex items-center justify-center py-1.5 rounded-md text-white/60 hover:bg-white/10">
            {(collapsed !== isRTL) ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0 h-full flex flex-col">
        <header className="h-[48px] shrink-0 bg-white border-b border-gray-200 flex items-center justify-between px-6 text-[12px]">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[#6B7280]">
            <button onClick={() => navigate('/admin')} className="hover:text-[#4EBEE3]">{isRTL ? 'الإدارة المركزية' : 'Central Administration'}</button>
            <span>/</span>
            {inOrg ? (
              <>
                <button onClick={() => navigate('/admin/organizations')} className="hover:text-[#4EBEE3]">{isRTL ? 'المواقع' : 'Sites'}</button>
                <span>/</span>
                <span className="text-[#16274D] font-medium">{isRTL ? 'مساحة الجهة' : 'Organization workspace'}</span>
              </>
            ) : (
              <span className="text-[#16274D] font-medium">{isRTL ? active.ar : active.en}</span>
            )}
          </nav>
          <div className="flex items-center gap-2 text-[#6B7280]">
            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 ring-1 ring-amber-200">{isRTL ? 'بيانات تجريبية' : 'Demo data — no backend connected'}</span>
            <span>{session.email}</span>
            <span className="px-2 py-0.5 rounded-full bg-[#16274D]/5 text-[#16274D]">{ROLE_LABELS[session.role]}</span>
          </div>
        </header>
        <div className="flex-1 min-h-0 flex flex-col">
          {inOrg ? <OrgWorkspace orgId={seg[1]} section={seg[2] ?? 'overview'} /> : active.id === '' ? <HomePage isRTL={isRTL} /> : active.render()}
        </div>
      </main>
    </div>
  );
}
