// Feedback button configuration for the patient (bedside) screen.
//
// A "feedback option" is one entry the Feedback button can show: a built-in
// CMS survey, an external link, or an image/content page. Options are kept in
// display order (array order = order on the patient screen) and stored apart
// from the surveys themselves, so Survey Responses / Feedback Report keep
// working off `feedback-surveys` only.

export type OptionType = 'survey' | 'link' | 'image';

export interface FeedbackOption {
  id: string;
  type: OptionType;
  nameEn: string;
  nameAr: string;
  /** optional line under the title on the patient tile */
  subtitleEn?: string;
  subtitleAr?: string;
  /** 'preset:<key>' (see OptionIcon) or an uploaded image as a data URL */
  icon: string;
  status: 'Active' | 'Inactive';
  /** survey options: id of the survey in `feedback-surveys` */
  surveyId?: string;
  /** link options: external URL */
  url?: string;
  /** image options: image shown full-screen (EN required, AR optional) */
  imageEn?: string;
  imageAr?: string;
  createdAt: string;
}

/**
 * How the patient's Feedback button behaves. Not a setting: it follows from
 * the number of active options.
 *   0 active  -> no survey: CareTV leaves Feedback out
 *   1 active  -> CareTV opens that option directly
 *   2+ active -> tiles, in the configured order
 * CareInn15 always shows them as tiles, next to its Concern and Appreciation.
 */
export type FeedbackBehavior =
  | { kind: 'none'; active: FeedbackOption[] }
  | { kind: 'direct'; active: FeedbackOption[]; option: FeedbackOption }
  | { kind: 'tiles'; active: FeedbackOption[] };

export function feedbackBehavior(options: FeedbackOption[]): FeedbackBehavior {
  const active = options.filter((o) => o.status === 'Active');
  if (active.length === 0) return { kind: 'none', active };
  if (active.length === 1) return { kind: 'direct', active, option: active[0] };
  return { kind: 'tiles', active };
}

export const OPTION_TYPE_LABELS: Record<OptionType, string> = {
  survey: 'CMS Survey',
  link: 'External Link',
  image: 'Image',
};

export const DEFAULT_ICON: Record<OptionType, string> = {
  survey: 'preset:clipboard',
  link: 'preset:link',
  image: 'preset:image',
};

const OPTIONS_KEY = 'feedback-options';
/** Set once this hospital has its first option: from then on an empty list is the hospital's own choice. */
const SEEDED_KEY = 'feedback-options-seeded';

/** Returns null when nothing has been saved yet (so the caller can seed), also for lists saved empty before there was a first option. */
export function loadOptions(): FeedbackOption[] | null {
  try {
    const raw = localStorage.getItem(OPTIONS_KEY);
    if (raw === null) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || (!parsed.length && !localStorage.getItem(SEEDED_KEY))) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveOptions(options: FeedbackOption[]) {
  try {
    localStorage.setItem(OPTIONS_KEY, JSON.stringify(options));
    localStorage.setItem(SEEDED_KEY, '1');
  } catch {
    /* storage full or blocked; state stays in memory */
  }
}

/** Whether a survey starts with its welcome screen (else it opens on question 1). */
export function surveyShowsWelcome(s: { showWelcome?: boolean; welcomeTitleEn?: string; welcomeTitleAr?: string }): boolean {
  return s.showWelcome ?? !!(s.welcomeTitleEn?.trim() || s.welcomeTitleAr?.trim());
}

/** http(s) URLs only. */
export function isValidUrl(value: string): boolean {
  try {
    const u = new URL(value.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}
