/**
 * Dashboard home: the site's registered tablets (live status and uploaded usage, src/usage) and what is
 * saved in each configuration page. Hospital logins without tablets yet show sample terminals (usage/sample.tsx).
 */
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity, BedDouble, Building2, Clock, Code, Database, ExternalLink, ImagePlus, Info, Layers, Link2, LogIn, MessageCircle, Monitor,
  MonitorOff, Newspaper, PauseCircle, PlayCircle, RefreshCw, Settings, Sparkles, Tablet, User, Video, type LucideIcon,
} from 'lucide-react';
import { XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from 'recharts';
import { useAdminDb } from '../admin/store/adminStore';
import { isTvType, useSiteDevices } from '../usage/siteDevices';
import { backendOn, currentSiteId, supabase } from '../backend/sync';
import { getConfig, useOsenseConfig, useOsenseLog, useOsensePolling } from '../osense/feed';
import { readIdentitySettings } from '../services/identitySettings';
import { brandOf } from '../services/hospitalBrands';
import { CAREINN_CHANNELS } from '../data/careinnChannels';
import { SITE_NEWS } from '../data/siteNews';
import hospitalProfiles from '../data/hospitalProfiles.json';
import { isOnlineAt } from '../usage/deviceStatus';
import { duration, fetchUsage, useLiveDevices, type LiveDevice, type UsageRow } from '../usage/tablets';
import { useTabletFields } from '../usage/overrides';
import { SampleTag } from '../usage/sample';
import { secondsBySerial } from '../usage/siteUsage';
import { groupNameOf } from '../services/deviceGroups';

// Tooltip Component
const MetricTooltip = ({ text, iconColor = '#637381' }: { text: string, iconColor?: string }) => {
  const [show, setShow] = useState(false);
  
  return (
    <div className="relative inline-block">
      <button
        onMouseEnter={() => setShow(true)}
        onMouseLeave={() => setShow(false)}
        className="ml-1 hover:opacity-80 transition-opacity"
        style={{ color: iconColor }}
      >
        <Info size={14} strokeWidth={2} />
      </button>
      {show && (
        <div className="absolute z-50 bottom-full left-1/2 transform -translate-x-1/2 mb-2 w-64 p-3 bg-white text-[#16274D] text-[13px] rounded-lg shadow-lg border border-gray-200 font-['Poppins',sans-serif] leading-relaxed">
          {text}
          <div className="absolute top-full left-1/2 transform -translate-x-1/2 -mt-px border-4 border-transparent border-t-white" style={{ filter: 'drop-shadow(0 1px 1px rgba(0,0,0,0.1))' }}></div>
        </div>
      )}
    </div>
  );
};

export interface Terminal {
  serial: string; live?: LiveDevice; firstSeen?: string; online: boolean; activated: boolean; room: string; group: string;
}

/** The site's registered tablets with their live status. Also used by the performance page. */
export function useTerminals() {
  const site = currentSiteId();
  const { devices, now, ready } = useLiveDevices();
  const siteDevices = useSiteDevices(site);
  const fields = useTabletFields();
  const adminDb = useAdminDb();
  const terminals = useMemo<Terminal[]>(() => {
    const registered = siteDevices.filter(d => d.registered && !isTvType(d.type));
    return [...new Set([...devices.map(d => d.serial), ...registered.map(r => r.serial)])].sort().map(serial => {
      const live = devices.find(d => d.serial === serial);
      const f = fields[serial];
      return {
        serial, live, firstSeen: registered.find(r => r.serial === serial)?.registry?.first_seen, 
        online: isOnlineAt([live?.last_seen, ...(siteDevices.find(d => d.serial === serial)?.beats ?? [])], now),
        activated: f?.isActive ?? true, room: f?.roomNo || live?.room || '', group: groupNameOf(adminDb, site, f?.group),
      };
    });
  }, [devices, siteDevices, fields, now, adminDb, site]);
  const lastSync = devices.reduce<string | null>((m, d) => d.last_usage_upload && (!m || d.last_usage_upload > m) ? d.last_usage_upload : m, null);
  const online = terminals.filter(t => t.online);
  return {
    site, terminals, lastSync, loading: backendOn && !ready,
    counts: {
      total: terminals.length, connected: online.length, disconnected: terminals.length - online.length,
      activated: terminals.filter(t => t.activated).length,
      inUse: online.filter(t => t.live?.state === 'active').length, idle: online.filter(t => t.live?.state === 'standby').length,
    },
    connectivity: terminals.length ? `${Math.round(online.length / terminals.length * 100)}%` : '—',
  };
}

/** Usage uploaded since a date, loaded again after each upload. rows is null while loading. */
export function useSiteUsage(since: Date, lastSync: string | null) {
  const [rows, setRows] = useState<UsageRow[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { setRows(null); setError(''); }, [since]);
  useEffect(() => {
    let alive = true;
    // Several tablets upload within moments of each other: load once they settle.
    const t = setTimeout(() => {
      fetchUsage(since).then(r => { if (alive) { setRows(r); setError(''); } }, e => { if (alive) setError(e instanceof Error ? e.message : String(e)); });
    }, lastSync ? 400 : 0);
    return () => { alive = false; clearTimeout(t); };
  }, [since, lastSync]);
  return { rows, error };
}

/** Midnight, a number of days ago. */
export const daysAgo = (n: number) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - n); return d; };

