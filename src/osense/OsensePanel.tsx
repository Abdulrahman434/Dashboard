import { useMemo, useState } from 'react';
import { Activity, RefreshCw, Search } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { MultiSelectDropdown } from '../components/UnifiedDropdown';
import { EVENT_LABEL, OSENSE_DEFAULT_URL, getConfig, pull, resetLog, saveConfig, testConfig, useOsenseConfig, useOsenseLog, useOsensePolling } from './feed';
import { useSavedTabletFields } from '../usage/overrides';

const inputCls = "w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/50 focus:border-[#4EBEE3] text-[14px] font-['Poppins',sans-serif]";
const thLeft = "py-3 px-4 text-left text-[12px] font-semibold text-[#16274D] font-['Poppins',sans-serif]";
const thCenter = "py-3 px-4 text-center text-[12px] font-semibold text-[#16274D] font-['Poppins',sans-serif]";
const td = 'py-3.5 px-4 text-[13px] text-[#19233a]';
const fmt = (iso: string) => iso ? new Date(iso).toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';

/** Site Configuration → HIS Integration → O-sense: the site's O-sense key and the messages it brings. */
export default function OsensePanel() {
  useOsenseConfig();
  useOsensePolling();
  const log = useOsenseLog();
  const tablets = useSavedTabletFields();
  const saved = getConfig();
  const [url, setUrl] = useState(saved.url || OSENSE_DEFAULT_URL);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [events, setEvents] = useState<string[]>([]);

  const save = async () => {
    const next = { url: url.trim() || OSENSE_DEFAULT_URL, apiKey: key.trim() || saved.apiKey };
    if (!next.apiKey) { toast.error('Enter the O-sense API key.'); return; }
    setBusy(true);
    try {
      const latest = await testConfig(next);
      const changed = next.apiKey !== saved.apiKey || next.url !== saved.url;
      saveConfig(next);
      if (changed) resetLog();
      setKey('');
      await pull().catch(() => {});
      toast.success('O-sense connected', { description: `Newest message #${latest}` });
    } catch (e) {
      toast.error('Could not connect to O-sense', { description: (e as Error).message });
    } finally { setBusy(false); }
  };

  const tabletAt = (room: string, bed: string) =>
    (Object.entries(tablets) as [string, { roomNo?: string; bedNo?: string }][]).find(([, f]) => (f.roomNo ?? '').trim() === room.trim() && (f.bedNo ?? '').trim() === bed.trim() && (room || bed))?.[0] ?? '';

  const eventOptions = ([...new Set(log.events.map(e => e.event))] as string[]).map(c => ({ value: c, label: `${c} · ${EVENT_LABEL[c] ?? c}` }));
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...log.events].reverse().filter(e =>
      (!events.length || events.includes(e.event)) &&
      (!q || [e.mrn, e.name, e.room, e.bed, String(e.id)].some(v => v.toLowerCase().includes(q))));
  }, [log.events, search, events]);

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border-2 border-gray-200 shadow-sm p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="text-[17px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">O-sense connection</div>
          <span className={`px-3 py-1 rounded-full text-[11px] font-medium font-['Poppins',sans-serif] border ${
            !saved.apiKey ? 'bg-gray-100 text-gray-500 border-gray-200'
              : log.error ? 'bg-[#EF4444]/10 text-[#EF4444] border-[#EF4444]/30'
              : log.checkedAt ? 'bg-[#10B981]/10 text-[#10B981] border-[#10B981]/30' : 'bg-gray-100 text-gray-500 border-gray-200'}`}>
            {!saved.apiKey ? 'Not set' : log.error ? 'Not connected' : log.checkedAt ? 'Connected' : 'Checking…'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <label className="block">
            <span className="block text-[13px] font-medium text-[#16274D] mb-1.5">Feed URL</span>
            <input className={inputCls} value={url} onChange={e => setUrl(e.target.value)} placeholder={OSENSE_DEFAULT_URL} />
          </label>
          <label className="block">
            <span className="block text-[13px] font-medium text-[#16274D] mb-1.5">API key</span>
            <input className={inputCls} type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)}
              placeholder={saved.apiKey ? `•••• ${saved.apiKey.slice(-4)} (enter a new key to replace it)` : 'Paste the O-sense API key'} />
          </label>
        </div>
        <div className="flex items-center justify-between mt-4">
          <div className="text-[13px] text-[#6B7280]">
            {log.error ? <span className="text-[#EF4444]">{log.error}</span>
              : log.checkedAt ? `Last message #${log.lastId} · checked ${fmt(log.checkedAt)}` : ''}
          </div>
          <div className="flex gap-2">
            {saved.apiKey && (
              <button onClick={() => { setBusy(true); pull().then(n => toast.success(n ? `${n} new message${n > 1 ? 's' : ''}` : 'No new messages')).catch(e => toast.error(e.message)).finally(() => setBusy(false)); }}
                disabled={busy} className="flex items-center gap-2 px-4 py-2.5 border-2 border-gray-200 rounded-lg text-[14px] text-[#16274D] hover:bg-gray-50 disabled:opacity-50">
                <RefreshCw size={15} className={busy ? 'animate-spin' : ''} />Check now
              </button>
            )}
            <button onClick={save} disabled={busy} className="px-5 py-2.5 bg-[#4EBEE3] hover:bg-[#3DA5CA] text-white rounded-lg text-[14px] font-medium disabled:opacity-50">
              {busy ? 'Connecting…' : 'Save and test'}
            </button>
          </div>
        </div>
      </div>

      <div>
        <div className="flex items-center gap-3 mb-4 flex-wrap">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by MRN, name, room or bed..." className={`${inputCls} pl-9`} />
          </div>
          <div className="flex-1" />
          <MultiSelectDropdown options={eventOptions} selectedValues={events} onChange={setEvents} placeholder="Event" className="min-w-[180px]" showSelectAll={false} />
        </div>
        <div className="bg-white rounded-xl border-2 border-gray-200 overflow-hidden shadow-sm">
          {rows.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-14 px-5">
              <div className="w-14 h-14 rounded-full bg-[#f7f8fb] flex items-center justify-center text-[#9099ab] mb-3"><Activity size={26} /></div>
              <div className="font-semibold text-[#16274D] font-['Poppins',sans-serif]">{log.events.length ? 'No messages match your filters' : 'No messages yet'}</div>
              <div className="text-[13px] text-[#5d6678] mt-1">{log.events.length ? 'Try adjusting filters, or clear the search.' : saved.apiKey ? 'Messages appear here as O-sense receives them.' : 'Save the O-sense API key to start.'}</div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-[#F8FAFC] border-b border-[#E5E7EB]">
                  <tr>
                    <th className={thCenter}>#</th><th className={thLeft}>Time</th><th className={thLeft}>Event</th><th className={thCenter}>MRN</th>
                    <th className={thLeft}>Patient</th><th className={thCenter}>Room</th><th className={thCenter}>Bed</th><th className={thLeft}>Doctor</th><th className={thLeft}>Tablet</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {rows.map(e => {
                    const t = tabletAt(e.room, e.bed);
                    return (
                      <tr key={e.id} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className={`${td} text-center text-[#6B7280]`}>{e.id}</td>
                        <td className={td}>{fmt(e.at)}</td>
                        <td className={td}><span className="font-medium">{e.event}</span> <span className="text-[#6B7280]">{EVENT_LABEL[e.event] ?? ''}</span></td>
                        <td className={`${td} text-center font-medium`}>{e.mrn || '—'}</td>
                        <td className={td}>{e.name || '—'}</td>
                        <td className={`${td} text-center`}>{e.room || '—'}</td>
                        <td className={`${td} text-center`}>{e.bed || '—'}</td>
                        <td className={td}>{e.doctor || '—'}</td>
                        <td className={td}>{t || <span className="text-[#9099ab]">No tablet in this room and bed</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
