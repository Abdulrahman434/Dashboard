/**
 * Fonts for the hospital's identity: the Google Fonts offered in the list, plus fonts the
 * hospital adds itself (any Google font by name, or its own font files).
 * Added fonts are saved with the identity settings. With the backend on, font files are kept
 * in public storage (moments-media) and only their links are saved.
 */
import { backendOn, supabase } from '../backend/sync';

export type FontLang = 'english' | 'arabic';
export interface FontFile { url: string; weight: string; style: 'normal' | 'italic' }
export interface CustomFont {
  name: string;
  lang: FontLang;
  source: 'google' | 'file';
  /** Only for source "file". */
  files?: FontFile[];
}

export const GOOGLE_FONTS: Record<FontLang, string[]> = {
  english: [
    'Poppins', 'Mulish', 'Inter', 'Roboto', 'Open Sans', 'Montserrat', 'Lato', 'Nunito',
    'Raleway', 'Source Sans 3', 'DM Sans', 'Work Sans', 'Outfit', 'Manrope',
    'Plus Jakarta Sans', 'Figtree', 'Sora', 'Lexend', 'Space Grotesk',
  ],
  arabic: [
    'Baloo Bhaijaan 2', 'Cairo', 'Tajawal', 'Almarai', 'IBM Plex Sans Arabic',
    'Noto Sans Arabic', 'Readex Pro', 'El Messiri', 'Noto Kufi Arabic',
    'Rubik', 'Changa', 'Harmattan', 'Lateef', 'Amiri', 'Scheherazade New',
  ],
};

const googleUrl = (name: string) =>
  `https://fonts.googleapis.com/css2?family=${encodeURIComponent(name)}:wght@300;400;500;600;700&display=swap`;
const quoted = (name: string) => `"${name.replace(/["\\]/g, '')}"`;
/** CSS font-family for a chosen font. */
export const fontStack = (name: string) => `${quoted(name)}, 'Poppins', sans-serif`;

const loaded = new Set<string>();
/** Makes a font usable on this page. Safe to call again for the same font. */
export function loadFont(name: string, custom: CustomFont[] = []) {
  const own = custom.find(f => f.name === name && f.source === 'file');
  const key = own ? `${name}|${own.files?.map(f => f.url).join('|')}` : name;
  if (!name || loaded.has(key)) return;
  loaded.add(key);
  if (own) {
    own.files?.forEach(f => {
      const face = new FontFace(name, `url("${f.url}")`, { weight: f.weight, style: f.style, display: 'swap' });
      document.fonts.add(face);
      face.load().catch(() => { loaded.delete(key); document.fonts.delete(face); });
    });
    return;
  }
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = googleUrl(name);
  link.onerror = () => { loaded.delete(key); link.remove(); };
  document.head.appendChild(link);
}

