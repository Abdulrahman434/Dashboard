import { useMemo, useState } from 'react';
import { Network, PackagePlus, Pencil, Plus, Unlink } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { can, mutate, uid } from '../../../store/adminStore';
import {
  Btn, ConfirmDialog, DEVICE_TYPE_LABEL, DataTable, EmptyState, FilterSelect, FormDrawer, IconBtn, InfoBanner, Modal,
  StatusBadge, Toggle, type Column, type FormField,
} from '../../../ui';
import type { AdminDb, Device, DeviceType } from '../../../store/types';
import { DEVICE_TYPES, orgDevices, orgGroups, type OrgTabProps } from '../../shared';

interface LocForm { building: string; floor: string; room: string; bed: string; groupIds: string[] }
interface NewForm { deviceId: string; serial: string; type: string; model: string; ip: string }

/** Returns an error message when registering `count` more devices of `type` would exceed the license. */
function capacityError(db: AdminDb, orgId: string, type: DeviceType, count: number): string | null {
  const sub = db.subscriptions.find(s => s.orgId === orgId && s.product === type);
  if (!sub) return `No ${DEVICE_TYPE_LABEL[type]} subscription for this organization.`;
  const used = db.devices.filter(d => d.orgId === orgId && d.type === type && d.registered).length;
  if (used + count > sub.allowedDevices) return `${DEVICE_TYPE_LABEL[type]} license allows ${sub.allowedDevices}; ${used} already registered.`;
  return null;
}

