/**
 * What the Feedback button opens on a hospital's screens, and what it opens until the hospital sets its own: three short
 * questions with faces, the Patient Experience Survey, a thank-you card and a complaint.
 * No imports from the moments store here (screenDefaults.ts uses it while they load).
 * The server checks what screens send against the same list: public.feedback_default() in supabase/sql/feedback.sql is
 * made from defaultFeedback() by scripts/feedback-default-sql.mjs. Run it after changing anything here.
 */
import { STAY_SURVEY_ID, toPatientSurvey, getInitialSurveys, staySurvey, type Question, type Survey } from '../components/feedback/surveys';
import type { FeedbackOption, OptionType } from '../components/feedback/feedbackOptions';

type Bi = { en: string; ar: string };
export interface ScreenQuestion extends Bi {
  /** True: the answers are faces (😞 … 😊), shown without a text label. */
  emoji: boolean;
  /** Which answer scale it is: the screens draw faces beside satisfaction, quality and agreement answers only. */
  scale: Question['answerType'];
  /** From the lowest answer to the highest, the same number in both languages. */
  options: { en: string[]; ar: string[] };
}
export interface ScreenSurvey {
  /** null: opens on question 1. */
  welcome: { title: Bi; message: Bi } | null;
  questions: ScreenQuestion[];
  thanks: { title: Bi; message: Bi };
}
export interface ScreenFeedbackOption {
  id: string;
  type: OptionType;
  name: Bi;
  subtitle: Bi;
  /** preset:<key> (OptionIcon.tsx) or a public image link. */
  icon: string;
  survey?: ScreenSurvey;
  url?: string;
  image?: Bi;
}
/** A thank-you card or a complaint: the patient picks what it is about, and may write it on their phone. */
export interface FeedbackCard { on: boolean; topics: (Bi & { id: string })[] }
/** What applies to all of Feedback: how soon a patient may answer the same survey again, and the two cards. */
export interface FeedbackRules { every_hours: number; thanks: FeedbackCard; complaints: FeedbackCard }
export interface ScreenFeedback extends FeedbackRules {
  updated_at: string;
  /** The active options, in patient order. None: the screens have no survey. */
  options: ScreenFeedbackOption[];
}

const bi = (en?: string, ar?: string): Bi => ({ en: (en ?? '').trim(), ar: (ar ?? '').trim() || (en ?? '').trim() });
const open = (u?: string) => (u && /^https?:/i.test(u) ? u : '');

export function screenSurvey(sv: Survey): ScreenSurvey {
  const p = toPatientSurvey(sv);
  const questions = p.questions
    .filter((q) => q.en.trim())
    .map((q): ScreenQuestion => {
      const kept = q.options.en.map((_, i) => i).filter((i) => q.options.en[i]?.trim());
      return {
        // 'rating' is sent as 'quality': the screens in use know that scale, draw its faces, and take the words from here.
        ...bi(q.en, q.ar), emoji: !!q.emoji, scale: q.scale === 'rating' ? 'quality' : q.scale ?? 'custom',
        options: { en: kept.map((i) => q.options.en[i].trim()), ar: kept.map((i) => q.options.ar[i]?.trim() || q.options.en[i].trim()) },
      };
    })
    .filter((q) => q.options.en.length);
  return {
    welcome: p.showWelcome ? { title: bi(p.welcomeTitleEn, p.welcomeTitleAr), message: bi(p.welcomeMessageEn, p.welcomeMessageAr) } : null,
    questions,
    thanks: { title: bi(p.thankYouTitleEn, p.thankYouTitleAr), message: bi(p.thankYouMessageEn, p.thankYouMessageAr) },
  };
}

