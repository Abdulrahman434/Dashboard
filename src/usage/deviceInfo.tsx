/**
 * The info list of one screen, the same on every Device Manager page: what the device reports about itself, its place,
 * its group and the layout (template) of its home. The layout follows the group, as set in Templates, until this screen
 * is given its own here. What a device has not reported is shown as "—", never guessed.
 */
import { useState, type ReactNode } from 'react';
import { Info } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { DEVICE_TYPE_LABEL, fmtAgo, Modal, StatusBadge } from '../admin/ui';
import { useAdminDb } from '../admin/store/adminStore';
import type { AdminDb } from '../admin/store/types';
import { currentSiteId } from '../backend/sync';
import type { DeviceType } from '../data/deviceTemplates';
import { groupChoices, groupOf } from '../services/deviceGroups';
import { FOLLOWS, layoutFor, layoutName, layoutsFor, layoutsOf } from '../services/homeLayouts';
import { setTabletField, useTabletFields, type TabletFields } from './overrides';
import { isTvType, type SiteDevice } from './siteDevices';

export const templateDevice = (type: string): DeviceType => type === 'signage' ? 'signage' : isTvType(type as SiteDevice['type']) ? 'tv' : 'bedside';

const gb = (mb?: number) => typeof mb === 'number' && mb > 0 ? (mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`) : '';
/** "3.1 GB free of 5.3 GB"; '' when the device has not told. */
export const spaceText = (free?: number, total?: number) => gb(free) && (gb(total) ? `${gb(free)} free of ${gb(total)}` : `${gb(free)} free`);
/** Less than a tenth, or under 300 MB, left: updates may not fit. */
export const spaceLow = (free?: number, total?: number) => typeof free === 'number' && free > 0 && (free < 300 || (!!total && free < total / 10));

/** What a screen shows now: its own layout, else its group's, else the one for all. */
export function layoutState(db: AdminDb, site: string, device: DeviceType, f?: TabletFields) {
  const group = groupOf(db, site, f?.group), fromGroup = layoutFor(layoutsOf(db, site, device), device, group?.id);
  const own = layoutsFor(device).some(t => t.id === f?.layout) ? f!.layout! : '';
  return { group, fromGroup, own, now: own || fromGroup };
}

const saved = (key: 'group' | 'layout', device: DeviceType) => toast.success('Saved', {
  description: key === 'layout' ? (FOLLOWS[device] ? 'The TV changes within a minute.' : 'Kept for this screen. The bedside app does not follow the template yet.') : undefined,
});

const font = "font-['Poppins',sans-serif]";
const selectCls = `w-full max-w-[280px] px-3 py-2 border-2 border-gray-200 rounded-lg text-[14px] text-[#16274D] bg-white focus:outline-none focus:border-[#4EBEE3] cursor-pointer ${font}`;

/** The two choices staff make: the group, and the template (the group's, or one for this screen only). */
export function GroupSelect({ serial, device, className = selectCls }: { serial: string; device: DeviceType; className?: string }) {
  const db = useAdminDb(), site = currentSiteId(), f = useTabletFields()[serial], group = groupOf(db, site, f?.group);
  const choices = groupChoices(db, site, group?.name), value = choices.find(([, n]) => n === group?.name)?.[0] ?? '';
  return (
    <select value={value} aria-label={`Group of ${serial}`} className={className} onClick={e => e.stopPropagation()}
      onChange={e => { setTabletField(serial, { group: e.target.value }); saved('group', device); }}>
      {choices.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}
export function TemplateSelect({ serial, device, className = selectCls }: { serial: string; device: DeviceType; className?: string }) {
  const db = useAdminDb(), site = currentSiteId(), f = useTabletFields()[serial];
  const s = layoutState(db, site, device, f), options = layoutsFor(device);
  if (!options.length) return <>—</>;
  return (
    <select value={s.own} aria-label={`Template of ${serial}`} className={className} onClick={e => e.stopPropagation()}
      title={s.own ? 'For this screen only' : `From its group (${s.group?.name ?? 'Default'}), as set in Templates`}
      onChange={e => { setTabletField(serial, { layout: e.target.value }); saved('layout', device); }}>
      <option value="">{`${layoutName(s.fromGroup)} (group)`}</option>
      {options.map(t => <option key={t.id} value={t.id}>{layoutName(t.id)}</option>)}
    </select>
  );
}

/** What the device tells about itself, as [label, value]. */
export function deviceFacts(d: SiteDevice): [string, ReactNode][] {
  const r = d.registry?.info, p = d.presence;
  const free = r?.storageFreeMb ?? p?.storageFreeMb, total = r?.storageTotalMb ?? p?.storageTotalMb;
  const system = r?.android ? `Android ${r.android}` : r?.tizen ? `Tizen ${r.tizen}` : d.inventory?.androidVersion ? `Android ${d.inventory.androidVersion}` : '';
  return [
    ['Model', [r?.manufacturer, r?.model].filter(Boolean).join(' ') || d.inventory?.model || '—'],
    ['System', system || '—'],
    ['App version', r?.appVersion || p?.version || d.inventory?.careinnVersion || '—'],
    ['Update', r?.update || '—'],
    ['IP address', p?.ip || r?.ip || d.inventory?.ip || '—'],
    ['Screen', r?.screen?.replace('x', ' × ') || '—'],
    ['Storage', spaceText(free, total) ? <span className="inline-flex items-center gap-2">{spaceText(free, total)}{spaceLow(free, total) && <StatusBadge tone="amber">Almost full</StatusBadge>}</span>
      : <span title={isTvType(d.type) ? 'CareInn TV 2.4.0 or newer reports it' : 'This app does not report it'}>—</span>],
    ['Memory', spaceText(r?.memoryFreeMb ?? p?.memoryFreeMb, r?.memoryTotalMb ?? p?.memoryTotalMb) || '—'],
  ];
}

export function DeviceInfoDialog({ device: d, name, onClose }: { device: SiteDevice; name: string; onClose: () => void }) {
  const f = useTabletFields()[d.serial] ?? {}, i = d.inventory, type = templateDevice(d.type);
  const place = [(f.building ?? i?.building) && `Building ${f.building ?? i?.building}`, (f.floor ?? i?.floor) && `Floor ${f.floor ?? i?.floor}`,
    (f.roomNo ?? i?.room) && `Room ${f.roomNo ?? i?.room}`, (f.bedNo ?? i?.bed) && `Bed ${f.bedNo ?? i?.bed}`].filter(Boolean).join(' · ');
  const rows: [string, ReactNode][] = [
    ['Device ID', d.serial],
    ['Type', DEVICE_TYPE_LABEL[d.type]],
    ['Status', d.online ? <StatusBadge tone="green" dot>Online</StatusBadge> : <span className="inline-flex items-center gap-2"><StatusBadge tone="red" dot>Offline</StatusBadge>{d.lastSeen ? fmtAgo(d.lastSeen) : 'Never connected'}</span>],
    ['Place', place || 'Not set'],
    ['Group', <GroupSelect serial={d.serial} device={type} />],
    ...(layoutsFor(type).length ? [['Template', <TemplateSelect serial={d.serial} device={type} />] as [string, ReactNode]] : []),
    ...deviceFacts(d),
  ];
  return (
    <Modal title={`Device info: ${name}`} width="max-w-xl" onClose={onClose}>
      <dl className="text-left divide-y divide-gray-100">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-center gap-4 py-2.5 text-[14px]">
            <dt className="w-[130px] shrink-0 text-[#6B7280]">{k}</dt>
            <dd className="min-w-0 flex-1 text-[#16274D] font-medium break-words">{v}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}

/** The icon button in a device's row. */
export function DeviceInfoButton({ device, name }: { device: SiteDevice; name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" title="Device info" aria-label={`Device info: ${name}`} onClick={e => { e.stopPropagation(); setOpen(true); }}
        className="p-1.5 rounded-lg transition-colors hover:bg-[#4EBEE3]/10 cursor-pointer">
        <Info size={16} strokeWidth={2} className="text-[#4EBEE3]" />
      </button>
      {open && <DeviceInfoDialog device={device} name={name} onClose={() => setOpen(false)} />}
    </>
  );
}
