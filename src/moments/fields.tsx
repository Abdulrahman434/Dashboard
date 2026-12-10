/** Form controls and the live preview panel shared by the Moments Creator (admin) and Moments (hospital). */
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Check,ChevronDown, ImagePlus, Link2, X } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { CARD_H, CARD_W, Fit, MomentCard } from './MomentCard';
import { ScreenPreview } from './ScreenPreview';
import { PACKAGE_PREFIX, localPackages, packageName } from './packages';
import { CTA_KINDS, CTA_TYPES, OPEN_NOW, SERVICES, TOKENS, allParams, normalizeCta, type Param } from './catalog';
import { useMomentsDb } from './store';
import type { Cta, CtaType, CardType, Lang, LiveContext, Moment, Platform, Tri } from './types';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
export const inputCls = "w-full h-[38px] px-3 border-2 border-gray-200 rounded-lg text-[13.5px] text-[#16274D] font-['Poppins',sans-serif] focus:outline-none focus:border-[#4EBEE3] bg-white disabled:bg-gray-50 disabled:text-gray-400";

export function Field({ label, children, hint, className }: { label: string; children: ReactNode; hint?: string; className?: string }) {
  return (
    <label className={cx('block', className)}>
      <span className="block text-[12.5px] font-medium text-[#16274D] mb-1.5">{label}</span>
      {children}
      {hint && <span className="block text-[11.5px] text-[#6B7280] mt-1">{hint}</span>}
    </label>
  );
}

/** A titled box. Click the title to collapse or expand it. */
/** Checkbox with a clear grey border when off, filled cyan when on. */
export function BoxCheck({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <span className="relative inline-flex w-[18px] h-[18px] shrink-0">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)}
        className="peer appearance-none w-[18px] h-[18px] rounded border-2 border-gray-400 bg-white checked:bg-[#4EBEE3] checked:border-[#4EBEE3] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/30" />
      <Check size={13} strokeWidth={3} className="pointer-events-none absolute inset-0 m-auto text-white hidden peer-checked:block" />
    </span>
  );
}

export function Section({ title, children, right, defaultOpen = true }: { title: string; children: ReactNode; right?: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={cx('border border-gray-200 rounded-xl p-4 bg-white', open && 'space-y-3')}>
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="flex-1 flex items-center gap-1.5 text-start">
          <ChevronDown size={16} className={cx('text-[#6B7280] transition-transform', !open && '-rotate-90')} />
          <h4 className="text-[14px] font-semibold text-[#16274D]">{title}</h4>
        </button>
        {open && right}
      </div>
      {open && children}
    </section>
  );
}

const LANGS: { k: Lang; tag: string; rtl: boolean }[] = [{ k: 'en', tag: 'EN', rtl: false }, { k: 'ar', tag: 'AR', rtl: true }];

/** English / Arabic text. Empty placeholders show the default that applies. */
export function TriInput({ value, onChange, placeholder, multiline, disabled, required }: {
  value: Partial<Tri>; onChange: (v: Partial<Tri>) => void; placeholder?: Partial<Tri>; multiline?: boolean; disabled?: boolean; required?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      {LANGS.map(({ k, tag, rtl }) => {
        const common = {
          value: value[k] ?? '', disabled, dir: rtl ? 'rtl' : 'ltr',
          placeholder: placeholder?.[k] || (k === 'ur' ? 'Optional' : required ? 'Required' : ''),
          onChange: (e: any) => onChange({ ...value, [k]: e.target.value }),
        };
        return (
          <div key={k} className="flex items-start gap-2">
            <span className="w-8 shrink-0 mt-[9px] text-[11px] font-semibold text-[#6B7280]">{tag}</span>
            <ParamInput multiline={multiline} value={common.value} disabled={disabled} dir={common.dir} placeholder={common.placeholder}
              onChange={v => onChange({ ...value, [k]: v })} />
          </div>
        );
      })}
    </div>
  );
}

