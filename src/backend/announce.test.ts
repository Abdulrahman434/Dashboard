import test from 'node:test';
import assert from 'node:assert/strict';
import { announced } from './announce.ts';

test('work at another hospital, and what dashboards save on their own, says nothing', () => {
  assert.equal(announced('central', 'careinn_moment_settings', false), false);
  assert.equal(announced('central', 'careinn_admin_db_v1', false), false);
  assert.equal(announced('central', 'careinn_admin_user_roles', false), false);
  for (const k of ['careinn-osense-log', 'careinn_devices', 'careinn_device_info', 'careinn_caresuite_seeded_v6', 'careinn_moments_meal_order_seeded', 'careinn-device-overrides'])
    assert.equal(announced('dsfh', k, false), false, k);
});
test('someone else changing this hospital’s own content is told', () => {
  assert.equal(announced('dsfh', 'careinn_channels', false), true);
  assert.equal(announced('dsfh', 'careinn_caresuite_categories', false), true);
  assert.equal(announced('central', 'careinn_admin_user_roles', true), true);
});
