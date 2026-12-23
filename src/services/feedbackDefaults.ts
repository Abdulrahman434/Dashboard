/**
 * What the Feedback button opens on a hospital's screens, and what it opens until the hospital sets its own:
 * the Patient Experience Survey. No imports from the moments store here (screenDefaults.ts uses it while they load).
 */
import { toPatientSurvey, getInitialSurveys, type Question, type Survey } from '../components/feedback/surveys';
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
export interface ScreenFeedback {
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
        ...bi(q.en, q.ar), emoji: !!q.emoji, scale: q.scale ?? 'custom',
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

/** The option every hospital starts with. */
export const firstOption = (): FeedbackOption => ({
  id: 'fo-patient-experience', type: 'survey', surveyId: '1', status: 'Active', icon: 'preset:clipboard',
  nameEn: 'Patient Experience Survey', nameAr: 'استبيان تجربة المريض',
  subtitleEn: 'Takes about 3 minutes', subtitleAr: 'يستغرق حوالي 3 دقائق', createdAt: '2025-12-01T10:00:00.000Z',
});

export const defaultFeedback = (): ScreenFeedback => ({ updated_at: '', options: screenOptions([firstOption()], getInitialSurveys()) });