/** Looks a font up on Google Fonts. Returns its exact name, or throws with the reason in plain words. */
export async function findGoogleFont(typed: string, lang: FontLang): Promise<string> {
  const name = typed.trim().replace(/\s+/g, ' ');
  // Google's names are capitalised: "open sans" is found as "Open Sans".
  const tries = [...new Set([name.replace(/(^|\s)\p{Ll}/gu, c => c.toUpperCase()), name])];
  for (const n of tries) {
    // For an unknown name Google's answer can't be read by the page, so fetch fails as if offline.
    const r = await fetch(googleUrl(n)).catch(() => null);
    if (!r?.ok) continue;
    const css = await r.text();
    if (lang === 'arabic' && !/\/\* arabic \*\//.test(css)) throw new Error(`${n} has no Arabic letters. Choose an Arabic font.`);
    return css.match(/font-family:\s*['"]([^'"]+)['"]/)?.[1] ?? n;
  }
  const online = await fetch(googleUrl('Poppins'), { cache: 'no-store' }).then(r => r.ok, () => false);
  throw new Error(online
    ? `"${name}" is not on Google Fonts. Check the spelling, or upload the font file.`
    : 'Google Fonts could not be reached. Check the internet connection.');
}

export const FONT_ACCEPT = '.woff2,.woff,.ttf,.otf';
export const MAX_FONT_BYTES = 5 * 1024 * 1024;
const MIME: Record<string, string> = { woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf' };
const extOf = (file: File) => file.name.split('.').pop()?.toLowerCase() ?? '';
export const isFontFile = (file: File) => extOf(file) in MIME;

/** Weight and style from a file name such as "Brand-SemiBoldItalic.ttf". */
export function guessFace(fileName: string): Pick<FontFile, 'weight' | 'style'> {
  const n = fileName.replace(/\.[^.]+$/, '').toLowerCase().replace(/[\s_-]+/g, '');
  const style = /italic|oblique/.test(n) ? 'italic' : 'normal';
  if (/variable|wght|vf$/.test(n)) return { weight: '100 900', style };
  const table: [RegExp, string][] = [
    [/extralight|ultralight/, '200'], [/semibold|demibold/, '600'], [/extrabold|ultrabold/, '800'],
    [/black|heavy/, '900'], [/thin|hairline/, '100'], [/light/, '300'], [/medium/, '500'], [/bold/, '700'],
  ];
  return { weight: table.find(([re]) => re.test(n))?.[1] ?? '400', style };
}

/** Font name from a file name: "Brand_Sans-Bold.ttf" → "Brand Sans". */
export const guessName = (fileName: string) =>
  fileName.replace(/\.[^.]+$/, '').replace(/\[.*?\]/g, '')
    .replace(/[-_ ]?(variablefont.*|variable|vf|(extra|ultra|semi|demi)?(light|bold)|thin|hairline|regular|book|medium|black|heavy|italic|oblique)+$/gi, '')
    .replace(/[-_]+/g, ' ').trim();

/** Checks that the browser can open the file and that it has the letters it is chosen for. Throws with the reason. */
export async function checkFontFile(file: File, lang: FontLang): Promise<void> {
  if (!isFontFile(file)) throw new Error(`${file.name}: use a WOFF2, WOFF, TTF or OTF file.`);
  if (file.size > MAX_FONT_BYTES) throw new Error(`${file.name} is larger than 5 MB.`);
  // The font is loaded twice, once at double size: text only gets wider if the font itself
  // has the letters. Letters filled in from another font keep their width.
  const data = await file.arrayBuffer();
  const probe = `font-check-${Math.random().toString(36).slice(2)}`;
  const faces = [new FontFace(probe, data.slice(0)), new FontFace(`${probe}-x2`, data.slice(0), { sizeAdjust: '200%' } as FontFaceDescriptors)];
  try { await Promise.all(faces.map(f => f.load())); } catch { throw new Error(`${file.name} is not a working font file.`); }
  if (!('sizeAdjust' in FontFace.prototype)) return; // older browser: can't tell
  faces.forEach(f => document.fonts.add(f));
  try {
    const ctx = document.createElement('canvas').getContext('2d')!;
    const [one, two] = faces.map(f => { ctx.font = `100px "${f.family.replace(/"/g, '')}", sans-serif`; return ctx.measureText(lang === 'arabic' ? 'شسصم' : 'Wimg').width; });
    if (two < one * 1.5) throw new Error(`${file.name} has no ${lang === 'arabic' ? 'Arabic' : 'English'} letters.`);
  } finally { faces.forEach(f => document.fonts.delete(f)); }
}

const asDataUrl = (blob: Blob) => new Promise<string>((ok, no) => {
  const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(blob);
});

/** Stores one font file and returns its link (a data URL when there is no backend). */
export async function storeFontFile(file: File): Promise<string> {
  const ext = extOf(file);
  const blob = new Blob([await file.arrayBuffer()], { type: MIME[ext] });
  if (!backendOn) return asDataUrl(blob);
  // Named after its contents, so adding the same file again doesn't store a second copy.
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
  const name = `font-${[...h.slice(0, 12)].map(b => b.toString(16).padStart(2, '0')).join('')}.${ext}`;
  const store = supabase().storage.from('moments-media');
  const { error } = await store.upload(name, blob, { upsert: true, contentType: blob.type });
  if (error) throw new Error(`The font could not be uploaded: ${error.message}`);
  return store.getPublicUrl(name).data.publicUrl;
}
