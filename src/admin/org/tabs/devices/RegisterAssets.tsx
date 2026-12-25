import { useMemo, useState } from 'react';
import { Cloud, PackagePlus, Pencil, Plus, Server, Unlink } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { can, mutate, uid } from '../../../store/adminStore';
import {
  Btn, ConfirmDialog, DEVICE_TYPE_LABEL, DataTable, EmptyState, FilterSelect, FormDrawer, IconBtn, Modal, cx,
  StatusBadge, Toggle, type Column, type FormField,
} from '../../../ui';
import type { AdminDb, Device, DeviceType } from '../../../store/types';
import { DEVICE_TYPES, orgDevices, orgGroups, type OrgTabProps } from '../../shared';
import { placeAll, placeInRegistry, retryHint } from '../../../lib/deviceLink';
import DetectedDevices from './DetectedDevices';
import { DEFAULT_GROUP } from '../../../../services/deviceGroups';

interface LocForm { building: string; floor: string; room: string; bed: string; groupIds: string[] }
interface NewForm { serial: string }

/** The change is saved here; says so when the list the hospital and the devices read could not be reached. */
const warnUnsaved = (serials: string[], resent = false) => { if (serials.length) toast.error(`Could not reach the device list for ${serials.join(', ')}`, { description: retryHint(resent) }); };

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
  const [noProxy, setNoProxy] = useState(false);

  const devices = orgDevices(db, org.id);
  const groups = orgGroups(db, org.id);
  const proxy = db.servers.find(s => s.orgId === org.id && s.kind === 'on-premise' && s.active) ?? null;
  const rows = devices.filter(d => (!type || d.type === type) && (!reg || (reg === 'yes') === d.registered));

  const setRegistered = (ids: string[], value: boolean) => {
    const targets = devices.filter(d => ids.includes(d.id) && d.registered !== value);
    if (!targets.length) return;
    if (value) {
      for (const t of DEVICE_TYPES) {
        const n = targets.filter(d => d.typeKnown !== false && d.type === t).length;
        const err = n ? capacityError(db, org.id, t, n) : null;
        if (err) return toast.error(`Cannot register: ${err}`);
      }
    }
    const ok = mutate('device.manage', { action: value ? 'Devices registered' : 'Devices unregistered', resource: 'Devices', orgId: org.id,
      detail: targets.map(d => d.serial).join(', ') }, draft => {
      draft.devices.forEach(d => {
        if (d.orgId === org.id && targets.some(t => t.id === d.id)) d.registered = value;
      });
    });
    if (!ok) return toast.error('You do not have permission to manage devices.');
    void placeAll(targets.map(d => ({ serial: d.serial, site: org.id, status: value ? 'registered' : 'detected' }))).then(f => warnUnsaved(f, value));
    toast.success(`${targets.length} device(s) ${value ? 'registered' : 'unregistered'}`);
  };

  /**
   * Manually move devices between Cloud and Local (the site's proxy server).
   * Devices normally switch on their own; this is the fallback when that fails.
   */
  const moveTo = (ids: string[], local: boolean) => {
    const targets = devices.filter(d => ids.includes(d.id) && d.proxyRegistered !== local);
    if (!targets.length) return;
    if (local && !proxy) return setNoProxy(true);
    const ok = mutate('device.manage', { action: local ? 'Devices moved to Local (manual)' : 'Devices moved to Cloud (manual)',
      resource: local ? `Server ${proxy!.name}` : 'Cloud', orgId: org.id, detail: targets.map(d => d.serial).join(', ') }, draft => {
      draft.devices.forEach(d => { if (d.orgId === org.id && targets.some(t => t.id === d.id)) d.proxyRegistered = local; });
    });
    if (!ok) return toast.error('You do not have permission to manage devices.');
    toast.success(`${targets.length} device(s) moved to ${local ? 'Local' : 'Cloud'} — applied when each device next connects`);
  };

  const release = (d: Device) => {
    const ok = mutate('device.reassign', { action: 'Device removed from organization', resource: `Device ${d.serial}`, orgId: org.id,
      detail: 'Returned to unassigned inventory' }, draft => {
      const x = draft.devices.find(v => v.id === d.id && v.orgId === org.id);
      if (x) Object.assign(x, { orgId: null, registered: false, groupIds: [], building: '', floor: '', room: '', bed: '' });
    });
    if (!ok) return toast.error('You do not have permission to reassign devices.');
    void placeAll([{ serial: d.serial, site: null }]).then(f => warnUnsaved(f));
    toast.success(`${d.serial} returned to inventory`);
  };

  const columns: Column<Device>[] = [
    { key: 'serial', header: 'Serial number', sort: d => d.serial, render: d => <span className="font-medium font-mono text-[13px]">{d.serial}</span> },
    { key: 'type', header: 'Type', sort: d => (d.typeKnown === false ? '' : d.type), render: d => d.typeKnown === false
      ? <span className="text-[#6B7280]" title="Set from the app installed on the device when it first connects">Waiting for app</span>
      : DEVICE_TYPE_LABEL[d.type] },
    { key: 'loc', header: 'Location', render: d => [d.building, d.floor, d.room && `Room ${d.room}`, d.bed && `Bed ${d.bed}`].filter(Boolean).join(' · ') || <span className="text-[#6B7280]">Not set</span> },
    { key: 'groups', header: 'Groups', render: d => d.groupIds.length
      ? <div className="flex flex-wrap gap-1">{d.groupIds.map(g => <StatusBadge key={g} tone="navy">{groups.find(x => x.id === g)?.name ?? 'Unknown'}</StatusBadge>)}</div>
      : <StatusBadge tone="navy">{DEFAULT_GROUP.name}</StatusBadge> },
    { key: 'reg', header: 'Registered', sort: d => (d.registered ? 1 : 0), render: d => (
      <Toggle label={`Register ${d.serial}`} checked={d.registered} disabled={!can('device.manage')} onChange={v => setRegistered([d.id], v)} />
    ) },
    { key: 'mode', header: 'Cloud / Local', sort: d => (d.proxyRegistered ? 1 : 0), render: d => (
      <div className="inline-flex rounded-lg border-2 border-gray-200 overflow-hidden" role="group" aria-label={`Cloud or Local for ${d.serial}`}>
        {([[false, 'Cloud', Cloud], [true, 'Local', Server]] as const).map(([local, label, Icon]) => {
          const on = d.proxyRegistered === local;
          return (
            <button key={label} aria-pressed={on} disabled={!can('device.manage') || on}
              title={on ? `On ${label}` : `Move to ${label} manually`} onClick={() => moveTo([d.id], local)}
              className={cx('h-[30px] px-2.5 inline-flex items-center gap-1.5 text-[12px] font-medium',
                on ? 'bg-[#4EBEE3] text-white' : 'bg-white text-[#16274D] hover:bg-gray-50 disabled:opacity-50')}>
              <Icon size={13} />{label}
            </button>
          );
        })}
      </div>
    ) },
    { key: 'act', header: '', className: 'text-end whitespace-nowrap', render: d => (
      <>
        <IconBtn label="Edit location and groups" perm="device.manage" onClick={() => setEditing(d)}><Pencil size={15} /></IconBtn>
        <IconBtn label="Remove from organization" tone="danger" perm="device.reassign" onClick={() => setReleasing(d)}><Unlink size={15} /></IconBtn>
      </>
    ) },
  ];

  return (
    <>
      <DetectedDevices org={org} db={db} />
      <DataTable rows={rows} columns={columns} rowKey={d => d.id} selectable itemLabel="devices"
        search={d => `${d.serial} ${d.room} ${d.ip}`}
        emptyTitle={devices.length ? 'No devices match the filters' : 'No devices in this organization'}
        emptyHint={devices.length ? undefined : 'Add devices from the unassigned inventory or create a new one.'}
        toolbar={
          <>
            <FilterSelect label="Type" value={type} onChange={setType} options={DEVICE_TYPES.map(t => ({ value: t, label: DEVICE_TYPE_LABEL[t] }))} />
            <FilterSelect label="Registration" value={reg} onChange={setReg} options={[{ value: 'yes', label: 'Registered' }, { value: 'no', label: 'Unregistered' }]} />
            <div className="ms-auto flex flex-wrap gap-2">
              <Btn variant="secondary" perm="device.reassign" onClick={() => setAdding(true)}><PackagePlus size={15} />Add from inventory</Btn>
              <Btn perm="device.manage" onClick={() => setCreating(true)}><Plus size={15} />Register device</Btn>
            </div>
          </>
        }
        bulk={(sel, clear) => (
          <>
            <Btn variant="secondary" perm="device.manage" className="h-[32px]" onClick={() => { setRegistered(sel, true); clear(); }}>Register</Btn>
            <Btn variant="ghost" perm="device.manage" className="h-[32px]" onClick={() => { setRegistered(sel, false); clear(); }}>Unregister</Btn>
            <Btn variant="secondary" perm="device.manage" className="h-[32px]" onClick={() => { moveTo(sel, true); clear(); }}><Server size={14} />Move to Local</Btn>
            <Btn variant="secondary" perm="device.manage" className="h-[32px]" onClick={() => { moveTo(sel, false); clear(); }}><Cloud size={14} />Move to Cloud</Btn>
          </>
        )} />

      {editing && (
        <FormDrawer<LocForm> title={`Edit ${editing.serial}`}
          initial={{ building: editing.building, floor: editing.floor, room: editing.room, bed: editing.bed, groupIds: editing.groupIds.filter(g => groups.some(x => x.id === g)) }}
          fields={[
            { name: 'building', label: 'Building' },
            { name: 'floor', label: 'Floor' },
            { name: 'room', label: 'Room' },
            { name: 'bed', label: 'Bed' },
            { name: 'groupIds', label: 'Groups', kind: 'multiselect', options: groups.map(g => ({ value: g.id, label: `${g.name} (${g.code})` })),
 },
          ]}
          onSave={v => {
            const ok = mutate('device.manage', { action: 'Device location/groups updated', resource: `Device ${editing.serial}`, orgId: org.id,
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
        <FormDrawer<NewForm> title="Register device" saveLabel="Register"
          initial={{ serial: '' }}
          fields={[{ name: 'serial', label: 'Serial number', required: true, placeholder: 'e.g. JAO15-2245-0100' }] as FormField<NewForm>[]}
          validate={v => (db.devices.some(d => d.serial.toLowerCase() === v.serial.trim().toLowerCase()) ? 'A device with this serial number already exists.' : null)}
          onSave={v => {
            const serial = v.serial.trim();
            const ok = mutate('device.manage', { action: 'Device registered', resource: `Device ${serial}`, orgId: org.id, detail: 'Type set when the device reports its app' }, draft => {
              draft.devices.push({
                id: uid('dev'), deviceId: serial, serial, type: 'bedside', typeKnown: false, model: '',
                androidVersion: '', careinnVersion: '', ip: '', orgId: org.id, registered: true, online: false,
                proxyRegistered: false, lastSeen: null, building: '', floor: '', room: '', bed: '', groupIds: [],
              });
            });
            if (!ok) return toast.error('You do not have permission to manage devices.');
            void placeInRegistry(serial, org.id, 'registered').then(saved => warnUnsaved(saved ? [] : [serial], true)); // if it already reported
            toast.success(`${serial} registered — its type is set when it connects`);
            setCreating(false);
          }}
          onClose={() => setCreating(false)} />
      )}

      {releasing && (
        <ConfirmDialog title="Remove device from organization?" danger confirmLabel="Remove"
          message={<><b>{releasing.serial}</b> is unregistered, removed from its groups and location, and returned to the unassigned inventory. The device record itself is kept.</>}
          onConfirm={() => release(releasing)} onClose={() => setReleasing(null)} />
      )}

      {noProxy && (
        <Modal title="No local server" onClose={() => setNoProxy(false)} footer={<Btn onClick={() => setNoProxy(false)}>OK</Btn>}>
          <p className="text-[14px] text-[#374151]">{org.name} has no active on-premise server to move devices to. Add or activate one under <b>Infrastructure</b>, then try again.</p>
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
        if (ids.includes(d.id) && d.orgId === null) Object.assign(d, { orgId, registered: false, groupIds: [] });
      });
    });
    if (!ok) return toast.error('You do not have permission to reassign devices.');
    void placeAll(pool.filter(d => ids.includes(d.id)).map(d => ({ serial: d.serial, site: orgId, status: 'detected' as const }))).then(f => warnUnsaved(f));
    toast.success(`${ids.length} device(s) added — register them to start using a license`);
    onClose();
  };

  return (
    <Modal title="Add from unassigned inventory" subtitle="Devices are added unregistered." onClose={onClose} width="max-w-2xl"
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn disabled={!sel.length} onClick={add}>Add {sel.length || ''} device(s)</Btn></>}>
      {pool.length === 0 ? <EmptyState title="No unassigned devices" hint="All devices in the inventory belong to an organization. Use New device instead." /> : (
        <>
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search serial number…" aria-label="Search inventory"
            className="w-full h-[38px] px-3 mb-3 border-2 border-gray-200 rounded-lg text-[14px] focus:outline-none focus:border-[#4EBEE3]" />
          <ul className="mt-3 divide-y divide-gray-100 max-h-[360px] overflow-y-auto">
            {visible.map(d => (
              <li key={d.id}>
                <label className="flex items-center gap-3 py-2 text-[13px] cursor-pointer">
                  <input type="checkbox" className="admin-check" checked={sel.includes(d.id)}
                    onChange={() => setSel(s => (s.includes(d.id) ? s.filter(x => x !== d.id) : [...s, d.id]))} />
                  <span className="font-medium font-mono text-[#16274D]">{d.serial}</span>
                  <span className="text-[#6B7280]">{d.typeKnown === false ? 'Waiting for app' : DEVICE_TYPE_LABEL[d.type]}</span>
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