/** How many items a configuration page has saved. */
const savedCount = (key: string): number => { try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return Array.isArray(v) ? v.length : startingCount(key); } catch { return 0; } };
/** What a site with its own look starts with, until its page is first opened and saves it. */
function startingCount(key: string): number {
  const site = localStorage.getItem('careinn-hospital-id') || '';
  if (!brandOf(site).dashboard) return 0;
  if (key === 'careinn_news_feeds') return SITE_NEWS[site]?.length ?? 0;
  if (key === 'careinn_channels') return CAREINN_CHANNELS.length;
  if (key === 'careinn_profile_content') return (hospitalProfiles as Record<string, { categories: unknown[] }>)[site]?.categories.length ?? 0;
  return 0;
}
const CONFIGURATIONS = [
  { id: 'wallpaper', title: 'Wallpaper', icon: ImagePlus, key: 'careinn_wallpapers', navKey: 'wallpaper-library' },
  { id: 'welcome', title: 'Welcome Note', icon: MessageCircle, key: 'careinn_welcome_notes', navKey: 'greeting-message' },
  { id: 'newsfeed', title: 'News Feed', icon: Newspaper, key: 'careinn_news_feeds', navKey: 'news-feed' },
  { id: 'content-library', title: 'Assets Hub', icon: Database, key: 'content-library-assets', navKey: 'content-library' },
  { id: 'channels', title: 'Channels', icon: Monitor, key: 'careinn_channels', navKey: 'channels' },
  { id: 'hospital-profile', title: 'Hospital Profile', icon: Building2, key: 'careinn_profile_content', navKey: 'hospital-profile' },
];

/** O-sense feed, the site's one live integration. */
export function useIntegrationStatus(): { configured: boolean; text: string } {
  useOsensePolling();
  useOsenseConfig();
  const log = useOsenseLog();
  if (!getConfig().apiKey) return { configured: false, text: 'Not set up' };
  return { configured: true, text: log.error ? 'Not working' : log.checkedAt ? 'Connected' : 'Checking…' };
}
export function useConfigurations() {
  const integration = useIntegrationStatus();
  const items: { id: string; title: string; icon: LucideIcon; navKey: string; configured: boolean; detail: string }[] = [
    ...CONFIGURATIONS.map(c => { const n = savedCount(c.key); return { ...c, configured: n > 0, detail: `${n} item${n !== 1 ? 's' : ''}` }; }),
    { id: 'his-integration', title: 'HIS Integration', icon: Layers, navKey: 'his-integration', configured: integration.configured, detail: `O-sense: ${integration.text.toLowerCase()}` },
  ];
  return { items, integration, summary: `${items.filter(c => c.configured).length} of ${items.length}` };
}

interface Event { at: string; text: string; icon: LucideIcon }
/** The latest thing of each kind every tablet reported, newest first. */
function recentEvents(terminals: Terminal[]): Event[] {
  const out: Event[] = [];
  terminals.forEach(t => {
    const name = t.room ? `Room ${t.room} (${t.serial})` : t.serial;
    const add = (at: string | null | undefined, text: string, icon: LucideIcon) => { if (at) out.push({ at, text: `${name} ${text}`, icon }); };
    add(t.firstSeen, 'was seen for the first time', Tablet);
    add(t.live?.last_usage_upload, 'uploaded its usage', RefreshCw);
    if (t.live?.admitted) add(t.live.admitted_at, 'had a patient admitted', BedDouble);
    add(t.live?.first_login_at, 'had its first patient login', LogIn);
    if (t.live && !t.online) add(t.live.last_seen, 'went offline', MonitorOff);
  });
  return out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);
}
const when = (iso: string | null | undefined) => iso ? new Date(iso).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';

/** Time in use on each of the last 7 days, all tablets together. Use that runs past midnight is split between the days. */
function byDay(rows: UsageRow[]) {
  return Array.from({ length: 7 }, (_, i) => {
    const from = daysAgo(6 - i).getTime(), to = daysAgo(5 - i).getTime();
    const day = rows.filter(r => new Date(r.started_at).getTime() < to && new Date(r.ended_at).getTime() > from).map(r => ({
      ...r,
      started_at: new Date(Math.max(from, new Date(r.started_at).getTime())).toISOString(),
      ended_at: new Date(Math.min(to, new Date(r.ended_at).getTime())).toISOString(),
    }));
    return { day: new Date(from).toLocaleDateString([], { weekday: 'short' }), seconds: Object.values(secondsBySerial(day)).reduce((n, x) => n + x, 0) };
  });
}

interface DashboardHomeProps {
  onNavigate?: (page: string, filters?: { connection?: string; status?: string }) => void;
}

