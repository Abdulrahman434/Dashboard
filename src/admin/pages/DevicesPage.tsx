/**
 * Device Inventory — every terminal across all organizations.
 * Online/last-seen come from device heartbeats. TODO(backend): GET /devices with
 * server-side filters; heartbeats are not simulated here.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { MonitorSmartphone, Plus, ArrowLeftRight, Trash2, Info } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { useAdminDb, mutate, uid, orgName, can } from '../store/adminStore';
import { placeAll, placeInRegistry, recentlySeen, retryHint, typeOfApp, useLiveAcross, useRegistry } from '../lib/deviceLink';
import type { AdminDb, Device, DeviceType, Product } from '../store/types';
import {
  PageHeader, PageBody, Btn, IconBtn, DataTable, StatusBadge, FilterSelect, FormDrawer, ConfirmDialog, Modal, EmptyState, Checkbox,
  inputCls, fmtAgo, fmtDate, DEVICE_TYPE_LABEL, type Column, type FormField,
} from '../ui';

const UNASSIGNED = '__none';

const productFor = (t: DeviceType): Product => (t === 'nurse-station' ? 'nurse-station' : 'careinn');

/** Compare dotted versions numerically; suffixes like "-beta" are ignored. */
function cmpVersion(a: string, b: string) {
  const pa = a.split('-')[0].split('.').map(n => parseInt(n, 10) || 0);
  const pb = b.split('-')[0].split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

function latestStable(db: AdminDb, product: Product) {
  return db.software.filter(s => s.product === product && s.channel === 'stable')
    .sort((a, b) => b.versionCode - a.versionCode)[0];
}

const locText = (d: Device) => [d.building, d.floor && `Floor ${d.floor}`, d.room && `Room ${d.room}`, d.bed && `Bed ${d.bed}`].filter(Boolean).join(' · ') || '—';

interface NewDevice { deviceId: string; serial: string; type: string; model: string; androidVersion: string; careinnVersion: string; ip: string }

export default function DevicesPage() {
  const db = useAdminDb();
  const initial = useMemo(() => new URLSearchParams(window.location.search), []);
  const [org, setOrg] = useState(initial.get('org') ?? '');
  const [type, setType] = useState('');
  const [reg, setReg] = useState(initial.get('status') === 'unregistered' ? 'unregistered' : '');
  const [conn, setConn] = useState(['online', 'offline'].includes(initial.get('status') ?? '') ? initial.get('status')! : '');
  const [version, setVersion] = useState('');

  const [adding, setAdding] = useState(false);
  const [details, setDetails] = useState<string | null>(null);
  const [assign, setAssign] = useState<{ ids: string[]; clear?: () => void } | null>(null);
  const [bulkDelete, setBulkDelete] = useState<{ ids: string[]; clear: () => void } | null>(null);

  const stable = useMemo(() => ({ careinn: latestStable(db, 'careinn'), ns: latestStable(db, 'nurse-station') }), [db]);
  // The APK reports its real version (e.g. 1.2.38); store releases use another numbering, so no update hint.
  const updateFor = (_d: Device): string | null => null;

  // Devices the CareInn APK reported (detected or registered) that are not in the inventory yet.
  const { rows: registry, reload } = useRegistry('*');
  const reported = useMemo(() => {
    const known = new Set(db.devices.map(d => d.serial.toLowerCase()));
    const orgIds = new Set(db.organizations.map(o => o.id));
    // Web visitors (browser tests) and test rows are not devices.
    return registry.filter(r => r.status !== 'ignored' && r.info.app !== 'browser-test' && !/^CT-TEST-/i.test(r.serial) && !known.has(r.serial.toLowerCase())).map((r): Device => ({
      id: `reg-${r.serial}`, deviceId: r.serial, serial: r.serial, type: typeOfApp(r.info.app), model: [r.info.manufacturer, r.info.model].filter(Boolean).join(' '),
      androidVersion: (r.info as { android?: string }).android ?? '', careinnVersion: r.info.appVersion || r.info.uiVersion || '', ip: r.info.ip ?? '',
      orgId: r.site && orgIds.has(r.site) ? r.site : null, registered: r.status === 'registered',
      online: false, proxyRegistered: false, lastSeen: r.last_seen,
      building: '', floor: '', room: '', bed: '', groupIds: [],
    }));
  }, [registry, db.devices, db.organizations]);
  const live = useLiveAcross(db.organizations.map(o => o.id));
  const seen = useMemo(() => new Map(registry.map(r => [r.serial.toLowerCase(), r.last_seen])), [registry]);
  const allDevices = useMemo(() => [...db.devices, ...reported].map(d => {
    const reported = seen.get(d.serial.toLowerCase());
    const on = !!live[d.serial] || recentlySeen(reported);
    const last = live[d.serial] ? new Date().toISOString() : reported ?? d.lastSeen;
    return { ...d, online: on, lastSeen: last };
  }), [db.devices, reported, live, seen]);

  const setRegistered = async (d: Device, on: boolean) => {
    if (!can('device.manage')) return toast.error('You do not have permission to register devices');
    if (on && !d.orgId) { if (!d.id.startsWith('reg-')) setAssign({ ids: [d.id] }); return toast.error('Assign the device to a site first'); }
    const ok = mutate('device.manage', { action: on ? 'Device registered' : 'Device unregistered', resource: `Device ${d.deviceId}`, orgId: d.orgId }, draft => {
      if (d.id.startsWith('reg-')) draft.devices.push({ ...d, id: uid('dev'), registered: on });
      else { const x = draft.devices.find(y => y.id === d.id); if (x) x.registered = on; }
    });
    if (!ok) return;
    const saved = await placeInRegistry(d.serial, d.orgId, on ? 'registered' : 'detected');
    reload();
    if (!saved) return toast.error(`${d.deviceId}: could not reach the device list`, { description: retryHint(on) });
    toast.success(`${d.deviceId} ${on ? 'registered' : 'unregistered'}`);
  };

  /** Inline site change. Group memberships belong to one site, so they are cleared. */
  const moveTo = async (d: Device, orgId: string | null) => {
    if (orgId === d.orgId) return;
    const ok = mutate('device.reassign', { action: 'Reassign devices', resource: `Device ${d.deviceId}`, orgId,
      detail: `${orgName(db, d.orgId)} → ${orgName(db, orgId)}` }, draft => {
      if (d.id.startsWith('reg-')) draft.devices.push({ ...d, id: uid('dev'), orgId, registered: !!orgId && d.registered, online: false, groupIds: [] });
      else { const x = draft.devices.find(y => y.id === d.id); if (x) { x.orgId = orgId; x.groupIds = []; if (!orgId) x.registered = false; } }
    });
    if (!ok) return toast.error('You do not have permission to change the site');
    const saved = await placeInRegistry(d.serial, orgId, d.registered ? 'registered' : undefined);
    reload();
    if (!saved) return toast.error(`${d.deviceId}: could not reach the device list`, { description: retryHint(!!orgId && d.registered) });
    toast.success(`${d.deviceId} moved to ${orgName(db, orgId)}`);
  };

  const rows = useMemo(() => allDevices.filter(d => {
    if (org === UNASSIGNED ? d.orgId !== null : org && d.orgId !== org) return false;
    if (type && d.type !== type) return false;
    if (reg === 'registered' && !(d.orgId && d.registered)) return false;
    if (reg === 'unregistered' && d.orgId && d.registered) return false;
    if (conn === 'online' && !d.online) return false;
    if (conn === 'offline' && d.online) return false;
    if (version && d.careinnVersion !== version) return false;
    return true;
  }), [allDevices, org, type, reg, conn, version]);

  const versions = Array.from(new Set<string>(allDevices.map(d => d.careinnVersion).filter(v => !!v))).sort((a, b) => cmpVersion(b, a));
  const filtersOn = !!(org || type || reg || conn || version);

  const columns: Column<Device>[] = [
    { key: 'id', header: 'Device ID', sort: d => d.deviceId, render: d => <span className="font-mono font-medium">{d.deviceId}</span> },
    { key: 'serial', header: 'Serial', sort: d => d.serial, render: d => <span className="font-mono text-[12px]">{d.serial}</span> },
    { key: 'type', header: 'Type', sort: d => d.type, render: d => DEVICE_TYPE_LABEL[d.type] },
    { key: 'model', header: 'Model', sort: d => d.model, render: d => d.model },
    { key: 'android', header: 'Android', sort: d => d.androidVersion, render: d => d.androidVersion },
    { key: 'ver', header: 'CareInn', sort: d => d.careinnVersion, render: d => { const u = updateFor(d); return (
      <div className="flex items-center gap-1.5"><span className="font-mono">{d.careinnVersion}</span>{u && <StatusBadge tone="blue">Update {u}</StatusBadge>}</div>); } },
    { key: 'ip', header: 'IP', render: d => <span className="font-mono text-[12px]">{d.ip || '—'}</span> },
    { key: 'org', header: 'Site', sort: d => orgName(db, d.orgId), render: d => (
      <select aria-label={`Site of ${d.deviceId}`} value={d.orgId ?? ''} onClick={e => e.stopPropagation()}
        onChange={e => moveTo(d, e.target.value || null)}
        className="h-[30px] max-w-[180px] px-2 border-2 border-gray-200 rounded-lg text-[12.5px] bg-white focus:outline-none focus:border-[#4EBEE3]">
        <option value="">Unassigned</option>
        {db.organizations.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>) },
    { key: 'reg', header: 'Registered', sort: d => (d.orgId && d.registered ? 1 : 0), render: d => (
      <span onClick={e => e.stopPropagation()} className="flex">
        <Checkbox label={`Register ${d.deviceId}`} checked={!!(d.orgId && d.registered)} onChange={v => setRegistered(d, v)} />
      </span>) },
    { key: 'conn', header: 'Connectivity', sort: d => d.lastSeen ?? '', render: d => (
      <div><StatusBadge tone={d.online ? 'green' : 'red'} dot>{d.online ? 'Online' : 'Offline'}</StatusBadge><div className="text-[11px] text-[#6B7280] mt-0.5">{fmtAgo(d.lastSeen)}</div></div>) },
    { key: 'loc', header: 'Location', render: d => <span className="text-[12px]">{locText(d)}</span> },
    { key: 'act', header: '', render: d => (
      <span className="flex" onClick={e => e.stopPropagation()}>
        <IconBtn label="Details" onClick={() => setDetails(d.id)}><Info size={15} /></IconBtn>
      </span>) },
  ];

  const add = (v: NewDevice) => {
    const ok = mutate('device.manage', { action: 'Add device', resource: `Device ${v.deviceId.trim()}`, detail: `Serial ${v.serial.trim()} · ${DEVICE_TYPE_LABEL[v.type]}` }, d => {
      d.devices.push({
        id: uid('dev'), deviceId: v.deviceId.trim(), serial: v.serial.trim(), type: v.type as DeviceType, model: v.model.trim(),
        androidVersion: v.androidVersion.trim(), careinnVersion: v.careinnVersion.trim(), ip: v.ip.trim(),
        orgId: null, registered: false, online: false, proxyRegistered: false, lastSeen: null,
        building: '', floor: '', room: '', bed: '', groupIds: [],
      });
    });
    if (ok) { toast.success(`Device ${v.deviceId} added (unregistered)`); setAdding(false); } else toast.error('You do not have permission to add devices');
  };

  const deviceFields: FormField<NewDevice>[] = [
    { name: 'deviceId', label: 'Device ID', required: true, placeholder: 'e.g. BED-0101' },
    { name: 'serial', label: 'Serial number', required: true },
    { name: 'type', label: 'Type', kind: 'select', required: true, options: Object.entries(DEVICE_TYPE_LABEL).map(([value, label]) => ({ value, label })) },
    { name: 'model', label: 'Model', required: true },
    { name: 'androidVersion', label: 'Android version', required: true, placeholder: 'e.g. 11' },
    { name: 'careinnVersion', label: 'CareInn version', required: true, placeholder: 'e.g. 1.20.0' },
    { name: 'ip', label: 'IP address', placeholder: 'e.g. 10.10.1.21' },
  ];

  const validateDevice = (v: NewDevice) => {
    const id = v.deviceId.trim().toLowerCase(); const sn = v.serial.trim().toLowerCase();
    if (db.devices.some(d => d.deviceId.toLowerCase() === id)) return `Device ID ${v.deviceId} already exists.`;
    if (db.devices.some(d => d.serial.toLowerCase() === sn)) return `Serial ${v.serial} already exists.`;
    if (v.ip.trim() && !/^\d{1,3}(\.\d{1,3}){3}$/.test(v.ip.trim())) return 'IP address must look like 10.0.0.1.';
    return null;
  };

  const doBulkDelete = (ids: string[], clear: () => void) => {
    const targets = db.devices.filter(d => ids.includes(d.id) && d.orgId === null);
    const ok = mutate('device.manage', { action: 'Delete devices', resource: `${targets.length} unassigned devices`, detail: targets.map(t => t.deviceId).join(', ') }, d => {
      const del = new Set(targets.map(t => t.id));
      d.devices = d.devices.filter(x => !del.has(x.id));
    });
    if (ok) { toast.success(`${targets.length} devices deleted`); clear(); } else toast.error('You do not have permission to delete devices');
  };

  return (
    <div className="h-full flex flex-col">
      <PageHeader icon={<MonitorSmartphone size={18} />} title="Device Inventory"
        actions={<Btn perm="device.manage" onClick={() => setAdding(true)}><Plus size={15} />Add device</Btn>} />
      <PageBody>
        <DataTable rows={rows} columns={columns} rowKey={d => d.id} selectable itemLabel="devices" onRowClick={d => { if (!d.id.startsWith('reg-')) setDetails(d.id); }}
          search={d => `${d.deviceId} ${d.serial} ${d.model} ${d.ip} ${orgName(db, d.orgId)} ${locText(d)}`}
          emptyTitle={filtersOn ? 'No devices match these filters' : 'No devices yet'}
          toolbar={<>
            <FilterSelect label="Site" value={org} onChange={setOrg}
              options={[{ value: UNASSIGNED, label: 'Unassigned' }, ...db.organizations.map(o => ({ value: o.id, label: o.name }))]} />
            <FilterSelect label="Type" value={type} onChange={setType} options={Object.entries(DEVICE_TYPE_LABEL).map(([value, label]) => ({ value, label }))} />
            <FilterSelect label="Registration" value={reg} onChange={setReg} options={[{ value: 'registered', label: 'Registered' }, { value: 'unregistered', label: 'Unregistered' }]} />
            <FilterSelect label="Connectivity" value={conn} onChange={setConn} options={[{ value: 'online', label: 'Online' }, { value: 'offline', label: 'Offline' }]} />
            <FilterSelect label="Version" value={version} onChange={setVersion} options={versions.map(v => ({ value: v, label: v }))} />
            {filtersOn && <Btn variant="ghost" onClick={() => { setOrg(''); setType(''); setReg(''); setConn(''); setVersion(''); }}>Clear filters</Btn>}
          </>}
          bulk={(ids, clear) => <>
            <Btn variant="secondary" perm="device.reassign" onClick={() => setAssign({ ids, clear })}><ArrowLeftRight size={14} />Assign to site</Btn>
            <Btn variant="danger" perm="device.manage" onClick={() => setBulkDelete({ ids, clear })}><Trash2 size={14} />Delete</Btn>
          </>} />
      </PageBody>

      {adding && (
        <FormDrawer<NewDevice> title="Add device" saveLabel="Add device" fields={deviceFields} validate={validateDevice}
          initial={{ deviceId: '', serial: '', type: 'bedside', model: '', androidVersion: '', careinnVersion: stable.careinn?.versionName ?? '', ip: '' }}
          onSave={add} onClose={() => setAdding(false)}
/>
      )}
      {details && <DeviceDetails db={db} id={details} updateFor={updateFor} onClose={() => setDetails(null)} onAssign={() => setAssign({ ids: [details] })} />}
      {assign && <AssignDialog db={db} devices={allDevices.filter(d => assign.ids.includes(d.id))} onClose={() => setAssign(null)} onDone={() => { assign.clear?.(); setAssign(null); reload(); }} />}
      {bulkDelete && (() => {
        const sel = db.devices.filter(d => bulkDelete.ids.includes(d.id));
        const deletable = sel.filter(d => d.orgId === null);
        const skipped = sel.length - deletable.length;
        return deletable.length === 0 ? (
          <ConfirmDialog title="Nothing to delete" confirmLabel="OK" onConfirm={() => {}} onClose={() => setBulkDelete(null)}
            message="Only unassigned devices can be deleted. Remove the selected devices from their site first." />
        ) : (
          <ConfirmDialog danger title="Delete devices" confirmLabel={`Delete ${deletable.length}`}
            onConfirm={() => doBulkDelete(bulkDelete.ids, bulkDelete.clear)} onClose={() => setBulkDelete(null)}
            message={<>
              <p>Permanently delete {deletable.length} unassigned device{deletable.length === 1 ? '' : 's'}: <span className="font-mono">{deletable.map(d => d.deviceId).join(', ')}</span>.</p>
              {skipped > 0 && <p className="mt-2 text-amber-700">{skipped} selected device{skipped === 1 ? ' is' : 's are'} assigned to a site and will be skipped.</p>}
            </>} />
        );
      })()}
    </div>
  );
}

function AssignDialog({ db, devices, onClose, onDone }: { db: AdminDb; devices: Device[]; onClose: () => void; onDone: () => void }) {
  const [target, setTarget] = useState('');
  const [confirm, setConfirm] = useState(false);
  const toId = target === UNASSIGNED ? null : target || undefined;
  const from = [...new Set(devices.map(d => orgName(db, d.orgId)))].join(', ');
  const moving = devices.filter(d => toId !== undefined && d.orgId !== toId);

  const apply = async () => {
    if (toId === undefined) return;
    const ok = mutate('device.reassign', {
      action: 'Reassign devices', resource: moving.length === 1 ? `Device ${moving[0].deviceId}` : `${moving.length} devices`,
      orgId: toId, detail: `${from} → ${orgName(db, toId)} · ${moving.map(m => m.deviceId).join(', ')} · groups cleared`,
    }, d => {
      const set = new Set(moving.map(m => m.id));
      d.devices = d.devices.map(x => set.has(x.id) ? { ...x, orgId: toId, groupIds: [], registered: toId ? x.registered : false } : x);
      // Devices that only reported themselves so far join the inventory at that site.
      moving.filter(m => m.id.startsWith('reg-')).forEach(m => d.devices.push({ ...m, id: uid('dev'), orgId: toId, registered: !!toId && m.registered, online: false, groupIds: [] }));
    });
    if (!ok) { toast.error('You do not have permission to reassign devices'); return onClose(); }
    const failed = await placeAll(moving.map(m => ({ serial: m.serial, site: toId, status: m.registered ? 'registered' as const : undefined })));
    if (failed.length) toast.error(`Could not reach the device list for ${failed.join(', ')}`, { description: retryHint(!!toId && moving.every(m => m.registered)) });
    else toast.success(`${moving.length} device${moving.length === 1 ? '' : 's'} moved to ${orgName(db, toId)}`);
    onDone();
  };

  if (confirm) return (
    <ConfirmDialog title="Confirm site change" confirmLabel="Move devices" onConfirm={apply} onClose={() => setConfirm(false)}
      message={<>
        <p><b>From:</b> {from}</p>
        <p><b>To:</b> {orgName(db, toId ?? null)}</p>
        <p className="mt-2">{moving.length} device{moving.length === 1 ? '' : 's'}: <span className="font-mono">{moving.map(m => m.deviceId).join(', ')}</span></p>
        <p className="mt-2 text-[#6B7280]">Group memberships are cleared because groups belong to one site. The device receives the new site's configuration on its next sync.</p>
      </>} />
  );

  return (
    <Modal title="Assign to site" subtitle={`${devices.length} device${devices.length === 1 ? '' : 's'} · currently ${from}`} onClose={onClose}
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn disabled={!moving.length} onClick={() => setConfirm(true)}>Continue</Btn></>}>
      <label className="block text-[13px] font-medium text-[#16274D] mb-1">Site</label>
      <select className={inputCls} value={target} onChange={e => setTarget(e.target.value)}>
        <option value="">Select…</option>
        <option value={UNASSIGNED}>Unassigned (remove from site)</option>
        {db.organizations.map(o => <option key={o.id} value={o.id}>{o.name} ({o.code})</option>)}
      </select>
      {toId !== undefined && moving.length === 0 && <p className="text-[12px] text-[#6B7280] mt-2">The selected devices are already in this site.</p>}
    </Modal>
  );
}

function DeviceDetails({ db, id, updateFor, onClose, onAssign }: { db: AdminDb; id: string; updateFor: (d: Device) => string | null; onClose: () => void; onAssign: () => void }) {
  const d = db.devices.find(x => x.id === id);
  if (!d) return null;
  const groups = db.groups.filter(g => d.groupIds.includes(g.id)).map(g => g.name);
  const history = db.audit.filter(a => a.resource.includes(d.deviceId) || (a.detail ?? '').includes(d.deviceId)).slice(0, 20);
  const update = updateFor(d);
  const props: [string, ReactNode][] = [
    ['Device ID', <span className="font-mono">{d.deviceId}</span>], ['Serial', <span className="font-mono">{d.serial}</span>],
    ['Type', DEVICE_TYPE_LABEL[d.type]], ['Model', d.model], ['Android', d.androidVersion],
    ['CareInn version', <>{d.careinnVersion}{update && <span className="ms-2"><StatusBadge tone="blue">Update {update} available</StatusBadge></span>}</>],
    ['IP address', d.ip || '—'], ['Site', orgName(db, d.orgId)],
    ['Registration', d.orgId && d.registered ? 'Registered' : 'Unregistered'], ['Proxy registered', d.proxyRegistered ? 'Yes' : 'No'],
    ['Connectivity', <>{d.online ? 'Online' : 'Offline'} · last seen {fmtAgo(d.lastSeen)}</>],
    ['Location', locText(d)], ['Groups', groups.length ? groups.join(', ') : '—'],
  ];
  return (
    <Modal title={`Device ${d.deviceId}`} subtitle={`${DEVICE_TYPE_LABEL[d.type]} · ${d.model}`} onClose={onClose} width="max-w-2xl"
      footer={<><Btn variant="ghost" onClick={onClose}>Close</Btn><Btn variant="secondary" perm="device.reassign" onClick={() => { onClose(); onAssign(); }}><ArrowLeftRight size={14} />Change site</Btn></>}>
      <dl className="grid grid-cols-[160px_1fr] gap-x-4 gap-y-2 text-[13px]">
        {props.map(([k, v]) => <div key={k} className="contents"><dt className="text-[#6B7280]">{k}</dt><dd className="text-[#16274D]">{v}</dd></div>)}
      </dl>
      <h4 className="text-[14px] font-semibold text-[#16274D] mt-5 mb-2">Activity history</h4>
      {history.length === 0 ? <EmptyState title="No recorded activity" hint="Admin actions on this device will appear here." /> : (
        <ul className="divide-y divide-gray-100 text-[13px] border border-gray-100 rounded-lg">
          {history.map(a => (
            <li key={a.id} className="px-3 py-2 flex items-start justify-between gap-3">
              <div className="min-w-0"><div className="text-[#16274D]">{a.action}</div>
                <div className="text-[12px] text-[#6B7280]">{a.actor} · {fmtDate(a.at)} {new Date(a.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}{a.detail && ` · ${a.detail}`}</div></div>
              <StatusBadge tone={a.result === 'success' ? 'green' : 'red'}>{a.result}</StatusBadge>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
