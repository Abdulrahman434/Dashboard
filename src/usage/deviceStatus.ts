/**
 * Online / Offline: the one rule for every page (admin and hospital dashboard).
 * A device is Online only while its last heartbeat is recent; one that was never heard from is Offline.
 * Never store the answer: it is worked out from the heartbeats each time.
 */

/** How often a device reports, by the way it reports. */
export const BEAT_MS = {
  live: 15_000,   // live channel (remote control): tablets, set-top boxes, Samsung TVs
  tablet: 30_000, // tablet_heartbeat → device_live
  report: 60_000, // set-top boxes → devices.last_seen
};

/** 2.5 × the slowest report: one late or lost report never shows a working device as Offline. */
export const ONLINE_WINDOW_MS = 2.5 * BEAT_MS.report;

/** ISO text from the server, or milliseconds. */
export type Beat = string | number | null | undefined;
export type Connection = 'online' | 'offline';

/** The newest heartbeat (ms), or null when never seen. A time far in the future comes from a device with a wrong clock: not used. */
export function lastHeartbeat(beats: Beat[], now = Date.now()): number | null {
  const times = beats
    .map(b => (typeof b === 'number' ? b : b ? Date.parse(b) : NaN))
    .filter(t => Number.isFinite(t) && t - now < ONLINE_WINDOW_MS);
  return times.length ? Math.max(...times) : null;
}

export function isOnlineAt(beats: Beat[], now = Date.now()): boolean {
  const last = lastHeartbeat(beats, now);
  return last !== null && now - last < ONLINE_WINDOW_MS;
}

export const connectionOf = (beats: Beat[], now = Date.now()): Connection => (isOnlineAt(beats, now) ? 'online' : 'offline');

/** A live report as a device sends it: its serial and its own time. */
export interface LiveReport { serial: string; at: string }

/**
 * When each live report was first heard, by this computer's clock: a device's own clock may be wrong, and a report
 * that stays in the list after the connection dropped must grow old. `heard` is what the last call returned.
 */
export function noteHeard<T extends LiveReport>(reports: T[], heard: ReadonlyMap<string, number>, now = Date.now()) {
  const next = new Map<string, number>();
  const states: Record<string, T & { heardAt: number }> = {};
  for (const r of reports) {
    const key = `${r.serial}|${r.at}`;
    const heardAt = heard.get(key) ?? now;
    next.set(key, heardAt);
    if (!states[r.serial] || heardAt >= states[r.serial].heardAt) states[r.serial] = { ...r, heardAt };
  }
  return { heard: next, states };
}
