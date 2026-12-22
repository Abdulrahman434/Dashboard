import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeSettings } from './mergeSettings.ts';

const s = JSON.stringify;
const run = (b: unknown, l: unknown, r: unknown) => JSON.parse(mergeSettings(s(b), s(l), s(r)));

test('an old copy does not remove what others saved', () => {
  const old = [{ hospital_id: 'a', quiet: '22:00' }];
  const server = [{ hospital_id: 'a', quiet: '22:00', channels: [1] }, { hospital_id: 'b', profile: { x: 1 } }];
  assert.deepEqual(run(old, [{ hospital_id: 'a', quiet: '23:00' }], server),
    [{ hospital_id: 'a', quiet: '23:00', channels: [1] }, { hospital_id: 'b', profile: { x: 1 } }]);
});
test('a change and a removal made here are kept', () => {
  const base = [{ hospital_id: 'a', profile: 1, channels: 2 }];
  assert.deepEqual(run(base, [{ hospital_id: 'a', profile: 5 }], base), [{ hospital_id: 'a', profile: 5 }]);
});
test('a new hospital is added, and an empty server takes everything', () => {
  assert.deepEqual(run([], [{ hospital_id: 'n', q: 1 }], [{ hospital_id: 'a' }]), [{ hospital_id: 'a' }, { hospital_id: 'n', q: 1 }]);
  assert.deepEqual(JSON.parse(mergeSettings(null, s([{ hospital_id: 'n' }]), null)), [{ hospital_id: 'n' }]);
});
