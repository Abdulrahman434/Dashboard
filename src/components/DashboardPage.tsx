/**
 * Performance: the same real data as the Dashboard home and Analytics (src/usage), for the site's registered
 * tablets. Hospital logins without tablets yet show sample terminals (usage/sample.tsx).
 */
import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity, CheckCircle2, Clock, Download, Info, LayoutGrid, Link2, Monitor, MonitorOff, PlayCircle, Settings, Tablet,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { duration, type UsageRow } from '../usage/tablets';
import { items, secondsBySerial } from '../usage/siteUsage';
import { SampleTag } from '../usage/sample';
import { daysAgo, useConfigurations, useSiteUsage, useTerminals } from './DashboardHome';

const RANGES = { 'Today': 0, 'Last 30 days': 30, 'Last Quarter': 90, 'Last Year': 365 } as const;
type TimeRange = keyof typeof RANGES;
const ALL = 'All';
const KIND: Record<UsageRow['kind'], { type: string; color: string }> = {
  app: { type: 'App', color: '#637381' }, module: { type: 'Screen', color: 'var(--brand-main, #4EBEE3)' },
  channel: { type: 'Channel', color: 'var(--brand-fill, #16274D)' }, pdf: { type: 'Document', color: '#637381' },
};
const total = (rows: UsageRow[]) => Object.values(secondsBySerial(rows)).reduce((n, s) => n + s, 0);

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
        <Info size={11} strokeWidth={2} />
      </button>
      {show && (
        <div className="absolute z-50 bottom-full left-1/2 transform -translate-x-1/2 mb-2 w-64 p-2 bg-white text-[#16274D] text-[10px] rounded-lg shadow-lg border border-gray-200 font-['Poppins',sans-serif] leading-relaxed">
          {text}
          <div className="absolute top-full left-1/2 transform -translate-x-1/2 -mt-px border-4 border-transparent border-t-white" style={{ filter: 'drop-shadow(0 1px 1px rgba(0,0,0,0.1))' }}></div>
        </div>
      )}
    </div>
  );
};

interface DashboardPageProps {
  onNavigate?: (page: string, filters?: { connection?: string; status?: string }) => void;
}

