import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Home, MessageSquareHeart, Globe, Moon, ClipboardList, CheckCircle2,
  ChevronLeft, ChevronRight,
} from 'lucide-react';
import { readIdentitySettings } from '../../services/identitySettings';
import { fontStack, loadFont } from '../../services/brandFonts';

/**
 * Faithful mocks of the bedside terminal's patient screens, used by every
 * preview in the CMS. Screens are laid out at the terminal's design size
 * (1280×720) and scaled to fit, so they look the same at any preview width.
 */

export const SCREEN_W = 1280;
export const SCREEN_H = 720;

export type Lang = 'en' | 'ar';

export interface PatientQuestion {
  en: string;
  ar: string;
  emoji?: boolean;
  options: { en: string[]; ar: string[] };
  /** The answer scale, as chosen in the survey form. */
  scale?: 'satisfaction' | 'quality' | 'agreement' | 'rating' | 'frequency' | 'emoji' | 'custom';
}

export interface PatientSurvey {
  nameEn: string;
  nameAr: string;
  showWelcome: boolean;
  welcomeTitleEn?: string;
  welcomeTitleAr?: string;
  welcomeMessageEn?: string;
  welcomeMessageAr?: string;
  questions: PatientQuestion[];
  thankYouTitleEn?: string;
  thankYouTitleAr?: string;
  thankYouMessageEn?: string;
  thankYouMessageAr?: string;
}

export function useBrand() {
  return useMemo(() => readIdentitySettings(), []);
}

const tint = (color: string, pct = 12) => `color-mix(in srgb, ${color} ${pct}%, white)`;
const t = (lang: Lang, en?: string, ar?: string) => (lang === 'ar' ? ar || en : en) || '';

/** Scales a 1280×720 screen to the width of its container. */
export function ScaledScreen({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setScale(el.clientWidth / SCREEN_W);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className={`relative w-full overflow-hidden rounded-xl ${className}`} style={{ aspectRatio: `${SCREEN_W} / ${SCREEN_H}` }}>
      <div className="absolute top-0 left-0 origin-top-left" style={{ width: SCREEN_W, height: SCREEN_H, transform: `scale(${scale})` }}>
        {children}
      </div>
    </div>
  );
}

