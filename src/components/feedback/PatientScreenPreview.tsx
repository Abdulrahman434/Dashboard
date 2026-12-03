import { useEffect, useState } from 'react';
import { X, BellOff, Globe } from 'lucide-react';
import OptionIcon from './OptionIcon';
import { FeedbackOption, feedbackBehavior } from './feedbackOptions';
import type { SurveyChoice } from './FeedbackOptionDrawer';
import { LangSwitch, PatientSurveyFlow, ScaledScreen, TerminalFrame, type Lang } from './PatientScreens';

interface Props {
  options: FeedbackOption[];
  surveys: SurveyChoice[];
  onClose: () => void;
}

/**
 * Pop-up mock of what the patient gets after tapping Feedback, following the
 * same automatic rule as the terminal (0 / 1 / 2+ active options).
 */
export default function PatientScreenPreview({ options, surveys, onClose }: Props) {
  const [lang, setLang] = useState<Lang>('en');
  const ar = lang === 'ar';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const behavior = feedbackBehavior(options);
  const direct = behavior.kind === 'direct' ? behavior.option : undefined;
  const text = (en?: string, arabic?: string) => (ar ? arabic || en : en) ?? '';
  const feedbackTitle = ar ? 'شاركنا تجربتك' : 'Share Your Experience';

  let screen: React.ReactNode;
  if (direct?.type === 'link') {
    screen = <ExternalPageScreen url={direct.url ?? ''} ar={ar} />;
  } else if (direct?.type === 'survey') {
    const sv = surveys.find((s) => s.id === direct.surveyId);
    screen = (
      <TerminalFrame title={text(sv?.nameEn ?? direct.nameEn, sv?.nameAr ?? direct.nameAr)} lang={lang}>
        {sv?.patient ? (
          <PatientSurveyFlow survey={sv.patient} lang={lang} />
        ) : (
          <div className="h-full flex items-center justify-center text-[18px] text-amber-700">The linked survey no longer exists.</div>
        )}
      </TerminalFrame>
    );
  } else if (direct?.type === 'image') {
    const src = ar && direct.imageAr ? direct.imageAr : direct.imageEn;
    screen = (
      <TerminalFrame title={text(direct.nameEn, direct.nameAr)} lang={lang}>
        {src && <img src={src} alt="" className="w-full h-full object-contain" />}
      </TerminalFrame>
    );
  } else if (behavior.kind === 'none') {
    screen = (
      <TerminalFrame title={feedbackTitle} lang={lang}>
        <div className="h-full flex flex-col items-center justify-center text-center gap-3 text-[#6B7280]">
          <BellOff size={48} className="text-gray-300" />
          <p className="text-[20px] max-w-[560px]">
            {ar ? 'يبقى زر الملاحظات ظاهراً، لكن لا يحدث شيء عند الضغط عليه.' : 'The Feedback button stays on the home screen, but tapping it does nothing.'}
          </p>
        </div>
      </TerminalFrame>
    );
  } else {
    screen = (
      <TerminalFrame title={feedbackTitle} lang={lang}>
        <div className="h-full flex items-center justify-center p-10">
          <div className="flex flex-wrap justify-center gap-6">
            {behavior.active.map((o) => (
              <div key={o.id} className="w-[300px] rounded-[26px] border border-gray-200 px-6 py-10 flex flex-col items-center text-center">
                <OptionIcon icon={o.icon} size={92} />
                <div className="mt-6 text-[24px] font-semibold text-[#16274D] leading-snug">{text(o.nameEn, o.nameAr)}</div>
                {(o.subtitleEn || o.subtitleAr) && (
                  <div className="mt-2 text-[16px] text-[#6B7280] leading-snug">{text(o.subtitleEn, o.subtitleAr)}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      </TerminalFrame>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Patient screen preview" className="bg-white rounded-xl w-full max-w-4xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <div>
            <h2 className="text-[18px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">Patient screen preview</h2>
            <p className="text-[13px] text-[#6B7280] font-['Poppins',sans-serif]">
              {behavior.kind === 'none'
                ? 'No active options, so tapping Feedback opens nothing.'
                : behavior.kind === 'direct'
                  ? 'One active option, so Feedback opens it directly.'
                  : `${behavior.active.length} active options, so Feedback shows them as tiles.`}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <LangSwitch lang={lang} onChange={setLang} />
            <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg" aria-label="Close"><X size={20} className="text-gray-500" /></button>
          </div>
        </div>
        <div className="px-6 pb-6">
          <ScaledScreen>{screen}</ScaledScreen>
        </div>
      </div>
    </div>
  );
}

/**
 * A link leaves the CareInn app: the web page fills the whole terminal
 * screen, without the hospital header.
 */
function ExternalPageScreen({ url, ar }: { url: string; ar: boolean }) {
  return (
    <div className="w-full h-full flex flex-col bg-white">
      <div dir="ltr" className="flex items-center px-6 py-4 border-b border-gray-200 bg-gray-50">
        <span className="flex-1 truncate px-4 py-2 rounded-lg bg-white border border-gray-200 text-[18px] text-[#6B7280]">{url}</span>
      </div>
      <div className="flex-1 flex flex-col items-center justify-center text-center gap-4 px-10">
        <Globe size={64} className="text-gray-300" />
        <div className="text-[22px] text-[#6B7280] max-w-[640px]">
          {ar ? 'تنتقل الشاشة إلى هذا الرابط وتعرض الصفحة بالكامل.' : 'The terminal goes to this link and shows the page full-screen.'}
        </div>
      </div>
    </div>
  );
}
