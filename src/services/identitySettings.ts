import type { CustomFont, FontFile } from './brandFonts';
import { CAREINN_SITE, brandOf, type Platform } from './hospitalBrands';
import { withoutCareInn } from './careinnIdentity';
export type { Platform };

export const IDENTITY_STORAGE_KEY = 'careinn-identity-settings';
/** Sent after a save, so what already shows the identity updates. */
export const IDENTITY_EVENT = 'careinn:identity-changed';

export interface IdentitySettings {
  logo: string | null;
  logoName: string;
  /** Optional logo used on dark backgrounds (Dark Mode). */
  logoDark: string | null;
  logoDarkName: string;
  hospitalName: string;
  hospitalNameAr: string;
  hospitalShortName: string;
  /** Background image (shown behind the welcome card). Stored under its original key. */
  hospitalImage: string | null;
  hospitalImageName: string;
  /** Terms & Conditions shown in bedside preferences: an external page or a PDF. */
  termsType: 'link' | 'pdf';
  termsUrl: string;
  termsPdf: string | null;
  termsPdfName: string;
  primaryColor: string;
  secondaryColor: string;
  englishFont: string;
  arabicFont: string;
  /** Fonts the hospital added itself (services/brandFonts). */
  customFonts: CustomFont[];
}

const siteId = () => localStorage.getItem('careinn-hospital-id') || CAREINN_SITE;

/** What the hospital's screens use today (on one platform, or the bedside look), until it sets its own. */
export function defaultIdentityFor(site = siteId(), platform?: Platform): IdentitySettings {
  const b = brandOf(site, platform);
  return {
    logo: b.logo, logoName: b.logo ? 'Current logo' : '',
    logoDark: b.logoDark, logoDarkName: b.logoDark ? 'Current logo for dark background' : '',
    hospitalName: b.name, hospitalNameAr: b.nameAr, hospitalShortName: b.shortName,
    hospitalImage: b.background, hospitalImageName: 'Current background',
    termsType: 'link', termsUrl: '', termsPdf: null, termsPdfName: '',
    primaryColor: b.primary, secondaryColor: b.accent,
    englishFont: b.englishFont, arabicFont: b.arabicFont, customFonts: [],
  };
}

/** Saved only when the hospital changed them, so the rest keeps following its screens. */
const FOLLOWED = ['logo', 'logoName', 'logoDark', 'logoDarkName', 'hospitalName', 'hospitalNameAr', 'hospitalShortName', 'hospitalImage', 'hospitalImageName', 'englishFont', 'arabicFont'] as const;
/** Every site started from these before; a save made then holds them without the hospital having chosen them. */
const OLD_DEFAULTS: Partial<IdentitySettings> = {
  hospitalName: 'Dr. Soliman Fakeeh Hospital', hospitalNameAr: 'مستشفى الدكتور سليمان فقيه', hospitalShortName: 'DSFH',
  englishFont: 'Poppins', arabicFont: 'Baloo Bhaijaan 2', primaryColor: '#16274D', secondaryColor: '#4EBEE3',
};

/** The platforms with a tab of their own in Identity settings. */
export const PLATFORMS: { id: Platform; label: string }[] = [
  { id: 'careinn15', label: 'CareInn15' },
  { id: 'caretv', label: 'CareTV' },
  { id: 'caresign', label: 'CareSign' },
];
/** What the hospital wrote on a platform's tab: it overrides the default on that platform only. */
export type PlatformOverrides = Partial<Record<Platform, Partial<IdentitySettings>>>;

const readSaved = (): Record<string, any> => { try { return JSON.parse(localStorage.getItem(IDENTITY_STORAGE_KEY) || 'null') ?? {}; } catch { return {}; } };

/** Per-platform overrides as saved. */
export const readPlatformOverrides = (): PlatformOverrides =>
  Object.fromEntries(Object.entries(readSaved().platforms ?? {}).map(([p, o]) => [p, withoutCareInn(siteId(), o as Partial<IdentitySettings>)]));

