/**
 * How each hospital's bedside screens look today: the starting point of its Identity settings.
 * Copied from the bedside app (src/app/components/ThemeContext.tsx, the *_CORE presets);
 * when a preset changes there, change it here too. Ids are the dashboard's site ids.
 */
import careinnLogo from '../assets/brands/careinn-logo.webp';
import careinnLogoDark from '../assets/brands/careinn-logo-dark.svg';
import careinnBg from '../assets/brands/careinn-background.webp';
import burjeelLogo from '../assets/brands/burjeel-logo.png';
import burjeelBg from '../assets/brands/burjeel-background.jpg';
import slhLogo from '../assets/brands/slh-logo.webp';
import slhLogoDark from '../assets/brands/slh-logo-dark.webp';
import slhBg from '../assets/brands/slh-background.webp';
import dallahLogo from '../assets/brands/dallah-logo.png';
import dallahLogoDark from '../assets/brands/dallah-logo-dark.png';
import dallahBg from '../assets/brands/dallah-background.webp';
import caremedLogo from '../assets/brands/caremed-logo.webp';
import caremedBg from '../assets/brands/caremed-background.webp';
import dsfhLogo from '../assets/brands/dsfh-logo.webp';
import dsfhLogoDark from '../assets/brands/dsfh-logo-dark.webp';
import dsfhBg from '../assets/brands/dsfh-background.webp';
import dsfhRiyadhLogo from '../assets/brands/dsfh-riyadh-logo.webp';
import dsfhRiyadhLogoDark from '../assets/brands/dsfh-riyadh-logo-dark.webp';
import dsfhRiyadhBg from '../assets/brands/dsfh-riyadh-background.webp';
import bitsLogo from '../assets/brands/bits-arabia-logo.svg';
import bitsLogoDark from '../assets/brands/bits-arabia-logo-dark.svg';
import bitsIcon from '../assets/brands/bits-arabia-icon.svg';
import bitsBg from '../assets/brands/bits-arabia-background.webp';
import imcLogo from '../assets/brands/imc-logo.webp';
import imcBg from '../assets/brands/imc-background.webp';

export interface HospitalBrand {
  name: string; nameAr: string; shortName: string;
  logo: string; logoDark: string | null; background: string;
  primary: string; accent: string;
  englishFont: string; arabicFont: string;
  /** Set when the site's own dashboard follows its brand (theme/DashboardLook) instead of CareInn's; icon = its small square mark. */
  dashboard?: { icon: string };
  /** Set when the site's bedside screens show its brand instead of CareInn's: its images as public links (this build's files can't be loaded there). */
  screens?: { logo: string; logoDark: string; background: string };
}

/** The only site whose screens follow its Identity settings for now. */
export const CAREINN_SITE = 'org-demo';

const TV = 'https://tv.careinn.com';
const BRANDS: Record<string, HospitalBrand> = {
  [CAREINN_SITE]: { name: 'CareInn Hospital', nameAr: 'مستشفى كير إن', shortName: 'CareInn', logo: careinnLogo, logoDark: careinnLogoDark, background: careinnBg, primary: '#16274D', accent: '#4EBEE3', englishFont: 'Mulish', arabicFont: 'Almarai' },
  burjeel: { name: 'Burjeel Hospital', nameAr: 'مستشفى برجيل', shortName: 'Burjeel', logo: burjeelLogo, logoDark: null, background: burjeelBg, primary: '#871C55', accent: '#C5A571', englishFont: 'Montserrat', arabicFont: 'Almarai' },
  slh: { name: 'Saint Louis Hospital', nameAr: 'مستشفى سان لويس', shortName: 'SLH', logo: slhLogo, logoDark: slhLogoDark, background: slhBg, primary: '#212556', accent: '#2678AD', englishFont: 'Poppins', arabicFont: 'Almarai' },
  dallah: { name: 'Dallah Hospital', nameAr: 'مستشفى دله', shortName: 'Dallah', logo: dallahLogo, logoDark: dallahLogoDark, background: dallahBg, primary: '#00C4D3', accent: '#4A4E4F', englishFont: 'Mulish', arabicFont: 'Almarai' },
  caremed: { name: 'Care Medical', nameAr: 'رعاية الطبية', shortName: 'Care Med', logo: caremedLogo, logoDark: null, background: caremedBg, primary: '#1D234D', accent: '#00A3C1', englishFont: 'Mulish', arabicFont: 'Almarai' },
  dsfh: { name: 'Dr. Soliman Fakeeh Hospital', nameAr: 'مستشفى الدكتور سليمان فقيه', shortName: 'DSFH', logo: dsfhLogo, logoDark: dsfhLogoDark, background: dsfhBg, primary: '#008AAB', accent: '#D10044', englishFont: 'Mulish', arabicFont: 'Almarai' },
  // Fakeeh Riyadh: the Fakeeh brand without the Jeddah line in the logo, and the Riyadh building.
  'dsfh-riyadh': { name: 'Dr. Soliman Fakeeh Hospital Riyadh', nameAr: 'مستشفى الدكتور سليمان فقيه الرياض', shortName: 'DSFH Riyadh', logo: dsfhRiyadhLogo, logoDark: dsfhRiyadhLogoDark, background: dsfhRiyadhBg, primary: '#008AAB', accent: '#D10044', englishFont: 'Mulish', arabicFont: 'Almarai' },
  // BITS Arabia: logo and colours from its brand guideline.
  'bits-arabia': { name: 'BITS Arabia', nameAr: 'بيتس أرابيا', shortName: 'BITS', logo: bitsLogo, logoDark: bitsLogoDark, background: bitsBg, primary: '#EC2137', accent: '#646667', englishFont: 'Poppins', arabicFont: 'Tajawal', dashboard: { icon: bitsIcon }, screens: { logo: `${TV}/media/bits-arabia/logo.svg`, logoDark: `${TV}/media/bits-arabia/logo-white.svg`, background: `${TV}/media/bits-arabia/circ-4.jpg` } },
  imc: { name: 'International Medical Center', nameAr: 'المركز الطبي الدولي', shortName: 'IMC', logo: imcLogo, logoDark: null, background: imcBg, primary: '#015A9C', accent: '#B68A35', englishFont: 'Mulish', arabicFont: 'Almarai' },
};

