/**
 * The devices of one site, as Device Manager lists them: the ones CareInn put at the site in admin
 * (Device Inventory or the site's Devices), plus registered ones that reported themselves for it.
 * Where admin puts a device always wins over the site the device last reported.
 */
import { useMemo } from 'react';
import { useAdminDb } from '../admin/store/adminStore';
import { useNow } from '../admin/lib/fleet';
import { typeOfApp, useLiveDevices as usePresence, useRegistry, type DeviceState, type RegistryDevice } from '../admin/lib/deviceLink';
import type { AdminDb, Device, DeviceType } from '../admin/store/types';
import { isOnlineAt, lastHeartbeat, type Beat } from './deviceStatus';

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** TVs and the boxes behind them have a page of their own (Device Manager → CareTV). */
export const isTvType = (t: DeviceType) => t === 'tv' || t === 'set-top-box';

export interface SiteDevice {
  serial: string; type: DeviceType; registered: boolean; online: boolean; lastSeen: string | null;
  /** Its reports, to join with the tablet's own (device_live): isOnlineAt([...beats, live.last_seen]). */
  beats: Beat[];
  inventory?: Device; registry?: RegistryDevice; presence?: DeviceState;
}

/** True when admin put the device at another site, or took it off every site. */
export const placedElsewhere = (db: AdminDb, serial: string, site: string) => {
  const d = db.devices.find(x => same(x.serial, serial));
  return !!d && d.orgId !== site;
};

export function useSiteDevices(site: string): SiteDevice[] {
  const db = useAdminDb();
  const { rows } = useRegistry(site);
  const presence = usePresence(site);
  const now = useNow();
  return useMemo(() => {
    const make = (serial: string, inventory?: Device, registry?: RegistryDevice): SiteDevice => {
      const p = presence[serial];
      const app = registry?.info.app || p?.app;
      const beats: Beat[] = [p?.heardAt, registry?.last_seen];
      const seen = lastHeartbeat([...beats, inventory?.lastSeen], now);
      return {
        serial, inventory, registry, presence: p,
        // The app a device runs says what it is; until it reports, the type set in admin.
        type: app ? (typeOfApp(app) === 'bedside' && inventory && inventory.typeKnown !== false ? inventory.type : typeOfApp(app)) : inventory?.type ?? 'bedside',
        // Registered in either: devices registered before both lists were kept together may be in one only.
        registered: !!inventory?.registered || registry?.status === 'registered',
        beats, online: isOnlineAt(beats, now),
        lastSeen: seen === null ? null : new Date(seen).toISOString(),
      };
    };
    const placed = db.devices.filter(d => d.orgId === site).map(d => {
      const r = rows.find(x => same(x.serial, d.serial));
      return make(r?.serial ?? d.serial, d, r);
    });
    const reported = rows.filter(r => r.status === 'registered' && !db.devices.some(d => same(d.serial, r.serial))).map(r => make(r.serial, undefined, r));
    return [...placed, ...reported];
  }, [db, rows, presence, site, now]);
}
