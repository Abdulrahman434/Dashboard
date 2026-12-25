import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AppWindow, Camera, ChevronDown, Cpu, Eraser, Eye, Globe, History, Layers, Link2, MapPin, Monitor, MousePointerClick,
  Network, Power, RefreshCw, RotateCcw, SlidersHorizontal, Sun, Volume2, Wrench, Youtube, Clock, Home,
} from 'lucide-react';
import { toast } from 'sonner';
import { Btn, ConfirmDialog, Modal, StatusBadge, fmtAgo } from '../../../ui';
import { mutate } from '../../../store/adminStore';
import type { Device } from '../../../store/types';
import LiveControl from './LiveControl';
import { deviceLinkConfigured, sendCommand, type CommandType } from '../../../lib/deviceLink';
import { HardDrive, MemoryStick } from 'lucide-react';
import type { DeviceState } from '../../../lib/deviceLink';
import { spaceText } from '../../../../usage/deviceInfo';

type Status = 'Sent' | 'Acknowledged' | 'Successful' | 'Failed' | 'Timeout';
interface Entry { id: number; label: string; at: string; status: Status; detail?: string }

/** Commands the device confirms before acting (the action itself happens after the reply). */
const ACK_ONLY = new Set<CommandType>(['refresh', 'restart-app', 'clear-cache', 'reboot', 'go-home', 'open-url', 'open-app']);

const STATUS_TONE: Record<Status, 'gray' | 'blue' | 'green' | 'red' | 'amber'> = {
  Sent: 'gray', Acknowledged: 'blue', Successful: 'green', Failed: 'red', Timeout: 'amber',
};

const Section = ({ icon, title, children, right }: { icon: ReactNode; title: string; children?: ReactNode; right?: ReactNode }) => (
  <section className="py-4 border-t border-gray-100 first:border-t-0 first:pt-0">
    <div className="flex items-center gap-2 mb-3 text-[#16274D]">
      <span className="text-[#6B7280]">{icon}</span>
      <h4 className="text-[14px] font-semibold">{title}</h4>
      {right && <div className="ms-auto">{right}</div>}
    </div>
    {children}
  </section>
);

const outlineBase = 'h-[40px] bg-white border border-gray-200 text-[#16274D] hover:bg-gray-50 hover:border-gray-300';
const outline = `w-full ${outlineBase}`;

