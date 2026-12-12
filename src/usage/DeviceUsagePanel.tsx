/**
 * Real usage of one tablet: live status, then exact time per app, CareInn screen, TV channel and PDF.
 * Usage is as of the last Sync (the tablet uploads only when asked); the status line is live.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { RefreshCw, Wifi, WifiOff, Moon, Sun, BedDouble, LogIn } from 'lucide-react';
import { duration, fetchUsage, isOnline, requestSync, type LiveDevice, type UsageRow } from './tablets';

const KIND: Record<UsageRow['kind'], string> = { app: 'Android app', module: 'CareInn screen', channel: 'TV channel', pdf: 'PDF' };
const SOURCE: Record<UsageRow['source'], string> = { system: 'System', 'third-party': 'Third-party', careinn: 'CareInn' };
const RANGES = [{ id: 'today', label: 'Today', days: 0 }, { id: '7', label: '7 days', days: 7 }, { id: '30', label: '30 days', days: 30 }] as const;
const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');

export default function DeviceUsagePanel({ device, now }: { device: LiveDevice; now: number }) {
  const [range, setRange] = useState<(typeof RANGES)[number]['id']>('today');
  const [kind, setKind] = useState<'all' | UsageRow['kind']>('all');
  const [rows, setRows] = useState<UsageRow[] | null>(null);
  const [error, setError] = useState('');
  const [sync, setSync] = useState<{ busy: boolean; note?: { ok: boolean; text: string } }>({ busy: false });

  const since = useMemo(() => {
    const d = new Date(); d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - (RANGES.find(r => r.id === range)!.days));
    return d;
  }, [range]);

  const load = () => fetchUsage(since, device.serial).then(r => { setRows(r); setError(''); }, e => setError(e.message));
  useEffect(() => { setRows(null); void load(); }, [since, device.serial]);

  const doSync = async () => {
    setSync({ busy: true });
    try {
      const r = await requestSync([device.serial]);
      await load();
      setSync({ busy: false, note: r.answered.length ? { ok: true, text: `Synced at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` } : { ok: false, text: isOnline(device, Date.now()) ? 'The tablet did not answer. Try again.' : 'The tablet is offline. It will send its usage on the next Sync once it is back.' } });
    } catch (e) {
      setSync({ busy: false, note: { ok: false, text: e instanceof Error ? e.message : String(e) } });
    }
  };

  /** One line per app / screen / channel / PDF: opens, total time, last used. */
  const items = useMemo(() => {
    const m = new Map<string, { kind: UsageRow['kind']; source: UsageRow['source']; name: string; pkg: string; opens: number; seconds: number; last: string }>();
    (rows ?? []).filter(r => kind === 'all' || r.kind === kind).forEach(r => {
      const k = `${r.kind}|${r.package}|${r.name}`;
      const it = m.get(k) ?? { kind: r.kind, source: r.source, name: r.name, pkg: r.package, opens: 0, seconds: 0, last: r.ended_at };
      it.opens++; it.seconds += r.seconds; if (r.ended_at > it.last) it.last = r.ended_at;
      m.set(k, it);
    });
    return [...m.values()].sort((a, b) => b.seconds - a.seconds);
  }, [rows, kind]);
  const total = items.reduce((s, i) => s + i.seconds, 0);
  const online = isOnline(device, now);

  const th = "py-3 px-4 text-left text-[12px] font-semibold text-[#16274D] font-['Poppins',sans-serif]";
  const thc = "py-3 px-4 text-center text-[12px] font-semibold text-[#16274D] font-['Poppins',sans-serif]";
  const chip = (on: boolean) => `px-3 py-1.5 rounded-lg text-[13px] font-['Poppins',sans-serif] transition-colors ${on ? 'bg-[#4EBEE3] text-white' : 'bg-[#F8FAFC] text-[#16274D]/70 hover:bg-[#EEF2F7]'}`;

  return (
    <div className="space-y-4 font-['Poppins',sans-serif]">
      {/* Live status */}
      <div className="grid grid-cols-4 gap-3">
        <Stat icon={online ? <Wifi size={16} /> : <WifiOff size={16} />} tone={online ? 'green' : 'red'} label="Connection" value={online ? 'Online' : 'Offline'} sub={online ? 'Live' : `Last seen ${fmt(device.last_seen)}`} />
        <Stat icon={device.state === 'active' ? <Sun size={16} /> : <Moon size={16} />} tone={!online ? 'gray' : device.state === 'active' ? 'blue' : 'amber'} label="Screen" value={!online ? '—' : device.state === 'active' ? 'Active' : 'Standby'} sub={online ? (device.state === 'active' ? 'In use' : 'Screen saver') : 'Unknown while offline'} />
        <Stat icon={<BedDouble size={16} />} tone={device.admitted ? 'blue' : 'gray'} label="Patient" value={device.admitted ? 'Admitted' : 'No patient'} sub={device.admitted ? `Since ${fmt(device.admitted_at)}` : device.room ? `Room ${device.room}` : ' '} />
        <Stat icon={<LogIn size={16} />} tone={device.first_login_at ? 'green' : 'gray'} label="First login" value={device.first_login_at ? fmt(device.first_login_at) : 'Not yet'} sub={device.admitted ? 'This admission' : ' '} />
      </div>

      {/* Toolbar */}
      <div className="flex items-center gap-2 flex-wrap">
        {RANGES.map(r => <button key={r.id} className={chip(range === r.id)} onClick={() => setRange(r.id)}>{r.label}</button>)}
        <span className="w-px h-6 bg-[#E5E7EB] mx-1" />
        {(['all', 'app', 'module', 'channel', 'pdf'] as const).map(k => <button key={k} className={chip(kind === k)} onClick={() => setKind(k)}>{k === 'all' ? 'All' : `${KIND[k]}s`}</button>)}
        <div className="flex-1" />
        <span className="text-[12px] text-[#6B7280]">{sync.note ? <span className={sync.note.ok ? 'text-[#16A34A]' : 'text-[#DC2626]'}>{sync.note.text}</span> : `Last sync ${fmt(device.last_usage_upload)}`}</span>
        <button onClick={doSync} disabled={sync.busy} className="flex items-center gap-2 px-4 py-2 bg-[#4EBEE3] hover:bg-[#3da5ca] disabled:opacity-60 text-white rounded-lg text-[13px] font-medium">
          <RefreshCw size={14} className={sync.busy ? 'animate-spin' : ''} />{sync.busy ? 'Syncing…' : 'Sync'}
        </button>
      </div>

      {error ? <div className="text-[13px] text-[#DC2626]">Could not load usage: {error}</div> : rows === null ? (
        <div className="text-[13px] text-[#6B7280] py-10 text-center">Loading…</div>
      ) : !items.length ? (
        <div className="bg-white rounded-xl border-2 border-gray-200 flex flex-col items-center justify-center text-center py-14 px-5">
          <div className="font-semibold text-[#16274D]">No usage for this period</div>
          <div className="text-[13px] text-[#5d6678] mt-1">Press Sync to ask the tablet for its latest usage.</div>
        </div>
      ) : (
        <>
          <div className="bg-white rounded-xl border-2 border-gray-200 p-4">
            <div className="flex items-baseline justify-between mb-2">
              <span className="text-[14px] font-semibold text-[#16274D]">Time per item</span>
              <span className="text-[12px] text-[#6B7280]">Total {duration(total)}</span>
            </div>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={items.slice(0, 8).map(i => ({ name: i.name.length > 14 ? `${i.name.slice(0, 13)}…` : i.name, minutes: Math.round(i.seconds / 6) / 10 }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F7" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#16274D' }} interval={0} />
                <YAxis tick={{ fontSize: 11, fill: '#6B7280' }} unit=" m" width={44} />
                <Tooltip formatter={(v: number) => [`${v} min`, 'Time']} />
                <Bar dataKey="minutes" fill="#4EBEE3" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="bg-white rounded-xl border-2 border-gray-200 overflow-hidden">
            <table className="w-full">
              <thead className="bg-[#F8FAFC] border-b border-[#E5E7EB]">
                <tr><th className={th}>Name</th><th className={thc}>Type</th><th className={thc}>Source</th><th className={thc}>Opens</th><th className={thc}>Total time</th><th className={thc}>Last used</th></tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {items.map(i => (
                  <tr key={`${i.kind}|${i.pkg}|${i.name}`} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-4"><div className="font-medium text-[#19233a] text-[13.5px]">{i.name}</div>{i.pkg && <div className="text-[11.5px] text-[#9CA3AF]">{i.pkg}</div>}</td>
                    <td className="py-3 px-4 text-center text-[13px] text-[#16274D]">{KIND[i.kind]}</td>
                    <td className="py-3 px-4 text-center text-[13px] text-[#16274D]">{SOURCE[i.source]}</td>
                    <td className="py-3 px-4 text-center text-[13px] text-[#16274D]">{i.opens}</td>
                    <td className="py-3 px-4 text-center text-[13px] font-medium text-[#16274D]">{duration(i.seconds)}</td>
                    <td className="py-3 px-4 text-center text-[13px] text-[#6B7280]">{fmt(i.last)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ icon, tone, label, value, sub }: { icon: ReactNode; tone: 'green' | 'red' | 'blue' | 'amber' | 'gray'; label: string; value: string; sub: string }) {
  const c = { green: 'text-[#16A34A] bg-[#DCFCE7]', red: 'text-[#DC2626] bg-[#FEE2E2]', blue: 'text-[#0EA5E9] bg-[#E0F2FE]', amber: 'text-[#B45309] bg-[#FEF3C7]', gray: 'text-[#6B7280] bg-[#F3F4F6]' }[tone];
  return (
    <div className="bg-white rounded-xl border-2 border-gray-200 p-3 flex gap-3 items-start">
      <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${c}`}>{icon}</span>
      <div className="min-w-0">
        <div className="text-[11px] text-[#16274D]/60">{label}</div>
        <div className="text-[14px] font-semibold text-[#16274D] truncate">{value}</div>
        <div className="text-[11px] text-[#6B7280] truncate">{sub}</div>
      </div>
    </div>
  );
}
