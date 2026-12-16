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
import imcLogo from '../assets/brands/imc-logo.webp';
import imcBg from '../assets/brands/imc-background.webp';

export interface HospitalBrand {
  name: string; nameAr: string; shortName: string;
  logo: string; logoDark: string | null; background: string;
  primary: string; accent: string;
  englishFont: string; arabicFont: string;
}

/** The only site whose screens follow its Identity settings for now. */
export const CAREINN_SITE = 'org-demo';

const BRANDS: Record<string, HospitalBrand> = {
  [CAREINN_SITE]: { name: 'CareInn Hospital', nameAr: 'مستشفى كير إن', shortName: 'CareInn', logo: careinnLogo, logoDark: careinnLogoDark, background: careinnBg, primary: '#16274D', accent: '#4EBEE3', englishFont: 'Mulish', arabicFont: 'Almarai' },
  burjeel: { name: 'Burjeel Hospital', nameAr: 'مستشفى برجيل', shortName: 'Burjeel', logo: burjeelLogo, logoDark: null, background: burjeelBg, primary: '#871C55', accent: '#C5A571', englishFont: 'Montserrat', arabicFont: 'Almarai' },
  slh: { name: 'Saint Louis Hospital', nameAr: 'مستشفى سان لويس', shortName: 'SLH', logo: slhLogo, logoDark: slhLogoDark, background: slhBg, primary: '#212556', accent: '#2678AD', englishFont: 'Poppins', arabicFont: 'Almarai' },
  dallah: { name: 'Dallah Hospital', nameAr: 'مستشفى دله', shortName: 'Dallah', logo: dallahLogo, logoDark: dallahLogoDark, background: dallahBg, primary: '#00C4D3', accent: '#4A4E4F', englishFont: 'Mulish', arabicFont: 'Almarai' },
  caremed: { name: 'Care Medical', nameAr: 'رعاية الطبية', shortName: 'Care Med', logo: caremedLogo, logoDark: null, background: caremedBg, primary: '#1D234D', accent: '#00A3C1', englishFont: 'Mulish', arabicFont: 'Almarai' },
  dsfh: { name: 'Dr. Soliman Fakeeh Hospital', nameAr: 'مستشفى الدكتور سليمان فقيه', shortName: 'DSFH', logo: dsfhLogo, logoDark: dsfhLogoDark, background: dsfhBg, primary: '#008AAB', accent: '#D10044', englishFont: 'Mulish', arabicFont: 'Almarai' },
  imc: { name: 'International Medical Center', nameAr: 'المركز الطبي الدولي', shortName: 'IMC', logo: imcLogo, logoDark: null, background: imcBg, primary: '#015A9C', accent: '#B68A35', englishFont: 'Mulish', arabicFont: 'Almarai' },
};

export const brandOf = (site: string): HospitalBrand => BRANDS[site] ?? BRANDS[CAREINN_SITE];
