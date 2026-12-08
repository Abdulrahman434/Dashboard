/** Form controls and the live preview panel shared by the Moments Creator (admin) and Moments (hospital). */
import { useState, type ReactNode } from 'react';
import { ImagePlus, Link2, X } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { CARD_H, CARD_W, Fit, MomentCard } from './MomentCard';
import { ScreenPreview } from './ScreenPreview';
import { TOKENS } from './catalog';
import type { CardType, Lang, LiveContext, Moment, Platform, Tri } from './types';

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

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="border border-gray-200 rounded-xl p-4 space-y-3 bg-white">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-[14px] font-semibold text-[#16274D]">{title}</h4>{right}
      </div>
      {children}
    </section>
  );
}

const LANGS: { k: Lang; tag: string; rtl: boolean }[] = [{ k: 'en', tag: 'EN', rtl: false }, { k: 'ar', tag: 'AR', rtl: true }, { k: 'ur', tag: 'UR', rtl: true }];

/** English / Arabic / Urdu text. Empty placeholders show the default that applies. */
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
            {multiline
              ? <textarea {...common} rows={2} className={cx(inputCls, 'h-auto py-2 resize-none text-left')} style={{ textAlign: rtl ? 'right' : 'left' }} />
              : <input {...common} className={inputCls} style={{ textAlign: rtl ? 'right' : 'left' }} />}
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
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {TOKENS.map(t => (
        <button key={t} type="button" title="Copy" onClick={() => { navigator.clipboard?.writeText(t); toast.success(`Copied ${t}`); }}
          className="h-[24px] px-2 rounded-md bg-[#16274D]/5 text-[#16274D] text-[11.5px] font-mono hover:bg-[#4EBEE3]/15">{t}</button>
      ))}
    </div>
  );
}

export const BRANDS = ['#E21F26', '#4EBEE3', '#0E7C66', '#16274D', '#8A5CF6'];
export function useBrand(): [string, (b: string) => void] {
  const [b, setB] = useState(() => localStorage.getItem('careinn-moments-brand') || BRANDS[0]);
  return [b, (v: string) => { setB(v); localStorage.setItem('careinn-moments-brand', v); }];
}

/** Language / screen / brand switches plus the card on the home screen or on its own. */
export function PreviewPanel({ type, moment, ctx, hospital, platforms, initialPlatform }: {
  type: CardType; moment?: Moment | null; ctx: LiveContext; hospital: string; platforms: Platform[]; initialPlatform?: Platform;
}) {
  const [lang, setLang] = useState<Lang>('ar');
  const [platform, setPlatform] = useState<Platform>(initialPlatform && platforms.includes(initialPlatform) ? initialPlatform : platforms[0] ?? 'tv');
  const [view, setView] = useState<'screen' | 'card'>('screen');
  const [brand, setBrand] = useBrand();
  const p = platforms.includes(platform) ? platform : platforms[0] ?? 'tv';
  const card = <MomentCard type={type} moment={moment} lang={lang} platform={p} brand={brand} ctx={ctx} />;
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <Segmented size="sm" value={lang} onChange={setLang} options={[{ value: 'en', label: 'EN' }, { value: 'ar', label: 'AR' }, { value: 'ur', label: 'UR' }]} />
        <Segmented size="sm" value={p} onChange={setPlatform}
          options={(platforms.length ? platforms : ['tv' as Platform]).map(x => ({ value: x, label: x === 'tv' ? 'TV' : x[0].toUpperCase() + x.slice(1) }))} />
        <Segmented size="sm" value={view} onChange={setView} options={[{ value: 'screen', label: 'Screen' }, { value: 'card', label: 'Card' }]} />
        <div className="flex items-center gap-1 ms-auto" aria-label="Brand colour">
          {BRANDS.map(c => (
            <button key={c} type="button" title={`Brand ${c}`} onClick={() => setBrand(c)}
              className={cx('w-5 h-5 rounded-full ring-offset-1', brand === c ? 'ring-2 ring-[#16274D]' : 'ring-1 ring-black/10')} style={{ background: c }} />
          ))}
        </div>
      </div>
      {view === 'screen'
        ? <ScreenPreview platform={p} lang={lang} brand={brand} ctx={ctx} hospital={hospital} card={card} />
        : <div className="rounded-xl bg-[#5E86B0] p-4"><Fit w={CARD_W} h={CARD_H}>{card}</Fit></div>}
    </div>
  );
}
