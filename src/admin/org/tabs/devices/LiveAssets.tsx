import { useEffect, useState } from 'react';
import { Camera, Eraser, ExternalLink, MonitorPlay, MousePointerClick, Power, RefreshCw, RotateCcw, SlidersHorizontal, Sun, Volume2 } from 'lucide-react';
import { toast } from 'sonner';
import { Btn, DataTable, FilterSelect, IconBtn, Modal, StatusBadge, fmtAgo, type Column } from '../../../ui';
import { mutate } from '../../../store/adminStore';
import type { Device } from '../../../store/types';
import { orgDevices, type OrgTabProps } from '../../shared';
import LiveControl from './LiveControl';
import { deviceLinkConfigured, sendCommand, useLiveDevices, useRegistry, type CommandType } from '../../../lib/deviceLink';

const connection = (d: Device) => (d.online ? 'online' : d.lastSeen ? 'offline' : 'never');

const ConnBadge = ({ d }: { d: Device }) => {
  const c = connection(d);
  return c === 'online' ? <StatusBadge tone="green" dot>Online</StatusBadge>
    : c === 'offline' ? <StatusBadge tone="red" dot>Offline</StatusBadge>
    : <StatusBadge tone="gray">Never connected</StatusBadge>;
};

export default function LiveAssets({ org, db }: OrgTabProps) {
  const [, setTick] = useState(0);
  const [conn, setConn] = useState('');
  const [control, setControl] = useState<Device | null>(null);

  // Re-render every 15 s so the "last seen" text stays current without a reload.
  useEffect(() => {
    const t = setInterval(() => setTick(n => n + 1), 15_000);
    return () => clearInterval(t);
  }, []);

  // POC: devices connected to the live channel override the stored online / last-seen values.
  const live = useLiveDevices(org.id);
  // Registered terminals only: this site's devices, plus ones registered from another browser.
  const { rows: registry } = useRegistry(org.id);
  const stored = orgDevices(db, org.id).filter(d => d.registered);
  const fromRegistry: Device[] = registry.filter(r => r.status === 'registered' && !stored.some(d => d.serial === r.serial)).map(r => ({
    id: `reg-${r.serial}`, deviceId: r.serial, serial: r.serial, type: 'bedside', model: r.info.model || '', androidVersion: '',
    careinnVersion: r.info.uiVersion || '', ip: r.info.ip || '', orgId: org.id, registered: true, online: false,
    proxyRegistered: false, lastSeen: r.last_seen, building: '', floor: '', room: '', bed: '',
  } as unknown as Device));
  const devices = [...stored, ...fromRegistry].map(d => {
    const l = live[d.serial];
    return l ? { ...d, online: true, lastSeen: l.at || new Date().toISOString(), ip: l.ip || d.ip, live: true } : d;
  });
  const rows = devices.filter(d => (!conn || connection(d) === conn));

  const columns: Column<Device>[] = [
    { key: 'conn', header: 'Connection', sort: d => connection(d), render: d => <ConnBadge d={d} /> },
    { key: 'seen', header: 'Last seen', sort: d => (d.lastSeen ? new Date(d.lastSeen).getTime() : 0),
      render: d => <span title="Last heartbeat received from the device">{fmtAgo(d.lastSeen)}</span> },
    { key: 'serial', header: 'Serial number', sort: d => d.serial, render: d => <span className="font-medium font-mono text-[13px]">{d.serial}</span> },
    { key: 'room', header: 'Room / Bed', sort: d => d.room, render: d => [d.room, d.bed].filter(Boolean).join(' / ') || '—' },
    { key: 'act', header: '', className: 'text-end', render: d => (
      <IconBtn label="Remote control" perm="device.manage" onClick={() => setControl(d)}><MonitorPlay size={16} /></IconBtn>
    ) },
  ];

  return (
    <>
      <DataTable rows={rows} columns={columns} rowKey={d => d.id} itemLabel="devices" pageSize={25}
        search={d => `${d.serial} ${d.room} ${d.bed}`}
        emptyTitle={devices.length ? 'No devices match the filters' : 'No registered devices yet — register a detected device in Register Assets'}
        toolbar={
          <>
            <FilterSelect label="Connection" value={conn} onChange={setConn}
              options={[{ value: 'online', label: 'Online' }, { value: 'offline', label: 'Offline' }, { value: 'never', label: 'Never connected' }]} />
          </>
        } />
      {control && <RemoteControl device={devices.find(x => x.id === control.id) ?? control} live={live[control.serial]} orgId={org.id} onClose={() => setControl(null)} />}
    </>
  );
}

