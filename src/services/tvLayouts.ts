/**
 * Which layout the home of each patient TV shows. CareInn builds the layouts (data/deviceTemplates.ts here,
 * hospital/home-layouts.js on the TV, under the same id); a hospital picks one for all its TVs or per device group
 * (Templates), and one TV can have its own (Device Manager → CareTV, TabletFields.layout).
 * The TV takes its own, else its group's, else the one for all TVs, else Layout 1.
 */
import { DEVICE_TEMPLATES } from '../data/deviceTemplates';
import { getDb, mutate } from '../admin/store/adminStore';
import type { AdminDb, ID } from '../admin/store/types';

export const TV_LAYOUTS = DEVICE_TEMPLATES.filter(t => t.device === 'tv');
export const DEFAULT_TV_LAYOUT = 'caretv-layout1';
/** "Layout 2 · Dark", for a list or a cell. */
export const tvLayoutName = (id: string) => (TV_LAYOUTS.find(t => t.id === id)?.name ?? '').replace(/^TV | \(CareTV\)$/g, '');

/** What Templates has switched on for a site's TVs: by group id, 'all' for the TVs of every other group. */
export function tvLayoutsOf(db: AdminDb, site: ID): Record<string, string> {
  const map: Record<string, string> = {};
  db.orgTemplates.forEach(o => {
    if (o.orgId !== site || !o.active || !TV_LAYOUTS.some(t => t.id === o.templateId)) return;
    (o.groupIds.length ? o.groupIds : ['all']).forEach(g => { map[g] = o.templateId; });
  });
  return map;
}
export const layoutFor = (map: Record<string, string>, groupId?: string) => (groupId && map[groupId]) || map.all || DEFAULT_TV_LAYOUT;

/** Copies them to the site's settings, which its TVs read with the moments (moments/store.ts). Call it after every change. */
export const sendLayouts = (site: ID) => { window.dispatchEvent(new CustomEvent('careinn-tv-layout', { detail: site })); };

/** Sets the layout of one group ('all' = the TVs of every other group); null = back to the one for all TVs. False = no permission. */
export function setTvLayout(site: ID, group: string, layout: string | null): boolean {
  const who = group === 'all' ? 'all TVs' : `group ${getDb().groups.find(g => g.id === group)?.name ?? group}`;
  const ok = mutate('content.manage', { action: 'TV layout changed', resource: layout ? tvLayoutName(layout) : 'The one for all TVs', orgId: site, detail: `For ${who}` }, d => {
    const map = { ...tvLayoutsOf(d, site) };
    if (layout) map[group] = layout; else delete map[group];
    TV_LAYOUTS.forEach(t => {
      // One entry per layout: every group it is for, or none in it = all TVs. A layout for all TVs and for a group too needs no group.
      const groups = Object.keys(map).filter(g => map[g] === t.id), all = groups.includes('all');
      const row = d.orgTemplates.find(o => o.orgId === site && o.templateId === t.id);
      const next = { active: groups.length > 0, groupIds: all ? [] : groups };
      if (row) Object.assign(row, next); else if (next.active) d.orgTemplates.push({ orgId: site, templateId: t.id, ...next });
    });
  });
  if (ok) sendLayouts(site);
  return ok;
}
