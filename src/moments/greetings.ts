/**
 * The greetings screens show for the time of day when an image has no message of its own.
 * The same words as the TV (tv.careinn.com, "greetings" of each hospital) and the bedside (lib/greetings).
 */
import { tri } from './catalog';
import { slotMinutes } from './resolve';
import type { Tri } from './types';

/** What a message on an image can use. */
export const GREETING_PARAMS = ['patientName', 'firstName', 'room'];
/** Said wherever the patient's name can't be. */
export const VALUED_GUEST = { en: 'valued guest', ar: 'ضيفنا العزيز' };

const GREETINGS: Record<string, { title: Tri; subtitle: Tri }> = {
  morning: { title: tri('Good morning, {patientName}', 'صباح الخير {patientName}', ''), subtitle: tri('Wishing you a full recovery', 'طهور إن شاء الله', '') },
  day: { title: tri('Have a good day, {patientName}', 'طاب يومك {patientName}', ''), subtitle: tri('We pray for your good health', 'نسأل الله لكم تمام الصحة والعافية', '') },
  evening: { title: tri('Good evening, {patientName}', 'مساء الخير {patientName}', ''), subtitle: tri('Wishing you good health', 'أجر وعافية', '') },
  late: { title: tri('Good night, {patientName}', 'ليلة سعيدة {patientName}', ''), subtitle: tri('Sleep well', 'تصبحون على خير', '') },
  night: { title: tri('Sleep well, {patientName}', 'نومًا هنيئًا {patientName}', ''), subtitle: tri("We're here if you need us", 'تصبحون على خير', '') },
};

/** The usual greeting at a minute of the day: morning from Fajr, day from noon, evening from Maghrib, late from 10 PM, night from midnight. */
export function greetingAt(min: number, minute: (v: string) => number = slotMinutes) {
  return GREETINGS[min < minute('fajr') ? 'night' : min < 720 ? 'morning' : min < minute('maghrib') ? 'day' : min < 1320 ? 'evening' : 'late'];
}