const COMMANDS = [
  { id: 'screenshot' as CommandType, label: 'Take screenshot', icon: Camera },
  { id: 'refresh' as CommandType, label: 'Reload content', icon: RefreshCw },
  { id: 'restart-app' as CommandType, label: 'Restart app', icon: RotateCcw },
  { id: 'clear-cache' as CommandType, label: 'Clear cache', icon: Eraser },
  { id: 'reboot' as CommandType, label: 'Reboot device', icon: Power, confirm: true },
] as const;

function RemoteControl({ device: d, live, orgId, onClose }: { device: Device; live?: { volume?: number; brightness?: number }; orgId: string; onClose: () => void }) {
  const [volume, setVolume] = useState(live?.volume ?? 50);
  const [brightness, setBrightness] = useState(live?.brightness ?? 70);
  const [shot, setShot] = useState<string | null>(null);
  const [url, setUrl] = useState('');
  const [liveCtl, setLiveCtl] = useState(false);
  const [sent, setSent] = useState<{ label: string; at: string }[]>([]);

  const send = async (label: string, type: CommandType, params: Record<string, unknown> = {}) => {
    const detail = params.value !== undefined ? `${params.value}%` : '';
    const ok = mutate('device.manage', { action: `Remote command: ${label}`, resource: `Device ${d.serial}`, orgId, detail }, () => {});
    if (!ok) return toast.error('You do not have permission to control devices.');
    const entry = detail ? `${label} — ${detail}` : label;
    if (!deviceLinkConfigured || !live) {
      setSent(s => [{ label: `${entry} (queued)`, at: new Date().toISOString() }, ...s].slice(0, 8));
      return toast.success(`${label} queued — runs when ${d.serial} reconnects`);
    }
    const r = await sendCommand(orgId, d.serial, type, params);
    setSent(s => [{ label: `${entry} — ${r.ok ? 'done' : `failed: ${r.error}`}`, at: new Date().toISOString() }, ...s].slice(0, 8));
    if (!r.ok) return toast.error(`${label} failed: ${r.error}`);
    if (type === 'screenshot' && r.data) setShot(r.data);
    toast.success(`${label} done on ${d.serial}`);
  };

  const Row = ({ k, v }: { k: string; v: React.ReactNode; key?: React.Key }) => (
    <div className="flex justify-between gap-4 py-1.5 border-b border-gray-100 text-[13px]"><span className="text-[#6B7280]">{k}</span><span className="text-[#16274D] font-medium text-end">{v}</span></div>
  );

  return (
    liveCtl ? <LiveControl orgId={orgId} serial={d.serial} onClose={() => setLiveCtl(false)} /> :
    <Modal title={`Remote control — ${d.serial}`} onClose={onClose} footer={<Btn variant="secondary" onClick={onClose}>Close</Btn>}>
      <div className="grid gap-5">
        <div>
          <div className="text-[12px] font-semibold uppercase text-[#6B7280] mb-1">Status</div>
          <Row k="Connection" v={<ConnBadge d={d} />} />
          <Row k="Last seen" v={fmtAgo(d.lastSeen)} />
          <Row k="Mode" v={d.proxyRegistered ? 'Local' : 'Cloud'} />
          <Row k="IP address" v={d.ip || '—'} />
          <Row k="Android" v={d.androidVersion || '—'} />
          <Row k="Location" v={[d.room && `Room ${d.room}`, d.bed && `Bed ${d.bed}`].filter(Boolean).join(' · ') || '—'} />
        </div>
        <div>
          <div className="text-[12px] font-semibold uppercase text-[#6B7280] mb-1">Actions</div>
          <Btn perm="device.manage" className="w-full justify-center h-[38px] mb-2" disabled={!live}
            onClick={() => { if (mutate('device.manage', { action: 'Remote command: Live control', resource: `Device ${d.serial}`, orgId }, () => {})) setLiveCtl(true); }}>
            <MousePointerClick size={16} />Live control{!live && ' (device offline)'}
          </Btn>
          <div className="grid grid-cols-3 gap-2">
            {COMMANDS.map(c => (
              <Btn key={c.id} variant={c.id === 'reboot' ? 'danger' : 'secondary'} perm="device.manage" className="justify-start whitespace-nowrap h-[34px] text-[13px]"
                onClick={() => { if ('confirm' in c && !window.confirm(`Reboot ${d.serial}? The screen goes dark for about a minute.`)) return; send(c.label, c.id); }}>
                <c.icon size={15} />{c.label}
              </Btn>
            ))}
          </div>
          <div className="flex items-center gap-2 mt-3 text-[13px] text-[#16274D]">
            <ExternalLink size={15} /><span className="w-[72px]">Open</span>
            <Btn variant="secondary" perm="device.manage" className="h-[34px] text-[13px] whitespace-nowrap" onClick={() => send('Open YouTube', 'open-url', { url: 'https://m.youtube.com/' })}>YouTube</Btn>
            <Btn variant="secondary" perm="device.manage" className="h-[34px] text-[13px] whitespace-nowrap" onClick={() => send('Open YouTube app', 'open-app', { package: 'com.google.android.youtube' })}>YouTube app</Btn>
            <Btn variant="secondary" perm="device.manage" className="h-[34px] text-[13px] whitespace-nowrap" onClick={() => send('Back to CareInn', 'go-home')}>CareInn</Btn>
          </div>
          <form className="flex items-center gap-2 mt-2 ps-[100px]" onSubmit={e => { e.preventDefault(); const u = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`; if (url.trim()) send(`Open ${u}`, 'open-url', { url: u }); }}>
            <input value={url} onChange={e => setUrl(e.target.value)} placeholder="Website address, e.g. google.com" className="flex-1 h-[34px] px-3 rounded-lg border border-gray-200 text-[13px] outline-none focus:border-[#4EBEE3]" />
            <Btn variant="secondary" perm="device.manage" className="h-[34px] text-[13px]" type="submit">Open</Btn>
          </form>
          {([['Volume', Volume2, volume, setVolume], ['Brightness', Sun, brightness, setBrightness]] as const).map(([label, Icon, val, set]) => (
            <label key={label} className="flex items-center gap-3 mt-3 text-[13px] text-[#16274D]">
              <Icon size={15} /><span className="w-[72px]">{label}</span>
              <input type="range" min={0} max={100} value={val} className="flex-1 accent-[#4EBEE3]"
                onChange={e => set(+e.target.value)} onMouseUp={() => send(`Set ${label.toLowerCase()}`, label === 'Volume' ? 'set-volume' : 'set-brightness', { value: val })} onTouchEnd={() => send(`Set ${label.toLowerCase()}`, label === 'Volume' ? 'set-volume' : 'set-brightness', { value: val })} />
              <span className="w-9 text-end">{val}%</span>
            </label>
          ))}
        </div>
      </div>
      {shot && (
        <div className="mt-5">
          <div className="text-[12px] font-semibold uppercase text-[#6B7280] mb-1">Latest screenshot</div>
          <img src={shot} alt={`Screenshot of ${d.serial}`} className="w-full rounded-lg border border-gray-200" />
        </div>
      )}
      <div className="mt-5">
        <div className="text-[12px] font-semibold uppercase text-[#6B7280] mb-1 flex items-center gap-1.5"><SlidersHorizontal size={13} />Sent this session</div>
        {sent.length ? sent.map((s, i) => <Row key={i} k={s.label} v={fmtAgo(s.at)} />) : <p className="text-[13px] text-[#6B7280] py-1.5">No commands sent yet.</p>}
      </div>
    </Modal>
  );
}
