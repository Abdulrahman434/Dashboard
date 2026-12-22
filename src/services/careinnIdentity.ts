/**
 * CareInn's identity belongs to CareInn's own site only. Some other sites hold parts of it in their saved identity
 * (left in the browser when that site was first opened); those parts are ignored, so each site shows its own.
 */
const CAREINN_SITE = 'org-demo';
const NAMES = new Set(['careinn', 'careinn hospital', 'careinn demo hospital', 'كيرإن', 'كير إن', 'مستشفى كير إن', 'مستشفى كير إن التجريبي']);
const isName = (v: unknown) => typeof v === 'string' && NAMES.has(v.trim().toLowerCase());
const isPair = (a: unknown, b: unknown) => String(a).toUpperCase() === '#16274D' && String(b).toUpperCase() === '#4EBEE3';

/** Identity settings as saved (or one platform's tab), without what is CareInn's. */
export function withoutCareInn<T extends Record<string, any>>(site: string, saved: T): T {
  if (site === CAREINN_SITE) return saved;
  const s: Record<string, any> = { ...saved };
  for (const k of ['hospitalName', 'hospitalNameAr', 'hospitalShortName']) if (isName(s[k])) delete s[k];
  for (const [img, name] of [['logo', 'logoName'], ['logoDark', 'logoDarkName']]) if (/^careinn logo/i.test(s[name] ?? '')) { delete s[img]; delete s[name]; }
  if (isPair(s.primaryColor, s.secondaryColor)) { delete s.primaryColor; delete s.secondaryColor; }
  return s as T;
}

/** The same for an identity as sent to the screens. */
export function screensWithoutCareInn<T extends object>(site: string, sent: T | undefined): T | undefined {
  if (!sent || site === CAREINN_SITE) return sent;
  const s = { ...sent } as Record<string, unknown>;
  for (const k of ['name', 'name_ar', 'short_name']) if (isName(s[k])) delete s[k];
  if (isPair(s.primary, s.accent)) { delete s.primary; delete s.accent; }
  return s as T;
}
