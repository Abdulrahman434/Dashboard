/**
 * Cities a site can be in. Picking one gives everything else: country, coordinates and time zone,
 * which data APIs (prayer times, weather) fill in as {site.city}, {site.country}, {site.lat}, {site.lng}, {site.tz}.
 */
export interface City { name: string; nameAr: string; country: string; countryCode: string; lat: number; lng: number; tz: string }

export const CITIES: City[] = [
  { name: 'Riyadh', nameAr: 'الرياض', country: 'Saudi Arabia', countryCode: 'SA', lat: 24.7136, lng: 46.6753, tz: 'Asia/Riyadh' },
  { name: 'Jeddah', nameAr: 'جدة', country: 'Saudi Arabia', countryCode: 'SA', lat: 21.5433, lng: 39.1728, tz: 'Asia/Riyadh' },
  { name: 'Makkah', nameAr: 'مكة المكرمة', country: 'Saudi Arabia', countryCode: 'SA', lat: 21.3891, lng: 39.8579, tz: 'Asia/Riyadh' },
  { name: 'Madinah', nameAr: 'المدينة المنورة', country: 'Saudi Arabia', countryCode: 'SA', lat: 24.5247, lng: 39.5692, tz: 'Asia/Riyadh' },
  { name: 'Dammam', nameAr: 'الدمام', country: 'Saudi Arabia', countryCode: 'SA', lat: 26.4207, lng: 50.0888, tz: 'Asia/Riyadh' },
  { name: 'Khobar', nameAr: 'الخبر', country: 'Saudi Arabia', countryCode: 'SA', lat: 26.2172, lng: 50.1971, tz: 'Asia/Riyadh' },
  { name: 'Taif', nameAr: 'الطائف', country: 'Saudi Arabia', countryCode: 'SA', lat: 21.2703, lng: 40.4158, tz: 'Asia/Riyadh' },
  { name: 'Abha', nameAr: 'أبها', country: 'Saudi Arabia', countryCode: 'SA', lat: 18.2164, lng: 42.5053, tz: 'Asia/Riyadh' },
  { name: 'Tabuk', nameAr: 'تبوك', country: 'Saudi Arabia', countryCode: 'SA', lat: 28.3838, lng: 36.555, tz: 'Asia/Riyadh' },
  { name: 'Buraidah', nameAr: 'بريدة', country: 'Saudi Arabia', countryCode: 'SA', lat: 26.3592, lng: 43.9818, tz: 'Asia/Riyadh' },
  { name: 'Jazan', nameAr: 'جازان', country: 'Saudi Arabia', countryCode: 'SA', lat: 16.8892, lng: 42.5511, tz: 'Asia/Riyadh' },
  { name: 'Hail', nameAr: 'حائل', country: 'Saudi Arabia', countryCode: 'SA', lat: 27.5114, lng: 41.7208, tz: 'Asia/Riyadh' },
  { name: 'Dubai', nameAr: 'دبي', country: 'United Arab Emirates', countryCode: 'AE', lat: 25.2048, lng: 55.2708, tz: 'Asia/Dubai' },
  { name: 'Abu Dhabi', nameAr: 'أبوظبي', country: 'United Arab Emirates', countryCode: 'AE', lat: 24.4539, lng: 54.3773, tz: 'Asia/Dubai' },
  { name: 'Sharjah', nameAr: 'الشارقة', country: 'United Arab Emirates', countryCode: 'AE', lat: 25.3463, lng: 55.4209, tz: 'Asia/Dubai' },
  { name: 'Doha', nameAr: 'الدوحة', country: 'Qatar', countryCode: 'QA', lat: 25.2854, lng: 51.531, tz: 'Asia/Qatar' },
  { name: 'Kuwait City', nameAr: 'مدينة الكويت', country: 'Kuwait', countryCode: 'KW', lat: 29.3759, lng: 47.9774, tz: 'Asia/Kuwait' },
  { name: 'Manama', nameAr: 'المنامة', country: 'Bahrain', countryCode: 'BH', lat: 26.2285, lng: 50.586, tz: 'Asia/Bahrain' },
  { name: 'Muscat', nameAr: 'مسقط', country: 'Oman', countryCode: 'OM', lat: 23.588, lng: 58.3829, tz: 'Asia/Muscat' },
  { name: 'Beirut', nameAr: 'بيروت', country: 'Lebanon', countryCode: 'LB', lat: 33.8938, lng: 35.5018, tz: 'Asia/Beirut' },
  { name: 'Amman', nameAr: 'عمّان', country: 'Jordan', countryCode: 'JO', lat: 31.9454, lng: 35.9284, tz: 'Asia/Amman' },
  { name: 'Cairo', nameAr: 'القاهرة', country: 'Egypt', countryCode: 'EG', lat: 30.0444, lng: 31.2357, tz: 'Africa/Cairo' },
];

/** A time zone as its difference from GMT ("GMT+3"). Zones are named after one city for a whole country (Jeddah's is
 *  "Asia/Riyadh"), which reads as the wrong city. */
export const clockOf = (tz: string) =>
  new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' }).formatToParts(new Date()).find(p => p.type === 'timeZoneName')?.value ?? tz;

export const cityByName = (name: string | undefined) => CITIES.find(c => c.name.toLowerCase() === (name ?? '').trim().toLowerCase());