export default function RegisterAssets({ org, db }: OrgTabProps) {
  const [type, setType] = useState('');
  const [reg, setReg] = useState('');
  const [editing, setEditing] = useState<Device | null>(null);
  const [adding, setAdding] = useState(false);
  const [creating, setCreating] = useState(false);
  const [releasing, setReleasing] = useState<Device | null>(null);
  const [proxyConfirm, setProxyConfirm] = useState(false);
  const [proxyResult, setProxyResult] = useState<{ updated: number; already: number; skipped: number; proxy: string } | null>(null);

  const devices = orgDevices(db, org.id);
  const groups = orgGroups(db, org.id);
  const proxy = db.servers.find(s => s.orgId === org.id && s.kind === 'on-premise' && s.active) ?? null;
  const rows = devices.filter(d => (!type || d.type === type) && (!reg || (reg === 'yes') === d.registered));

  const setRegistered = (ids: string[], value: boolean) => {
    const targets = devices.filter(d => ids.includes(d.id) && d.registered !== value);
    if (!targets.length) return;
    if (value) {
      for (const t of DEVICE_TYPES) {
        const n = targets.filter(d => d.type === t).length;
        const err = n ? capacityError(db, org.id, t, n) : null;
        if (err) return toast.error(`Cannot register: ${err}`);
      }
    }
    const ok = mutate('device.manage', { action: value ? 'Devices registered' : 'Devices unregistered', resource: 'Devices', orgId: org.id,
      detail: targets.map(d => d.deviceId).join(', ') }, draft => {
      draft.devices.forEach(d => {
        if (d.orgId === org.id && targets.some(t => t.id === d.id)) {
          d.registered = value;
          if (!value) d.proxyRegistered = false;
        }
      });
    });
    if (!ok) return toast.error('You do not have permission to manage devices.');
    toast.success(`${targets.length} device(s) ${value ? 'registered' : 'unregistered'}`);
  };

  const registerOnProxy = () => {
    if (!proxy) return;
    const updated = devices.filter(d => d.registered && !d.proxyRegistered);
    const already = devices.filter(d => d.registered && d.proxyRegistered).length;
    const skipped = devices.filter(d => !d.registered).length;
    const ok = mutate('device.manage', { action: 'Devices registered on proxy server', resource: `Server ${proxy.name}`, orgId: org.id,
      detail: `${updated.length} updated, ${skipped} skipped (unregistered)` }, draft => {
      draft.devices.forEach(d => { if (d.orgId === org.id && d.registered) d.proxyRegistered = true; });
    });
    if (!ok) return toast.error('You do not have permission to manage devices.');
    setProxyResult({ updated: updated.length, already, skipped, proxy: proxy.name });
  };

  const release = (d: Device) => {
    const ok = mutate('device.reassign', { action: 'Device removed from organization', resource: `Device ${d.deviceId}`, orgId: org.id,
      detail: 'Returned to unassigned inventory' }, draft => {
      const x = draft.devices.find(v => v.id === d.id && v.orgId === org.id);
      if (x) Object.assign(x, { orgId: null, registered: false, proxyRegistered: false, groupIds: [], building: '', floor: '', room: '', bed: '' });
    });
    if (!ok) return toast.error('You do not have permission to reassign devices.');
    toast.success(`${d.deviceId} returned to inventory`);
  };

  const columns: Column<Device>[] = [
    { key: 'id', header: 'Device ID', sort: d => d.deviceId, render: d => (
      <div><div className="font-medium">{d.deviceId}</div><div className="text-[11px] text-[#6B7280]">{d.serial} · {d.model}</div></div>
    ) },
    { key: 'type', header: 'Type', sort: d => d.type, render: d => DEVICE_TYPE_LABEL[d.type] },
    { key: 'loc', header: 'Location', render: d => [d.building, d.floor, d.room && `Room ${d.room}`, d.bed && `Bed ${d.bed}`].filter(Boolean).join(' · ') || <span className="text-[#6B7280]">Not set</span> },
    { key: 'groups', header: 'Groups', render: d => d.groupIds.length
      ? <div className="flex flex-wrap gap-1">{d.groupIds.map(g => <StatusBadge key={g} tone="navy">{groups.find(x => x.id === g)?.name ?? 'Unknown'}</StatusBadge>)}</div>
      : <span className="text-[#6B7280]">None</span> },
    { key: 'reg', header: 'Registered', sort: d => (d.registered ? 1 : 0), render: d => (
      <div className="flex items-center gap-2">
        <Toggle label={`Register ${d.deviceId}`} checked={d.registered} disabled={!can('device.manage')} onChange={v => setRegistered([d.id], v)} />
        <span className="text-[12px]">{d.registered ? 'Registered' : 'Unregistered'}</span>
      </div>
    ) },
    { key: 'proxy', header: 'Proxy', render: d => d.proxyRegistered ? <StatusBadge tone="green">On proxy</StatusBadge> : <StatusBadge tone="gray">Not on proxy</StatusBadge> },
    { key: 'act', header: '', className: 'text-end whitespace-nowrap', render: d => (
      <>
        <IconBtn label="Edit location and groups" perm="device.manage" onClick={() => setEditing(d)}><Pencil size={15} /></IconBtn>
        <IconBtn label="Remove from organization" tone="danger" perm="device.reassign" onClick={() => setReleasing(d)}><Unlink size={15} /></IconBtn>
      </>
    ) },
  ];

  return (
    <>
      <DataTable rows={rows} columns={columns} rowKey={d => d.id} selectable itemLabel="devices"
        search={d => `${d.deviceId} ${d.serial} ${d.room} ${d.ip}`}
        emptyTitle={devices.length ? 'No devices match the filters' : 'No devices in this organization'}
        emptyHint={devices.length ? undefined : 'Add devices from the unassigned inventory or create a new one.'}
        toolbar={
          <>
            <FilterSelect label="Type" value={type} onChange={setType} options={DEVICE_TYPES.map(t => ({ value: t, label: DEVICE_TYPE_LABEL[t] }))} />
            <FilterSelect label="Registration" value={reg} onChange={setReg} options={[{ value: 'yes', label: 'Registered' }, { value: 'no', label: 'Unregistered' }]} />
            <div className="ms-auto flex flex-wrap gap-2">
              <Btn variant="secondary" perm="device.reassign" onClick={() => setAdding(true)}><PackagePlus size={15} />Add from inventory</Btn>
              <Btn variant="secondary" perm="device.manage" onClick={() => setCreating(true)}><Plus size={15} />New device</Btn>
              <Btn perm="device.manage" onClick={() => setProxyConfirm(true)}><Network size={15} />Register All Devices On Proxy Server</Btn>
            </div>
          </>
        }
        bulk={(sel, clear) => (
          <>
            <Btn variant="secondary" perm="device.manage" className="h-[32px]" onClick={() => { setRegistered(sel, true); clear(); }}>Register</Btn>
            <Btn variant="ghost" perm="device.manage" className="h-[32px]" onClick={() => { setRegistered(sel, false); clear(); }}>Unregister</Btn>
          </>
        )} />

      {editing && (
        <FormDrawer<LocForm> title={`Edit ${editing.deviceId}`}
          initial={{ building: editing.building, floor: editing.floor, room: editing.room, bed: editing.bed, groupIds: editing.groupIds.filter(g => groups.some(x => x.id === g)) }}
          fields={[
            { name: 'building', label: 'Building' },
            { name: 'floor', label: 'Floor' },
            { name: 'room', label: 'Room' },
            { name: 'bed', label: 'Bed' },
            { name: 'groupIds', label: 'Groups', kind: 'multiselect', options: groups.map(g => ({ value: g.id, label: `${g.name} (${g.code})` })),
              hint: groups.length ? 'A device can belong to several groups of this organization.' : 'This organization has no groups yet — create them under Groups.' },
          ]}
          onSave={v => {
            const ok = mutate('device.manage', { action: 'Device location/groups updated', resource: `Device ${editing.deviceId}`, orgId: org.id,
              detail: `${[v.building, v.floor, v.room, v.bed].filter(Boolean).join(' / ')}; groups: ${v.groupIds.length}` }, draft => {
              const x = draft.devices.find(d => d.id === editing.id && d.orgId === org.id);
              const valid = v.groupIds.filter(g => draft.groups.some(gr => gr.id === g && gr.orgId === org.id));
              if (x) Object.assign(x, { building: v.building.trim(), floor: v.floor.trim(), room: v.room.trim(), bed: v.bed.trim(), groupIds: valid });
            });
            if (!ok) return toast.error('You do not have permission to manage devices.');
            toast.success('Device updated');
            setEditing(null);
          }}
          onClose={() => setEditing(null)} />
      )}

      {adding && <InventoryPicker db={db} orgId={org.id} onClose={() => setAdding(false)} />}

      {creating && (
        <FormDrawer<NewForm> title="New device" saveLabel="Add to organization"
          initial={{ deviceId: '', serial: '', type: 'bedside', model: '', ip: '' }}
          fields={[
            { name: 'deviceId', label: 'Device ID', required: true, placeholder: 'e.g. CI15-0100' },
            { name: 'serial', label: 'Serial number', required: true },
            { name: 'type', label: 'Type', kind: 'select', required: true, options: DEVICE_TYPES.map(t => ({ value: t, label: DEVICE_TYPE_LABEL[t] })) },
            { name: 'model', label: 'Model', required: true },
            { name: 'ip', label: 'IP address', placeholder: 'Optional' },
          ] as FormField<NewForm>[]}
          validate={v => {
            if (db.devices.some(d => d.deviceId.toLowerCase() === v.deviceId.trim().toLowerCase())) return 'A device with this Device ID already exists.';
            if (db.devices.some(d => d.serial.toLowerCase() === v.serial.trim().toLowerCase())) return 'A device with this serial number already exists.';
            if (v.ip && !/^(\d{1,3}\.){3}\d{1,3}$/.test(v.ip.trim())) return 'IP address must look like 10.0.0.12.';
            return null;
          }}
          onSave={v => {
            const ok = mutate('device.manage', { action: 'Device created', resource: `Device ${v.deviceId.trim()}`, orgId: org.id, detail: 'Added unregistered' }, draft => {
              draft.devices.push({
                id: uid('dev'), deviceId: v.deviceId.trim(), serial: v.serial.trim(), type: v.type as DeviceType, model: v.model.trim(),
                androidVersion: '', careinnVersion: '', ip: v.ip.trim(), orgId: org.id, registered: false, online: false,
                proxyRegistered: false, lastSeen: null, building: '', floor: '', room: '', bed: '', groupIds: [],
              });
            });
            if (!ok) return toast.error('You do not have permission to manage devices.');
            toast.success('Device added (unregistered)');
            setCreating(false);
          }}
          onClose={() => setCreating(false)} />
      )}

      {releasing && (
        <ConfirmDialog title="Remove device from organization?" danger confirmLabel="Remove"
          message={<><b>{releasing.deviceId}</b> is unregistered, removed from its groups and location, and returned to the unassigned inventory. The device record itself is kept.</>}
          onConfirm={() => release(releasing)} onClose={() => setReleasing(null)} />
      )}

      {proxyConfirm && (proxy ? (
        <ConfirmDialog title="Register all devices on the proxy server?" confirmLabel="Register on proxy"
          message={<>
            <p>Every <b>registered</b> device of {org.name} will be marked as registered on <b>{proxy.name}</b> ({proxy.host}{proxy.port ? `:${proxy.port}` : ''}).</p>
            <p className="mt-2 text-[13px] text-[#6B7280]">{devices.filter(d => d.registered && !d.proxyRegistered).length} will be updated; {devices.filter(d => !d.registered).length} unregistered device(s) will be skipped.</p>
          </>}
          onConfirm={registerOnProxy} onClose={() => setProxyConfirm(false)} />
      ) : (
        <Modal title="No active on-premise proxy" onClose={() => setProxyConfirm(false)} footer={<Btn onClick={() => setProxyConfirm(false)}>OK</Btn>}>
          <p className="text-[14px] text-[#374151]">{org.name} has no active on-premise server. Add or activate one under <b>Infrastructure → On-Premise servers</b>, then try again.</p>
        </Modal>
      ))}

      {proxyResult && (
        <Modal title="Proxy registration result" onClose={() => setProxyResult(null)} footer={<Btn onClick={() => setProxyResult(null)}>Done</Btn>}>
          <ul className="text-[14px] text-[#16274D] space-y-1.5">
            <li><b>{proxyResult.updated}</b> device(s) newly registered on {proxyResult.proxy}</li>
            <li><b>{proxyResult.already}</b> already registered on the proxy</li>
            <li><b>{proxyResult.skipped}</b> skipped because they are not registered</li>
          </ul>
          <p className="mt-3 text-[12px] text-[#6B7280]">TODO(backend): the proxy confirms each device when it next connects.</p>
        </Modal>
      )}
    </>
  );
}

