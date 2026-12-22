/**
 * The dashboard's own look for a site that has one (hospitalBrands → dashboard): its logo, name, colours and
 * Arabic font, taken from the site's Identity settings. Other sites and the admin portal keep CareInn's.
 * brandColors.ts turns the pages' colours into the variables set here.
 */
import { useLayoutEffect, useSyncExternalStore } from 'react';
import { brandOf } from '../services/hospitalBrands';
import { IDENTITY_EVENT, readIdentitySettings } from '../services/identitySettings';
import { loadFont } from '../services/brandFonts';

export interface SiteLook { name: string; logo: string; icon: string; primary: string; secondary: string; arabicFont: string }

function read(): SiteLook | null {
  const own = brandOf(localStorage.getItem('careinn-hospital-id') || '').dashboard;
  if (!own) return null;
  const s = readIdentitySettings();
  return { name: s.hospitalName, logo: s.logo ?? own.icon, icon: own.icon, primary: s.primaryColor, secondary: s.secondaryColor, arabicFont: s.arabicFont };
}

let look = read(), key = JSON.stringify(look);
const refresh = () => { const next = read(), k = JSON.stringify(next); if (k !== key) { look = next; key = k; } };
const subscribe = (cb: () => void) => {
  const on = () => { refresh(); cb(); };
  const events = [IDENTITY_EVENT, 'careinn-settings-merged', 'storage'];
  events.forEach(e => window.addEventListener(e, on));
  refresh();
  return () => events.forEach(e => window.removeEventListener(e, on));
};
/** The site's own look, or null when its dashboard is CareInn's. */
export const useSiteLook = (): SiteLook | null => useSyncExternalStore(subscribe, () => look);

/** Colours written on chart and icon shapes, which the stylesheet step cannot reach. */
const shapes = (colors: string[], value: string) =>
  ['fill', 'stroke', 'stop-color'].map(a => `${colors.map(c => `[${a}*="${c}" i]`).join(',')}{${a}:${value}}`).join('');

const styleFor = ({ primary, secondary, arabicFont }: SiteLook) => `
:root{
  --brand-main:${primary}; --brand-text:${primary};
  --brand-dark:color-mix(in srgb,${primary} 82%,black);
  --brand-fill:${secondary};
  --brand-note:${secondary}; --brand-tint:color-mix(in srgb,${secondary} 9%,white); --brand-edge:color-mix(in srgb,${secondary} 28%,white);
  --brand-ink:color-mix(in srgb,${secondary} 45%,black);
  --brand-arabic:"${arabicFont.replace(/["\\]/g, '')}";
}
${shapes(['#4EBEE3', '#09ADEA'], 'var(--brand-main)')}${shapes(['#3DA5CA'], 'var(--brand-dark)')}${shapes(['#16274D'], 'var(--brand-fill)')}
text[fill*="#16274D" i]{fill:var(--brand-ink)}
/* Chart legends and tooltips repeat a line's colour as text. */
.recharts-wrapper [style*="rgb(78, 190, 227)"]{color:var(--brand-main)!important}
.recharts-wrapper [style*="rgb(22, 39, 77)"]{color:var(--brand-ink)!important}
/* Row actions in the second colour, so Delete stays the only red one when the brand itself is red. */
td button,td a{--brand-text:${secondary}}
`;

/** Puts the look on the page while the dashboard is open. */
export default function DashboardLook() {
  const site = useSiteLook();
  useLayoutEffect(() => {
    if (!site) return;
    const style = document.head.appendChild(document.createElement('style'));
    style.textContent = styleFor(site);
    loadFont(site.arabicFont);
    const title = document.title;
    document.title = `${site.name} Dashboard`;
    const icons = [...document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')].map(l => [l, l.href] as const);
    icons.forEach(([l]) => { l.href = site.icon; });
    return () => { style.remove(); document.title = title; icons.forEach(([l, href]) => { l.href = href; }); };
  }, [site]);
  return null;
}
