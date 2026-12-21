/**
 * Backgrounds: the hospital's photos behind the TV home, in one moment per hospital with all its photos of the day.
 * Each photo has a start and an end (a prayer or a clock time); at the start it fades in over the one before it.
 */
import { tri } from './catalog';
import type { CardType, ImageSlot, Moment, MomentsDb } from './types';

export const BACKGROUND_GROUP = 'Backgrounds';
const CARD_ID = 'ct-backgrounds';
export const FADE_MIN = 5;
const TV = 'https://tv.careinn.com/media/';

type Part = [image: string, start: string, end: string];
/** The day in seven photos. */
const seven = (dir: string, [dawn, sunrise, morning, midday, afternoon, sunset, night]: number[]): Part[] => {
  const f = (n: number) => `${dir}/circ-${n}.jpg`;
  return [
    [f(dawn), 'fajr', '06:00'], [f(sunrise), '06:00', '07:30'], [f(morning), '07:30', 'dhuhr'], [f(midday), 'dhuhr', 'asr'],
    [f(afternoon), 'asr', 'maghrib'], [f(sunset), 'maghrib', 'isha'], [f(night), 'isha', 'fajr'],
  ];
};
/** The same with a dusk photo between sunset and night. */
const eight = (dir: string): Part[] => {
  const s = seven(dir, [2, 3, 4, 6, 7, 5, 1]);
  return [...s.slice(0, 6), [`${dir}/circ-8.jpg`, 'isha', '21:00'], [s[6][0], '21:00', 'fajr']];
};
const allDay = (file: string): Part[] => [[file, '00:00', '23:59']];

const SITE_IMAGES: Record<string, Part[]> = {
  'org-demo': allDay('careinn/circ-1.jpg'),
  dallah: eight('dallah'),
  hmg: eight('hmg/wide2'),
  dsfh: seven('fakeeh-jeddah', [2, 3, 4, 5, 6, 7, 1]),
  'dsfh-riyadh': seven('fakeeh-riyadh', [2, 3, 4, 5, 6, 7, 1]),
  andalusia: seven('andalusia', [2, 3, 4, 5, 6, 7, 1]),
  pnu: [['sites/pnu/day.jpg', '06:00', 'maghrib'], ['sites/pnu/night.jpg', 'maghrib', '06:00']],
  burjeel: allDay('sites/burjeel/background.jpg'),
  slh: allDay('sites/slh/background.webp'),
  caremed: allDay('sites/caremed/background.webp'),
  imc: allDay('sites/imc/background.webp'),
};
const slotsOf = (site: string): ImageSlot[] => SITE_IMAGES[site].map(([file, start, end], i) => ({ id: `s-bg-${i + 1}`, image: TV + file, start, end }));

/** Adds the card and every hospital's moment to saves made before it existed. Runs until the card is saved. */
export function addBackgrounds(d: MomentsDb, layoutId: string) {
  if (d.cardTypes.some(c => c.id === CARD_ID)) return;
  const at = '2026-12-22T08:00:00.000Z';
  const name = tri('Backgrounds', 'الخلفيات', 'پس منظر');
  const card: CardType = {
    id: CARD_ID, key: 'backgrounds', name, group: BACKGROUND_GROUP, layout_id: layoutId,
    category: 'scheduled', slot: 'moment', layout: 'wallpapers', source: 'recurrence', status: 'published', version: 1, created_at: at, updated_at: at,
    platforms_allowed: ['tv'], hospital_editable: ['active', 'image', 'schedule', 'wards'],
    definition: { slots: slotsOf('org-demo'), defaults: { title: name, subtitle: tri(), image: '', badge: 'none', cta: { type: 'none', target: '', label: tri() } } },
  };
  d.cardTypes.push(card);
  for (const site of Object.keys(SITE_IMAGES)) {
    const m: Moment = {
      id: `m-bg-${site}`, hospital_id: site, card_type_id: CARD_ID, active: true, priority: 'normal', platforms: ['tv'], wards: [],
      title: {}, subtitle: {}, image_url: null, cta: null, slots: slotsOf(site), fade_min: FADE_MIN, as_screen_saver: true,
      created_by: 'CareInn', updated_at: at,
    };
    d.moments.push(m);
  }
}