function InventoryPicker({ db, orgId, onClose }: { db: AdminDb; orgId: string; onClose: () => void }) {
  const [sel, setSel] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const pool = useMemo(() => db.devices.filter(d => d.orgId === null), [db.devices]);
  const visible = pool.filter(d => `${d.deviceId} ${d.serial} ${d.model}`.toLowerCase().includes(q.toLowerCase()));

  const add = () => {
    const ids = sel;
    const ok = mutate('device.reassign', { action: 'Devices assigned to organization', resource: 'Devices', orgId,
      detail: pool.filter(d => ids.includes(d.id)).map(d => d.deviceId).join(', ') }, draft => {
      draft.devices.forEach(d => {
        if (ids.includes(d.id) && d.orgId === null) Object.assign(d, { orgId, registered: false, proxyRegistered: false, groupIds: [] });
      });
    });
    if (!ok) return toast.error('You do not have permission to reassign devices.');
    toast.success(`${ids.length} device(s) added — register them to start using a license`);
    onClose();
  };

  return (
    <Modal title="Add from unassigned inventory" subtitle="Devices are added unregistered." onClose={onClose} width="max-w-2xl"
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn disabled={!sel.length} onClick={add}>Add {sel.length || ''} device(s)</Btn></>}>
      {pool.length === 0 ? <EmptyState title="No unassigned devices" hint="All devices in the inventory belong to an organization. Use New device instead." /> : (
        <>
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search Device ID, serial or model…" aria-label="Search inventory"
            className="w-full h-[38px] px-3 mb-3 border-2 border-gray-200 rounded-lg text-[14px] focus:outline-none focus:border-[#4EBEE3]" />
          <InfoBanner title="Only unassigned devices are listed">Devices of other organizations must be released there first.</InfoBanner>
          <ul className="mt-3 divide-y divide-gray-100 max-h-[360px] overflow-y-auto">
            {visible.map(d => (
              <li key={d.id}>
                <label className="flex items-center gap-3 py-2 text-[13px] cursor-pointer">
                  <input type="checkbox" className="w-4 h-4 accent-[#4EBEE3]" checked={sel.includes(d.id)}
                    onChange={() => setSel(s => (s.includes(d.id) ? s.filter(x => x !== d.id) : [...s, d.id]))} />
                  <span className="font-medium text-[#16274D]">{d.deviceId}</span>
                  <span className="text-[#6B7280]">{DEVICE_TYPE_LABEL[d.type]} · {d.model} · {d.serial}</span>
                </label>
              </li>
            ))}
            {!visible.length && <li className="py-4 text-[13px] text-[#6B7280]">No matches.</li>}
          </ul>
        </>
      )}
    </Modal>
  );
}
