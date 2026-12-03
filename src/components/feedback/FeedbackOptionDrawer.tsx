import { useEffect, useRef, useState } from 'react';
import { X, Plus, Upload, ClipboardList, Link2, Image as ImageIcon, Image as ImagePlus } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { SingleSelectDropdown } from '../UnifiedDropdown';
import type { PatientSurvey } from './PatientScreens';
import OptionIcon, { PRESET_ICONS } from './OptionIcon';
import InfoTip from './InfoTip';
import {
  DEFAULT_ICON, FeedbackOption, OPTION_TYPE_LABELS, OptionType, isValidUrl,
} from './feedbackOptions';

export interface SurveyChoice {
  id: string;
  nameEn: string;
  nameAr: string;
  /** full survey content, used by the patient screen preview */
  patient?: PatientSurvey;
}

interface Props {
  option: FeedbackOption | null; // null = creating
  /** creating: start with this survey already selected (after "Create Survey") */
  presetSurveyId?: string;
  surveys: SurveyChoice[];
  /** leave the drawer to build a new survey in the Survey Builder */
  onCreateSurvey: () => void;
  onClose: () => void;
  onSave: (option: FeedbackOption) => void;
}

const inputCls =
  "w-full px-3 py-2.5 border border-gray-200 rounded-lg text-[14px] font-['Poppins',sans-serif] focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/20 focus:border-[#4EBEE3]";
const labelCls = "block text-[13px] font-semibold text-[#16274D] font-['Poppins',sans-serif] mb-1.5";

const TYPE_CARDS: { type: OptionType; icon: typeof Link2; hint: string }[] = [
  { type: 'survey', icon: ClipboardList, hint: 'Use an existing survey from the Survey Builder' },
  { type: 'link', icon: Link2, hint: 'Open a website (e.g. Google Maps, hospital survey)' },
  { type: 'image', icon: ImageIcon, hint: 'Show an image (e.g. QR code, announcement)' },
];

function readImage(file: File | undefined, done: (dataUrl: string) => void) {
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) {
    toast.error('Image size should be less than 5MB');
    return;
  }
  const reader = new FileReader();
  reader.onloadend = () => done(reader.result as string);
  reader.readAsDataURL(file);
}

