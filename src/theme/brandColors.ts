/**
 * Build step: lets a site's dashboard use its own brand colours without editing every page.
 *
 * Pages are written with CareInn's colours (bg-[#4EBEE3], text-[#16274D]…). This rewrites those colours in the
 * finished stylesheet to "the site's colour, or CareInn's when the site sets none", so a page needs nothing special.
 * The site's values are set by DashboardLook; the admin portal and sites without their own look set none.
 */
type Role = 'main' | 'text' | 'dark' | 'note' | 'ink' | 'fill' | 'tint' | 'edge';
/** Which CareInn colours play which part; "text" is the part a colour plays as text when that differs. */
const PARTS: { role: Role; text?: Role; colors: string }[] = [
  { role: 'main', text: 'text', colors: '4ebee3 09adea' },                                       // buttons, active items, icons
  { role: 'dark', colors: '3da5ca 3da9ce 3da8cc 3da9cc 3aa9ce 3aaed4' },                          // the same, pressed or pointed at
  { role: 'note', colors: '1d7da3 0a84b1 0a7c9e 1e6f8c 1e7a94' },                                 // words in hints and labels
  { role: 'fill', text: 'ink', colors: '16274d' },                                                // dark panels; as text, titles
  { role: 'ink', colors: '19233a 0f1729 0f1c38 0f1830 1c3163 18355e 19385f 1a355d 152a4c' },
  { role: 'tint', colors: 'eaf7fc ebf8fc eaf5fa eef9fd e3f4fa e5f6fc e6f6fc f5fbfe f7fbfd f3fafd f0f9fb e0f7fd f7fcff' }, // hint and label backgrounds
  { role: 'edge', colors: 'bfe6f4 cfe9f3 bdecfc d0f0fa' },                                        // their outlines
];
const COLORS: Record<string, { text: Role; other: Role }> = Object.fromEntries(
  PARTS.flatMap(p => p.colors.split(' ').map(c => [c, { text: p.text ?? p.role, other: p.role }])));

/** Tailwind writes see-through colours as oklab(lightness% a b / opacity); this gives back the #rrggbb it came from. */
function oklabHex(l: number, a: number, b: number): string {
  const [L, M, S] = [l + 0.3963377774 * a + 0.2158037573 * b, l - 0.1055613458 * a - 0.0638541728 * b, l - 0.0894841775 * a - 1.291485548 * b].map(x => x ** 3);
  return [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S]
    .map(x => Math.round(255 * Math.min(1, Math.max(0, x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055))).toString(16).padStart(2, '0')).join('');
}

const roleVar = (hex: string, prop: string) => `var(--brand-${COLORS[hex][/^(color|--tw-text)/.test(prop) ? 'text' : 'other']},#${hex})`;
const faded = (color: string, opacity: number) =>
  opacity >= 1 ? color : `color-mix(in srgb,${color} ${+(opacity * 100).toFixed(1)}%,transparent)`;

export function brandCss(css: string): string {
  // Declarations only ("property: value" ending in ; or }), never the colour inside a class name.
  return css.replace(/([;{]\s*)([a-z-]+)(\s*:\s*)([^;{}]+)(?=[;}])/gi, (_all, before, prop, colon, value) => {
    const p = prop.toLowerCase();
    let v: string = value
      .replace(/#([0-9a-f]{6})([0-9a-f]{2})?(?![0-9a-f])/gi, (m: string, hex: string, a?: string) => {
        const h = hex.toLowerCase();
        return COLORS[h] ? faded(roleVar(h, p), a ? parseInt(a, 16) / 255 : 1) : m;
      })
      .replace(/rgba?\(\s*(78,\s*190,\s*227|22,\s*39,\s*77)\s*(?:,\s*([\d.]+))?\s*\)/gi, (_m: string, rgb: string, a?: string) =>
        faded(roleVar(rgb.startsWith('78') ? '4ebee3' : '16274d', p), a ? +a : 1))
      .replace(/oklab\(([\d.]+)% (-?[\d.]+) (-?[\d.]+)\s*\/\s*([\d.]+)(%?)\)/gi, (m: string, l: string, a: string, b: string, o: string, pct: string) => {
        const h = oklabHex(+l / 100, +a, +b);
        return COLORS[h] ? faded(roleVar(h, p), pct ? +o / 100 : +o) : m;
      });
    // Arabic letters inside text set in Poppins.
    if (p === 'font-family') v = v.replace(/^(['"]?Poppins['"]?)\s*,\s*sans-serif/, '$1,var(--brand-arabic,sans-serif),sans-serif');
    return before + prop + colon + v;
  });
}

/** Vite plugin; goes after tailwindcss() so it sees the finished stylesheet. */
export const brandColors = () => ({
  name: 'brand-colors',
  enforce: 'pre' as const,
  transform(code: string, id: string) {
    return /\/src\/index\.css$/.test(id.split('?')[0].replace(/\\/g, '/')) ? { code: brandCss(code), map: null } : undefined;
  },
});
