/**
 * Which sections a hospital's screens show, per device type.
 *
 * One list per site, `settings.sections_hidden`, sent with its moments (Supabase "moments_published", then a Realtime
 * "sync"; see moments/publish.ts). It holds only what is switched OFF, so a section that was never touched is shown:
 *   { "meal-ordering": ["tv"], "careme.details.diet": ["bedside", "tv"] }
 * The first part is the section (the same keys as a moment's action, SERVICES in moments/catalog.ts); CareMe goes on with
 * its category and its detail (careme/catalog.ts). Hiding a part hides everything under it.
 */
import type { Platform } from '../moments/types';
// the store first: it and publish.ts import each other, and the store must load first
import { currentHospitalId, getMomentsDb, settingsFor, updateMoments, useMomentsDb } from '../moments/store';

export type SectionId = 'live-tv' | 'patient-services' | 'meal-ordering' | 'about-hospital' | 'education' | 'careme' | 'feedback' | 'casting';
export type HiddenSections = Record<string, Platform[]>;

/** Every device type, named as in Device Manager. */
export const SCREEN_TYPES: { value: Platform; label: string }[] = [
  { value: 'bedside', label: 'CareInn15' },
  { value: 'tv', label: 'CareTV' },
  { value: 'signage', label: 'CareSign' },
];

export const SECTIONS: Record<SectionId, { label: string; on: Platform[] }> = {
  'live-tv': { label: 'Live TV', on: ['bedside', 'tv', 'signage'] },
  'patient-services': { label: 'Patient Services', on: ['bedside', 'tv', 'signage'] },
  'meal-ordering': { label: 'Meals', on: ['bedside', 'tv', 'signage'] },
  'about-hospital': { label: 'About Us', on: ['bedside', 'tv', 'signage'] },
  education: { label: 'Education', on: ['bedside', 'tv', 'signage'] },
  // a patient's own details: never on a sign in a corridor
  careme: { label: 'CareMe', on: ['bedside', 'tv'] },
  feedback: { label: 'Feedback', on: ['bedside', 'tv', 'signage'] },
  // the TV box's own page: its name on phones and how to cast to it
  casting: { label: 'Casting / Mirroring', on: ['tv'] },
};

/** The dashboard page (menu id) that owns each section: it carries the show/hide row at its top. */
export const PAGE_SECTION: Record<string, SectionId> = {
  channels: 'live-tv', 'channel-types': 'live-tv', 'channels-manager': 'live-tv',
  'patient-services': 'patient-services',
  'food-dishes': 'meal-ordering', 'food-reflists': 'meal-ordering', 'food-sets': 'meal-ordering', 'food-kiosk': 'meal-ordering',
  'hospital-profile': 'about-hospital',
  'education-materials': 'education',
  careme: 'careme',
  'feedback-manager-sub': 'feedback',
  'android-tv': 'casting',
};

/** Hidden itself, or because something above it is ("careme.team" hides "careme.team.doctor"). */
export function isHidden(hidden: HiddenSections | undefined, key: string, screen: Platform): boolean {
  const parts = key.split('.');
  return parts.some((_, i) => hidden?.[parts.slice(0, i + 1).join('.')]?.includes(screen));
}

/** Sent after each change made here. */
export const SECTIONS_EVENT = 'careinn-sections-hidden';

export const hiddenNow = (): HiddenSections => settingsFor(getMomentsDb(), currentHospitalId()).sections_hidden ?? {};

/** Shows or hides each key on each of the given device types. False = it could not be saved. */
export function setShown(keys: string[], screens: Platform[], shown: boolean): boolean {
  const site = currentHospitalId();
  const ok = updateMoments((d) => {
    let s = d.settings.find((x) => x.hospital_id === site);
    if (!s) { s = settingsFor(d, site); d.settings.push(s); }
    const next: HiddenSections = { ...s.sections_hidden };
    for (const key of keys) {
      const off = new Set(next[key]);
      screens.forEach((p) => (shown ? off.delete(p) : off.add(p)));
      if (off.size) next[key] = SCREEN_TYPES.map((t) => t.value).filter((p) => off.has(p)); else delete next[key];
    }
    s.sections_hidden = next;
  });
  if (ok) window.dispatchEvent(new CustomEvent(SECTIONS_EVENT));
  return ok;
}

export const useHiddenSections = (): HiddenSections => settingsFor(useMomentsDb(), currentHospitalId()).sections_hidden ?? {};