/** Hospital background + header (home, feedback, title, language, theme, full screen) + white card. */
export function TerminalFrame({ title, lang, children, cardClassName = '' }: {
  title: string;
  lang: Lang;
  children: React.ReactNode;
  cardClassName?: string;
}) {
  const brand = useBrand();
  const ar = lang === 'ar';
  const font = ar ? brand.arabicFont : brand.englishFont;
  useEffect(() => { loadFont(font, brand.customFonts); }, [font, brand]);
  const btn = 'w-11 h-11 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-white';
  return (
    <div
      dir={ar ? 'rtl' : 'ltr'}
      data-brand-font
      className="w-full h-full flex flex-col px-9 pt-7 pb-7 gap-6"
      style={{
        fontFamily: fontStack(font),
        background: brand.primaryColor,
        backgroundImage: brand.hospitalImage
          ? `linear-gradient(${brand.primaryColor}E6, ${brand.primaryColor}E6), url(${brand.hospitalImage})`
          : undefined,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="flex items-center justify-between text-white shrink-0">
        <div className="flex items-center gap-4">
          <span className={btn}><Home size={20} /></span>
          <span className="w-px h-7 bg-white/25" />
          <span className={btn}><MessageSquareHeart size={20} /></span>
          <span className="text-[26px] font-bold tracking-tight">{title}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className={`${btn} w-auto px-3 gap-1.5 text-[15px] font-semibold`}><Globe size={17} />{ar ? 'EN' : 'AR'}</span>
          <span className={btn}><Moon size={18} /></span>
        </div>
      </div>
      <div className={`flex-1 min-h-0 bg-white rounded-[28px] overflow-hidden relative ${cardClassName}`}>{children}</div>
    </div>
  );
}

function IconCircle({ icon: Icon, primary }: { icon: typeof ClipboardList; primary: string }) {
  return (
    <span className="w-24 h-24 rounded-full flex items-center justify-center" style={{ background: tint(primary) }}>
      <Icon size={44} color={primary} strokeWidth={2} />
    </span>
  );
}

function PrimaryBtn({ children, onClick, primary }: { children: React.ReactNode; onClick?: () => void; primary: string }) {
  return (
    <button type="button" onClick={onClick} className="h-12 px-7 rounded-xl text-white text-[16px] font-semibold inline-flex items-center gap-2" style={{ background: primary }}>
      {children}
    </button>
  );
}

function OutlineBtn({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} className="h-12 px-6 rounded-xl border border-gray-200 bg-white text-[#16274D] text-[16px] font-medium inline-flex items-center gap-2">
      {children}
    </button>
  );
}

/**
 * Interactive patient survey: welcome (optional) → questions → comment →
 * thank you. Picking an answer moves to the next question, like the terminal.
 */
export function PatientSurveyFlow({ survey, lang }: { survey: PatientSurvey; lang: Lang }) {
  const { primaryColor: primary } = useBrand();
  const ar = lang === 'ar';
  const total = survey.questions.length;
  // steps: -1 welcome · 0..total-1 questions · total comment · total+1 thank you
  const first = survey.showWelcome ? -1 : total > 0 ? 0 : total;
  const [step, setStep] = useState(first);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [comment, setComment] = useState('');
  const restart = () => { setStep(first); setAnswers({}); setComment(''); };
  useEffect(restart, [first, total]); // survey edited while previewing

  const Back = ar ? ChevronRight : ChevronLeft;
  const Fwd = ar ? ChevronLeft : ChevronRight;

  if (step === -1) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center px-16">
        <IconCircle icon={ClipboardList} primary={primary} />
        <h2 className="mt-6 text-[30px] font-bold text-[#16274D]">{t(lang, survey.welcomeTitleEn, survey.welcomeTitleAr) || t(lang, survey.nameEn, survey.nameAr)}</h2>
        {t(lang, survey.welcomeMessageEn, survey.welcomeMessageAr) && (
          <p className="mt-3 max-w-[560px] text-[18px] leading-relaxed text-[#5d6678]">{t(lang, survey.welcomeMessageEn, survey.welcomeMessageAr)}</p>
        )}
        <div className="mt-8 flex items-center gap-3">
          <OutlineBtn><Back size={18} />{ar ? 'رجوع' : 'Back'}</OutlineBtn>
          <PrimaryBtn primary={primary} onClick={() => setStep(total > 0 ? 0 : total)}>{ar ? 'ابدأ الاستبيان' : 'Start Survey'}<Fwd size={18} /></PrimaryBtn>
        </div>
      </div>
    );
  }

  if (step === total + 1) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center px-16">
        <IconCircle icon={CheckCircle2} primary={primary} />
        <h2 className="mt-6 text-[30px] font-bold text-[#16274D]">{t(lang, survey.thankYouTitleEn, survey.thankYouTitleAr) || (ar ? 'شكراً لك!' : 'Thank You!')}</h2>
        <p className="mt-3 max-w-[560px] text-[18px] leading-relaxed text-[#5d6678]">
          {t(lang, survey.thankYouMessageEn, survey.thankYouMessageAr) || (ar ? 'تم تسجيل ملاحظاتك.' : 'Your feedback has been recorded.')}
        </p>
        <div className="mt-8"><PrimaryBtn primary={primary} onClick={restart}>{ar ? 'إغلاق' : 'Close'}</PrimaryBtn></div>
      </div>
    );
  }

  // questions + comment share the progress bar and bottom navigation
  const canGoBack = step > first;
  const progress = (Math.min(step, total) + 1) / (total + 1);
  const q = survey.questions[step];

  return (
    <div className="h-full flex flex-col">
      <div className="h-1.5 bg-gray-100 shrink-0">
        <div className="h-full transition-all" style={{ width: `${progress * 100}%`, background: primary }} />
      </div>
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center px-16">
        {q ? (
          <>
            <span className="w-[72px] h-[72px] rounded-full flex items-center justify-center text-[28px] font-bold" style={{ background: tint(primary), color: primary }}>
              {step + 1}
            </span>
            <div className="mt-4 text-[16px] text-[#5d6678]">{ar ? `السؤال ${step + 1} من ${total}` : `Question ${step + 1} of ${total}`}</div>
            <h2 className="mt-5 max-w-[820px] text-[28px] font-semibold leading-snug text-[#16274D]">{t(lang, q.en, q.ar) || (ar ? 'نص السؤال' : 'Question text')}</h2>
            <div className="mt-8 flex flex-wrap justify-center gap-4 max-w-[900px]">
              {(ar ? q.options.ar : q.options.en).map((label, i) => {
                const on = answers[step] === i;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setAnswers((a) => ({ ...a, [step]: i }));
                      window.setTimeout(() => setStep((s) => (s === step ? s + 1 : s)), 250);
                    }}
                    className={`h-[68px] min-w-[150px] px-7 rounded-2xl border-2 ${q.emoji ? 'text-[34px]' : 'text-[19px] font-medium'} text-[#16274D] transition-colors`}
                    style={on ? { borderColor: primary, background: tint(primary, 10) } : { borderColor: '#E5E7EB' }}
                  >
                    {label || '—'}
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <h2 className="text-[28px] font-semibold text-[#16274D]">{ar ? 'هل هناك أي شيء آخر تود مشاركته؟' : "Is there anything else you'd like to share?"}</h2>
            <div className="mt-1 text-[16px] text-[#5d6678]">{ar ? '(اختياري)' : '(Optional)'}</div>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value.slice(0, 500))}
              placeholder={ar ? 'شارك أي ملاحظات إضافية هنا...' : 'Share any additional feedback here...'}
              className="mt-6 w-full max-w-[720px] h-[150px] px-5 py-4 border-2 border-gray-200 rounded-2xl text-[18px] text-[#16274D] resize-none focus:outline-none"
              style={{ borderColor: comment ? primary : undefined }}
            />
            <div className="mt-6"><PrimaryBtn primary={primary} onClick={() => setStep(total + 1)}>{ar ? 'إرسال' : 'Submit'}</PrimaryBtn></div>
          </>
        )}
      </div>
      <div className="shrink-0 h-[84px] px-8 flex items-center justify-between relative">
        <div className="w-[140px]">
          {canGoBack && <OutlineBtn onClick={() => setStep(step - 1)}><Back size={18} />{ar ? 'السابق' : 'Previous'}</OutlineBtn>}
        </div>
        <div className="absolute left-1/2 -translate-x-1/2 flex items-center gap-2">
          {Array.from({ length: total + 1 }, (_, i) => (
            <span key={i} className="h-2 rounded-full transition-all" style={{ width: i === step ? 26 : 8, background: i === step ? primary : '#E5E7EB' }} />
          ))}
        </div>
        <div className="w-[140px]" />
      </div>
    </div>
  );
}

/** Preview header bar with EN/AR switch, shared by the preview pop-ups. */
export function LangSwitch({ lang, onChange }: { lang: Lang; onChange: (l: Lang) => void }) {
  return (
    <div className="inline-flex rounded-lg border border-gray-200 overflow-hidden" role="group" aria-label="Preview language">
      {(['en', 'ar'] as const).map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => onChange(l)}
          aria-pressed={lang === l}
          className={`px-3 py-1.5 text-[12px] font-medium font-['Poppins',sans-serif] ${lang === l ? 'bg-[#16274D] text-white' : 'text-[#16274D] hover:bg-gray-50'}`}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
