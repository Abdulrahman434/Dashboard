/** Surveys as Survey Manager keeps them, and as a patient screen needs them. Shared by the page and services/feedbackScreens.ts. */
import type { PatientSurvey } from './PatientScreens';
import { surveyShowsWelcome } from './feedbackOptions';

export interface Question {
  id: string;
  questionEn: string;
  questionAr: string;
  answerType: 'satisfaction' | 'quality' | 'agreement' | 'rating' | 'frequency' | 'emoji' | 'custom';
  customOptions?: {
    option1En: string;
    option1Ar: string;
    option2En: string;
    option2Ar: string;
    option3En: string;
    option3Ar: string;
    option4En: string;
    option4Ar: string;
    option5En: string;
    option5Ar: string;
  };
}

export interface Survey {
  id: string;
  nameEn: string;
  nameAr: string;
  status: 'Active' | 'Inactive';
  welcomeTitleEn: string;
  welcomeTitleAr: string;
  welcomeMessageEn: string;
  welcomeMessageAr: string;
  welcomeImage?: string;
  /** off = the survey opens straight on question 1. Unset (older data): on when a welcome title exists. */
  showWelcome?: boolean;
  questions: Question[];
  thankYouTitleEn: string;
  thankYouTitleAr: string;
  thankYouMessageEn: string;
  thankYouMessageAr: string;
  thankYouImage?: string;
  createdAt: string;
}

export const STAY_SURVEY_ID = 'stay';

// Pre-built answer scale templates
export const ANSWER_SCALE_TEMPLATES = {
  satisfaction: {
    label: 'Satisfaction Scale',
    options: {
      en: ['Extremely Dissatisfied', 'Dissatisfied', 'Neutral', 'Satisfied', 'Extremely Satisfied'],
      ar: ['غير راضٍ تماماً', 'غير راضٍ', 'محايد', 'راضٍ', 'راضٍ تماماً']
    }
  },
  quality: {
    label: 'Quality Scale',
    options: {
      en: ['Very Poor', 'Poor', 'Average', 'Good', 'Excellent'],
      ar: ['سيء جداً', 'سيء', 'متوسط', 'جيد', 'ممتاز']
    }
  },
  agreement: {
    label: 'Agreement Scale',
    options: {
      en: ['Strongly Disagree', 'Disagree', 'Neutral', 'Agree', 'Strongly Agree'],
      ar: ['أعارض بشدة', 'أعارض', 'محايد', 'أوافق', 'أوافق بشدة']
    }
  },
  rating: {
    label: 'Rating Scale',
    options: {
      en: ['Poor', 'Fair', 'Good', 'Very good', 'Excellent'],
      ar: ['ضعيف', 'مقبول', 'جيد', 'جيد جداً', 'ممتاز']
    }
  },
  frequency: {
    label: 'Frequency Scale',
    options: {
      en: ['Never', 'Rarely', 'Sometimes', 'Often', 'Always'],
      ar: ['أبداً', 'نادراً', 'أحياناً', 'غالباً', 'دائماً']
    }
  },
  emoji: {
    label: 'Emoji Scale',
    options: {
      en: ['😞', '🙁', '😐', '🙂', '😊'],
      ar: ['😞', '🙁', '😐', '🙂', '😊']
    }
  },
  custom: {
    label: 'Custom Scale',
    options: {
      en: ['', '', '', '', ''],
      ar: ['', '', '', '', '']
    }
  }
};

/** Three short questions answered with faces: the first thing the Feedback button asks. */
export const staySurvey = (): Survey => ({
  id: STAY_SURVEY_ID,
  nameEn: 'How Was Your Day?',
  nameAr: 'كيف كان يومك؟',
  status: 'Active',
  showWelcome: false,
  welcomeTitleEn: '', welcomeTitleAr: '', welcomeMessageEn: '', welcomeMessageAr: '',
  questions: [
    { id: '1', questionEn: 'How clean is your room today?', questionAr: 'كيف تقيّم نظافة غرفتك اليوم؟', answerType: 'rating' },
    { id: '2', questionEn: 'How well did our team explain your care?', questionAr: 'كيف تقيّم شرح الفريق لخطة علاجك؟', answerType: 'rating' },
    { id: '3', questionEn: 'How was your food today?', questionAr: 'كيف تقيّم وجباتك اليوم؟', answerType: 'rating' },
  ],
  thankYouTitleEn: 'Thank You', thankYouTitleAr: 'شكراً لك',
  thankYouMessageEn: 'Your answers go to the patient experience team.', thankYouMessageAr: 'تصل إجاباتك إلى فريق تجربة المريض.',
  createdAt: '2026-12-24T00:00:00.000Z',
});