export function Chips<T extends string | number>({ options, value, onChange, disabled }: {
  options: { value: T; label: string; disabled?: boolean; title?: string }[]; value: T[]; onChange: (v: T[]) => void; disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map(o => {
        const on = value.includes(o.value);
        const off = disabled || o.disabled;
        return (
          <button key={String(o.value)} type="button" disabled={off} title={o.title}
            onClick={() => onChange(on ? value.filter(x => x !== o.value) : [...value, o.value])}
            className={cx('h-[32px] px-3 rounded-lg text-[12.5px] font-medium border-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed',
              on ? 'border-[#4EBEE3] bg-[#4EBEE3]/10 text-[#1E6F8C]' : 'border-gray-200 bg-white text-[#16274D] hover:border-[#4EBEE3]/60')}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange, size = 'md' }: {
  options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; size?: 'sm' | 'md';
}) {
  return (
    <div className="inline-flex p-0.5 bg-gray-100 rounded-lg">
      {options.map(o => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)}
          className={cx('rounded-md font-medium transition-colors', size === 'sm' ? 'h-[26px] px-2.5 text-[12px]' : 'h-[32px] px-3.5 text-[13px]',
            o.value === value ? 'bg-white text-[#16274D] shadow-sm' : 'text-[#6B7280] hover:text-[#16274D]')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Select<T extends string>({ value, onChange, options, disabled }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; disabled?: boolean }) {
  return (
    <select value={value} disabled={disabled} onChange={e => onChange(e.target.value as T)} className={inputCls}>
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

function shrink(file: File, maxDim = 1400, maxBytes = 400 * 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = reject;
    r.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const s = Math.min(1, maxDim / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        const ctx = c.getContext('2d'); if (!ctx) return resolve(String(r.result));
        ctx.drawImage(img, 0, 0, c.width, c.height);
        let q = 0.85; let out = c.toDataURL('image/jpeg', q);
        while (out.length * 0.75 > maxBytes && q > 0.4) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
        resolve(out);
      };
      img.src = String(r.result);
    };
    r.readAsDataURL(file);
  });
}

/** Upload an image (PNG/JPG/WebP) or paste a URL. Empty = default. */
export function ImageField({ value, onChange, fallback, disabled }: { value: string; onChange: (v: string) => void; fallback?: string; disabled?: boolean }) {
  const [url, setUrl] = useState(false);
  const shown = value || fallback || '';
  return (
    <div className="flex items-center gap-3">
      <div className="w-[120px] h-[68px] rounded-lg bg-gray-100 border border-gray-200 overflow-hidden shrink-0 flex items-center justify-center text-gray-400">
        {shown ? <img src={shown} alt="" className="w-full h-full object-cover" /> : <ImagePlus size={20} />}
      </div>
      <div className="flex-1 min-w-0 space-y-1.5">
        {url ? (
          <input autoFocus className={inputCls} placeholder="https://…" defaultValue={value.startsWith('http') ? value : ''} disabled={disabled}
            onBlur={e => { const v = e.target.value.trim(); if (v && !/^https?:\/\//.test(v)) toast.error('Use an http:// or https:// address'); else if (v) onChange(v); setUrl(false); }}
            onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setUrl(false); }} />
        ) : (
          <div className="flex items-center gap-2 flex-wrap">
            <label className={cx('inline-flex items-center gap-1.5 h-[32px] px-3 rounded-lg border-2 border-[#4EBEE3] text-[#4EBEE3] text-[12.5px] font-medium cursor-pointer hover:bg-[#4EBEE3]/5', disabled && 'opacity-40 pointer-events-none')}>
              <ImagePlus size={14} />Upload
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={async e => {
                const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
                try { onChange(await shrink(f)); } catch { toast.error('Could not read that image'); }
              }} />
            </label>
            <button type="button" disabled={disabled} onClick={() => setUrl(true)} className="inline-flex items-center gap-1.5 h-[32px] px-3 rounded-lg border-2 border-gray-200 text-[#16274D] text-[12.5px] font-medium hover:border-[#4EBEE3]/60 disabled:opacity-40">
              <Link2 size={14} />URL
            </button>
            {value && !disabled && (
              <button type="button" onClick={() => onChange('')} className="inline-flex items-center gap-1 h-[32px] px-2 text-[12.5px] text-[#6B7280] hover:text-red-500">
                <X size={14} />{fallback ? 'Use default' : 'Remove'}
              </button>
            )}
          </div>
        )}
        <span className="block text-[11.5px] text-[#6B7280]">PNG, JPG or WebP · 1350 × 760 px</span>
      </div>
    </div>
  );
}

/** Tokens filled on the screen from live hospital data. Click to copy. */
export function Tokens() {
  return <span className="text-[11.5px] text-[#6B7280]">Type <span className="font-mono">{'{'}</span> to add a value</span>;
}

export const BRANDS = ['#E21F26', '#4EBEE3', '#0E7C66', '#16274D', '#8A5CF6'];
export function useBrand(): [string, (b: string) => void] {
  const [b, setB] = useState(() => localStorage.getItem('careinn-moments-brand') || BRANDS[0]);
  return [b, (v: string) => { setB(v); localStorage.setItem('careinn-moments-brand', v); }];
}

function identityColors(): { primary: string; accent: string } {
  try { const v = JSON.parse(localStorage.getItem('careinn-identity-settings') || '{}'); return { primary: v.primaryColor || '#16274D', accent: v.secondaryColor || '#4EBEE3' }; }
  catch { return { primary: '#16274D', accent: '#4EBEE3' }; }
}
/** A card's colour on the hospital's screens: brand (default) and accent come from Identity settings; anything else is a set colour. */
export function momentColor(choice?: string | null): string {
  const id = identityColors();
  if (!choice || choice === 'brand') return id.primary;
  if (choice === 'accent') return id.accent;
  return choice;
}
const OTHER_COLORS = ['#E21F26', '#0E7C66', '#8A5CF6', '#F59E0B'];
/** Brand (default) · Accent · a few others · Custom. */
export function CardColorPicker({ value, onChange }: { value?: string; onChange: (v: string) => void }) {
  const v = value || 'brand';
  const id = identityColors();
  const isCustom = v !== 'brand' && v !== 'accent' && !OTHER_COLORS.includes(v);
  const dot = (key: string, color: string, label: string) => (
    <button key={key} type="button" title={label} aria-label={label} onClick={() => onChange(key)}
      className={cx('inline-flex items-center gap-1.5 h-[30px] px-2 rounded-lg border-2 text-[12px] font-medium', v === key ? 'border-[#4EBEE3] text-[#16274D]' : 'border-gray-200 text-[#6B7280]')}>
      <span className="w-4 h-4 rounded-full ring-1 ring-black/10" style={{ background: color }} />{label}
    </button>
  );
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {dot('brand', id.primary, 'Brand')}
      {dot('accent', id.accent, 'Accent')}
      {OTHER_COLORS.map(c => (
        <button key={c} type="button" title={c} aria-label={`Colour ${c}`} onClick={() => onChange(c)}
          className={cx('w-[30px] h-[30px] rounded-lg border-2 flex items-center justify-center', v === c ? 'border-[#4EBEE3]' : 'border-gray-200')}>
          <span className="w-4 h-4 rounded-full ring-1 ring-black/10" style={{ background: c }} />
        </button>
      ))}
      <label title="Custom colour" className={cx('inline-flex items-center gap-1.5 h-[30px] px-2 rounded-lg border-2 text-[12px] font-medium cursor-pointer', isCustom ? 'border-[#4EBEE3] text-[#16274D]' : 'border-gray-200 text-[#6B7280]')}>
        <input type="color" className="w-4 h-4 rounded-full border-0 p-0 cursor-pointer" value={isCustom ? v : '#16274D'} onChange={e => onChange(e.target.value)} />Custom
      </label>
    </div>
  );
}

/** Language / screen / brand switches plus the card on the home screen or on its own. */
export function PreviewPanel({ type, moment, ctx, hospital, platforms, initialPlatform, color }: {
  type: CardType; moment?: Moment | null; ctx: LiveContext; hospital: string; platforms: Platform[]; initialPlatform?: Platform;
  /** The hospital's card colour. Given on the hospital pages; admin leaves it out and picks a sample colour. */
  color?: string;
}) {
  const [lang, setLang] = useState<Lang>('ar');
  const [platform, setPlatform] = useState<Platform>(initialPlatform && platforms.includes(initialPlatform) ? initialPlatform : platforms[0] ?? 'tv');
  const [view, setView] = useState<'screen' | 'card'>('screen');
  const [picked, setBrand] = useBrand();
  const brand = color ?? picked;
  const p = platforms.includes(platform) ? platform : platforms[0] ?? 'tv';
  const card = <MomentCard type={type} moment={moment} lang={lang} platform={p} brand={brand} ctx={ctx} />;
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <Segmented size="sm" value={lang} onChange={setLang} options={[{ value: 'en', label: 'EN' }, { value: 'ar', label: 'AR' }]} />
        <Segmented size="sm" value={p} onChange={setPlatform}
          options={(platforms.length ? platforms : ['tv' as Platform]).map(x => ({ value: x, label: x === 'tv' ? 'TV' : x[0].toUpperCase() + x.slice(1) }))} />
        <Segmented size="sm" value={view} onChange={setView} options={[{ value: 'screen', label: 'Screen' }, { value: 'card', label: 'Card' }]} />
        {!color && <div className="flex items-center gap-1 ms-auto" aria-label="Brand colour">
          {BRANDS.map(c => (
            <button key={c} type="button" title={`Brand ${c}`} onClick={() => setBrand(c)}
              className={cx('w-5 h-5 rounded-full ring-offset-1', brand === c ? 'ring-2 ring-[#16274D]' : 'ring-1 ring-black/10')} style={{ background: c }} />
          ))}
        </div>}
      </div>
      {view === 'screen'
        ? <ScreenPreview platform={p} lang={lang} brand={brand} ctx={ctx} hospital={hospital} card={card} />
        : <div className="rounded-xl bg-[#5E86B0] p-4"><Fit w={CARD_W} h={CARD_H}>{card}</Fit></div>}
    </div>
  );
}

/** One action editor for the Moments Creator and the hospital Moments page: off, or System / Service / Stream. */
export function CtaEditor({ value, onChange, placeholder }: { value: Cta; onChange: (c: Cta) => void; placeholder?: Tri }) {
  const c = normalizeCta(value);
  const svcLabel = (k: string): Tri => { const s = SERVICES.find(x => x.value === k); return { en: s?.label ?? '', ar: s?.label_ar ?? '', ur: '' }; };
  const on = c.type !== 'none';
  const setType = (type: CtaType) => {
    if (type === 'none') return onChange({ type, target: '', label: { en: '', ar: '', ur: '' } });
    if (type === 'screen') return onChange({ type, target: 'careme', label: svcLabel('careme') });
    onChange({ type, kind: CTA_KINDS[type][0].value, target: '', label: c.type === 'screen' || !c.label.en ? { ...OPEN_NOW } : c.label });
  };
  const kinds = c.type === 'service' || c.type === 'stream' ? CTA_KINDS[c.type] : [];
  const kind = kinds.find(k => k.value === c.kind) ?? kinds[0];
  return (
    <div className={cx('space-y-2', on && 'rounded-lg border-2 border-[#4EBEE3]/40 p-3')}>
      <label className="inline-flex items-center gap-2 cursor-pointer text-[13px] text-[#16274D]">
        <BoxCheck checked={on} onChange={v => setType(v ? 'screen' : 'none')} />
        Show an action button
      </label>
      {on && (
        <>
          <div className="flex items-center gap-2 flex-wrap">
            <Segmented value={c.type as Exclude<CtaType, 'none'>} onChange={setType} options={CTA_TYPES} />
            {c.type === 'screen' && (
              <div className="w-[200px]"><Select value={c.target} options={SERVICES}
                onChange={k => { const old = svcLabel(c.target); onChange({ ...c, target: k, label: !c.label.en || c.label.en === old.en ? svcLabel(k) : c.label }); }} /></div>
            )}
            {kind && <Segmented size="sm" value={kind.value} onChange={k => onChange({ ...c, kind: k, target: '' })} options={kinds} />}
          </div>
          {kind && kind.value === 'image' && <ImageField value={c.target} onChange={v => onChange({ ...c, target: v })} />}
          {kind && kind.value === 'video' && <VideoField value={c.target} onChange={v => onChange({ ...c, target: v })} />}
          {c.type === 'service' && kind && kind.value !== 'image' && (() => {
            const apps = savedServices(kind.value);
            const picked = apps.find(a => a.target === c.target);
            return (
              <div className="flex items-center gap-2 flex-wrap">
                <div className="w-[260px]"><Select value={picked ? picked.target : c.target ? '__other' : ''}
                  onChange={v => { if (v === '__other') return onChange({ ...c, target: picked ? '' : c.target }); const a = apps.find(x => x.target === v); onChange({ ...c, target: v, label: a && (!c.label.en || c.label.en === OPEN_NOW.en) ? { en: a.en, ar: a.ar, ur: '' } : c.label }); }}
                  options={[{ value: '', label: apps.length ? 'Pick a service…' : 'No services of this kind yet' }, ...apps.map(a => ({ value: a.target, label: a.en })), { value: '__other', label: 'Other (type it)' }]} /></div>
                {!picked && (c.target || !apps.length) ? <input className={cx(inputCls, 'w-[320px]')} placeholder={kind.placeholder} value={c.target} onChange={e => onChange({ ...c, target: e.target.value })} /> : null}
              </div>
            );
          })()}
          {c.type === 'stream' && kind && kind.placeholder && (
            <input className={cx(inputCls, 'w-[360px]')} placeholder={kind.placeholder} value={c.target} onChange={e => onChange({ ...c, target: e.target.value })} />
          )}
          <TriInput value={c.label} placeholder={placeholder} onChange={v => onChange({ ...c, label: { ...c.label, ...v } as Tri })} />
        </>
      )}
    </div>
  );
}

/** Services the hospital already set up in Applications (Services): APK, URL or PDF. An APK is opened by its service id. */
function savedServices(kind: string): { target: string; en: string; ar: string }[] {
  const type = kind === 'apk' ? 'APK' : kind === 'url' ? 'URL' : kind === 'pdf' ? 'PDF' : '';
  return localPackages().filter(p => p.type === type)
    .map(p => ({ target: `${PACKAGE_PREFIX}${p.package_id}`, en: packageName(p, 'en'), ar: packageName(p, 'ar') }));
}

const MAX_VIDEO_MB = 15;
/** Upload a short video (kept with the card) or paste a link. */
export function VideoField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <label className="inline-flex items-center gap-1.5 h-[32px] px-3 rounded-lg border-2 border-[#4EBEE3] text-[#4EBEE3] text-[12.5px] font-medium cursor-pointer hover:bg-[#4EBEE3]/5">
        <ImagePlus size={14} />Upload video
        <input type="file" accept="video/mp4,video/webm" className="hidden" onChange={e => {
          const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
          if (f.size > MAX_VIDEO_MB * 1024 * 1024) { toast.error(`Videos up to ${MAX_VIDEO_MB} MB. Paste a link for longer ones.`); return; }
          const r = new FileReader(); r.onload = () => onChange(String(r.result)); r.onerror = () => toast.error('Could not read that video'); r.readAsDataURL(f);
        }} />
      </label>
      <input className={cx(inputCls, 'w-[300px]')} placeholder="or a video link (https://…mp4)" value={value.startsWith('data:') ? '' : value} onChange={e => onChange(e.target.value)} />
      {value.startsWith('data:') && <span className="text-[12px] text-[#6B7280]">Video uploaded · <button type="button" className="text-red-500" onClick={() => onChange('')}>Remove</button></span>}
    </div>
  );
}

/** The parameters a text or condition can use: hospital system fields and mapped feed fields. */
export function useParams(): Param[] {
  const db = useMomentsDb();
  return useMemo(() => allParams(db.feeds), [db.feeds]);
}

/** A text box that lists the parameters when "{" is typed, filtered as you type; pick one to insert it. */
export function ParamInput({ value, onChange, multiline, disabled, dir = 'ltr', placeholder, mono }: {
  value: string; onChange: (v: string) => void; multiline?: boolean; disabled?: boolean; dir?: string; placeholder?: string; mono?: boolean;
}) {
  const params = useParams();
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const [query, setQuery] = useState<{ from: number; text: string } | null>(null);
  const [hi, setHi] = useState(0);
  const look = (v: string, caret: number) => {
    const before = v.slice(0, caret);
    const open = before.lastIndexOf('{');
    if (open < 0 || before.slice(open).includes('}') || /\s/.test(before.slice(open + 1))) return setQuery(null);
    setQuery({ from: open, text: before.slice(open + 1).toLowerCase() });
    setHi(0);
  };
  const list = query ? params.filter(p => p.key.toLowerCase().includes(query.text) || p.label.toLowerCase().includes(query.text)).slice(0, 12) : [];
  const pick = (p: Param) => {
    if (!query || !ref.current) return;
    const caret = ref.current.selectionStart ?? value.length;
    const next = value.slice(0, query.from) + `{${p.key}}` + value.slice(caret);
    onChange(next);
    setQuery(null);
    const at = query.from + p.key.length + 2;
    requestAnimationFrame(() => { ref.current?.focus(); ref.current?.setSelectionRange(at, at); });
  };
  const props = {
    ref, value, disabled, dir, placeholder,
    onChange: (e: any) => { onChange(e.target.value); look(e.target.value, e.target.selectionStart ?? e.target.value.length); },
    onBlur: () => setTimeout(() => setQuery(null), 150),
    onKeyDown: (e: any) => {
      if (!list.length) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => (h + 1) % list.length); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => (h - 1 + list.length) % list.length); }
      else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pick(list[hi]); }
      else if (e.key === 'Escape') setQuery(null);
    },
    style: { textAlign: (dir === 'rtl' ? 'right' : 'left') as 'right' | 'left' },
  };
  return (
    <div className="relative flex-1 min-w-0">
      {multiline
        ? <textarea {...props} rows={2} className={cx(inputCls, 'h-auto py-2 resize-none', mono && 'font-mono text-[12.5px]')} />
        : <input {...props} className={cx(inputCls, mono && 'font-mono text-[12.5px]')} />}
      {list.length > 0 && (
        <div dir="ltr" className="absolute z-50 left-0 top-full mt-1 w-[420px] max-h-[260px] overflow-auto bg-white border border-gray-200 rounded-lg shadow-lg py-1">
          {list.map((p, i) => (
            <button key={p.key} type="button" onMouseDown={e => { e.preventDefault(); pick(p); }} onMouseEnter={() => setHi(i)}
              className={cx('w-full flex items-center gap-2 px-3 py-1.5 text-left', i === hi && 'bg-[#4EBEE3]/10')}>
              <span className="font-mono text-[12px] text-[#16274D]">{`{${p.key}}`}</span>
              <span className="flex-1 truncate text-[12px] text-[#6B7280]" title={p.from}>{p.label}</span>
              <span className="text-[11px] text-[#9099ab] shrink-0 font-mono">{p.hl7 ?? p.example}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