export default function DashboardPage({ onNavigate }: DashboardPageProps = {}) {
  const [group, setGroup] = useState(ALL);
  const [timeRange, setTimeRange] = useState<TimeRange>('Last 30 days');

  const { terminals, lastSync, loading, counts, connectivity } = useTerminals();
  const { integration, summary } = useConfigurations();
  const since = useMemo(() => daysAgo(RANGES[timeRange]), [timeRange]);
  const { rows, error } = useSiteUsage(since, lastSync);
  const n = (v: number | string) => loading ? '…' : v;

  const groupOf = useMemo(() => new Map(terminals.map(t => [t.serial, t.group])), [terminals]);
  const groups = [ALL, ...[...new Set(terminals.map(t => t.group).filter(Boolean))].sort()];
  const shown = groups.includes(group) ? group : ALL;
  const all = rows ?? [];
  const inGroup = shown === ALL ? all : all.filter(r => groupOf.get(r.serial) === shown);
  const top = useMemo(() => items(rows ?? []).slice(0, 3), [rows]);
  const message = error ? `Could not load usage: ${error}` : rows ? 'No usage for this period' : 'Loading…';

  const of = (list: UsageRow[], ...kinds: UsageRow['kind'][]) => list.filter(r => kinds.includes(r.kind));
  const totals = [
    { title: 'Screens', rows: of(all, 'module'), card: 'bg-[#4EBEE3] text-white' },
    { title: 'Channels', rows: of(all, 'channel'), card: 'bg-[#16274D] text-white' },
    { title: 'Apps', rows: of(all, 'app'), card: 'bg-white text-[#16274D] border border-[#4EBEE3]/30' },
  ];
  const charts = [
    { title: 'Most Used Screens', label: 'Total Usage Time', rows: of(inGroup, 'module') },
    { title: 'Most Watched Channels', label: 'Total Watch Time', rows: of(inGroup, 'channel') },
    { title: 'Most Used Apps', label: 'Total App Usage Time', rows: of(inGroup, 'app') },
  ];

  return (
    <div className="h-full overflow-auto p-5 bg-[#F8FAFC]">
      <div className="mb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-[#4EBEE3]/10 rounded-lg flex items-center justify-center">
              <LayoutGrid size={16} className="text-[#4EBEE3]" strokeWidth={2} />
            </div>
            <div>
              <h2 className="text-[20px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">
                Dashboard<SampleTag />
              </h2>
              <p className="text-[12px] text-[#6B7280] font-['Poppins',sans-serif]">
                Monitor system performance and analytics
              </p>
            </div>
          </div>
          <button className="flex items-center gap-2 px-3 py-2 bg-[#4EBEE3] hover:bg-[#4EBEE3]/90 text-white rounded-lg transition-colors shadow-sm hover:shadow-md">
            <Download size={15} strokeWidth={2} />
            <span className="text-[12px] font-medium font-['Poppins',sans-serif]">Export</span>
          </button>
        </div>
      </div>
      
      <div className="flex flex-col gap-3">
        
        {/* Top Section: System Health + Metrics - Side by Side */}
        <div className="grid grid-cols-[0.8fr_2.2fr] gap-3">
          {/* System Health - Left Side */}
          <motion.div 
            className="bg-[#16274D] rounded-xl shadow-[0px_0px_2px_0px_rgba(145,158,171,0.2),0px_12px_24px_-4px_rgba(145,158,171,0.12)] hover:shadow-[0px_0px_2px_0px_rgba(22,39,77,0.4),0px_16px_32px_-4px_rgba(22,39,77,0.3)] transition-all duration-200"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-50px" }}
            transition={{ duration: 0.5, ease: [0.25, 0.1, 0.25, 1] }}
          >
            <div className="px-4 py-2.5">
              {/* Header */}
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center">
                  <h3 className="text-[14px] font-semibold text-white font-['Poppins',sans-serif]">
                    System Health
                  </h3>
                  <MetricTooltip text="Share of the registered terminals that are connected now." iconColor="white" />
                </div>
                <div className="flex items-center justify-center w-[36px] h-[36px] rounded-lg bg-white/10 backdrop-blur-sm">
                  <Activity size={18} className="text-white" strokeWidth={2} />
                </div>
              </div>
              
              {/* Overall Health Score */}
              <div className="mb-2">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[26px] font-semibold font-['Poppins',sans-serif] text-white">
                    {n(connectivity)}
                  </span>
                  <span className="text-[11px] font-medium text-white/80 font-['Poppins',sans-serif]">Terminals connected</span>
                </div>
              </div>

              {/* Sub-metrics */}
              <div className="space-y-1.5">
                {/* Module Configuration */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Settings size={11} className="text-white/80" strokeWidth={2} />
                    <span className="text-[10px] font-medium text-white/90 font-['Poppins',sans-serif]">Module Configuration</span>
                    <MetricTooltip text="Configuration pages on the Dashboard that have something saved." iconColor="white" />
                  </div>
                  <span className="text-[11px] font-semibold text-white font-['Poppins',sans-serif]">{summary}</span>
                </div>

                {/* Last usage sync */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Clock size={11} className="text-white/80" strokeWidth={2} />
                    <span className="text-[10px] font-medium text-white/90 font-['Poppins',sans-serif]">Last Usage Sync</span>
                    <MetricTooltip text="Terminals upload their usage every day at 2:00 PM, and when Sync now is pressed in Analytics." iconColor="white" />
                  </div>
                  <span className="text-[11px] font-semibold text-white font-['Poppins',sans-serif]">{n(lastSync ? new Date(lastSync).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—')}</span>
                </div>

                {/* Integration Status */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Link2 size={11} className="text-white/80" strokeWidth={2} />
                    <span className="text-[10px] font-medium text-white/90 font-['Poppins',sans-serif]">Integration Status</span>
                    <MetricTooltip text="The O-sense patient feed, checked every 30 seconds while this page is open." iconColor="white" />
                  </div>
                  <span className="text-[11px] font-semibold text-white font-['Poppins',sans-serif]">{integration.text}</span>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Metrics Cards - Right Side - 2 Rows x 3 Columns */}
          <div className="grid grid-cols-3 gap-2 auto-rows-fr">
            {/* Total Terminals */}
            <motion.div 
              className="bg-[#4EBEE3] rounded-xl shadow-[0px_0px_2px_0px_rgba(145,158,171,0.2),0px_12px_24px_-4px_rgba(145,158,171,0.12)] hover:shadow-[0px_0px_2px_0px_rgba(145,158,171,0.3),0px_16px_32px_-4px_rgba(145,158,171,0.16)] hover:-translate-y-1 transition-all duration-200 cursor-pointer"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.5, ease: [0.25, 0.1, 0.25, 1] }}
              onClick={() => onNavigate?.('careinn')}
            >
              <div className="flex items-center justify-between px-4 py-2 gap-2 h-full">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center">
                    <div className="text-[10px] font-medium text-white/90 font-['Poppins',sans-serif]">Total</div>
                    <MetricTooltip text="Total number of patient terminals registered in the system." iconColor="white" />
                  </div>
                  <div className="text-[24px] font-semibold text-white font-['Poppins',sans-serif] leading-none">{n(counts.total)}</div>
                </div>
                <div className="flex items-center justify-center w-[44px] h-[44px] rounded-lg bg-white/10">
                  <Tablet size={18} className="text-white rotate-90" strokeWidth={2} />
                </div>
              </div>
            </motion.div>

            {/* Connected Terminals */}
            <motion.div 
              className="bg-white rounded-xl shadow-[0px_0px_2px_0px_rgba(145,158,171,0.2),0px_12px_24px_-4px_rgba(145,158,171,0.12)] hover:shadow-[0px_0px_2px_0px_rgba(145,158,171,0.3),0px_16px_32px_-4px_rgba(145,158,171,0.16)] hover:-translate-y-1 transition-all duration-200 cursor-pointer"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.5, ease: [0.25, 0.1, 0.25, 1] }}
              onClick={() => onNavigate?.('careinn', { connection: 'connected' })}
            >
              <div className="flex items-center justify-between px-4 py-2 gap-2 h-full">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center">
                    <div className="text-[10px] font-medium text-[#637381] font-['Poppins',sans-serif]">Connected Terminals</div>
                    <MetricTooltip text="Terminals that reported to the server in the last 2.5 minutes." />
                  </div>
                  <div className="text-[24px] font-semibold text-[#16274D] font-['Poppins',sans-serif] leading-none">{n(counts.connected)}</div>
                </div>
                <div className="flex items-center justify-center w-[44px] h-[44px] rounded-lg bg-[#4EBEE3]/10">
                  <Monitor size={18} className="text-[#4EBEE3]" strokeWidth={2} />
                </div>
              </div>
            </motion.div>

            {/* Disconnected Terminals */}
            <motion.div 
              className="bg-white rounded-xl shadow-[0px_0px_2px_0px_rgba(145,158,171,0.2),0px_12px_24px_-4px_rgba(145,158,171,0.12)] hover:shadow-[0px_0px_2px_0px_rgba(145,158,171,0.3),0px_16px_32px_-4px_rgba(145,158,171,0.16)] hover:-translate-y-1 transition-all duration-200 cursor-pointer"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.5, ease: [0.25, 0.1, 0.25, 1] }}
              onClick={() => onNavigate?.('careinn', { connection: 'disconnected' })}
            >
              <div className="flex items-center justify-between px-4 py-2 gap-2 h-full">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center">
                    <div className="text-[10px] font-medium text-[#637381] font-['Poppins',sans-serif]">Disconnected Terminals</div>
                    <MetricTooltip text="Registered terminals that are not reporting to the server." />
                  </div>
                  <div className="text-[24px] font-semibold text-[#16274D] font-['Poppins',sans-serif] leading-none">{n(counts.disconnected)}</div>
                </div>
                <div className="flex items-center justify-center w-[44px] h-[44px] rounded-lg bg-[#4EBEE3]/10">
                  <MonitorOff size={18} className="text-[#4EBEE3]" strokeWidth={2} />
                </div>
              </div>
            </motion.div>

            {/* Activated Terminals */}
            <motion.div 
              className="bg-white rounded-xl shadow-[0px_0px_2px_0px_rgba(145,158,171,0.2),0px_12px_24px_-4px_rgba(145,158,171,0.12)] hover:shadow-[0px_0px_2px_0px_rgba(145,158,171,0.3),0px_16px_32px_-4px_rgba(145,158,171,0.16)] hover:-translate-y-1 transition-all duration-200 cursor-pointer"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.5, ease: [0.25, 0.1, 0.25, 1] }}
              onClick={() => onNavigate?.('careinn', { status: 'active' })}
            >
              <div className="flex items-center justify-between px-4 py-2 gap-2 h-full">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center">
                    <div className="text-[10px] font-medium text-[#637381] font-['Poppins',sans-serif]">Activated</div>
                    <MetricTooltip text="Terminals set to Active in CareInn15." />
                  </div>
                  <div className="text-[24px] font-semibold text-[#16274D] font-['Poppins',sans-serif] leading-none">{n(counts.activated)}</div>
                </div>
                <div className="flex items-center justify-center w-[44px] h-[44px] rounded-lg bg-[#4EBEE3]/10">
                  <CheckCircle2 size={18} className="text-[#4EBEE3]" strokeWidth={2} />
                </div>
              </div>
            </motion.div>

            {/* Terminals In Use */}
            <motion.div 
              className="bg-white rounded-xl shadow-[0px_0px_2px_0px_rgba(145,158,171,0.2),0px_12px_24px_-4px_rgba(145,158,171,0.12)] hover:shadow-[0px_0px_2px_0px_rgba(145,158,171,0.3),0px_16px_32px_-4px_rgba(145,158,171,0.16)] hover:-translate-y-1 transition-all duration-200"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.5, ease: [0.25, 0.1, 0.25, 1] }}
            >
              <div className="flex items-center justify-between px-4 py-2 gap-2 h-full">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center">
                    <div className="text-[10px] font-medium text-[#637381] font-['Poppins',sans-serif]">In Use</div>
                    <MetricTooltip text="Connected terminals whose screen is in use now." />
                  </div>
                  <div className="text-[24px] font-semibold text-[#16274D] font-['Poppins',sans-serif] leading-none">{n(counts.inUse)}</div>
                </div>
                <div className="flex items-center justify-center w-[44px] h-[44px] rounded-lg bg-[#4EBEE3]/10">
                  <PlayCircle size={18} className="text-[#4EBEE3]" strokeWidth={2} />
                </div>
              </div>
            </motion.div>

            {/* Idle Terminals */}
            <motion.div 
              className="bg-white rounded-xl shadow-[0px_0px_2px_0px_rgba(145,158,171,0.2),0px_12px_24px_-4px_rgba(145,158,171,0.12)] hover:shadow-[0px_0px_2px_0px_rgba(145,158,171,0.3),0px_16px_32px_-4px_rgba(145,158,171,0.16)] hover:-translate-y-1 transition-all duration-200"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.5, ease: [0.25, 0.1, 0.25, 1] }}
            >
              <div className="flex items-center justify-between px-4 py-2 gap-2 h-full">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center">
                    <div className="text-[10px] font-medium text-[#637381] font-['Poppins',sans-serif]">Idle</div>
                    <MetricTooltip text="Connected terminals that are on standby now." />
                  </div>
                  <div className="text-[24px] font-semibold text-[#16274D] font-['Poppins',sans-serif] leading-none">{n(counts.idle)}</div>
                </div>
                <div className="flex items-center justify-center w-[44px] h-[44px] rounded-lg bg-[#4EBEE3]/10">
                  <Clock size={18} className="text-[#4EBEE3]" strokeWidth={2} />
                </div>
              </div>
            </motion.div>
          </div>
        </div>

        {/* Row: Top 3 Overall Usage + Vertical Totals with Donut Charts */}
        <div className="grid grid-cols-3 gap-3">
          {/* Column 1 & 2: Top 3 Overall Usage */}
          <motion.div 
            className="col-span-2 bg-white rounded-xl border border-[#4EBEE3]/30 shadow-sm p-4"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-50px" }}
            transition={{ duration: 0.5, ease: [0.25, 0.1, 0.25, 1] }}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[17px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">
                Top 3 Overall Usage
              </h3>
              
              <select 
                value={timeRange}
                onChange={(e) => setTimeRange(e.target.value as TimeRange)}
                className="text-[12px] font-['Poppins',sans-serif] text-[#16274D] bg-white border-2 border-[#4EBEE3]/30 rounded-lg px-3 py-2 cursor-pointer focus:outline-none focus:border-[#4EBEE3] transition-all appearance-none pr-8 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTIiIGhlaWdodD0iOCIgdmlld0JveD0iMCAwIDEyIDgiIGZpbGw9Im5vbmUiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHBhdGggZD0iTTEgMUw2IDZMMTEgMSIgc3Ryb2tlPSIjMTYyNzREIiBzdHJva2Utd2lkdGg9IjIiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIvPjwvc3ZnPg==')] bg-[length:12px] bg-[right_0.75rem_center] bg-no-repeat"
              >
                <option>Today</option>
                <option>Last 30 days</option>
                <option>Last Quarter</option>
                <option>Last Year</option>
              </select>
            </div>
            
            <div className="flex flex-col gap-3">
              {!top.length && <p className={`py-10 text-center text-[13px] font-['Poppins',sans-serif] ${error ? 'text-[#DC2626]' : 'text-[#6B7280]'}`}>{message}</p>}
              {top.map((item, index) => (
              <div key={index} className="flex items-center justify-between p-4 bg-[#F8FAFC] rounded-lg border border-[#4EBEE3]/20 hover:border-[#4EBEE3]/40 transition-all">
                <div className="flex items-center gap-4">
                  <div className="flex items-center justify-center w-8 h-8 rounded-full bg-[#4EBEE3] text-white font-semibold text-[14px] font-['Poppins',sans-serif]">
                    {index + 1}
                  </div>
                  <div>
                    <div className="text-[15px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">
                      {item.name}
                    </div>
                    <div className="text-[11px] text-[#16274D]/60 font-['Poppins',sans-serif] mt-0.5">
                      Opened {item.opens} time{item.opens !== 1 ? 's' : ''}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span 
                    className="px-3 py-1 rounded-full text-[11px] font-medium font-['Poppins',sans-serif]"
                    style={{ 
                      backgroundColor: `color-mix(in srgb, ${KIND[item.kind].color} 6.3%, transparent)`, 
                      color: KIND[item.kind].color 
                    }}
                  >
                    {KIND[item.kind].type}
                  </span>
                  <span className="text-[20px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">
                    {duration(item.hours * 3600)}
                  </span>
                </div>
              </div>
              ))}
            </div>
          </motion.div>

          {/* Column 3: Vertical Totals Cards - Compact */}
          <motion.div 
            className="flex flex-col gap-4 justify-between"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-50px" }}
            transition={{ duration: 0.5, ease: [0.25, 0.1, 0.25, 1] }}
          >
            {totals.map(t => (
              <div key={t.title} className={`rounded-[14px] shadow-sm flex-1 flex items-center justify-between px-6 py-5 gap-4 font-['Poppins',sans-serif] ${t.card}`}>
                <p className="text-[17px] font-bold">{t.title}</p>
                <div className="flex flex-col gap-0.5 items-end">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[10px] font-medium opacity-70">Used:</span>
                    <span className="text-[20px] font-bold leading-none">{rows ? items(t.rows).length : error ? '—' : '…'}</span>
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[10px] font-medium opacity-70">Time:</span>
                    <span className="text-[20px] font-bold leading-none">{rows ? duration(total(t.rows)) : error ? '—' : '…'}</span>
                  </div>
                </div>
              </div>
            ))}
          </motion.div>
        </div>

        {/* Row: Most Used Screens + Most Watched Channels + Most Used Apps */}
        <div className="grid grid-cols-3 gap-5">
          {charts.map(c => {
            const data = items(c.rows).slice(0, 7);
            const minutes = (data[0]?.hours ?? 0) < 2;
            return (
          <motion.div 
            key={c.title}
            className="bg-white rounded-xl border border-[#4EBEE3]/30 shadow-sm p-6 min-w-0"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-50px" }}
            transition={{ duration: 0.5, ease: [0.25, 0.1, 0.25, 1] }}
          >
            <div className="mb-5">
              <h3 className="text-[17px] font-semibold text-[#16274D] font-['Poppins',sans-serif] mb-4">
                {c.title}
              </h3>
              
              {/* Filters */}
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap gap-1.5 bg-[#F8FAFC] rounded-lg p-1.5">
                  {groups.map((g) => (
                    <button
                      key={g}
                      onClick={() => setGroup(g)}
                      className={`flex-1 px-4 py-2 rounded-lg text-[12px] font-medium font-['Poppins',sans-serif] transition-all ${
                        shown === g
                          ? 'bg-[#4EBEE3] text-white shadow-sm'
                          : 'text-[#16274D] hover:bg-white'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>

                <select 
                  value={timeRange}
                  onChange={(e) => setTimeRange(e.target.value as TimeRange)}
                  className="text-[12px] font-['Poppins',sans-serif] text-[#16274D] bg-white border-2 border-[#4EBEE3]/30 rounded-lg px-3 py-2 pr-8 cursor-pointer focus:outline-none focus:border-[#4EBEE3] transition-all appearance-none"
                  style={{
                    backgroundImage: `url("data:image/svg+xml,%3Csvg width='12' height='8' viewBox='0 0 12 8' fill='none' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M1 1.5L6 6.5L11 1.5' stroke='%23666' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`,
                    backgroundRepeat: 'no-repeat',
                    backgroundPosition: 'right 0.75rem center',
                    backgroundSize: '12px'
                  }}
                >
                  <option>Today</option>
                  <option>Last 30 days</option>
                  <option>Last Quarter</option>
                  <option>Last Year</option>
                </select>
              </div>
            </div>

            <div className="mb-3 p-3 bg-[#F8FAFC] rounded-lg border border-[#4EBEE3]/20">
              <p className="text-[11px] text-[#16274D]/60 font-['Poppins',sans-serif] mb-1">{c.label}</p>
              <p className="text-[22px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">{rows ? duration(total(c.rows)) : error ? '—' : '…'}</p>
            </div>

            <div className="h-[280px] min-h-[280px]">
              {!data.length ? (
                <div className={`h-full flex items-center justify-center text-center text-[13px] font-['Poppins',sans-serif] ${error ? 'text-[#DC2626]' : 'text-[#6B7280]'}`}>{message}</div>
              ) : (
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={280}>
                <BarChart 
                  data={data.map(d => ({ name: d.name, value: minutes ? d.hours * 60 : d.hours }))} 
                  margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                  barCategoryGap="20%"
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" strokeOpacity={0.5} vertical={false} />
                  <XAxis 
                    dataKey="name" 
                    tick={{ fontSize: 10, fill: '#16274D', fontFamily: 'Poppins, sans-serif' }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    interval={0}
                    angle={-45}
                    textAnchor="end"
                    height={65}
                    tickFormatter={(v: string) => v.length > 14 ? `${v.slice(0, 13)}…` : v}
                  />
                  <YAxis 
                    tick={{ fontSize: 11, fill: '#16274D', fontFamily: 'Poppins, sans-serif' }}
                    axisLine={{ stroke: '#CBD5E1' }}
                  />
                  <Tooltip formatter={(v: number) => [duration(v * (minutes ? 60 : 3600)), 'Time']} cursor={false} />
                  <Bar dataKey="value" fill="#4EBEE3" radius={[8, 8, 0, 0]} maxBarSize={60} />
                </BarChart>
              </ResponsiveContainer>
              )}
            </div>
          </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