export default function RemoteControl({ device: d, live, orgId, onClose }:
  { device: Device; live?: Partial<DeviceState>; orgId: string; onClose: () => void }) {
  // Online is the same answer the table gives. Control also needs the live channel, which a device can be missing.
  const online = d.online;
  const ready = online && !!live;
  const [volume, setVolume] = useState(live?.volume ?? 50);
  const [brightness, setBrightness] = useState(live?.brightness ?? 70);
  const [shot, setShot] = useState<string | null>(null);
  const [url, setUrl] = useState('');
  const [view, setView] = useState<'panel' | 'live' | 'watch'>('panel');
  const [confirmReboot, setConfirmReboot] = useState(false);
  const [history, setHistory] = useState<Entry[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const nextId = useRef(1);

  const update = (id: number, patch: Partial<Entry>) => setHistory(h => h.map(e => (e.id === id ? { ...e, ...patch } : e)));

  const send = async (label: string, type: CommandType, params: Record<string, unknown> = {}) => {
    const detail = params.value !== undefined ? `${params.value}%` : (params.url as string) || (params.package as string) || '';
    const ok = mutate('device.manage', { action: `Remote command: ${label}`, resource: `Device ${d.serial}`, orgId, detail }, () => {});
    if (!ok) return toast.error('You do not have permission to control devices.');
    if (!deviceLinkConfigured || !online) return toast.error(`${d.serial} is offline`);
    if (!ready) return toast.error(`${d.serial} is online, but not connected for remote control`);
    const id = nextId.current++;
    setHistory(h => [{ id, label, at: new Date().toISOString(), status: 'Sent' as Status, detail }, ...h].slice(0, 20));
    const r = await sendCommand(orgId, d.serial, type, params);
    const timedOut = !r.ok && /timed out/i.test(r.error ?? '');
    update(id, { status: timedOut ? 'Timeout' : !r.ok ? 'Failed' : ACK_ONLY.has(type) ? 'Acknowledged' : 'Successful', detail: r.ok ? detail : r.error });
    if (!r.ok) return toast.error(`${label}: ${r.error}`);
    if (type === 'screenshot' && r.data) setShot(r.data);
    toast.success(`${label} — ${d.serial}`);
  };

  const audit = (action: string) => mutate('device.manage', { action: `Remote command: ${action}`, resource: `Device ${d.serial}`, orgId }, () => {});

  if (view === 'live') return <LiveControl orgId={orgId} serial={d.serial} onClose={() => setView('panel')} />;
  if (view === 'watch') return <WatchOnly orgId={orgId} serial={d.serial} onClose={() => setView('panel')} />;

  const Info = ({ icon, k, v }: { icon: ReactNode; k: string; v: ReactNode }) => (
    <div className="flex items-center gap-2 py-1.5 text-[13px] min-w-0">
      <span className="text-[#9CA3AF]">{icon}</span>
      <span className="text-[#6B7280] w-[84px] shrink-0">{k}</span>
      <span className="text-[#16274D] font-medium truncate">{v}</span>
    </div>
  );

  const sliders = [
    { label: 'Volume', Icon: Volume2, val: volume, set: setVolume, type: 'set-volume' as CommandType },
    { label: 'Brightness', Icon: Sun, val: brightness, set: setBrightness, type: 'set-brightness' as CommandType },
  ];

  return (
    <>
      <Modal title={`Remote Control — ${d.serial}`} width="max-w-[640px]" onClose={onClose}
        icon={<Monitor size={24} className="text-[#4EBEE3] mt-0.5" />}
        titleExtra={<>
          {online ? <StatusBadge tone="green" dot>Online</StatusBadge> : <StatusBadge tone="red" dot>Offline</StatusBadge>}
          {online && !ready && <StatusBadge tone="amber">Remote control not connected</StatusBadge>}
        </>}
        footer={<Btn variant="secondary" onClick={onClose}>Close</Btn>}>

        <Section icon={<Cpu size={16} />} title="Device Status">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 bg-[#F8FAFC] rounded-xl px-4 py-2">
            <Info icon={<Clock size={14} />} k="Last seen" v={fmtAgo(d.lastSeen)} />
            <Info icon={<Layers size={14} />} k="Mode" v={d.proxyRegistered ? 'Local' : 'Cloud'} />
            <Info icon={<Network size={14} />} k="IP address" v={d.ip || '—'} />
            <Info icon={<AppWindow size={14} />} k="Android" v={live?.android || d.androidVersion || '—'} />
            <Info icon={<HardDrive size={14} />} k="Storage" v={spaceText(live?.storageFreeMb, live?.storageTotalMb) || '—'} />
            <Info icon={<MemoryStick size={14} />} k="Memory" v={spaceText(live?.memoryFreeMb, live?.memoryTotalMb) || '—'} />
            <Info icon={<MapPin size={14} />} k="Location" v={[d.room && `Room ${d.room}`, d.bed && `Bed ${d.bed}`].filter(Boolean).join(' · ') || '—'} />
          </div>
        </Section>

        <Section icon={<Monitor size={16} />} title="Remote Access">
          <div className="grid gap-2">
            <Btn perm="device.manage" className="w-full h-[40px]" disabled={!ready} onClick={() => { if (audit('Live control')) setView('live'); }}>
              <MousePointerClick size={16} />Live Control
            </Btn>
            <div className="grid grid-cols-2 gap-2">
              <Btn variant="ghost" perm="device.manage" className={outline} disabled={!ready} onClick={() => { if (audit('Watch only')) setView('watch'); }}>
                <Eye size={16} />Watch Only
              </Btn>
              <Btn variant="ghost" perm="device.manage" className={outline} disabled={!ready} onClick={() => send('Take screenshot', 'screenshot')}>
                <Camera size={16} />Take Screenshot
              </Btn>
            </div>
          </div>
          {shot && <img src={shot} alt={`Screenshot of ${d.serial}`} className="mt-3 w-full rounded-lg border border-gray-200" />}
        </Section>

        <Section icon={<Globe size={16} />} title="Open Applications & Content">
          <div className="grid grid-cols-2 gap-2">
            <Btn variant="ghost" perm="device.manage" className={outline} disabled={!ready} onClick={() => send('Open YouTube', 'open-url', { url: 'https://m.youtube.com/' })}>
              <Youtube size={16} className="text-[#EF4444]" />YouTube
            </Btn>
            <Btn variant="ghost" perm="device.manage" className={outline} disabled={!ready} onClick={() => send('Back to CareInn', 'go-home')}>
              <Home size={16} className="text-[#4EBEE3]" />CareInn
            </Btn>
          </div>
          <form className="flex gap-2 mt-2" onSubmit={e => {
            e.preventDefault();
            const v = url.trim(); if (!v) return;
            const u = /^https?:\/\//i.test(v) ? v : `https://${v}`;
            send(`Open ${u}`, 'open-url', { url: u });
          }}>
            <div className="relative flex-1 min-w-0">
              <Link2 size={15} className="absolute start-3 top-1/2 -translate-y-1/2 text-[#9CA3AF]" />
              <input value={url} onChange={e => setUrl(e.target.value)} placeholder="Enter website URL (e.g. www.google.com)" disabled={!ready}
                className="w-full h-[40px] ps-9 pe-3 rounded-lg border border-gray-200 text-[13px] outline-none focus:border-[#4EBEE3] disabled:bg-gray-50" />
            </div>
            <Btn variant="ghost" perm="device.manage" type="submit" className={`${outlineBase} px-5`} disabled={!ready}>Open</Btn>
          </form>
        </Section>

        <Section icon={<SlidersHorizontal size={16} />} title="Device Settings">
          {sliders.map(({ label, Icon, val, set, type }) => {
            const commit = () => send(`Set ${label.toLowerCase()}`, type, { value: val });
            return (
              <label key={label} className="flex items-center gap-3 py-1.5 text-[13px] text-[#16274D]">
                <Icon size={16} className="text-[#6B7280]" /><span className="w-[80px]">{label}</span>
                <input type="range" min={0} max={100} value={val} disabled={!ready} className="flex-1 accent-[#4EBEE3]"
                  onChange={e => set(+e.target.value)} onMouseUp={commit} onTouchEnd={commit} onKeyUp={commit} />
                <span className="w-12 text-center border border-gray-200 rounded-md py-0.5">{val}%</span>
              </label>
            );
          })}
        </Section>

        <Section icon={<Wrench size={16} />} title="Troubleshooting & Maintenance">
          <div className="grid grid-cols-2 gap-2">
            <Btn variant="ghost" perm="device.manage" className={outline} disabled={!ready} onClick={() => send('Reload content', 'refresh')}><RefreshCw size={16} />Reload Content</Btn>
            <Btn variant="ghost" perm="device.manage" className={outline} disabled={!ready} onClick={() => send('Restart app', 'restart-app')}><RotateCcw size={16} />Restart App</Btn>
            <Btn variant="ghost" perm="device.manage" className={outline} disabled={!ready} onClick={() => send('Clear cache', 'clear-cache')}><Eraser size={16} />Clear Cache</Btn>
            <Btn variant="ghost" perm="device.manage" className="w-full h-[40px] bg-white border border-[#EF4444] text-[#EF4444] hover:bg-red-50" disabled={!ready} onClick={() => setConfirmReboot(true)}>
              <Power size={16} />Reboot Device
            </Btn>
          </div>
        </Section>

        <Section icon={<History size={16} />} title="Command History"
          right={
            <button type="button" onClick={() => setShowHistory(v => !v)} className="flex items-center gap-2 text-[13px] text-[#6B7280] hover:text-[#16274D]">
              {history.length} command{history.length === 1 ? '' : 's'} in this session
              <ChevronDown size={16} className={showHistory ? 'rotate-180 transition-transform' : 'transition-transform'} />
            </button>
          }>
          {showHistory && (history.length ? (
            <div className="divide-y divide-gray-100">
              {history.map(e => (
                <div key={e.id} className="flex items-center gap-3 py-2 text-[13px]">
                  <div className="min-w-0 flex-1">
                    <div className="text-[#16274D] font-medium truncate">{e.label}</div>
                    {e.detail && <div className="text-[12px] text-[#6B7280] truncate">{e.detail}</div>}
                  </div>
                  <span className="text-[12px] text-[#6B7280] whitespace-nowrap">{new Date(e.at).toLocaleTimeString()}</span>
                  <StatusBadge tone={STATUS_TONE[e.status]}>{e.status}</StatusBadge>
                </div>
              ))}
            </div>
          ) : <p className="text-[13px] text-[#6B7280]">No commands sent yet.</p>)}
        </Section>
      </Modal>
      {confirmReboot && (
        <ConfirmDialog title={`Reboot ${d.serial}?`} danger confirmLabel="Reboot"
          message="The screen goes dark for about a minute. Anyone using the terminal will be interrupted."
          onConfirm={() => { setConfirmReboot(false); send('Reboot device', 'reboot'); }}
          onClose={() => setConfirmReboot(false)} />
      )}
    </>
  );
}

/** Watch Only: a refreshing view built from screenshots. Nothing to approve on the device. */
function WatchOnly({ orgId, serial, onClose }: { orgId: string; serial: string; onClose: () => void }) {
  const [frame, setFrame] = useState<string | null>(null);
  const [status, setStatus] = useState('Connecting…');
  useEffect(() => {
    let stop = false;
    (async () => {
      while (!stop) {
        const t = performance.now();
        const r = await sendCommand(orgId, serial, 'screenshot', {}, 10_000);
        if (stop) break;
        if (r.ok && r.data) { setFrame(r.data); setStatus(`Watching — updated ${new Date().toLocaleTimeString()}`); }
        else setStatus(`No picture: ${r.error ?? 'unknown error'}`);
        await new Promise(res => setTimeout(res, Math.max(0, 1000 - (performance.now() - t))));
      }
    })();
    return () => { stop = true; };
  }, [orgId, serial]);
  return (
    <Modal title={`Watch Only — ${serial}`} subtitle={status} width="max-w-[1100px]" onClose={onClose}
      icon={<Eye size={24} className="text-[#4EBEE3] mt-0.5" />}
      footer={<Btn variant="secondary" onClick={onClose}>Stop watching</Btn>}>
      <div className="bg-[#0B1220] rounded-xl overflow-hidden flex items-center justify-center min-h-[300px]">
        {frame ? <img src={frame} alt={`Screen of ${serial}`} className="w-full h-auto" /> : <span className="text-white/60 text-[13px]">Waiting for the first picture…</span>}
      </div>
      <p className="mt-2 text-[12px] text-[#6B7280]">About one picture per second. Nothing is shown or asked on the device.</p>
    </Modal>
  );
}
