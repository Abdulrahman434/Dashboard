/**
 * Device layout templates — shared by the Templates page and the Wallpaper
 * day timelines (each timeline targets one template).
 * The TV layouts are real: the TV draws them under the same id (CareInn-TV hospital/home-layouts.js), and
 * services/tvLayouts.ts says which TV shows which. Add one here only once the TV has it.
 */
import careinn15Layout1 from '../assets/templates/careinn15-layout1.webp';
import careinn15Layout2 from '../assets/templates/careinn15-layout2.webp';
import careinn15Layout3 from '../assets/templates/careinn15-layout3.webp';
import caretvLayout1 from '../assets/templates/caretv-layout1.webp';
import caretvLayout2 from '../assets/templates/caretv-layout2.webp';
import caretvLayout2Light from '../assets/templates/caretv-layout2-light.webp';

export type DeviceType = 'bedside' | 'tv' | 'signage';

export const DEVICE_TYPES: { id: DeviceType; label: string; product: string }[] = [
  { id: 'bedside', label: 'Bedside Terminal', product: 'CareInn15' },
  { id: 'tv', label: 'TV', product: 'CareTV' },
  { id: 'signage', label: 'Digital Signage', product: 'Signage' },
];

export interface DeviceTemplate {
  id: string;
  name: string;
  device: DeviceType;
  thumbnail: string;
  description: string;
}

export const DEVICE_TEMPLATES: DeviceTemplate[] = [
  {
    id: 'careinn15-layout1',
    name: 'Layout 1 (CareInn15)',
    device: 'bedside',
    thumbnail: careinn15Layout1,
    description: 'Patient card and CareMe on the left, app tiles grid with quick-access column.',
  },
  {
    id: 'careinn15-layout2',
    name: 'Layout 2 (CareInn15)',
    device: 'bedside',
    thumbnail: careinn15Layout2,
    description: 'Full wallpaper with glass app tiles on the left and bold service tiles on the right.',
  },
  {
    id: 'careinn15-layout3',
    name: 'Layout 3 (CareInn15)',
    device: 'bedside',
    thumbnail: careinn15Layout3,
    description: 'Side rail apps, patient greeting, six service cards and a bottom action dock.',
  },
  {
    id: 'caretv-layout1',
    name: 'TV Layout 1 (CareTV)',
    device: 'tv',
    thumbnail: caretvLayout1,
    description: 'Tiles, buttons and news bar in the hospital\'s own colours.',
  },
  {
    id: 'caretv-layout2',
    name: 'TV Layout 2 · Dark (CareTV)',
    device: 'tv',
    thumbnail: caretvLayout2,
    description: 'Black see-through tiles. The primary colour is on the icons, CareMe and Settings, moments and the news.',
  },
  {
    id: 'caretv-layout2-light',
    name: 'TV Layout 2 · Light (CareTV)',
    device: 'tv',
    thumbnail: caretvLayout2Light,
    description: 'The same with white tiles: the primary colour on the icons, CareMe and Settings, moments and the news.',
  },
];

export const templateById = (id?: string) => DEVICE_TEMPLATES.find(t => t.id === id);
