import { mutate } from '../store/adminStore';
import type { AdminDb } from '../store/types';

/** A per-organization on/off switch (orgToggles), falling back to its default. */
export function toggleOn(db: AdminDb, orgId: string, key: string, fallback: boolean) {
  const row = (db.orgToggles ?? []).find(t => t.orgId === orgId && t.key === key);
  return row ? row.active : fallback;
}

/** Saves a switch; false when the user lacks the permission. */
export function setToggle(orgId: string, key: string, active: boolean, label: string, resource: string) {
  return mutate('content.manage', { action: `${label} ${active ? 'activated' : 'deactivated'}`, resource, orgId }, d => {
    if (!d.orgToggles) d.orgToggles = [];
    const row = d.orgToggles.find(t => t.orgId === orgId && t.key === key);
    if (row) row.active = active;
    else d.orgToggles.push({ orgId, key, active });
  });
}
