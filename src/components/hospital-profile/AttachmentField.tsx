import { useRef, useState } from 'react';
import { Image as ImageIcon, Film, Video, Link2, FileText, Upload, X, Check, Loader2 } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import type { Attachment, AttachmentKind, AttachmentRef } from '../../services/hospitalProfileService';
import { cx } from '../caresuite/careSuiteAtoms';
import InfoTip from '../caresuite/InfoTip';

type Choice = AttachmentKind;
const CHOICES: { id: Choice; label: string; icon: typeof ImageIcon; hint: string }[] = [
  { id: 'image', label: 'Image', icon: ImageIcon, hint: 'Text plus an image' },
  { id: 'video', label: 'Video', icon: Film, hint: 'Text plus a video: upload an MP4 or paste a video or YouTube link' },
  { id: 'stream', label: 'Stream link', icon: Video, hint: 'Text plus a video stream link' },
  { id: 'link', label: 'External link', icon: Link2, hint: 'Text plus a web link' },
  { id: 'pdf', label: 'PDF upload', icon: FileText, hint: 'Text plus a PDF document' },
];

// localStorage in this demo holds a few MB in total; a backend removes this limit
const MAX_BYTES: Partial<Record<AttachmentKind, number>> = { image: 1.5 * 1024 * 1024, pdf: 2 * 1024 * 1024 };
const URL_RULES: Partial<Record<AttachmentKind, RegExp>> = { link: /^https?:\/\/[^\s.]+\.[^\s]+$/i, stream: /^(https?|rtsp|rtmp):\/\/\S+$/i, video: /^https:\/\/\S+$/i };
// Videos go straight to public storage (too big for this browser's storage)
const MAX_VIDEO = 100 * 1024 * 1024;

export const attachmentProblem = (a: Attachment | null): string | null => {
  if (!a) return null;
  const check = (r: AttachmentRef | undefined, where: string) => {
    if (!r?.url) return a.kind === 'image' || a.kind === 'pdf' ? `Upload the ${where}${a.kind === 'pdf' ? 'PDF' : 'image'}.` : a.kind === 'video' ? `Upload the ${where}video or paste its link.` : `Enter the ${where}link.`;
    const rule = URL_RULES[a.kind];
    if (rule && !rule.test(r.url)) return a.kind === 'video' ? `The ${where}video link must start with https://.` : a.kind === 'stream' ? `The ${where}stream link must start with https://, rtsp:// or rtmp://.` : `The ${where}link must be a web address starting with http:// or https://.`;
    return null;
  };
  return check(a.en, '') ?? (a.ar ? check(a.ar, 'Arabic ') : null);
};

