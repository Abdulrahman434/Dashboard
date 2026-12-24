/**
 * Which changes by someone else are worth a "… saved changes" message. Most are not: every hospital's settings are one
 * shared item, so work at one hospital used to announce itself on the dashboards of all the others.
 */
/** Pages follow these by themselves (moments/store.ts, admin/store/adminStore.ts, usage/overrides.ts). */
const LIVE = new Set([
  'careinn_card_layouts', 'careinn_card_types', 'careinn_hospital_integrations', 'careinn_external_feeds', 'careinn_moments',
  'careinn_moment_settings', 'careinn_moment_staff', 'careinn_data_apis', 'careinn_admin_db_v1', 'careinn-device-overrides',
]);
/** Saved by an open dashboard on its own, not by a person. */
const OWN_SAVES = new Set([
  'careinn-osense-log', 'careinn_api_values', 'careinn_devices', 'careinn_device_info', 'careinn_device_services', 'careinn_device_actions',
  'content-library-version',
]);

/** @param scope 'central' (one copy for everyone) or the site it belongs to; @param admin the admin portal is open */
export const announced = (scope: string, key: string, admin: boolean): boolean =>
  !LIVE.has(key) && !OWN_SAVES.has(key) && !/_seeded(_v\d+)?$/.test(key) && (scope !== 'central' || admin);
