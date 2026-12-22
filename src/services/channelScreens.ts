/**
 * Channels Manager → the hospital's TVs (CareInn TV on Samsung Tizen, Android TV, LG).
 *
 * Every saved change to the channel list is copied into the site's moments settings as
 * `channels`, so it goes out with the next moments publish (Supabase "moments_published",
 * then a Realtime "sync"; see moments/publish.ts). TVs read `payload.settings.channels`.
 *
 * Logos picked in this browser are uploaded to public storage first; a logo that can't be
 * uploaded is left out (the TV shows the channel's name instead).
 */
// the store first: it and publish.ts import each other, and the store must load first
import { currentHospitalId, getMomentsDb, settingsFor, updateMoments } from '../moments/store';
import { uploadMedia } from '../moments/publish';
import { isCareInnList } from './screenDefaults';

export interface ScreenChannel {
  id: string;
  /** Position on the remote (1, 2, 3…), in the order set in Channels Manager. */
  number: number;
  name: { en: string; ar: string };
  type: { en: string; ar: string };
  /** udp://@224.x.x.x:port (hospital network), or an http(s) / HLS link. */
  url: string;
  logo: string;
}
export interface ScreenChannels {
  updated_at: string;
  channels: ScreenChannel[];
}

interface StoredChannel {
  id: string;
  imageUrl?: string;
  nameEn: string;
  nameAr: string;
  channelType: string;
  channelUrl: string;
  isActive?: boolean;
}

const PUBLIC_DASHBOARD = ((import.meta as any).env?.VITE_PUBLIC_DASHBOARD_URL as string | undefined) || 'https://dashboard.careinn.com';
const isData = (u?: string) => !!u && u.startsWith('data:');
const read = <T,>(key: string): T[] => {
  try {
    const v = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

/** Uploads logos still kept in this browser and saves their public links. */
async function uploadLogos(): Promise<void> {
  const list = read<StoredChannel>('careinn_channels');
  let changed = false;
  for (const c of list) {
    if (!isData(c.imageUrl)) continue;
    const url = await uploadMedia(c.imageUrl!);
    if (!isData(url)) {
      c.imageUrl = url;
      changed = true;
    }
  }
  if (changed) localStorage.setItem('careinn_channels', JSON.stringify(list));
}

/** What the TVs get now. */
export function screenChannels(): ScreenChannels {
  const types = read<{ nameEn: string; nameAr: string }>('careinn_channel_types');
  const typeAr = (en: string) => types.find((t) => t.nameEn === en)?.nameAr || en;
  const logo = (u?: string) => (!u || isData(u) ? '' : u.startsWith('/') ? PUBLIC_DASHBOARD + u : u);
  const channels = read<StoredChannel>('careinn_channels')
    .filter((c) => c.isActive !== false && c.channelUrl)
    .map((c, i): ScreenChannel => ({
      id: c.id,
      number: i + 1,
      name: { en: c.nameEn, ar: c.nameAr || c.nameEn },
      type: { en: c.channelType, ar: typeAr(c.channelType) },
      url: c.channelUrl.trim(),
      logo: logo(c.imageUrl),
    }));
  return { updated_at: new Date().toISOString(), channels };
}

const same = (a?: ScreenChannels, b?: ScreenChannels) => !!a && !!b && JSON.stringify(a.channels) === JSON.stringify(b.channels);

/** Copies the channel list into this site's settings (published with its moments). */
export async function publishChannels(): Promise<void> {
  await uploadLogos();
  const site = currentHospitalId();
  const list = screenChannels();
  // A hospital that hasn't changed CareInn's list keeps following it, so CareInn's later changes reach its TVs.
  const next = site !== 'org-demo' && isCareInnList(list.channels) ? undefined : list;
  const current = settingsFor(getMomentsDb(), site).channels;
  if (next ? same(current, next) : !current) return;
  updateMoments((d) => {
    let s = d.settings.find((x) => x.hospital_id === site);
    if (!s) {
      s = settingsFor(d, site);
      d.settings.push(s);
    }
    if (next) s.channels = next; else delete s.channels;
  });
}

let timer: ReturnType<typeof setTimeout> | undefined;
/** Publishes shortly after the last change (several quick edits go out once). */
export function publishChannelsSoon(): void {
  clearTimeout(timer);
  timer = setTimeout(() => void publishChannels(), 600);
}
