/**
 * Wallpapers and Screen saver moments: a list of images, each with a start and an end.
 * Either end is a clock time, or a prayer or sunrise, which follows that day's time.
 */
import { useRef, useState } from 'react';
import { ImagePlus, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { DAY_TIMES } from './catalog';
import { Field, Segmented, Select, TriInput, cx, inputCls, shrink } from './fields';
import { GREETING_PARAMS, greetingAt } from './greetings';
import { Fit, SCREEN_H, SCREEN_W, fontFor } from './MomentCard';
import { uploadMedia } from './publish';
import { ampm, daySpans, h12, slotMinutes } from './resolve';
import type { ImageSlot, Lang, Layout } from './types';

const CLOCK = 'time';
const WHEN = [{ value: CLOCK, label: 'Time' }, ...DAY_TIMES.map(p => ({ value: p.key, label: p.name.en }))];
const isClock = (v: string) => /^\d/.test(v);

/** A clock time, a prayer or sunrise. */
function When({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-[38px] shrink-0 text-[12px] font-medium text-[#6B7280]">{label}</span>
      <div className="w-[120px]"><Select value={isClock(value) ? CLOCK : value} options={WHEN}
        onChange={v => onChange(v === CLOCK ? DAY_TIMES.find(p => p.key === value)?.at ?? '06:00' : v)} /></div>
      {isClock(value) && <input type="time" aria-label={`${label} time`} className={cx(inputCls, 'max-w-[130px]')} value={value} onChange={e => e.target.value && onChange(e.target.value)} />}
    </div>
  );
}

export const newSlot = (start = '06:00', end = '18:00'): ImageSlot => ({ id: `s-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, image: '', start, end });

/** What stops these images from being saved, or null. */
export function slotsError(slots: ImageSlot[] | undefined): string | null {
  if (!slots?.length) return 'Add at least one image.';
  if (slots.some(s => !s.image)) return 'Upload an image for every row.';
  if (slots.some(s => s.start === s.end)) return 'The start and end of an image must be different.';
  return null;
}

/** words: each image can carry a greeting and a line under it; the boxes open on the selected image. minute: a slot's time that day. */
export function TimedImagesField({ value, onChange, selected, onSelect, words, minute = slotMinutes }: {
  value: ImageSlot[]; onChange: (v: ImageSlot[]) => void; selected?: string; onSelect?: (id: string) => void; words?: boolean; minute?: (v: string) => number;
}) {
  const open = value.some(s => s.id === selected) ? selected : value[0]?.id;
  const [busy, setBusy] = useState<string | null>(null);
  // An upload ends later: it must land on the rows as they are then.
  const latest = useRef(value);
  latest.current = value;
  const patch = (id: string, p: Partial<ImageSlot>) => onChange(latest.current.map(s => (s.id === id ? { ...s, ...p } : s)));
  const pick = async (id: string, f: File) => {
    setBusy(id);
    try { patch(id, { image: await uploadMedia(await shrink(f, 1920, 600 * 1024)) }); }
    catch { toast.error('Could not upload that image'); }
    finally { setBusy(null); }
  };
  const add = () => {
    const last = value[value.length - 1];
    const s = last ? newSlot(last.end, last.start) : newSlot();
    onChange([...value, s]); onSelect?.(s.id);
  };
  return (
    <div className="space-y-3">
      {value.map(s => (
        <div key={s.id} onClick={() => onSelect?.(s.id)}
          className={cx('rounded-lg border-2 p-3', open === s.id && value.length > 1 ? 'border-[#4EBEE3]' : 'border-gray-200')}>
          <div className="flex items-center gap-4">
          <label title={s.image ? 'Change image' : 'Upload image'}
            className={cx('w-[144px] h-[81px] shrink-0 rounded-lg overflow-hidden cursor-pointer flex items-center justify-center bg-gray-50 text-[12px] text-[#6B7280]', s.image ? 'border border-gray-200' : 'border-2 border-dashed border-gray-300 hover:border-[#4EBEE3]')}>
            {busy === s.id ? 'Uploading…' : s.image ? <img src={s.image} alt="" className="w-full h-full object-cover" /> : <ImagePlus size={20} className="text-gray-400" />}
            <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" disabled={!!busy}
              onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void pick(s.id, f); }} />
          </label>
          <div className="flex-1 min-w-0 space-y-2">
            <When label="Start" value={s.start} onChange={start => patch(s.id, { start })} />
            <When label="End" value={s.end} onChange={end => patch(s.id, { end })} />
          </div>
          <button type="button" title="Remove image" onClick={e => { e.stopPropagation(); onChange(value.filter(x => x.id !== s.id)); }} className="p-1.5 rounded-lg hover:bg-red-50 text-red-500"><Trash2 size={15} /></button>
          </div>
          {words && (() => {
            const usual = greetingAt(minute(s.start), minute);
            if (open !== s.id) return <div className={cx('mt-2 text-[12px] truncate cursor-pointer', s.title?.en || s.title?.ar ? 'text-[#16274D]' : 'text-[#9099ab]')}>{s.title?.en || s.title?.ar || usual.title.en}</div>;
            return (
              <div className="mt-3 space-y-3" title="Left empty, screens show the usual message for the time of day.">
                <Field label="Message (optional)"><TriInput value={s.title ?? {}} placeholder={usual.title} only={GREETING_PARAMS} max={60} onChange={title => patch(s.id, { title })} /></Field>
                <Field label="Second line (optional)"><TriInput value={s.subtitle ?? {}} placeholder={usual.subtitle} only={GREETING_PARAMS} max={90} onChange={subtitle => patch(s.id, { subtitle })} /></Field>
              </div>
            );
          })()}
        </div>
      ))}
      <button type="button" disabled={!!busy} onClick={add}
        className="inline-flex items-center gap-1.5 h-[34px] px-3 rounded-lg border-2 border-dashed border-[#4EBEE3] text-[#4EBEE3] text-[12.5px] font-medium hover:bg-[#4EBEE3]/5 disabled:opacity-50">
        <Plus size={14} />Add image
      </button>
    </div>
  );
}

const clock = (n: number) => { const v = `${String(Math.floor(n / 60) % 24).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`; return `${h12(v)} ${ampm(v, 'en')}`; };
const HATCH = 'repeating-linear-gradient(45deg,#E5E7EB 0 4px,#F8FAFC 4px 8px)';

/** The 24 hours in one strip: which image shows when, striped where there is none. minute: a slot's time that day. */
export function DayTimeline({ slots, minute = slotMinutes, selected, onSelect, mini }: {
  slots: ImageSlot[]; minute?: (v: string) => number; selected?: string; onSelect?: (id: string) => void; mini?: boolean;
}) {
  const spans = daySpans(slots, minute);
  const pct = (n: number) => `${(n / 1440) * 100}%`;
  return (
    <div aria-label="Images through the day" className={mini ? 'w-[150px] mx-auto' : 'w-full'}>
      <div className={cx('relative rounded-md overflow-hidden border border-gray-200', mini ? 'h-[22px]' : 'h-[34px]')}>
        {spans.map(s => (
          <div key={s.from} title={`${clock(s.from)} – ${clock(s.to)}${s.slot ? '' : ' · no image'}`} onClick={() => s.slot && onSelect?.(s.slot.id)}
            className={cx('absolute inset-y-0 border-r border-white last:border-r-0', onSelect && s.slot && 'cursor-pointer')}
            style={{ left: pct(s.from), width: pct(s.to - s.from), ...(s.slot?.image ? { backgroundImage: `url("${s.slot.image}")`, backgroundSize: 'cover', backgroundPosition: 'center' } : { background: s.slot ? '#CBD5E1' : HATCH }) }}>
            {!mini && s.slot && s.slot.id === selected && slots.length > 1 && <span className="absolute inset-0 border-2 border-[#4EBEE3]" />}
          </div>
        ))}
      </div>
      {!mini && (
        <div className="relative h-[30px] mt-1 text-[10px] leading-[13px] text-[#6B7280]">
          {DAY_TIMES.map(p => { const at = minute(p.key); return (
            <span key={p.key} className="absolute text-center whitespace-nowrap" style={{ left: pct(at), transform: `translateX(${{ fajr: -64, sunrise: -36, maghrib: -64 }[p.key] ?? -50}%)` }} title={clock(at)}><span className="font-medium text-[#16274D]">{p.name.en}</span><br />{clock(at).split(' ')[0]}</span>
          ); })}
        </div>
      )}
    </div>
  );
}

/** The chosen image on a full screen at the time it starts, with the clock and, for backgrounds and wallpapers, its message. */
export function TimedImagesPreview({ slots, layout, selected, showClock = true, minute = slotMinutes }: { slots: ImageSlot[]; layout: Layout; selected?: string; showClock?: boolean; minute?: (v: string) => number }) {
  const [lang, setLang] = useState<Lang>('en');
  const s = slots.find(x => x.id === selected) ?? slots[0];
  const min = s ? minute(s.start) : 600;
  const at = `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
  const saver = layout === 'screen-saver';
  const words = s && !saver;
  const usual = greetingAt(min, minute);
  const ar = lang === 'ar';
  const say = (v: ImageSlot['title'], d: ImageSlot['title']) => (v?.[lang]?.trim() || d?.[lang] || '').replace(/\{(patientName|firstName)\}/g, ar ? 'نورة' : 'Noura').replace(/\{room\}/g, '412');
  const screen = (
    <Fit w={SCREEN_W} h={SCREEN_H} className="rounded-xl overflow-hidden shadow-lg ring-1 ring-black/10">
      <div style={{ width: SCREEN_W, height: SCREEN_H, position: 'relative', overflow: 'hidden', background: '#1b2433', color: '#fff', fontFamily: fontFor('en') }}>
        {s?.image
          ? <img src={s.image} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
          : <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><ImagePlus size={120} color="rgba(255,255,255,.3)" /></div>}
        {(showClock || !saver) && (
          <div style={{ position: 'absolute', textShadow: '0 2px 18px rgba(0,0,0,.55)', ...(saver ? { inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' } : { top: 56, right: 80 }) }}>
            <span style={{ fontSize: saver ? 220 : 96, fontWeight: saver ? 300 : 600, lineHeight: 1 }}>{h12(at)} <span style={{ fontSize: saver ? 48 : 40 }}>{ampm(at, 'en')}</span></span>
          </div>
        )}
        {words && s.image && (
          <div dir={ar ? 'rtl' : 'ltr'} style={{ position: 'absolute', inset: 0, fontFamily: fontFor(lang), textAlign: 'start', background: `linear-gradient(to ${ar ? 'left' : 'right'}, rgba(4,8,10,.62) 0%, rgba(4,8,10,.2) 50%, rgba(4,8,10,0) 75%)` }}>
            <div style={{ position: 'absolute', top: 330, insetInlineStart: 96, width: 860, textShadow: '0 2px 18px rgba(0,0,0,.5)' }}>
              <div style={{ fontSize: 66, lineHeight: '84px', fontWeight: 700 }}>{say(s.title, usual.title)}</div>
              <div style={{ fontSize: 32, lineHeight: '46px', marginTop: 18, opacity: 0.92 }}>{say(s.subtitle, usual.subtitle)}</div>
            </div>
          </div>
        )}
      </div>
    </Fit>
  );
  if (!words) return screen;
  return (
    <div className="space-y-3">
      <Segmented value={lang} onChange={v => setLang(v as Lang)} options={[{ value: 'en', label: 'English' }, { value: 'ar', label: 'Arabic' }]} />
      {screen}
    </div>
  );
}
