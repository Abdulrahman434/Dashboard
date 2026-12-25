/**
 * Backgrounds: the hospital's photos behind the TV home, in one moment per hospital with all its photos of the day.
 * Each photo has a start and an end (a prayer, sunrise or a clock time); at the start it fades in over the one before it.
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
    [f(dawn), 'fajr', 'sunrise'], [f(sunrise), 'sunrise', '07:30'], [f(morning), '07:30', 'dhuhr'], [f(midday), 'dhuhr', 'asr'],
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
  'bits-arabia': seven('bits-arabia', [2, 3, 7, 4, 5, 6, 1]),
  pnu: [['sites/pnu/day.jpg', 'sunrise', 'maghrib'], ['sites/pnu/night.jpg', 'maghrib', 'sunrise']],
  burjeel: seven('burjeel', [2, 3, 4, 5, 6, 7, 1]),
  slh: allDay('sites/slh/background.webp'),
  caremed: allDay('sites/caremed/background.webp'),
  imc: allDay('sites/imc/background.webp'),
};
const slotsOf = (site: string): ImageSlot[] => SITE_IMAGES[site].map(([file, start, end], i) => ({ id: `s-bg-${i + 1}`, image: TV + file, start, end }));

/** Sites added after the ready-made moments went out. Each gets its moment once; deleted afterwards, it stays deleted. */
const LATER_SITES = ['bits-arabia'];

/** When the ready-made moments were made: one nobody has edited still has this. */
const MADE_AT = '2026-12-22T08:00:00.000Z';
const readyMade = (site: string): Moment => ({
  id: `m-bg-${site}`, hospital_id: site, card_type_id: CARD_ID, active: true, priority: 'normal', platforms: ['tv'], wards: [],
  title: {}, subtitle: {}, image_url: null, cta: null, slots: slotsOf(site), fade_min: FADE_MIN, as_screen_saver: true,
  created_by: 'CareInn', updated_at: MADE_AT,
});

/**
 * Saves of the earlier versions: the card was for the TV only, unedited ready-made moments started the day at 06:00, not
 * at sunrise, BITS Arabia had one photo from sunrise to Dhuhr (as everywhere, the morning now changes at 07:30), and
 * Burjeel had one photo for the whole day.
 */
function upgrade(d: MomentsDb) {
  const card = d.cardTypes.find(c => c.id === CARD_ID)!;
  if (card.updated_at === MADE_AT) card.platforms_allowed = ['bedside', 'tv', 'signage'];
  for (const site of LATER_SITES) {
    if (card.later_sites?.includes(site)) continue;
    card.later_sites = [...(card.later_sites ?? []), site];
    if (!d.moments.some(m => m.id === `m-bg-${site}`)) d.moments.push(readyMade(site));
  }
  const own = d.moments.filter(m => m.card_type_id === CARD_ID && m.id === `m-bg-${m.hospital_id}` && m.updated_at === MADE_AT);
  const bits = own.find(m => m.hospital_id === 'bits-arabia' && m.slots?.length === 6);
  if (bits) bits.slots = slotsOf('bits-arabia');
  const burjeel = own.find(m => m.hospital_id === 'burjeel' && m.slots?.length === 1);
  if (burjeel) burjeel.slots = slotsOf('burjeel');
  for (const s of own.flatMap(m => m.slots ?? [])) {
    if (s.start === '06:00') s.start = 'sunrise';
    if (s.end === '06:00') s.end = 'sunrise';
  }
}

/** Adds the card and every hospital's moment to saves made before it existed. Runs until the card is saved. */
export function addBackgrounds(d: MomentsDb, layoutId: string) {
  if (d.cardTypes.some(c => c.id === CARD_ID)) return upgrade(d);
  const at = MADE_AT;
  const name = tri('Backgrounds', 'الخلفيات', 'پس منظر');
  const card: CardType = {
    id: CARD_ID, key: 'backgrounds', name, group: BACKGROUND_GROUP, layout_id: layoutId,
    category: 'scheduled', slot: 'moment', layout: 'wallpapers', source: 'recurrence', status: 'published', version: 1, created_at: at, updated_at: at,
    platforms_allowed: ['bedside', 'tv', 'signage'], hospital_editable: ['active', 'image', 'schedule', 'wards'], later_sites: LATER_SITES,
    definition: { slots: slotsOf('org-demo'), defaults: { title: name, subtitle: tri(), image: '', badge: 'none', cta: { type: 'none', target: '', label: tri() } } },
  };
  d.cardTypes.push(card);
  d.moments.push(...Object.keys(SITE_IMAGES).map(readyMade));
}
