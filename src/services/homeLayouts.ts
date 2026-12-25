/**
 * Which layout the home of each screen shows. CareInn builds the layouts (data/deviceTemplates.ts); a hospital makes one
 * active for all its screens of a type or for a device group (Templates), and one screen can have its own
 * (Device Manager → the device's info, TabletFields.layout). The screen's own wins, then its group's, then the one for
 * all screens; with nothing chosen Layout 1 is active.
 * TVs follow it (hospital/home-layouts.js on the TV, the same ids). For the bedside screens the choice is saved here;
 * their app does not read it yet (FOLLOWS).
 */
import { DEVICE_TEMPLATES, type DeviceType } from '../data/deviceTemplates';
import { getDb, mutate } from '../admin/store/adminStore';
import type { AdminDb, ID } from '../admin/store/types';

export const layoutsFor = (device: DeviceType) => DEVICE_TEMPLATES.filter(t => t.device === device);
export const defaultLayout = (device: DeviceType) => layoutsFor(device)[0]?.id ?? '';
/** The screens that already show the layout chosen here. */
export const FOLLOWS: Record<DeviceType, boolean> = { tv: true, bedside: false, signage: false };
/** "Layout 2 · Dark", for a list or a cell. */
export const layoutName = (id: string) => (DEVICE_TEMPLATES.find(t => t.id === id)?.name ?? '').replace(/^TV | \([^)]*\)$/g, '');

/** What Templates has active for a site's screens of a type: by group id, 'all' for the screens of every other group. */
export function layoutsOf(db: AdminDb, site: ID, device: DeviceType): Record<string, string> {
  const map: Record<string, string> = {}, known = layoutsFor(device);
  db.orgTemplates.forEach(o => {
    if (o.orgId !== site || !o.active || !known.some(t => t.id === o.templateId)) return;
    (o.groupIds.length ? o.groupIds : ['all']).forEach(g => { map[g] = o.templateId; });
  });
  return map;
}
export const layoutFor = (map: Record<string, string>, device: DeviceType, groupId?: string) => (groupId && map[groupId]) || map.all || defaultLayout(device);

/** Copies the TV layouts to the site's settings, which its TVs read with the moments (moments/store.ts). Call it after every change. */
export const sendLayouts = (site: ID) => { window.dispatchEvent(new CustomEvent('careinn-tv-layout', { detail: site })); };

/** Makes a layout active for one group ('all' = the screens of every other group); null = back to the one for all. False = no permission. */
export function setLayout(site: ID, device: DeviceType, group: string, layout: string | null): boolean {
  const who = group === 'all' ? 'all screens' : `group ${getDb().groups.find(g => g.id === group)?.name ?? group}`;
  const ok = mutate('content.manage', { action: 'Layout activated', resource: layout ? DEVICE_TEMPLATES.find(t => t.id === layout)?.name ?? layout : 'The one for all screens', orgId: site, detail: `For ${who}` }, d => {
    const map = { ...layoutsOf(d, site, device) };
    if (layout) map[group] = layout; else delete map[group];
    layoutsFor(device).forEach(t => {
      // One entry per layout: every group it is for, or none in it = all screens. A layout for all and for a group too needs no group.
      const groups = Object.keys(map).filter(g => map[g] === t.id), all = groups.includes('all');
      const row = d.orgTemplates.find(o => o.orgId === site && o.templateId === t.id);
      const next = { active: groups.length > 0, groupIds: all ? [] : groups };
      if (row) Object.assign(row, next); else if (next.active) d.orgTemplates.push({ orgId: site, templateId: t.id, ...next });
    });
  });
  if (ok && device === 'tv') sendLayouts(site);
  return ok;
}
