/**
 * What a hospital's screens show until it saves its own: its About Us (the same as its bedside
 * screen, src/data/hospitalProfiles.json), the Patient Experience Survey behind Feedback and,
 * for CareInn, the live channels every other hospital follows. Added when publishing, so a missing setting never empties the screens.
 *
 * No imports from the moments store or publish.ts here: publish.ts uses this file while they load.
 */
import { CAREINN_CHANNELS } from '../data/careinnChannels';
import hospitalProfiles from '../data/hospitalProfiles.json';
import type { ScreenProfile } from './profileScreens';
import type { ScreenChannels } from './channelScreens';
import type { MomentSettings } from '../moments/types';
import { siteLook } from './identitySettings';
import { screensWithoutCareInn } from './careinnIdentity';
import { defaultFeedback } from './feedbackDefaults';

const CAREINN = 'org-demo';
const PUBLIC_DASHBOARD = ((import.meta as any).env?.VITE_PUBLIC_DASHBOARD_URL as string | undefined) || 'https://dashboard.careinn.com';

/** About Us of the hospitals that have one on their bedside screens, by site id. */
export const HOSPITAL_PROFILES = hospitalProfiles as unknown as Record<string, ScreenProfile>;

const careinnChannels = (): ScreenChannels => ({
  updated_at: '',
  channels: CAREINN_CHANNELS.map((c, i) => ({
    id: c.id, number: i + 1, name: { en: c.nameEn, ar: c.nameAr || c.nameEn }, type: { en: c.channelType, ar: c.channelType },
    url: c.channelUrl, logo: c.imageUrl.startsWith('/') ? PUBLIC_DASHBOARD + c.imageUrl : c.imageUrl,
  })),
});

/** True while the list is CareInn's own, unchanged: that hospital keeps following CareInn's channels. */
export const isCareInnList = (list: { url: string }[]) =>
  list.length === CAREINN_CHANNELS.length && list.every((c, i) => c.url === CAREINN_CHANNELS[i].channelUrl);

/** A site's settings before it saves any. */
export const emptySettings = (site: string): MomentSettings => ({
  hospital_id: site, adhan_city: '', lat: 0, lng: 0, adhan_method: 'Umm al-Qura',
  quiet_hours_start: '22:00', quiet_hours_end: '06:00', default_show_for_min: 20, signage_allowed: false,
});

const filled = <T extends object>(o: T | undefined) => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v != null)) as Partial<T>;

/** The site's settings with its defaults filled in. */
export function withScreenDefaults(site: string, settings: MomentSettings | undefined): MomentSettings | null {
  const saved = settings && { ...settings };
  for (const k of ['identity', 'identity_tv', 'identity_sign'] as const) if (saved?.[k]) saved[k] = screensWithoutCareInn(site, saved[k]);
  const profile = saved?.profile ?? HOSPITAL_PROFILES[site];
  const channels = saved?.channels ?? (site === CAREINN ? careinnChannels() : undefined);
  // A site with a look of its own: its bedside screens get all of it, with what it saved in Identity settings over it.
  const look = siteLook(site);
  const identity = look && { ...look, ...filled(saved?.identity) };
  if (!saved && !profile && !channels && !identity) return null;
  return { ...(saved ?? emptySettings(site)), feedback: saved?.feedback ?? defaultFeedback(), ...(profile ? { profile } : {}), ...(channels ? { channels } : {}), ...(identity ? { identity } : {}) };
}