/** The active options a screen can open: a survey with questions, a link, or an image with a public address. */
export function screenOptions(options: FeedbackOption[], surveys: Survey[]): ScreenFeedbackOption[] {
  return options.filter((o) => o.status === 'Active').flatMap((o): ScreenFeedbackOption[] => {
    const base = {
      id: o.id, type: o.type, name: bi(o.nameEn, o.nameAr), subtitle: bi(o.subtitleEn, o.subtitleAr),
      icon: o.icon.startsWith('preset:') ? o.icon : open(o.icon),
    };
    if (o.type === 'link') return open(o.url) ? [{ ...base, url: o.url!.trim() }] : [];
    if (o.type === 'image') return open(o.imageEn) ? [{ ...base, image: { en: o.imageEn!, ar: open(o.imageAr) || o.imageEn! } }] : [];
    const sv = surveys.find((x) => x.id === o.surveyId);
    const survey = sv && screenSurvey(sv);
    return survey?.questions.length ? [{ ...base, survey }] : [];
  });
}

/** The options every hospital starts with. */
const stayOption = (): FeedbackOption => {
  const sv = staySurvey();
  return {
    id: 'fo-stay', type: 'survey', surveyId: STAY_SURVEY_ID, status: 'Active', icon: 'preset:smile', nameEn: sv.nameEn, nameAr: sv.nameAr,
    subtitleEn: '3 quick questions', subtitleAr: '3 أسئلة سريعة', createdAt: sv.createdAt,
  };
};
export const firstOptions = (): FeedbackOption[] => [stayOption(), {
  id: 'fo-patient-experience', type: 'survey', surveyId: '1', status: 'Active', icon: 'preset:clipboard',
  nameEn: 'Patient Experience Survey', nameAr: 'استبيان تجربة المريض',
  subtitleEn: 'Takes about 3 minutes', subtitleAr: 'يستغرق حوالي 3 دقائق', createdAt: '2025-12-01T10:00:00.000Z',
}];

/** The topics are the ones the bedside tablet offers. */
export const defaultRules = (): FeedbackRules => ({
  every_hours: 3,
  thanks: { on: true, topics: [
    { id: 'nursing', en: 'Nursing team', ar: 'فريق التمريض' },
    { id: 'doctor', en: 'My doctor', ar: 'الطبيب المعالج' },
    { id: 'food', en: 'Food service', ar: 'خدمة الطعام' },
    { id: 'room', en: 'Room & cleaning', ar: 'الغرفة والنظافة' },
    { id: 'hospital', en: 'The whole hospital', ar: 'المستشفى كله' },
  ] },
  complaints: { on: true, topics: [
    { id: 'nursing', en: 'Nursing care', ar: 'الرعاية التمريضية' },
    { id: 'medical', en: 'Medical staff', ar: 'الكادر الطبي' },
    { id: 'food', en: 'Food service', ar: 'خدمة الطعام' },
    { id: 'room', en: 'Room & cleaning', ar: 'الغرفة والنظافة' },
    { id: 'wait', en: 'Wait time', ar: 'وقت الانتظار' },
    { id: 'other', en: 'Other', ar: 'أخرى' },
  ] },
});

const RULES_KEY = 'feedback-rules';
/** What this hospital set, else the defaults. */
export function loadRules(): FeedbackRules {
  const d = defaultRules();
  try {
    const v = JSON.parse(localStorage.getItem(RULES_KEY) || 'null') as Partial<FeedbackRules> | null;
    return v ? { every_hours: v.every_hours ?? d.every_hours, thanks: v.thanks ?? d.thanks, complaints: v.complaints ?? d.complaints } : d;
  } catch { return d; }
}
export const saveRules = (r: FeedbackRules) => localStorage.setItem(RULES_KEY, JSON.stringify(r));

/** Hospitals that saved their surveys before the three questions existed get them once, first in the list. */
export function addStayOnce(): void {
  const DONE = 'feedback-stay-added';
  try {
    if (localStorage.getItem(DONE)) return;
    const add = <T extends { id: string }>(key: string, first: T) => {
      const v = JSON.parse(localStorage.getItem(key) || 'null');
      if (Array.isArray(v) && v.length && !v.some((x: T) => x.id === first.id)) localStorage.setItem(key, JSON.stringify([first, ...v]));
    };
    add('feedback-surveys', staySurvey());
    add('feedback-options', stayOption());
    localStorage.setItem(DONE, '1');
  } catch { /* unreadable: the pages show the defaults */ }
}

export const defaultFeedback = (): ScreenFeedback => ({ updated_at: '', options: screenOptions(firstOptions(), getInitialSurveys()), ...defaultRules() });
