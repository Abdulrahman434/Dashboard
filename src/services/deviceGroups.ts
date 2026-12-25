/**
 * A site's device groups. Every site has one named Default, and every device is in it until staff move it to another
 * group: nothing is saved for a device in Default, so a new device is in it from the start. Default can't be renamed,
 * switched off or deleted.
 */
import type { AdminDb, Group, ID } from '../admin/store/types';

export const DEFAULT_GROUP = { code: 'DEF', name: 'Default', description: 'Every device that is in no other group' };
export const isDefaultGroup = (g: Group) => g.code === DEFAULT_GROUP.code;
export const siteGroups = (db: AdminDb, site: ID) => db.groups.filter(g => g.orgId === site);

/** The group of a device from what is saved for it (TabletFields.group, a name). Nothing, or a group that is gone: Default. */
export function groupOf(db: AdminDb, site: ID, saved?: string): Group | undefined {
  const all = siteGroups(db, site);
  return (saved ? all.find(g => g.name === saved) : undefined) ?? all.find(isDefaultGroup);
}
export const groupNameOf = (db: AdminDb, site: ID, saved?: string) => groupOf(db, site, saved)?.name ?? saved ?? '';

/** The groups a device can be put in, as [value to save, name]: Default is saved as nothing. */
export const groupChoices = (db: AdminDb, site: ID, current = ''): [string, string][] =>
  siteGroups(db, site).filter(g => g.active || g.name === current).sort((a, b) => Number(isDefaultGroup(b)) - Number(isDefaultGroup(a)))
    .map((g): [string, string] => [isDefaultGroup(g) ? '' : g.name, g.name]);

/**
 * Data saved before the Default group: the starter group General becomes it, and the other starter groups (Inpatient,
 * VIP, Nurse Station) go where nothing uses them, so a site starts with Default alone. Groups staff made, renamed or
 * use stay as they are. Done once per site.
 */
const STARTERS: Record<string, string> = { INP: 'Inpatient', VIP: 'VIP', NS: 'Nurse Station' };
export function oneDefaultGroup(db: AdminDb, usedElsewhere: (g: Group) => boolean) {
  db.organizations.forEach(o => {
    const own = siteGroups(db, o.id);
    if (own.some(isDefaultGroup)) return;
    const general = own.find(g => g.code === 'GEN' && g.name === 'General');
    if (general) Object.assign(general, DEFAULT_GROUP, { active: true });
    else db.groups.push({ id: `${o.id}-g-default`, orgId: o.id, ...DEFAULT_GROUP, active: true });
    const gone = own.filter(g => STARTERS[g.code] === g.name && !usedElsewhere(g) && !db.orgTemplates.some(t => t.active && t.groupIds.includes(g.id)));
    db.groups = db.groups.filter(g => !gone.includes(g));
    db.devices.forEach(d => { d.groupIds = d.groupIds.filter(id => !gone.some(g => g.id === id)); });
  });
}