/** The patient TVs (CareInn TV, tv.careinn.com): how each hospital's TV looks today (its brand file there).
 *  The starting point of the CareTV tab in Identity settings. Hospitals without a TV look of their own show the
 *  CareInn TV design in their bedside look. Images are public links on tv.careinn.com. */
const TV_LOOKS: Record<string, HospitalBrand> = {
  [CAREINN_SITE]: { name: 'CareInn Demo Hospital', nameAr: 'مستشفى كير إن التجريبي', shortName: 'CareInn', logo: `${TV}/_blob/5ec943ed145f4db0f43e19efaa46976e`, logoDark: null, background: `${TV}/media/careinn/circ-1.jpg`, primary: '#0E1E2C', accent: '#4EBEE3', englishFont: 'Nunito Sans', arabicFont: 'Tajawal' },
  dallah: { name: 'Dallah Hospital Al Nakheel', nameAr: 'مستشفى دله النخيل', shortName: 'Dallah', logo: `${TV}/media/dallah/logo-white.png`, logoDark: null, background: `${TV}/media/dallah/circ-6.jpg`, primary: '#141A1E', accent: '#3CCBDA', englishFont: 'Mulish', arabicFont: 'Almarai' },
  'dsfh-riyadh': { name: 'Dr. Soliman Fakeeh Hospital Riyadh', nameAr: 'مستشفى د. سليمان فقيه الرياض', shortName: 'DSFH Riyadh', logo: `${TV}/media/fakeeh/logo-white.png`, logoDark: null, background: `${TV}/media/fakeeh-riyadh/circ-4.jpg`, primary: '#141A1E', accent: '#008AAB', englishFont: 'Mulish', arabicFont: 'Almarai' },
  'bits-arabia': { name: 'BITS Arabia', nameAr: 'بيتس أرابيا', shortName: 'BITS', logo: `${TV}/media/bits-arabia/logo-white.svg`, logoDark: null, background: `${TV}/media/bits-arabia/circ-4.jpg`, primary: '#232425', accent: '#EC2137', englishFont: 'Poppins', arabicFont: 'Tajawal' },
  hmg: { name: 'Dr. Sulaiman Al Habib Hospital, Al Sahafa', nameAr: 'مستشفى د. سليمان الحبيب، فرع الصحافة', shortName: 'HMG', logo: `${TV}/media/hmg/logo-white.png`, logoDark: null, background: `${TV}/media/hmg/wide2/circ-4.jpg`, primary: '#141A1E', accent: '#EF1C2B', englishFont: 'Poppins', arabicFont: 'Noto Kufi Arabic' },
  pnu: { name: 'King Abdullah bin Abdulaziz University Hospital', nameAr: 'مستشفى الملك عبدالله بن عبدالعزيز الجامعي', shortName: 'KAAUH', logo: `${TV}/_blob/6337996cf517bf002279522e1d5d6f14`, logoDark: null, background: `${TV}/_blob/166eda343294cb3e53a173899e650127`, primary: '#141A1E', accent: '#007580', englishFont: 'Mulish', arabicFont: 'Almarai' },
};

/** Where each platform's look comes from. */
export type Platform = 'careinn15' | 'caretv' | 'caresign';

/** How the hospital's screens on a platform look today (the bedside look when the platform has none of its own). */
export const brandOf = (site: string, platform?: Platform): HospitalBrand =>
  (platform === 'caretv' ? TV_LOOKS[site] : undefined) ?? BRANDS[site] ?? TV_LOOKS[site] ?? BRANDS[CAREINN_SITE];
