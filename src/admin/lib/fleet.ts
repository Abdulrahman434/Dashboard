/**
 * The devices the admin portal lists, each with its real connection. Every admin page takes its devices from here, so a
 * device shows the same status in a table, a window, a filter and a count.
 * Status comes only from heartbeats (usage/deviceStatus.ts). The `online` kept in the inventory is never read.
 */
import { useEffect, useMemo, useState } from 'react';
import { backendOn, supabase } from '../../backend/sync';
import { isOnlineAt, lastHeartbeat } from '../../usage/deviceStatus';
import type { AdminDb, Device } from '../store/types';
import { typeOfApp, useLiveAcross, useRegistry, type DeviceState, type RegistryDevice } from './deviceLink';

/** The time now, moving on every 15 s: a device that stops reporting turns Offline while the page is open. */
export function useNow(everyMs = 15_000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

/** Last heartbeat of each tablet that reports with a site key (device_live), read again every 20 s. */
function useTabletBeats() {
  const [beats, setBeats] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!backendOn) return;
    let alive = true;
    const load = async () => {
      const { data } = await supabase().from('device_live').select('serial,last_seen');
      if (alive && data) setBeats(Object.fromEntries(data.map((r: { serial: string; last_seen: string }) => [r.serial.toLowerCase(), r.last_seen])));
    };
    void load();
    const t = setInterval(() => void load(), 20_000);
    return () => { alive = false; clearInterval(t); };
  }, []);
  return beats;
}

/** A device that reported itself and is not in the inventory yet. Its id starts with "reg-". */
const fromRegistry = (r: RegistryDevice, siteKnown: boolean): Device => ({
  id: `reg-${r.serial}`, deviceId: r.serial, serial: r.serial, type: typeOfApp(r.info.app), model: [r.info.manufacturer, r.info.model].filter(Boolean).join(' '),
  androidVersion: (r.info as { android?: string }).android ?? '', careinnVersion: r.info.appVersion || r.info.uiVersion || '', ip: r.info.ip ?? '',
  orgId: siteKnown ? r.site : null, registered: r.status === 'registered',
  online: false, proxyRegistered: false, lastSeen: r.last_seen,
  building: '', floor: '', room: '', bed: '', groupIds: [],
});

export interface Fleet { devices: Device[]; live: Record<string, DeviceState>; reload: () => void }

/** Inventory devices plus the ones that reported themselves, all sites, with their connection now. */
export function useFleet(db: AdminDb): Fleet {
  // A device moved in the inventory may still connect on its old site's channel, so listen on every site.
  const live = useLiveAcross(db.organizations.map(o => o.id));
  const { rows, reload } = useRegistry('*');
  const tablets = useTabletBeats();
  const now = useNow();
  const devices = useMemo(() => {
    const known = new Set(db.devices.map(d => d.serial.toLowerCase()));
    const orgIds = new Set(db.organizations.map(o => o.id));
    const registry = new Map(rows.map(r => [r.serial.toLowerCase(), r]));
    // Web visitors (browser tests) and test rows are not devices.
    const reported = rows.filter(r => r.status !== 'ignored' && r.info.app !== 'browser-test' && !/^CT-TEST-/i.test(r.serial) && !known.has(r.serial.toLowerCase()))
      .map(r => fromRegistry(r, !!r.site && orgIds.has(r.site)));
    return [...db.devices, ...reported].map((d): Device => {
      const key = d.serial.toLowerCase(), r = registry.get(key), l = live[r?.serial ?? d.serial] ?? live[d.serial];
      const beats = [l?.heardAt, r?.last_seen, tablets[key]];
      const seen = lastHeartbeat([...beats, d.lastSeen], now);
      return { ...d, online: isOnlineAt(beats, now), lastSeen: seen === null ? null : new Date(seen).toISOString(), ip: l?.ip || r?.info.ip || d.ip };
    });
  }, [db.devices, db.organizations, rows, live, tablets, now]);
  return { devices, live, reload };
}

/** The admin db with the fleet as its devices, for pages that only read and count. Never pass its devices to mutate(). */
export function useLiveDb(db: AdminDb): AdminDb {
  const { devices } = useFleet(db);
  return useMemo(() => ({ ...db, devices }), [db, devices]);
}
