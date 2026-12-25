/**
 * Analytics: what the site's tablets really recorded (src/usage). Tablets upload their usage every day
 * at 14:00 and when Sync now is pressed; the page reloads by itself after each upload.
 * Only what tablets report is shown. Hospital logins without tablets yet show sample terminals (usage/sample.tsx).
 */
import { readIdentitySettings } from '../services/identitySettings';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Activity, BedDouble, ChevronDown, Clock, Download, FileText, HeartHandshake, LayoutGrid, Monitor, RefreshCw, Tablet, TrendingUp, Tv, Wifi } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { toast } from 'sonner@2.0.3';
import { SingleSelectDropdown } from './UnifiedDropdown';
import { currentSiteId } from '../backend/sync';
import { useAdminDb } from '../admin/store/adminStore';
import { isTvType, useSiteDevices } from '../usage/siteDevices';
import { isOnlineAt } from '../usage/deviceStatus';
import { duration, fetchUsage, requestSync, useLiveDevices, type UsageRow } from '../usage/tablets';
import { useTabletFields } from '../usage/overrides';
import { SampleTag } from '../usage/sample';
import { hoursBy, hoursOfDay, items, secondsBySerial, SERVICE_SCREENS, type Item } from '../usage/siteUsage';
import { groupNameOf } from '../services/deviceGroups';

const RANGES = { Today: 0, 'Last 7 Days': 7, 'Last 30 Days': 30, 'Last Quarter': 90, 'Last Year': 365 } as const;
type TimeRange = keyof typeof RANGES;
type ViewBy = 'By Patient Groups' | 'By Hospital Wards';
const ALL = 'All';
const font = "font-['Poppins',sans-serif]";
const card = 'bg-white rounded-xl border border-[#4EBEE3]/30 shadow-sm p-4 min-w-0';
const when = (iso: string | null | undefined) => iso ? new Date(iso).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
const readLogo = (): string | null => readIdentitySettings().logo;