/** The fields this hospital set itself. */
export function ownIdentity(site = siteId()): Partial<IdentitySettings> {
  try {
    const { version, platforms, ...all } = readSaved(), saved = withoutCareInn(site, all);
    if (version !== 2) for (const [k, v] of Object.entries(OLD_DEFAULTS)) if (saved[k] === v) delete saved[k];
    // No image = the hospital's current one.
    for (const [img, name] of [['logo', 'logoName'], ['logoDark', 'logoDarkName'], ['hospitalImage', 'hospitalImageName']]) if (!saved[img]) { delete saved[img]; delete saved[name]; }
    return saved;
  } catch { return {}; }
}

/** The hospital's identity: what it set itself, over what its screens use today. */
export const readIdentitySettings = (): IdentitySettings => ({ ...defaultIdentityFor(), ...ownIdentity() });

/** What the hospital changed in the default (colours too), compared with its bedside look. */
const changedFromBase = (s: IdentitySettings, base: IdentitySettings) =>
  Object.fromEntries(Object.entries(s).filter(([k, v]) => k !== 'customFonts' && v !== (base as any)[k])) as Partial<IdentitySettings>;

/** A TV's tiles are its primary, its icons and selected tile its secondary. Where that secondary is the hospital's
 *  main colour (BITS red, Fakeeh teal), a new main colour becomes both. */
function forPlatform(changed: Partial<IdentitySettings>, platform: Platform, site: string): Partial<IdentitySettings> {
  const tv = brandOf(site, 'caretv'), bed = brandOf(site);
  if (platform !== 'caretv' || tv === bed || tv.accent === bed.accent) return changed;
  const { primaryColor, secondaryColor: _, ...rest } = changed;
  return primaryColor ? { ...rest, primaryColor, secondaryColor: primaryColor } : rest;
}

/** How a platform's tab looks: the platform's own look, then the default the hospital set, then that tab's own values. */
export function platformView(s: IdentitySettings, platform: Platform, over: PlatformOverrides, site = siteId()): IdentitySettings {
  return { ...defaultIdentityFor(site, platform), ...forPlatform(changedFromBase(s, defaultIdentityFor(site)), platform, site), ...over[platform], customFonts: s.customFonts };
}

/** Throws when the browser has no space left. Platform tabs keep only what differs from the default. */
export function saveIdentitySettings(s: IdentitySettings, platforms: PlatformOverrides = readPlatformOverrides()) {
  const base = defaultIdentityFor();
  const out: Record<string, unknown> = { ...s, version: 2 };
  for (const k of FOLLOWED) if (s[k] === base[k]) delete out[k];
  const kept: PlatformOverrides = {};
  for (const { id } of PLATFORMS) {
    const o = platforms[id];
    if (!o) continue;
    const under = platformView(s, id, {});
    const diff = Object.fromEntries(Object.entries(o).filter(([k, v]) => k !== 'customFonts' && v !== (under as any)[k]));
    if (Object.keys(diff).length) kept[id] = diff;
  }
  if (Object.keys(kept).length) out.platforms = kept;
  localStorage.setItem(IDENTITY_STORAGE_KEY, JSON.stringify(out));
  window.dispatchEvent(new Event(IDENTITY_EVENT));
}

/** What the bedside screens receive (moment settings → "identity"): only what the hospital set itself, plus its Arabic name. */
export interface ScreenIdentity {
  name?: string; name_ar?: string; short_name?: string;
  /** Colours, only when the hospital set them (primary; accent = secondary). On the TV: primary = the tiles, accent = icons and selected tile. */
  primary?: string; accent?: string;
  logo?: string; logo_dark?: string; background?: string;
  font_en?: ScreenFont; font_ar?: ScreenFont;
  /** Terms & Conditions the patient agrees to when welcomed (CareTV): a page or a PDF, as a public link. */
  terms?: { kind: 'link' | 'pdf'; url: string; name?: string };
}
export interface ScreenFont { name: string; files?: FontFile[] }