export default function DashboardHome({ onNavigate }: DashboardHomeProps) {
  const { site, terminals, lastSync, loading, counts, connectivity } = useTerminals();
  const org = useAdminDb().organizations.find(o => o.id === site);
  const identity = useMemo(readIdentitySettings, []);
  const { items: configurations, integration, summary } = useConfigurations();
  const [configFilter, setConfigFilter] = useState<'all' | 'pending' | 'configured'>('all');

  const since = useMemo(() => daysAgo(6), []);
  const { rows, error } = useSiteUsage(since, lastSync);
  const days = useMemo(() => byDay(rows ?? []), [rows]);
  const longest = Math.max(...days.map(d => d.seconds));
  const unit = longest < 7200 ? { name: 'minutes', sec: 60 } : { name: 'hours', sec: 3600 };

  const activity = useMemo(() => recentEvents(terminals), [terminals]);
  const versions = [...new Set(terminals.map(t => t.live?.app_version).filter(Boolean))].sort().join(', ');
  const user = useMemo(() => { try { return JSON.parse(localStorage.getItem('careinn-user-info') || '{}').name || 'Admin'; } catch { return 'Admin'; } }, []);
  const [lastLogin, setLastLogin] = useState<string>();
  useEffect(() => { if (backendOn) void supabase().auth.getSession().then(({ data }) => setLastLogin(data.session?.user.last_sign_in_at)); }, []);
  const n = (v: number | string) => loading ? '…' : v;

  return (
    <div className="h-full overflow-auto px-2 md:px-3 lg:px-4 xl:px-5 py-2 md:py-2.5 lg:py-3 gap-2 md:gap-2.5 lg:gap-3 flex flex-col">
      {/* Row 1: Hospital Header Card + Welcome Card */}
      <div className="grid gap-2 md:gap-2.5 lg:gap-3 grid-cols-1 xl:grid-cols-[1fr_28.5%] items-start">
        {/* Left Column: Hospital Card */}
        <div className="flex flex-col gap-2 md:gap-2.5 lg:gap-3 h-full order-2 xl:order-1">
          {/* Hospital Header Card with Metrics - Compact */}
          <motion.div 
            className="relative bg-white rounded-lg border border-gray-200 shadow-sm p-3 md:p-3.5 lg:p-4 overflow-hidden flex flex-col gap-2 md:gap-2.5 lg:gap-3 h-full" 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
          >
            {/* Hospital Info Section */}
            <div className="flex items-center gap-2 md:gap-2.5">
              {/* Hospital Logo */}
              <div className="shrink-0">
                <div className="w-10 h-10 md:w-11 md:h-11 lg:w-12 lg:h-12 rounded-lg bg-white flex items-center justify-center shadow-md border border-[#4EBEE3]/20 hover:shadow-lg transition-all duration-300 hover:scale-105 p-1">
                  {identity.logo
                    ? <img src={identity.logo} alt="" className="w-full h-full object-contain" />
                    : <Building2 size={20} className="text-[#4EBEE3]" />}
                </div>
              </div>

              {/* Hospital Name */}
              <div className="flex-1">
                <h2 className="text-[13px] md:text-[14px] lg:text-[15px] font-semibold text-[#16274D] font-['Poppins',sans-serif] mb-0.5">
                  {org?.name ?? site}<SampleTag />
                </h2>
                <p className="text-[10px] md:text-[10.5px] lg:text-[11px] text-[#6B7280] font-['Poppins',sans-serif]">
                  {org?.city}
                </p>
              </div>
            </div>

            {/* Metrics Grid - System Health + 6 Terminal Cards */}
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_2fr] gap-2 md:gap-2.5 lg:gap-3 items-stretch">
              {/* System Health - Left Side */}
              <div className="bg-[#16274D] rounded-lg shadow-sm border border-[#16274D] flex">
                <div className="px-3 md:px-3.5 lg:px-4 py-2 md:py-2.5 lg:py-3 h-full flex flex-col w-full">
                  {/* Header */}
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center">
                      <h3 className="text-[11px] md:text-[12px] lg:text-[13px] font-semibold text-white font-['Poppins',sans-serif] whitespace-nowrap">
                        System Health
                      </h3>
                      <MetricTooltip text="Share of the registered terminals that are connected now." iconColor="rgba(255,255,255,0.7)" />
                    </div>
                    <div className="flex items-center justify-center w-[28px] h-[28px] md:w-[30px] md:h-[30px] lg:w-[32px] lg:h-[32px] rounded-lg bg-white/10">
                      <Activity size={13} className="md:w-[14px] md:h-[14px] lg:w-4 lg:h-4 text-white" />
                    </div>
                  </div>
                  
                  {/* Overall Health Score */}
                  <div className="mb-1.5 md:mb-2">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-[20px] md:text-[22px] lg:text-[24px] font-semibold font-['Poppins',sans-serif] text-white">
                        {n(connectivity)}
                      </span>
                      <span className="text-[9px] md:text-[9.5px] lg:text-[10px] font-medium text-white/60 font-['Poppins',sans-serif]">Terminals connected</span>
                    </div>
                  </div>

                  {/* Sub-metrics */}
                  <div className="space-y-1 md:space-y-1.5 flex-1 flex flex-col justify-evenly">
                    {/* System Configurations */}
                    <div className="flex items-center justify-between w-full">
                      <div className="flex items-center gap-1 md:gap-1.5">
                        <Settings size={10} className="md:w-[10.5px] md:h-[10.5px] lg:w-[11px] lg:h-[11px] text-white/50 shrink-0" strokeWidth={2} />
                        <div className="flex items-center gap-0.5 min-w-0">
                          <span className="text-[8.5px] md:text-[9px] lg:text-[9.5px] font-medium text-white/70 font-['Poppins',sans-serif] whitespace-nowrap truncate">System Configurations</span>
                          <MetricTooltip text="Configuration pages below that have something saved." iconColor="rgba(255,255,255,0.5)" />
                        </div>
                      </div>
                      <span className="text-[10px] md:text-[10.5px] lg:text-[11px] font-semibold text-white font-['Poppins',sans-serif] text-right tabular-nums ml-2 shrink-0">{summary}</span>
                    </div>

                    {/* Last usage sync */}
                    <div className="flex items-center justify-between w-full">
                      <div className="flex items-center gap-1 md:gap-1.5">
                        <Clock size={10} className="md:w-[10.5px] md:h-[10.5px] lg:w-[11px] lg:h-[11px] text-white/50 shrink-0" strokeWidth={2} />
                        <div className="flex items-center gap-0.5 min-w-0">
                          <span className="text-[8.5px] md:text-[9px] lg:text-[9.5px] font-medium text-white/70 font-['Poppins',sans-serif] whitespace-nowrap truncate">Last Usage Sync</span>
                          <MetricTooltip text="Terminals upload their usage every day at 2:00 PM, and when Sync now is pressed in Analytics." iconColor="rgba(255,255,255,0.5)" />
                        </div>
                      </div>
                      <span className="text-[10px] md:text-[10.5px] lg:text-[11px] font-semibold text-white font-['Poppins',sans-serif] text-right tabular-nums ml-2 shrink-0">{n(when(lastSync))}</span>
                    </div>

                    {/* Integration Status */}
                    <div className="flex items-center justify-between w-full">
                      <div className="flex items-center gap-1 md:gap-1.5">
                        <Link2 size={10} className="md:w-[10.5px] md:h-[10.5px] lg:w-[11px] lg:h-[11px] text-white/50 shrink-0" strokeWidth={2} />
                        <div className="flex items-center gap-0.5 min-w-0">
                          <span className="text-[8.5px] md:text-[9px] lg:text-[9.5px] font-medium text-white/70 font-['Poppins',sans-serif] whitespace-nowrap truncate">Integration Status</span>
                          <MetricTooltip text="The O-sense patient feed, checked every 30 seconds while this page is open." iconColor="rgba(255,255,255,0.5)" />
                        </div>
                      </div>
                      <span className="text-[10px] md:text-[10.5px] lg:text-[11px] font-semibold text-white font-['Poppins',sans-serif] text-right tabular-nums ml-2 shrink-0">{integration.text}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Metrics Cards - Right Side - 2 Rows x 3 Columns */}
              <div className="grid grid-cols-2 md:grid-cols-3 gap-1.5 md:gap-2 lg:gap-2.5 grid-rows-2 items-stretch">
                {/* Total Terminals */}
                <div 
                  onClick={() => onNavigate?.('careinn')}
                  className="bg-[#F9FAFB] rounded-lg border border-gray-100 hover:border-[#4EBEE3] hover:shadow-md transition-all duration-200 cursor-pointer"
                >
                  <div className="flex flex-col px-2 md:px-2.5 lg:px-3 py-2 md:py-2.5 lg:py-3 h-full">
                    <div className="flex items-center justify-center w-[28px] h-[28px] md:w-[30px] md:h-[30px] lg:w-[32px] lg:h-[32px] rounded-lg bg-[#4EBEE3]/10 mb-1.5 md:mb-2">
                      <Tablet size={13} className="md:w-[14px] md:h-[14px] lg:w-4 lg:h-4 text-[#4EBEE3] rotate-90" />
                    </div>
                    <div className="flex items-center gap-0.5 mb-0.5">
                      <div className="text-[9px] md:text-[9.5px] lg:text-[10px] font-medium text-[#637381] font-['Poppins',sans-serif]">Total Terminals</div>
                      <MetricTooltip text="Total number of patient terminals registered in the system." />
                    </div>
                    <div className="text-[18px] md:text-[20px] lg:text-[22px] font-semibold text-[#16274D] font-['Poppins',sans-serif] leading-none">{n(counts.total)}</div>
                  </div>
                </div>

                {/* Connected */}
                <div 
                  onClick={() => onNavigate?.('careinn', { connection: 'connected' })}
                  className="bg-[#F9FAFB] rounded-lg border border-gray-100 hover:border-[#4EBEE3] hover:shadow-md transition-all duration-200 cursor-pointer"
                >
                  <div className="flex flex-col px-2 md:px-2.5 lg:px-3 py-2 md:py-2.5 lg:py-3 h-full">
                    <div className="flex items-center justify-center w-[28px] h-[28px] md:w-[30px] md:h-[30px] lg:w-[32px] lg:h-[32px] rounded-lg bg-[#4EBEE3]/10 mb-1.5 md:mb-2">
                      <Monitor size={13} className="md:w-[14px] md:h-[14px] lg:w-4 lg:h-4 text-[#4EBEE3]" />
                    </div>
                    <div className="flex items-center gap-0.5 mb-0.5">
                      <div className="text-[9px] md:text-[9.5px] lg:text-[10px] font-medium text-[#637381] font-['Poppins',sans-serif]">Connected</div>
                      <MetricTooltip text="Terminals that reported to the server in the last 2.5 minutes." />
                    </div>
                    <div className="text-[18px] md:text-[20px] lg:text-[22px] font-semibold text-[#16274D] font-['Poppins',sans-serif] leading-none">{n(counts.connected)}</div>
                  </div>
                </div>

                {/* Disconnected */}
                <div 
                  onClick={() => onNavigate?.('careinn', { connection: 'disconnected' })}
                  className="bg-[#F9FAFB] rounded-lg border border-gray-100 hover:border-[#4EBEE3] hover:shadow-md transition-all duration-200 cursor-pointer"
                >
                  <div className="flex flex-col px-2 md:px-2.5 lg:px-3 py-2 md:py-2.5 lg:py-3 h-full">
                    <div className="flex items-center justify-center w-[28px] h-[28px] md:w-[30px] md:h-[30px] lg:w-[32px] lg:h-[32px] rounded-lg bg-[#4EBEE3]/10 mb-1.5 md:mb-2">
                      <MonitorOff size={13} className="md:w-[14px] md:h-[14px] lg:w-4 lg:h-4 text-[#4EBEE3]" />
                    </div>
                    <div className="flex items-center gap-0.5 mb-0.5">
                      <div className="text-[9px] md:text-[9.5px] lg:text-[10px] font-medium text-[#637381] font-['Poppins',sans-serif]">Disconnected</div>
                      <MetricTooltip text="Registered terminals that are not reporting to the server." />
                    </div>
                    <div className="text-[18px] md:text-[20px] lg:text-[22px] font-semibold text-[#16274D] font-['Poppins',sans-serif] leading-none">{n(counts.disconnected)}</div>
                  </div>
                </div>

                {/* Activated */}
                <div 
                  onClick={() => onNavigate?.('careinn', { status: 'active' })}
                  className="bg-[#F9FAFB] rounded-lg border border-gray-100 hover:border-[#4EBEE3] hover:shadow-md transition-all duration-200 cursor-pointer"
                >
                  <div className="flex flex-col px-2 md:px-2.5 lg:px-3 py-2 md:py-2.5 lg:py-3 h-full">
                    <div className="flex items-center justify-center w-[28px] h-[28px] md:w-[30px] md:h-[30px] lg:w-[32px] lg:h-[32px] rounded-lg bg-[#4EBEE3]/10 mb-1.5 md:mb-2">
                      <Tablet size={13} className="md:w-[14px] md:h-[14px] lg:w-4 lg:h-4 text-[#4EBEE3] rotate-90" />
                    </div>
                    <div className="flex items-center gap-0.5 mb-0.5">
                      <div className="text-[9px] md:text-[9.5px] lg:text-[10px] font-medium text-[#637381] font-['Poppins',sans-serif]">Activated</div>
                      <MetricTooltip text="Terminals set to Active in CareInn15." />
                    </div>
                    <div className="text-[18px] md:text-[20px] lg:text-[22px] font-semibold text-[#16274D] font-['Poppins',sans-serif] leading-none">{n(counts.activated)}</div>
                  </div>
                </div>

                {/* In-Use */}
                <div className="bg-[#F9FAFB] rounded-lg border border-gray-100 hover:border-gray-200 transition-colors duration-200">
                  <div className="flex flex-col px-2 md:px-2.5 lg:px-3 py-2 md:py-2.5 lg:py-3 h-full">
                    <div className="flex items-center justify-center w-[28px] h-[28px] md:w-[30px] md:h-[30px] lg:w-[32px] lg:h-[32px] rounded-lg bg-[#4EBEE3]/10 mb-1.5 md:mb-2">
                      <PlayCircle size={13} className="md:w-[14px] md:h-[14px] lg:w-4 lg:h-4 text-[#4EBEE3]" />
                    </div>
                    <div className="flex items-center gap-0.5 mb-0.5">
                      <div className="text-[9px] md:text-[9.5px] lg:text-[10px] font-medium text-[#637381] font-['Poppins',sans-serif]">In-Use</div>
                      <MetricTooltip text="Connected terminals whose screen is in use now." />
                    </div>
                    <div className="text-[18px] md:text-[20px] lg:text-[22px] font-semibold text-[#16274D] font-['Poppins',sans-serif] leading-none">{n(counts.inUse)}</div>
                  </div>
                </div>

                {/* Idle */}
                <div className="bg-[#F9FAFB] rounded-lg border border-gray-100 hover:border-gray-200 transition-colors duration-200">
                  <div className="flex flex-col px-2 md:px-2.5 lg:px-3 py-2 md:py-2.5 lg:py-3 h-full">
                    <div className="flex items-center justify-center w-[28px] h-[28px] md:w-[30px] md:h-[30px] lg:w-[32px] lg:h-[32px] rounded-lg bg-[#4EBEE3]/10 mb-1.5 md:mb-2">
                      <PauseCircle size={13} className="md:w-[14px] md:h-[14px] lg:w-4 lg:h-4 text-[#4EBEE3]" />
                    </div>
                    <div className="flex items-center gap-0.5 mb-0.5">
                      <div className="text-[9px] md:text-[9.5px] lg:text-[10px] font-medium text-[#637381] font-['Poppins',sans-serif]">Idle</div>
                      <MetricTooltip text="Connected terminals that are on standby now." />
                    </div>
                    <div className="text-[18px] md:text-[20px] lg:text-[22px] font-semibold text-[#16274D] font-['Poppins',sans-serif] leading-none">{n(counts.idle)}</div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>


        </div>

        {/* Right Column Row 1: Welcome Card + Time in Use */}
        <div className="flex flex-col gap-2 md:gap-2.5 lg:gap-3 h-full order-1 xl:order-2">
          {/* Welcome Card - FIXED HEIGHT */}
          <motion.div 
            className="relative rounded-lg overflow-hidden shadow-sm" 
            style={{ minHeight: '120px', maxHeight: '140px' }}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
          >
            {/* Background Image */}
            <div 
              className="absolute inset-0 bg-cover bg-center bg-[#16274D]"
              style={{ 
                backgroundImage: identity.hospitalImage ? `url(${identity.hospitalImage})` : undefined
              }}
            ></div>
            
            {/* Gradient Overlay - Left to Right */}
            <div className="absolute inset-0 bg-gradient-to-r from-gray-400/90 via-gray-300/70 to-transparent"></div>
            
            {/* Bottom Gradient Fade */}
            <div className="absolute inset-0 bg-gradient-to-b from-transparent from-30% to-gray-500/60"></div>
            
            <div className="relative z-10 p-3 md:p-3.5 lg:p-4 flex flex-col justify-between h-full">
              <div className="flex flex-col gap-1 md:gap-1.5">
                <p className="text-[8.5px] md:text-[9px] text-white font-['Poppins',sans-serif] tracking-wide">
                  {new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                </p>
                <div className="flex items-center gap-1 md:gap-1.5">
                  <User size={13} className="md:w-[14px] md:h-[14px] text-white" strokeWidth={2.5} />
                  <h2 className="text-[12px] md:text-[13px] lg:text-[14px] font-semibold text-white font-['Poppins',sans-serif]">
                    Welcome back, {user}
                  </h2>
                </div>
                <div className="flex flex-col gap-0.5">
                  <p className="text-[8px] md:text-[8.5px] text-white/80 font-['Poppins',sans-serif] flex items-center gap-1">
                    <Clock size={9} className="md:w-[9.5px] md:h-[9.5px] text-white/80" strokeWidth={2} />
                    Last login: {when(lastLogin)}
                  </p>
                  <p className="text-[8px] md:text-[8.5px] text-white/80 font-['Poppins',sans-serif] flex items-center gap-1">
                    <Code size={9} className="md:w-[9.5px] md:h-[9.5px] text-white/80" strokeWidth={2} />
                    Terminal App Version: {versions || '—'}
                  </p>
                </div>
              </div>
              <div className="mt-2">
                <button 
                  onClick={() => onNavigate?.('analytics')}
                  className="bg-[#4EBEE3] text-white px-3 py-1.5 rounded-lg hover:bg-[#3DA5CA] transition-all shadow-md hover:shadow-lg text-[10px] md:text-[10.5px] font-medium font-['Poppins',sans-serif]"
                >
                  View Analytics
                </button>
              </div>
            </div>
          </motion.div>

          {/* Time in Use */}
          <motion.div 
            className="bg-white rounded-lg border border-gray-200 shadow-sm p-3 md:p-3.5 lg:p-4 flex-1 flex flex-col min-h-[160px]"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.25 }}
          >
            <div className="flex items-center justify-between mb-1.5 md:mb-2">
              <h3 className="text-[11px] md:text-[12px] lg:text-[13px] font-semibold text-[#16274D] font-['Poppins',sans-serif] flex items-center gap-1.5">
                <Clock size={11} className="md:w-3 md:h-3 text-[#4EBEE3]" strokeWidth={2} />
                Time in Use, Last 7 Days
                {longest > 0 && <span className="text-[9px] md:text-[10px] font-normal text-[#6B7280]">{unit.name}</span>}
              </h3>
            </div>
            <div className="w-full h-[140px] min-h-[140px]">
              {error || !rows || !longest ? (
                <div className={`h-full flex items-center justify-center text-center text-[11px] font-['Poppins',sans-serif] ${error ? 'text-[#DC2626]' : 'text-[#6B7280]'}`}>
                  {error ? `Could not load usage: ${error}` : rows ? 'No usage in the last 7 days' : 'Loading…'}
                </div>
              ) : (
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={140}>
                <LineChart data={days.map(d => ({ day: d.day, value: d.seconds / unit.sec }))} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis 
                    dataKey="day" 
                    tick={{ fill: '#6B7280', fontSize: 9, fontFamily: 'Poppins' }}
                    tickLine={false}
                    axisLine={{ stroke: '#e5e7eb' }}
                    height={20}
                  />
                  <YAxis 
                    tick={{ fill: '#6B7280', fontSize: 9, fontFamily: 'Poppins' }}
                    tickLine={false}
                    axisLine={{ stroke: '#e5e7eb' }}
                  />
                  <Tooltip formatter={(v: number) => [duration(v * unit.sec), 'Time in use']} contentStyle={{ fontSize: 11, fontFamily: 'Poppins', borderRadius: 8 }} />
                  <Line 
                    type="monotone" 
                    dataKey="value" 
                    stroke="#4EBEE3" 
                    strokeWidth={2}
                    dot={{ fill: '#4EBEE3', r: 3 }}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
              )}
            </div>
          </motion.div>
        </div>

      </div>

      {/* Row 2: System Configurations + Quick Links */}
      <div className="grid gap-2 md:gap-2.5 lg:gap-3 grid-cols-1 xl:grid-cols-[1fr_28.5%] items-start">
        {/* System Configurations */}
        <motion.div 
          className="bg-white rounded-lg border border-gray-200 shadow-sm p-3 md:p-3.5 lg:p-4" 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
        >
        <div className="flex items-center justify-between mb-2 md:mb-2.5">
          <h3 className="text-[11px] md:text-[12px] lg:text-[13px] font-semibold text-[#16274D] font-['Poppins',sans-serif] flex items-center gap-1 md:gap-1.5">
            <Settings size={11} className="md:w-3 md:h-3 text-[#4EBEE3]" strokeWidth={2} />
            System Configurations
          </h3>
          <select
              value={configFilter}
              onChange={(e) => setConfigFilter(e.target.value as 'all' | 'pending' | 'configured')}
              className="text-[10px] md:text-[10.5px] font-['Poppins',sans-serif] text-[#16274D] bg-white border border-gray-200 rounded-lg px-2 md:px-2.5 py-1 md:py-1.5 pr-6 cursor-pointer focus:outline-none focus:border-[#4EBEE3] transition-all appearance-none"
              style={{
                backgroundImage: `url("data:image/svg+xml,%3Csvg width='12' height='8' viewBox='0 0 12 8' fill='none' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M1 1.5L6 6.5L11 1.5' stroke='%23666' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`,
                backgroundRepeat: 'no-repeat',
                backgroundPosition: 'right 0.5rem center',
                backgroundSize: '10px'
              }}
            >
              <option value="all">All</option>
              <option value="pending">Pending</option>
              <option value="configured">Configured</option>
          </select>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-1.5 md:gap-2 lg:gap-2.5">
          {configurations
            .filter(config => configFilter === 'all' || config.configured === (configFilter === 'configured'))
            .map((config) => {
            const IconComponent = config.icon;
            
            return (
              <button
                key={config.id}
                onClick={() => onNavigate?.(config.navKey)}
                className="bg-[#F8FAFC] rounded-lg border border-gray-200 p-2 md:p-2.5 hover:border-[#4ebee3]/40 hover:shadow-md transition-all duration-200 text-left group h-full flex flex-col"
              >
                <div className="flex items-start justify-between mb-2 w-full">
                  {/* Icon */}
                  <div className="shrink-0 p-1.5 bg-[#4EBEE3]/10 rounded-lg group-hover:bg-[#4EBEE3]/20 transition-colors">
                    <IconComponent size={14} className="text-[#4ebee3]" strokeWidth={2} />
                  </div>
                  
                  {/* Status Badge */}
                  <div className={`shrink-0 px-1.5 py-0.5 rounded-full text-[8px] md:text-[8.5px] font-medium font-['Poppins',sans-serif] ${
                    !config.configured
                      ? 'bg-orange-50 text-orange-600 border border-orange-200' 
                      : 'bg-green-50 text-green-600 border border-green-200'
                  }`}>
                    {config.configured ? 'Configured' : 'Pending'}
                  </div>
                </div>
                
                {/* Content */}
                <div className="flex-1">
                  <div className="text-[11px] md:text-[11.5px] font-semibold text-[#16274D] font-['Poppins',sans-serif] mb-0.5 line-clamp-2">
                    {config.title}
                  </div>
                  <div className="text-[9px] md:text-[9.5px] text-[#6B7280] font-['Poppins',sans-serif]">
                    {config.detail}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </motion.div>

      {/* Quick Links */}
      <motion.div 
        className="bg-white rounded-lg border border-gray-200 shadow-sm p-3 md:p-3.5 lg:p-4 flex flex-col" 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.35 }}
      >
        <h3 className="text-[11px] md:text-[12px] lg:text-[13px] font-semibold text-[#16274D] font-['Poppins',sans-serif] mb-2 md:mb-2.5">
          Quick Links
        </h3>
        <div className="grid grid-cols-1 gap-1.5 md:gap-2">
          {/* CareConnect */}
          <a
            href="#"
            target="_blank"
            rel="noopener noreferrer"
            className="bg-white border border-gray-200 rounded-lg p-2 md:p-2.5 hover:border-[#4EBEE3] hover:shadow-md transition-all duration-200 group text-left block"
          >
            <div className="flex items-center gap-2 md:gap-2.5">
              <div className="p-1.5 bg-[#4EBEE3]/10 rounded-lg group-hover:bg-[#4EBEE3]/20 transition-colors">
                <Video size={13} strokeWidth={2} className="text-[#4EBEE3]" />
              </div>
              <div className="flex-1">
                <div className="text-[10.5px] md:text-[11px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">
                  CareConnect
                </div>
              </div>
              <ExternalLink size={11} strokeWidth={2} className="text-[#6B7280] group-hover:text-[#4EBEE3] transition-colors" />
            </div>
          </a>

          {/* CareSuite */}
          <a
            href="#"
            target="_blank"
            rel="noopener noreferrer"
            className="bg-white border border-gray-200 rounded-lg p-2 md:p-2.5 hover:border-[#4EBEE3] hover:shadow-md transition-all duration-200 group text-left block"
          >
            <div className="flex items-center gap-2 md:gap-2.5">
              <div className="p-1.5 bg-[#4EBEE3]/10 rounded-lg group-hover:bg-[#4EBEE3]/20 transition-colors">
                <Sparkles size={13} strokeWidth={2} className="text-[#4EBEE3]" />
              </div>
              <div className="flex-1">
                <div className="text-[10.5px] md:text-[11px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">
                  CareSuite
                </div>
              </div>
              <ExternalLink size={11} strokeWidth={2} className="text-[#6B7280] group-hover:text-[#4EBEE3] transition-colors" />
            </div>
          </a>

          {/* Nurse Station */}
          <a
            href="#"
            target="_blank"
            rel="noopener noreferrer"
            className="bg-white border border-gray-200 rounded-lg p-2 md:p-2.5 hover:border-[#4EBEE3] hover:shadow-md transition-all duration-200 group text-left block"
          >
            <div className="flex items-center gap-2 md:gap-2.5">
              <div className="p-1.5 bg-[#4EBEE3]/10 rounded-lg group-hover:bg-[#4EBEE3]/20 transition-colors">
                <Monitor size={13} strokeWidth={2} className="text-[#4EBEE3]" />
              </div>
              <div className="flex-1">
                <div className="text-[10.5px] md:text-[11px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">
                  Nurse Station
                </div>
              </div>
              <ExternalLink size={11} strokeWidth={2} className="text-[#6B7280] group-hover:text-[#4EBEE3] transition-colors" />
            </div>
          </a>

          {/* Get Support */}
          <a
            href="https://careinn.freshdesk.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="bg-white border border-gray-200 rounded-lg p-2 md:p-2.5 hover:border-[#4EBEE3] hover:shadow-md transition-all duration-200 group text-left block"
          >
            <div className="flex items-center gap-2 md:gap-2.5">
              <div className="p-1.5 bg-[#4EBEE3]/10 rounded-lg group-hover:bg-[#4EBEE3]/20 transition-colors">
                <MessageCircle size={13} strokeWidth={2} className="text-[#4EBEE3]" />
              </div>
              <div className="flex-1">
                <div className="text-[10.5px] md:text-[11px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">
                  Get Support
                </div>
              </div>
              <ExternalLink size={11} strokeWidth={2} className="text-[#6B7280] group-hover:text-[#4EBEE3] transition-colors" />
            </div>
          </a>
        </div>
      </motion.div>
    </div>

    {/* Row 3: Recent Activity (Full Width) */}
    <motion.div 
      className="bg-white rounded-lg border border-gray-200 shadow-sm p-3 md:p-3.5 lg:p-4"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.25, 0.1, 0.25, 1], delay: 0.4 }}
        >
          <div className="flex items-center justify-between mb-2 md:mb-2.5">
            <h3 className="text-[11px] md:text-[12px] lg:text-[13px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">
              Recent Activity
            </h3>
          </div>
          
          <div className="space-y-1.5">
            {!activity.length && <p className="py-4 text-center text-[11px] text-[#6B7280] font-['Poppins',sans-serif]">{loading ? 'Loading…' : 'No terminal activity yet'}</p>}
            {activity.map((event, index) => {
              const IconComponent = event.icon;
              return (
                <div 
                  key={index} 
                  className="flex items-center justify-between p-2 md:p-2.5 rounded-lg hover:bg-[#F8FAFC] transition-colors border border-transparent hover:border-gray-100"
                >
                  <div className="flex items-center gap-2 md:gap-2.5">
                    <div className="w-6 h-6 md:w-7 md:h-7 bg-[#4EBEE3]/10 rounded-lg flex items-center justify-center">
                      <IconComponent size={12} className="text-[#4EBEE3]" />
                    </div>
                    <div>
                      <p className="text-[10.5px] md:text-[11px] font-medium text-[#16274D] font-['Poppins',sans-serif]">
                        {event.text}
                      </p>
                    </div>
                  </div>
                  <span className="text-[9px] md:text-[9.5px] text-[#6B7280] font-['Poppins',sans-serif] whitespace-nowrap">
                    {when(event.at)}
                  </span>
                </div>
              );
            })}
          </div>
        </motion.div>
    </div>
  );
}