export default function AnalyticsPage({ isPrintView = false }: { onNavigate?: (page: string) => void; isPrintView?: boolean }) {
  const [range, setRange] = useState<TimeRange>('Last 30 Days');
  const [viewBy, setViewBy] = useState<ViewBy>('By Patient Groups');
  const [contentFilter, setContentFilter] = useState(ALL);
  const [rows, setRows] = useState<UsageRow[] | null>(null);
  const [error, setError] = useState('');
  const [syncing, setSyncing] = useState(false);

  const site = currentSiteId();
  const adminDb = useAdminDb();
  const org = adminDb.organizations.find(o => o.id === site);
  const logo = useMemo(readLogo, []);
  const { devices: live, now } = useLiveDevices();
  const siteDevices = useSiteDevices(site);
  const fields = useTabletFields();

  const lastSync = live.reduce<string | null>((m, d) => d.last_usage_upload && (!m || d.last_usage_upload > m) ? d.last_usage_upload : m, null);
  const since = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - RANGES[range]); return d; }, [range]);

  useEffect(() => setRows(null), [since]);
  useEffect(() => {
    let alive = true;
    // Several tablets upload within moments of each other: load once they settle.
    const t = setTimeout(() => {
      fetchUsage(since).then(r => { if (alive) { setRows(r); setError(''); } }, e => { if (alive) setError(e instanceof Error ? e.message : String(e)); });
    }, lastSync ? 400 : 0);
    return () => { alive = false; clearTimeout(t); };
  }, [since, lastSync]);

  const terminals = useMemo(() => {
    const serials = new Set([...live.map(d => d.serial), ...siteDevices.filter(d => d.registered && !isTvType(d.type)).map(r => r.serial)]);
    return [...serials].sort().map(serial => {
      const d = live.find(x => x.serial === serial);
      return { serial, live: d, online: isOnlineAt([d?.last_seen, ...(siteDevices.find(x => x.serial === serial)?.beats ?? [])], now), room: fields[serial]?.roomNo || d?.room || '', group: groupNameOf(adminDb, site, fields[serial]?.group), ward: fields[serial]?.poc || '' };
    });
  }, [live, siteDevices, fields, now, adminDb, site]);
  const online = terminals.filter(t => t.online);

  const keyOf = (serial: string) => viewBy === 'By Patient Groups' ? groupNameOf(adminDb, site, fields[serial]?.group) : fields[serial]?.poc || 'No ward';
  const data = rows ?? [];
  const a = useMemo(() => {
    const tv = data.filter(r => r.kind === 'channel');
    const screens = items(data.filter(r => r.kind === 'module'));
    const bySerial = secondsBySerial(data);
    return {
      bySerial,
      total: Object.values(bySerial).reduce((n, s) => n + s, 0),
      engagement: hoursBy(data, keyOf), byHour: hoursOfDay(data),
      channels: items(tv), watching: hoursBy(tv, keyOf), tvByHour: hoursOfDay(tv),
      tvSeconds: Object.values(secondsBySerial(tv)).reduce((n, s) => n + s, 0),
      screens: screens.filter(s => !SERVICE_SCREENS.includes(s.name)).sort((x, y) => y.opens - x.opens),
      services: screens.filter(s => SERVICE_SCREENS.includes(s.name)).sort((x, y) => y.opens - x.opens),
    };
  }, [rows, viewBy, fields]);

  const filters = [ALL, ...new Set<string>(data.map(r => keyOf(r.serial)))].sort((x, y) => x === ALL ? -1 : y === ALL ? 1 : x.localeCompare(y));
  const filter = filters.includes(contentFilter) ? contentFilter : ALL;
  const content = useMemo(() => items(data.filter(r => (r.kind === 'app' || r.kind === 'pdf') && (filter === ALL || keyOf(r.serial) === filter))), [rows, filter, viewBy, fields]);

  const syncNow = async () => {
    if (!online.length) { toast.error('No terminal is online', { description: 'Terminals send their usage once they are back online.' }); return; }
    setSyncing(true);
    try {
      const r = await requestSync(online.map(t => t.serial));
      setRows(await fetchUsage(since)); setError('');
      const text = `${r.answered.length} of ${terminals.length} terminals synced`;
      if (r.answered.length === terminals.length) toast.success(text);
      else toast.warning(text, { description: 'Terminals that are offline or did not answer send their usage at the next daily sync.' });
    } catch (e) {
      toast.error('Could not sync', { description: e instanceof Error ? e.message : String(e) });
    } finally { setSyncing(false); }
  };

  const loading = rows === null && !error;
  const chart = { loading };

  return (
    <div className={`${isPrintView ? 'p-5 bg-white' : 'h-full overflow-auto p-5 bg-[#F8FAFC]'} ${font}`}>
      <div className="mb-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-[#4EBEE3]/10 rounded-lg flex items-center justify-center"><TrendingUp size={16} className="text-[#4EBEE3]" /></div>
            <div>
              <h2 className="text-[20px] font-semibold text-[#16274D]">Analytics<SampleTag /></h2>
              <p className="text-[12px] text-[#6B7280]">{range} · Last sync {when(lastSync)} · Syncs daily at 2:00 PM</p>
            </div>
          </div>
          {!isPrintView && (
            <div className="flex items-center gap-2 no-print">
              <div className="w-[150px]"><SingleSelectDropdown options={Object.keys(RANGES)} value={range} onChange={v => setRange(v as TimeRange)} className="text-[12px]" /></div>
              <div className="w-[180px]"><SingleSelectDropdown options={['By Patient Groups', 'By Hospital Wards']} value={viewBy} onChange={v => setViewBy(v as ViewBy)} className="text-[12px]" /></div>
              <button onClick={syncNow} disabled={syncing} className="flex items-center gap-2 px-3 py-2 bg-[#4EBEE3] hover:bg-[#4EBEE3]/90 disabled:opacity-60 text-white rounded-lg transition-colors shadow-sm">
                <RefreshCw size={15} className={syncing ? 'animate-spin' : ''} /><span className="text-[12px] font-medium">{syncing ? 'Syncing…' : 'Sync now'}</span>
              </button>
              <button onClick={() => window.print()} className="flex items-center gap-2 px-3 py-2 bg-white border border-[#4EBEE3] text-[#4EBEE3] hover:bg-[#4EBEE3]/10 rounded-lg transition-colors">
                <Download size={15} /><span className="text-[12px] font-medium">Export</span>
              </button>
            </div>
          )}
        </div>
        <div className="mt-4 bg-white border border-[#E5E7EB] rounded-lg p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {logo && <img src={logo} alt="" className="w-12 h-12 object-contain" />}
            <div>
              <h3 className="text-[15px] font-semibold text-[#16274D]">{org?.name ?? site}</h3>
              {org?.city && <p className="text-[12px] text-[#6B7280]">{org.city}</p>}
            </div>
          </div>
          <div className="flex items-center gap-2 px-4 py-2.5 bg-[#4EBEE3]/10 border border-[#4EBEE3]/20 rounded-lg">
            <Tablet size={16} className="text-[#4EBEE3] rotate-90" />
            <div><p className="text-[11px] text-[#6B7280]">Total Terminals</p><p className="text-[16px] font-semibold text-[#16274D]">{terminals.length}</p></div>
          </div>
        </div>
      </div>

      {error && <div className="mb-4 text-[13px] text-[#DC2626]">Could not load usage: {error}</div>}

      <Section icon={<Monitor size={20} />} title="Terminal Analytics">
        <div className="grid grid-cols-4 gap-3 mb-3">
          <Kpi label="Online now" value={`${online.length} of ${terminals.length}`} icon={<Wifi size={18} />} />
          <Kpi label="In use now" value={String(online.filter(t => t.live?.state === 'active').length)} icon={<Activity size={18} />} />
          <Kpi label="Patients admitted" value={String(terminals.filter(t => t.live?.admitted).length)} icon={<BedDouble size={18} />} />
          <Kpi label="Time in use" value={loading ? '…' : duration(a.total)} icon={<Clock size={18} />} />
        </div>
        <div className="grid grid-cols-2 gap-3 mb-3">
          <Chart {...chart} title="Engagement Performance" data={a.engagement} x="name" y="hours" color="#16274D" />
          <Chart {...chart} title="Peak Interaction Hours" data={a.byHour} x="hour" y="hours" tilt />
        </div>
        {terminals.length > 0 && (
          <div className="bg-white rounded-xl border border-[#4EBEE3]/30 shadow-sm overflow-hidden">
            <table className="w-full text-[13px] text-[#16274D]">
              <thead className="bg-[#F8FAFC] border-b border-[#E5E7EB]"><tr>
                {['Terminal', 'Room', viewBy === 'By Patient Groups' ? 'Group' : 'Ward', 'Status', 'Time in use', 'Last sync'].map((h, i) => <th key={h} className={`py-3 px-4 text-[12px] font-semibold ${i ? 'text-center' : 'text-left'}`}>{h}</th>)}
              </tr></thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {terminals.map(t => (
                  <tr key={t.serial} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-4 font-medium">{t.serial}</td>
                    <td className="py-3 px-4 text-center">{t.room || '—'}</td>
                    <td className="py-3 px-4 text-center">{(viewBy === 'By Patient Groups' ? t.group : t.ward) || '—'}</td>
                    <td className={`py-3 px-4 text-center font-medium ${t.online ? 'text-[#16A34A]' : 'text-[#6B7280]'}`}>{t.online ? (t.live?.state === 'active' ? 'Active' : 'Standby') : 'Offline'}</td>
                    <td className="py-3 px-4 text-center">{loading ? '…' : a.bySerial[t.serial] ? duration(a.bySerial[t.serial]) : '—'}</td>
                    <td className="py-3 px-4 text-center text-[#6B7280]">{when(t.live?.last_usage_upload)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section icon={<Tv size={20} />} title="Channels Performance">
        <div className="grid grid-cols-3 gap-3 mb-3">
          <Kpi label="Channels watched" value={loading ? '…' : String(a.channels.length)} icon={<Tv size={18} />} />
          <Kpi label="Watch time" value={loading ? '…' : duration(a.tvSeconds)} icon={<Clock size={18} />} />
          <Kpi label="Most watched" value={a.channels[0]?.name ?? '—'} icon={<TrendingUp size={18} />} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Chart {...chart} title="Watching Hours" data={a.watching} x="name" y="hours" color="#16274D" />
          <Chart {...chart} title="Peak Viewing Times" data={a.tvByHour} x="hour" y="hours" tilt />
          <Chart {...chart} title="Top 5 Channels" data={a.channels.slice(0, 5)} x="name" y="hours" color="#16274D" />
        </div>
      </Section>

      <Section icon={<LayoutGrid size={20} />} title="Screens">
        <div className="grid grid-cols-2 gap-3">
          <Chart {...chart} title="Most Opened Screens" data={a.screens.slice(0, 10)} x="name" y="opens" tilt />
          <Chart {...chart} title="Time per Screen" data={[...a.screens].sort((x, y) => y.hours - x.hours).slice(0, 10)} x="name" y="hours" color="#16274D" tilt />
        </div>
      </Section>

      <Section icon={<HeartHandshake size={20} />} title="Patient Services">
        <div className="grid grid-cols-2 gap-3">
          <Chart {...chart} title="Times Opened" data={a.services} x="name" y="opens" />
          <Chart {...chart} title="Time Spent" data={a.services} x="name" y="hours" color="#16274D" />
        </div>
      </Section>

      <Section icon={<FileText size={20} />} title="Apps and Documents">
        <Chart {...chart} title="Top Used" data={content.slice(0, 10)} x="name" y="hours"
          action={<div className="w-[150px] no-print"><SingleSelectDropdown options={filters} value={filter} onChange={setContentFilter} className="text-[12px]" /></div>} />
      </Section>
    </div>
  );
}

function Section({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <section className="mb-6">
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="flex items-center gap-2 mb-4">
        <span className="text-[#4EBEE3]">{icon}</span>
        <h3 className="text-[18px] font-semibold text-[#16274D]">{title}</h3>
        <ChevronDown size={20} className={`text-[#637381] transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && children}
    </section>
  );
}

function Kpi({ label, value, icon }: { label: string; value: string; icon: ReactNode }) {
  return (
    <div className={card}>
      <div className="flex items-start justify-between mb-2"><p className="text-[12px] text-[#6B7280]">{label}</p><span className="text-[#4EBEE3]">{icon}</span></div>
      <p className="text-[18px] font-semibold text-[#16274D] truncate">{value}</p>
    </div>
  );
}

type Bars = { name: string; hours: number }[] | { hour: string; hours: number }[] | Item[];
/** One bar chart card. Hours read as "1 h 20 min" in the tooltip; short use is drawn in minutes. */
function Chart({ title, data, x, y, color = '#4EBEE3', tilt = false, loading, action }: { title: string; data: Bars; x: 'name' | 'hour'; y: 'hours' | 'opens'; color?: string; tilt?: boolean; loading: boolean; action?: ReactNode }) {
  const rows = data as Record<string, string | number>[];
  const max = Math.max(0, ...rows.map(r => Number(r[y])));
  const minutes = y === 'hours' && max < 2;
  const bars = rows.map(r => ({ label: String(r[x]), value: minutes ? Number(r[y]) * 60 : Number(r[y]) }));
  const tick = { fontSize: 10, fill: '#16274D', fontFamily: 'Poppins, sans-serif' };
  return (
    <div className={card}>
      <div className="mb-3 flex items-center justify-between gap-2 min-h-[32px]">
        <h4 className="text-[14px] font-semibold text-[#16274D]">{title} <span className="text-[11px] font-normal text-[#6B7280]">{y === 'opens' ? 'times' : minutes ? 'minutes' : 'hours'}</span></h4>
        {action}
      </div>
      {loading || !max ? (
        <div className="h-[220px] flex items-center justify-center text-[13px] text-[#6B7280]">{loading ? 'Loading…' : 'No usage for this period'}</div>
      ) : (
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={bars} margin={{ top: 10, right: 5, left: -15, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" strokeOpacity={0.5} vertical={false} />
            <XAxis dataKey="label" tick={tick} axisLine={{ stroke: '#CBD5E1' }} interval={0} angle={tilt ? -45 : 0} textAnchor={tilt ? 'end' : 'middle'} height={tilt ? 60 : 30}
              tickFormatter={(v: string) => v.length > 14 ? `${v.slice(0, 13)}…` : v} />
            <YAxis tick={tick} axisLine={{ stroke: '#CBD5E1' }} allowDecimals={y !== 'opens'} />
            <Tooltip cursor={false} formatter={(v: number) => [y === 'opens' ? v : duration(minutes ? v * 60 : v * 3600), y === 'opens' ? 'Opened' : 'Time']} />
            <Bar dataKey="value" fill={color} radius={[6, 6, 0, 0]} maxBarSize={40} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