/** What one platform's screens receive: the default, with what that platform's tab overrides.
 *  CareInn15 → settings.identity, CareTV → settings.identity_tv, CareSign → settings.identity_sign. */
export function screenIdentity(platform: Platform = 'careinn15'): ScreenIdentity {
  const over = readPlatformOverrides()[platform] ?? {};
  const own: Partial<IdentitySettings> = { ...ownIdentity(), ...over };
  const all = { ...readIdentitySettings(), ...over };
  const { primaryColor, secondaryColor } = changedFromBase(readIdentitySettings(), defaultIdentityFor());
  const colours = { ...forPlatform({ primaryColor, secondaryColor }, platform, siteId()), ...over };
  const link = (v?: string | null) => (v && /^https?:/.test(v) ? v : undefined);
  const terms = termsFor(all);
  const font = (name?: string): ScreenFont | undefined => {
    if (!name) return undefined;
    const files = all.customFonts.find(f => f.name === name && f.source === 'file')?.files?.filter(f => link(f.url));
    return { name, ...(files?.length ? { files } : {}) };
  };
  return {
    name: own.hospitalName, name_ar: (over.hospitalNameAr ?? all.hospitalNameAr) || undefined, short_name: own.hospitalShortName || undefined,
    primary: colours.primaryColor || undefined, accent: colours.secondaryColor || undefined,
    logo: link(own.logo), logo_dark: link(own.logoDark), background: link(own.hospitalImage),
    font_en: font(own.englishFont), font_ar: font(own.arabicFont),
    terms: terms && link(terms.url) ? terms : undefined,
  };
}

/** The look a site's bedside screens start from when it isn't CareInn's (BITS Arabia): what Identity settings shows
 *  before the hospital changes anything. What it saved goes over it. Undefined for the other sites. */
export function siteLook(site: string): ScreenIdentity | undefined {
  const b = brandOf(site);
  if (!b.screens) return undefined;
  return {
    name: b.name, name_ar: b.nameAr, short_name: b.shortName, primary: b.primary, accent: b.accent,
    logo: b.screens.logo, logo_dark: b.screens.logoDark, background: b.screens.background,
    font_en: { name: b.englishFont }, font_ar: { name: b.arabicFont },
  };
}

/** Pick the logo for a theme from given settings. Dark falls back to the default logo. */
export function pickLogo(s: Pick<IdentitySettings, 'logo' | 'logoDark'>, theme: 'light' | 'dark'): string | null {
  if (theme === 'dark') return s.logoDark || s.logo || null;
  return s.logo || null;
}

/**
 * Logo to show for a theme. Dark mode uses the dark-background logo when one
 * is uploaded, otherwise the default logo. Independent of any colour settings.
 * Patient apps should use this same rule.
 */
export function logoFor(theme: 'light' | 'dark'): string | null {
  return pickLogo(readIdentitySettings(), theme);
}

/** Accepts http(s) web addresses only. */
export const isWebUrl = (v: string) => /^https?:\/\/[^\s/.]+\.[^\s]+$/i.test(v.trim());

/**
 * The Terms & Conditions document for bedside preferences, or null when not
 * set. The bedside reader shows either kind in the same preview and requires
 * scrolling to the end before the patient can accept.
 */
export function termsFor(s: IdentitySettings = readIdentitySettings()): { kind: 'link'; url: string } | { kind: 'pdf'; url: string; name: string } | null {
  if (s.termsType === 'pdf') return s.termsPdf ? { kind: 'pdf', url: s.termsPdf, name: s.termsPdfName } : null;
  return s.termsUrl && isWebUrl(s.termsUrl) ? { kind: 'link', url: s.termsUrl.trim() } : null;
}
