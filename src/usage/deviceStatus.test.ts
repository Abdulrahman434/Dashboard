/** Tests for the one Online / Offline rule — `npm test`. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BEAT_MS, ONLINE_WINDOW_MS, connectionOf, isOnlineAt, lastHeartbeat, noteHeard } from './deviceStatus.ts';

const NOW = Date.parse('2026-12-24T09:00:00Z');
const ago = (ms: number) => new Date(NOW - ms).toISOString();

test('a recent heartbeat is Online', () => {
  assert.equal(connectionOf([ago(5_000)], NOW), 'online');
  assert.equal(connectionOf([ago(ONLINE_WINDOW_MS - 1)], NOW), 'online');
});

test('a stale heartbeat is Offline', () => {
  assert.equal(connectionOf([ago(ONLINE_WINDOW_MS)], NOW), 'offline');
  assert.equal(connectionOf([ago(8 * 86_400_000)], NOW), 'offline');
});

test('a device that was never seen is Offline', () => {
  for (const never of [[], [null], [undefined], [''], ['not a date'], [null, undefined, '']]) {
    assert.equal(connectionOf(never, NOW), 'offline');
    assert.equal(lastHeartbeat(never, NOW), null);
  }
});

test('any fresh report is enough, whichever way the device reports', () => {
  assert.equal(isOnlineAt([ago(8 * 86_400_000), null, NOW - 10_000], NOW), true);
  assert.equal(lastHeartbeat([ago(600_000), NOW - 10_000, ago(60_000)], NOW), NOW - 10_000);
});

test('a device turns Offline as time passes, with no new data', () => {
  const beat = [ago(0)];
  assert.equal(connectionOf(beat, NOW + ONLINE_WINDOW_MS - 1), 'online');
  assert.equal(connectionOf(beat, NOW + ONLINE_WINDOW_MS), 'offline');
});

test('a device whose clock runs far ahead does not stay Online', () => {
  assert.equal(connectionOf([ago(-3_600_000)], NOW), 'offline');
  assert.equal(connectionOf([ago(-5_000)], NOW), 'online'); // a few seconds of difference is normal
});

test('the window covers every way of reporting, with one missed report to spare', () => {
  assert.equal(ONLINE_WINDOW_MS, 150_000);
  for (const ms of Object.values(BEAT_MS)) assert.ok(ONLINE_WINDOW_MS > 2 * ms);
});

test('live reports count from when they were heard, not from the device clock', () => {
  const slow = { serial: 'A', at: '2020-01-01T00:00:00Z' }; // this device's clock is years behind
  const first = noteHeard([slow], new Map(), NOW);
  assert.equal(connectionOf([first.states.A.heardAt], NOW), 'online');
  // The same report again is not news: the device grows Offline.
  const later = noteHeard([slow], first.heard, NOW + ONLINE_WINDOW_MS);
  assert.equal(connectionOf([later.states.A.heardAt], NOW + ONLINE_WINDOW_MS), 'offline');
  // A new report is.
  const fresh = noteHeard([{ serial: 'A', at: '2020-01-01T00:00:15Z' }], later.heard, NOW + ONLINE_WINDOW_MS);
  assert.equal(connectionOf([fresh.states.A.heardAt], NOW + ONLINE_WINDOW_MS), 'online');
});

test('after a reconnect the newest report of a device is used', () => {
  const old = { serial: 'A', at: 'x1' };
  const one = noteHeard([old], new Map(), NOW - 60_000);
  const two = noteHeard([{ serial: 'A', at: 'x2' }, old], one.heard, NOW);
  assert.equal(two.states.A.at, 'x2');
  assert.equal(two.states.A.heardAt, NOW);
});