export const getInitialSurveys = (): Survey[] => [
  staySurvey(),
  {
    id: '1',
    nameEn: 'Patient Experience Survey',
    nameAr: 'استبيان تجربة المريض',
    status: 'Active',
    welcomeTitleEn: 'Share Your Experience',
    welcomeTitleAr: 'شاركنا تجربتك',
    welcomeMessageEn: 'Your feedback helps us improve the quality of care we provide. This survey will take approximately 3 minutes to complete.',
    welcomeMessageAr: 'ملاحظاتك تساعدنا في تحسين جودة الرعاية التي نقدمها. سيستغرق هذا الاستبيان حوالي 3 دقائق لإكماله.',
    questions: [
      {
        id: '1',
        questionEn: 'How satisfied are you with the overall quality of care you received?',
        questionAr: 'ما مدى رضاك عن جودة الرعاية الشاملة التي تلقيتها؟',
        answerType: 'satisfaction'
      },
      {
        id: '2',
        questionEn: 'How would you rate the responsiveness of our nursing staff?',
        questionAr: 'كيف تقيّم سرعة استجابة طاقم التمريض لدينا؟',
        answerType: 'quality'
      },
      {
        id: '3',
        questionEn: 'The cleanliness of my room was maintained to a high standard.',
        questionAr: 'تم الحفاظ على نظافة غرفتي بمعيار عالٍ.',
        answerType: 'agreement'
      },
      {
        id: '4',
        questionEn: 'How would you rate the quality of food and meals provided?',
        questionAr: 'كيف تقيم جودة الطعام والوجبات المقدمة؟',
        answerType: 'quality'
      },
      {
        id: '5',
        questionEn: 'The medical staff communicated clearly about my treatment and medications.',
        questionAr: 'تواصل الطاقم الطبي بوضوح بشأن علاجي والأدوية.',
        answerType: 'agreement'
      },
      {
        id: '6',
        questionEn: 'How satisfied were you with the pain management during your stay?',
        questionAr: 'ما مدى رضاك عن إدارة الألم أثناء إقامتك؟',
        answerType: 'satisfaction'
      },
      {
        id: '7',
        questionEn: 'Overall, how was your experience with us?',
        questionAr: 'بشكل عام، كيف كانت تجربتك معنا؟',
        answerType: 'emoji'
      }
    ],
    thankYouTitleEn: 'Thank You!',
    thankYouTitleAr: 'شكراً لك!',
    thankYouMessageEn: 'We appreciate you taking the time to share your feedback. Your responses will help us continue to improve our services and patient care.',
    thankYouMessageAr: 'نقدر وقتك في مشاركة ملاحظاتك. ستساعدنا إجاباتك في الاستمرار في تحسين خدماتنا ورعاية المرضى.',
    createdAt: '2025-12-01T10:00:00.000Z'
  }
];

/** The saved surveys; CareInn's own while none were saved. */
export function loadSurveys(): Survey[] {
  try {
    const v = JSON.parse(localStorage.getItem('feedback-surveys') || '[]');
    if (Array.isArray(v) && v.length) return v;
  } catch { /* unreadable: CareInn's own */ }
  return getInitialSurveys();
}

/** The five answers of a question, in both languages. */
export function answerOptions(question: Question): { en: string[]; ar: string[] } {
  const c = question.customOptions;
  if (question.answerType === 'custom' && c) {
    return {
      en: [c.option1En, c.option2En, c.option3En, c.option4En, c.option5En],
      ar: [c.option1Ar, c.option2Ar, c.option3Ar, c.option4Ar, c.option5Ar],
    };
  }
  return ANSWER_SCALE_TEMPLATES[question.answerType].options;
}

/** Survey (or the wizard form) as the patient screens need it. */
export const toPatientSurvey = (sv: Omit<Survey, 'id' | 'createdAt'>): PatientSurvey => ({
  nameEn: sv.nameEn,
  nameAr: sv.nameAr,
  showWelcome: surveyShowsWelcome(sv),
  welcomeTitleEn: sv.welcomeTitleEn,
  welcomeTitleAr: sv.welcomeTitleAr,
  welcomeMessageEn: sv.welcomeMessageEn,
  welcomeMessageAr: sv.welcomeMessageAr,
  questions: sv.questions.map((q) => ({
    en: q.questionEn,
    ar: q.questionAr,
    emoji: q.answerType === 'emoji',
    scale: q.answerType,
    options: answerOptions(q),
  })),
  thankYouTitleEn: sv.thankYouTitleEn,
  thankYouTitleAr: sv.thankYouTitleAr,
  thankYouMessageEn: sv.thankYouMessageEn,
  thankYouMessageAr: sv.thankYouMessageAr,
});
