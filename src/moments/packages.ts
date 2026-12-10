/**
 * The hospital's services (APK / URL / PDF) in the production portal's shape
 * (terminal-ui `/apps/packages/`: package_id, package_name, type, url, package_locale).
 * Today they come from the Applications page in this browser; later from the API.
 * A Moments action points to one as "package:<package_id>".
 */
export interface PackageLocale { language_id: 'en' | 'ar'; locale_name: string }
export interface AppPackageRef {
  package_id: string;
  package_name: string | null;   // Android package; not entered on the Applications page yet
  type: 'APK' | 'URL' | 'PDF';
  url: string | null;
  package_locale: PackageLocale[];
}

export const PACKAGE_PREFIX = 'package:';

export function localPackages(): AppPackageRef[] {
  try {
    const list = JSON.parse(localStorage.getItem('applications-data') || '[]') as
      { id: string; englishName: string; arabicName: string; type: AppPackageRef['type']; url?: string; packageName?: string }[];
    return list.map(a => ({
      package_id: String(a.id),
      package_name: a.packageName || null,
      type: a.type,
      url: a.type === 'URL' ? a.url || null : null,
      package_locale: [{ language_id: 'en', locale_name: a.englishName }, { language_id: 'ar', locale_name: a.arabicName }],
    }));
  } catch { return []; }
}

export const packageName = (p: AppPackageRef, lang: 'en' | 'ar') => p.package_locale.find(l => l.language_id === lang)?.locale_name ?? '';