function FileSlot({ kind, value, onChange, label }: { kind: 'image' | 'pdf'; value?: AttachmentRef; onChange: (r: AttachmentRef | undefined) => void; label: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const pick = (file: File) => {
    const okType = kind === 'pdf' ? file.type === 'application/pdf' || /\.pdf$/i.test(file.name) : file.type.startsWith('image/');
    if (!okType) return toast.error(kind === 'pdf' ? 'Choose a PDF file.' : 'Choose an image file.');
    const max = MAX_BYTES[kind]!;
    if (file.size > max) return toast.error(`The file is ${(file.size / 1048576).toFixed(1)} MB. This demo keeps files up to ${(max / 1048576).toFixed(1)} MB.`);
    const r = new FileReader();
    r.onloadend = () => onChange({ url: r.result as string, name: file.name });
    r.readAsDataURL(file);
  };
  return (
    <div>
      <input ref={ref} type="file" className="hidden" accept={kind === 'pdf' ? 'application/pdf,.pdf' : 'image/*'} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) pick(f); }} />
      {value?.url ? (
        <div className="flex items-center gap-3 rounded-[10px] border border-[#cfe9f3] bg-[#f3fafd] p-2.5">
          {kind === 'image' ? (
            <img src={value.url} alt="" className="w-14 h-14 rounded-lg object-cover bg-white border border-[#e7e9f0]" />
          ) : (
            <span className="w-14 h-14 rounded-lg bg-white border border-[#e7e9f0] flex items-center justify-center text-[#16274D]"><FileText size={24} /></span>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-[13.5px] font-medium text-[#16274D] truncate">{value.name || (kind === 'pdf' ? 'Current PDF' : 'Current image')}</div>
            <div className="text-[12px] text-[#5d6678]">{label}</div>
          </div>
          <button type="button" onClick={() => ref.current?.click()} className="h-8 px-3 rounded-lg text-[12.5px] font-medium text-[#1d7da3] hover:bg-[#e3f4fa] cursor-pointer">Replace</button>
          <button type="button" onClick={() => onChange(undefined)} className="w-8 h-8 rounded-lg flex items-center justify-center text-[#5d6678] hover:bg-[#e3f4fa] cursor-pointer" title="Remove" aria-label="Remove file"><X size={16} /></button>
        </div>
      ) : (
        <button type="button" onClick={() => ref.current?.click()} className="w-full flex items-center justify-center gap-2 h-[72px] rounded-[10px] border-2 border-dashed border-[#d6dae6] text-[13.5px] text-[#5d6678] hover:border-[#4EBEE3] hover:text-[#1d7da3] transition-colors cursor-pointer">
          <Upload size={17} /> Upload {kind === 'pdf' ? 'a PDF' : 'an image'} <span className="text-[#9099ab]">· {label}</span>
        </button>
      )}
      {kind === 'image' && <div className="text-[12px] text-[#9099ab] mt-1">Recommended: 1000×1000 px · PNG or JPG</div>}
    </div>
  );
}

/** A video: an uploaded MP4 (kept in public storage) or a link to a video file or YouTube. */
function VideoSlot({ value, onChange, label, id }: { value?: AttachmentRef; onChange: (r: AttachmentRef | undefined) => void; label: string; id: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (file: File) => {
    if (!file.type.startsWith('video/')) return toast.error('Choose a video file (MP4).');
    if (file.size > MAX_VIDEO) return toast.error(`The video is ${(file.size / 1048576).toFixed(0)} MB. Upload up to 100 MB, or paste a link.`);
    setBusy(true);
    try {
      // loaded on use: publish.ts and the moments store import each other
      const { uploadFile } = await import('../../moments/publish');
      const url = await uploadFile(file);
      onChange({ url, name: file.name });
    } catch {
      toast.error('The video could not be uploaded', { description: 'Sign in and try again, or paste a link to the video.' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-2">
      <input ref={ref} type="file" className="hidden" accept="video/mp4,video/webm,video/*" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) pick(f); }} />
      <UrlSlot id={id} kind="video" value={value} onChange={onChange} label={label} />
      <button type="button" disabled={busy} onClick={() => ref.current?.click()} className="inline-flex items-center gap-2 h-8 px-3 rounded-lg text-[12.5px] font-medium text-[#1d7da3] hover:bg-[#e3f4fa] cursor-pointer disabled:opacity-60 disabled:cursor-wait">
        {busy ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />} {busy ? 'Uploading…' : value?.name ? `Replace video (${value.name})` : 'Upload a video (MP4)'}
      </button>
    </div>
  );
}

function UrlSlot({ kind, value, onChange, label, id }: { kind: 'stream' | 'link' | 'video'; value?: AttachmentRef; onChange: (r: AttachmentRef | undefined) => void; label: string; id: string }) {
  const v = value?.url ?? '';
  const bad = !!v && !URL_RULES[kind]!.test(v);
  return (
    <div>
      <label htmlFor={id} className="block text-[12.5px] text-[#5d6678] mb-1">{label}</label>
      <input
        id={id}
        value={v}
        onChange={(e) => onChange(e.target.value.trim() ? { url: e.target.value.trim() } : undefined)}
        placeholder={kind === 'stream' ? 'https://… or rtsp://…' : kind === 'video' ? 'https://…/video.mp4 or a YouTube link' : 'https://…'}
        dir="ltr"
        className={cx('w-full h-[40px] px-3 border rounded-[10px] outline-none transition-colors text-[13.5px]', bad ? 'border-[#EF4444] focus:border-[#EF4444]' : 'border-[#d6dae6] focus:border-[#4EBEE3]')}
      />
      {bad && <div className="text-[12px] text-[#c0392b] mt-1">{kind === 'stream' ? 'Use a link starting with https://, rtsp:// or rtmp://.' : kind === 'video' ? 'Use a link starting with https://.' : 'Use a web address starting with http:// or https://.'}</div>}
    </div>
  );
}

/** Content type (required, as in production) plus its file or link, with an optional Arabic version. */
export default function AttachmentField({ value, onChange }: { value: Attachment | null; onChange: (a: Attachment | null) => void }) {
  const choice: Choice | null = value?.kind ?? null;
  const setChoice = (c: Choice) => {
    if (c === choice) return;
    // switching type starts that type fresh (files and links of another type don't carry over)
    onChange({ kind: c, en: { url: '' } });
  };
  const kind = value?.kind;
  const hasAr = !!value?.ar;

  return (
    <div className="space-y-3">
      <div>
        <span className="inline-flex items-center gap-1.5 text-[13px] text-[#5d6678] mb-1.5">
          Content type <span className="text-[#EF4444]">*</span> <InfoTip text="Choose one: image, video, stream link, external link or PDF upload. The other fields are cleared when you change type." />
        </span>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(104px,1fr))] gap-2" role="radiogroup" aria-label="Content type">
          {CHOICES.map(({ id, label, icon: Icon, hint }) => {
            const on = choice === id;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={on}
                title={hint}
                onClick={() => setChoice(id)}
                className={cx(
                  'relative flex flex-col items-center justify-center gap-1 h-[64px] rounded-[10px] border text-[12.5px] font-medium transition-colors cursor-pointer',
                  on ? 'border-[#4EBEE3] bg-[#eaf7fc] text-[#16274D]' : 'border-[#d6dae6] text-[#5d6678] hover:border-[#9099ab]',
                )}
              >
                <Icon size={18} />
                {label}
                {on && <Check size={13} className="absolute top-1.5 right-1.5 text-[#4EBEE3]" />}
              </button>
            );
          })}
        </div>
      </div>

      {kind && (
        <div className="space-y-2.5">
          {kind === 'image' || kind === 'pdf' ? (
            <FileSlot kind={kind} value={value!.en?.url ? value!.en : undefined} onChange={(r) => onChange({ ...value!, en: r ?? { url: '' } })} label={hasAr ? 'English' : 'Used for English and Arabic'} />
          ) : kind === 'video' ? (
            <VideoSlot id="att-en" value={value!.en} onChange={(r) => onChange({ ...value!, en: r ?? { url: '' } })} label={hasAr ? 'English video' : 'Video link (used for English and Arabic)'} />
          ) : (
            <UrlSlot id="att-en" kind={kind} value={value!.en} onChange={(r) => onChange({ ...value!, en: r ?? { url: '' } })} label={hasAr ? 'English link' : 'Link (used for English and Arabic)'} />
          )}
          <label className="flex items-center gap-2 text-[13px] text-[#16274D] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={hasAr}
              onChange={(e) => {
                const { ar: _drop, ...rest } = value!;
                onChange(e.target.checked ? { ...rest, ar: { url: '' } } : rest);
              }}
              className="w-4 h-4 rounded border-2 border-gray-300 text-[#4EBEE3] cursor-pointer"
            />
            Use a different {kind === 'pdf' ? 'PDF' : kind === 'image' ? 'image' : kind === 'video' ? 'video' : 'link'} for Arabic
          </label>
          {hasAr &&
            (kind === 'image' || kind === 'pdf' ? (
              <FileSlot kind={kind} value={value!.ar?.url ? value!.ar : undefined} onChange={(r) => onChange({ ...value!, ar: r ?? { url: '' } })} label="Arabic" />
            ) : kind === 'video' ? (
              <VideoSlot id="att-ar" value={value!.ar} onChange={(r) => onChange({ ...value!, ar: r ?? { url: '' } })} label="Arabic video" />
            ) : (
              <UrlSlot id="att-ar" kind={kind} value={value!.ar} onChange={(r) => onChange({ ...value!, ar: r ?? { url: '' } })} label="Arabic link" />
            ))}
        </div>
      )}
    </div>
  );
}
