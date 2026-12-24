import { getAccess } from '../backend/sync';

/** Hospitals that work with their own devices: nothing made up is shown, also not to CareInn when it opens the site. */
const SITES = new Set(['dsfh', 'dsfh-riyadh']);

/** True when the sample terminals, CareSign screens, wards and the "Sample data" switch are left out. */
export const realOnly = () => SITES.has(getAccess()?.orgId ?? '');
