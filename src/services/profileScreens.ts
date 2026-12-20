/**
 * Hospital Profile → the hospital's screens (bedside About Us and the TV's About us).
 *
 * Every saved change is copied into the site's moments settings as `profile`, so it goes
 * out with the next moments publish (Supabase "moments_published", then a Realtime "sync";
 * see moments/publish.ts). Screens read `payload.settings.profile`.
 *
 * Files picked in this browser (images, PDFs) are uploaded to public storage first and the
 * stored content is switched to the public link, so screens can open them. A file that can't
 * be uploaded (signed out, offline) leaves its category's text on screens without the file.
 */
import { useEffect } from 'react';
import { toast } from 'sonner@2.0.3';
import { PROFILE_EVENT, profileService, type Attachment, type AttachmentKind, type AttachmentRef, type RichDoc } from './hospitalProfileService';
// the store first: it and publish.ts import each other, and the store must load first
import { currentHospitalId, getMomentsDb, settingsFor, updateMoments } from '../moments/store';
import { uploadMedia } from '../moments/publish';

export interface ScreenProfileCategory {
  id: string;
  name: { en: string; ar: string };
  /** Terminal ids that show it; empty = every screen. */
  terminals: string[];
  body: { en: RichDoc; ar: RichDoc };
  attachment: { kind: AttachmentKind; en: AttachmentRef; ar?: AttachmentRef } | null;
}
export interface ScreenProfile {
  updated_at: string;
  /** Active categories, in patient order. */
  categories: ScreenProfileCategory[];
}

const isData = (u?: string) => !!u && u.startsWith('data:');
// Pictures this dashboard serves itself (/profile/careinn/…): screens get them from the public dashboard.
const PUBLIC_DASHBOARD = ((import.meta as any).env?.VITE_PUBLIC_DASHBOARD_URL as string | undefined) || 'https://dashboard.careinn.com';
const absolute = (r: AttachmentRef): AttachmentRef => (r.url.startsWith('/') ? { ...r, url: PUBLIC_DASHBOARD + r.url } : r);

/** Uploads files still kept in this browser and saves their public links. False if one couldn't be uploaded. */
async function uploadPicked(): Promise<boolean> {
  let ok = true;
  for (const c of profileService.listCategories()) {
    const content = profileService.getContent(c.id);
    const a = content?.attachment;
    if (!a || !(isData(a.en?.url) || isData(a.ar?.url))) continue;
    const up = async (r?: AttachmentRef) => {
      if (!r || !isData(r.url)) return r;
      const url = await uploadMedia(r.url);
      if (isData(url)) throw new Error('backend off');
      return { ...r, url };
    };
    try {
      const next: Attachment = { ...a, en: (await up(a.en))! };
      if (a.ar) next.ar = await up(a.ar);
      profileService.saveContent(c.id, { attachment: next });
    } catch {
      ok = false;
    }
  }
  return ok;
}

/** What the screens get now. */
export function screenProfile(): ScreenProfile {
  const pub = (r?: AttachmentRef) => (r && r.url && !isData(r.url) ? absolute(r) : undefined);
  const categories = profileService
    .listCategories()
    .filter((c) => c.active)
    .map((c): ScreenProfileCategory => {
      const content = profileService.getContent(c.id);
      const a = content?.attachment;
      const en = pub(a?.en);
      return {
        id: c.id,
        name: { en: c.nameEn, ar: c.nameAr },
        terminals: c.visibleTerminals ?? [],
        body: { en: content?.bodyEn ?? { type: 'doc', content: [] }, ar: content?.bodyAr ?? { type: 'doc', content: [] } },
        attachment: a && en ? { kind: a.kind, en, ...(pub(a.ar) ? { ar: pub(a.ar) } : {}) } : null,
      };
    });
  return { updated_at: new Date().toISOString(), categories };
}

const same = (a?: ScreenProfile, b?: ScreenProfile) => !!a && !!b && JSON.stringify(a.categories) === JSON.stringify(b.categories);

/** Copies the profile into this site's settings (published with its moments). */
export async function publishProfile(): Promise<void> {
  const uploaded = await uploadPicked();
  const site = currentHospitalId();
  const next = screenProfile();
  const current = settingsFor(getMomentsDb(), site).profile;
  if (!same(current, next)) {
    updateMoments((d) => {
      let s = d.settings.find((x) => x.hospital_id === site);
      if (!s) {
        s = settingsFor(d, site);
        d.settings.push(s);
      }
      s.profile = next;
    });
  }
  if (!uploaded) toast.error('A file was not sent to the screens', { description: 'It could not be uploaded. Sign in and save again; its text is on the screens.' });
}

/** While the Hospital Profile page is open: send every saved change to the screens. */
export function useProfileToScreens(): void {
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const run = () => {
      clearTimeout(t);
      t = setTimeout(() => void publishProfile(), 600);
    };
    run(); // the profile as it is now, in case it never went out
    window.addEventListener(PROFILE_EVENT, run);
    return () => {
      clearTimeout(t);
      window.removeEventListener(PROFILE_EVENT, run);
    };
  }, []);
}