export default function FeedbackOptionDrawer({ option, presetSurveyId, surveys, onCreateSurvey, onClose, onSave }: Props) {
  const editing = option !== null;
  const preset = presetSurveyId ? surveys.find((s) => s.id === presetSurveyId) : undefined;
  const [form, setForm] = useState<FeedbackOption>(
    option ?? {
      id: Date.now().toString(),
      type: 'survey',
      nameEn: preset?.nameEn ?? '',
      nameAr: preset?.nameAr ?? '',
      subtitleEn: '',
      subtitleAr: '',
      icon: DEFAULT_ICON.survey,
      status: 'Active',
      surveyId: preset?.id ?? '',
      url: '',
      imageEn: '',
      imageAr: '',
      createdAt: new Date().toISOString(),
    },
  );
  const [showIcons, setShowIcons] = useState(false);
  const iconTouched = useRef(editing);
  const panelRef = useRef<HTMLDivElement>(null);
  const set = (patch: Partial<FeedbackOption>) => setForm((f) => ({ ...f, ...patch }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    panelRef.current?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const pickType = (type: OptionType) => {
    if (editing || type === form.type) return;
    set({ type, icon: iconTouched.current ? form.icon : DEFAULT_ICON[type] });
  };

  const pickSurvey = (id: string) => {
    const s = surveys.find((x) => x.id === id);
    set({
      surveyId: id,
      // a survey option is always named by its survey
      nameEn: s?.nameEn ?? '',
      nameAr: s?.nameAr ?? '',
    });
  };

  const submit = () => {
    if (form.type === 'survey' && !form.surveyId) return toast.error('Please select a survey');
    if (form.type === 'link' && !isValidUrl(form.url ?? '')) {
      return toast.error('Please enter a valid link starting with http:// or https://');
    }
    if (form.type === 'image' && !form.imageEn) return toast.error('Please upload the image');
    if (!form.nameEn.trim() || !form.nameAr.trim()) {
      return toast.error('Please fill in the title in both languages');
    }
    if (!form.icon) return toast.error('Please choose an icon');
    onSave({
      ...form,
      nameEn: form.nameEn.trim(),
      nameAr: form.nameAr.trim(),
      subtitleEn: form.subtitleEn?.trim() || undefined,
      subtitleAr: form.subtitleAr?.trim() || undefined,
      url: form.type === 'link' ? form.url?.trim() : undefined,
      surveyId: form.type === 'survey' ? form.surveyId : undefined,
      imageEn: form.type === 'image' ? form.imageEn : undefined,
      imageAr: form.type === 'image' ? form.imageAr : undefined,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={editing ? 'Edit Feedback' : 'Add Feedback'}
        className="bg-white w-full max-w-[460px] h-full flex flex-col shadow-2xl outline-none"
      >
        <div className="px-6 pt-6 pb-4 flex items-start justify-between shrink-0">
          <div>
            <h2 className="text-[22px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">
              {editing ? 'Edit Feedback' : 'Add Feedback'}
            </h2>
            <p className="text-[13px] text-[#6B7280] font-['Poppins',sans-serif] mt-1">
              Add a survey, an external link, or an image tile for the Feedback button.
            </p>
          </div>
          <button onClick={onClose} className="p-2 -mr-2 hover:bg-gray-100 rounded-lg" aria-label="Close">
            <X size={20} className="text-gray-500" />
          </button>
        </div>

        <div className="px-6 pb-4 overflow-y-auto flex-1 space-y-5">
          <div>
            <span className={`${labelCls} inline-flex items-center gap-1.5`}>
              Type
              {editing && <InfoTip text="The type can't be changed after creating. Add a new option instead." />}
            </span>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Type">
              {TYPE_CARDS.map(({ type, icon: Icon, hint }) => {
                const selected = form.type === type;
                return (
                  <div key={type} className="relative">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={editing && !selected}
                    onClick={() => pickType(type)}
                    className={`w-full h-full px-3 py-5 rounded-xl border-2 text-center transition-colors ${
                      selected ? 'border-[#4EBEE3] bg-[#4EBEE3]/5' : 'border-gray-200 hover:border-gray-300'
                    } disabled:opacity-40 disabled:cursor-not-allowed`}
                  >
                    <Icon size={22} className="mx-auto text-[#4EBEE3]" />
                    <div className="mt-1.5 text-[13px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">
                      {OPTION_TYPE_LABELS[type]}
                    </div>
                  </button>
                  <span className="absolute top-2 right-2 flex">
                    <InfoTip text={hint} />
                  </span>
                  </div>
                );
              })}
            </div>
          </div>

          {form.type === 'survey' && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className={`${labelCls} mb-0`}>Select Survey <span className="text-red-500">*</span></span>
                {surveys.length > 0 && (
                  <button type="button" onClick={onCreateSurvey} className="inline-flex items-center gap-1 text-[13px] font-medium text-[#4EBEE3] hover:text-[#3DA5CA] font-['Poppins',sans-serif]">
                    <Plus size={14} /> Create Survey
                  </button>
                )}
              </div>
              {surveys.length > 0 ? (
                <SingleSelectDropdown
                  options={surveys.map((s) => ({ value: s.id, label: s.nameEn }))}
                  value={form.surveyId ?? ''}
                  onChange={pickSurvey}
                  placeholder="Select a survey"
                  size="md"
                />
              ) : (
                <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-lg border border-dashed border-gray-300">
                  <span className="text-[13px] text-[#16274D] font-['Poppins',sans-serif]">No surveys yet</span>
                  <button
                    type="button"
                    onClick={onCreateSurvey}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#4EBEE3] hover:bg-[#3DA5CA] text-white text-[13px] font-medium font-['Poppins',sans-serif]"
                  >
                    <Plus size={14} /> Create Survey
                  </button>
                </div>
              )}
            </div>
          )}

          {form.type === 'link' && (
            <div>
              <label className={labelCls} htmlFor="fb-url">Link URL <span className="text-red-500">*</span></label>
              <input id="fb-url" className={inputCls} dir="ltr" value={form.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://" />
            </div>
          )}

          {form.type !== 'survey' && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls} htmlFor="fb-en">Title (EN) <span className="text-red-500">*</span></label>
              <input id="fb-en" className={inputCls} value={form.nameEn} onChange={(e) => set({ nameEn: e.target.value })} />
            </div>
            <div>
              <label className={labelCls} htmlFor="fb-ar">Title (AR) <span className="text-red-500">*</span></label>
              <input id="fb-ar" className={inputCls} dir="rtl" value={form.nameAr} onChange={(e) => set({ nameAr: e.target.value })} />
            </div>
          </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls} htmlFor="fb-sub-en">Subtitle (EN)</label>
              <input id="fb-sub-en" className={inputCls} value={form.subtitleEn ?? ''} onChange={(e) => set({ subtitleEn: e.target.value })} placeholder="e.g. About your stay · 2 min" />
            </div>
            <div>
              <label className={labelCls} htmlFor="fb-sub-ar">Subtitle (AR)</label>
              <input id="fb-sub-ar" className={inputCls} dir="rtl" value={form.subtitleAr ?? ''} onChange={(e) => set({ subtitleAr: e.target.value })} />
            </div>
          </div>

          {form.type === 'image' && (
            <div className="grid grid-cols-2 gap-3">
              {(['imageEn', 'imageAr'] as const).map((field) => (
                <div key={field}>
                  <span className={labelCls}>
                    {field === 'imageEn' ? <>Image (EN) <span className="text-red-500">*</span></> : 'Image (AR)'}
                  </span>
                  <label className="flex flex-col items-center justify-center h-32 border-2 border-dashed border-gray-200 rounded-lg cursor-pointer hover:border-[#4EBEE3] overflow-hidden">
                    {form[field] ? (
                      <img src={form[field]} alt="" className="h-full w-full object-contain" />
                    ) : (
                      <span className="flex flex-col items-center gap-1 text-[12px] text-[#6B7280] font-['Poppins',sans-serif] text-center px-2">
                        <Upload size={18} />
                        {field === 'imageEn' ? 'Upload image (max 5MB)' : 'Optional. EN image is used if empty'}
                      </span>
                    )}
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => readImage(e.target.files?.[0], (d) => set({ [field]: d }))} />
                  </label>
                  {form[field] && (
                    <button type="button" onClick={() => set({ [field]: '' })} className="mt-1 text-[12px] text-red-500 font-['Poppins',sans-serif]">
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          <div>
            <span className={labelCls}>Icon <span className="text-red-500">*</span></span>
            <div className="flex items-center gap-3">
              <OptionIcon icon={form.icon} size={56} />
              <button
                type="button"
                onClick={() => setShowIcons((v) => !v)}
                aria-expanded={showIcons}
                className="flex items-center gap-2 px-4 py-2.5 border border-gray-200 rounded-lg text-[14px] font-medium text-[#16274D] hover:bg-gray-50 font-['Poppins',sans-serif]"
              >
                <ImagePlus size={16} /> Change Icon
              </button>
            </div>
            {showIcons && (
              <div className="mt-3 p-3 border border-gray-200 rounded-xl">
                <div className="grid grid-cols-6 gap-2">
                  {Object.entries(PRESET_ICONS).map(([key, def]) => (
                    <button
                      key={key}
                      type="button"
                      title={def.label}
                      aria-label={def.label}
                      aria-pressed={form.icon === `preset:${key}`}
                      onClick={() => { iconTouched.current = true; set({ icon: `preset:${key}` }); }}
                      className={`p-1.5 rounded-xl border-2 flex justify-center ${
                        form.icon === `preset:${key}` ? 'border-[#4EBEE3]' : 'border-transparent hover:border-gray-200'
                      }`}
                    >
                      <OptionIcon icon={`preset:${key}`} size={36} />
                    </button>
                  ))}
                </div>
                <label className="mt-3 flex items-center justify-center gap-2 px-3 py-2 border border-dashed border-gray-300 rounded-lg text-[13px] text-[#16274D] cursor-pointer hover:border-[#4EBEE3] font-['Poppins',sans-serif]">
                  <Upload size={15} /> Upload your own icon
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => readImage(e.target.files?.[0], (d) => { iconTouched.current = true; set({ icon: d }); })}
                  />
                </label>
              </div>
            )}
          </div>

          <div>
            <span className={labelCls}>Status</span>
            <label className="inline-flex items-center gap-3 cursor-pointer">
              <button
                type="button"
                role="switch"
                aria-checked={form.status === 'Active'}
                onClick={() => set({ status: form.status === 'Active' ? 'Inactive' : 'Active' })}
                className={`w-11 h-6 rounded-full transition-colors relative ${form.status === 'Active' ? 'bg-[#14B8A6]' : 'bg-gray-300'}`}
              >
                <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${form.status === 'Active' ? 'translate-x-5' : ''}`} />
              </button>
              <span className="text-[14px] text-[#16274D] font-['Poppins',sans-serif]">{form.status}</span>
            </label>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-gray-200 grid grid-cols-2 gap-3 shrink-0">
          <button onClick={onClose} className="py-2.5 border border-gray-300 rounded-lg text-[14px] font-semibold text-[#16274D] hover:bg-gray-50 font-['Poppins',sans-serif]">
            Cancel
          </button>
          <button onClick={submit} className="py-2.5 bg-[#16274D] hover:bg-[#0f1c38] text-white rounded-lg text-[14px] font-semibold font-['Poppins',sans-serif]">
            {editing ? 'Save' : 'Add'}
          </button>
        </div>
      </div>
    </div>
  );
}
