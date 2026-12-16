import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Search, Upload, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { Btn, Modal } from '../admin/ui';
import PillTabs from './PillTabs';
import {
  CustomFont, FONT_ACCEPT, FontLang, GOOGLE_FONTS, checkFontFile, findGoogleFont, fontStack,
  guessFace, guessName, loadFont, storeFontFile,
} from '../services/brandFonts';

const SAMPLE: Record<FontLang, string> = { english: 'Welcome', arabic: 'مرحبًا بك' };
const inputCls = 'w-full h-[42px] px-3 border border-gray-200 rounded-lg text-[14px] text-[#16274D] outline-none focus:border-[#4EBEE3]';

/** Font list where every font is drawn in its own typeface, with "Add font" for one that isn't listed. */
export default function FontPicker({ label, lang, value, custom, onChange, onAdd, onRemove }: {
  label: string;
  lang: FontLang;
  value: string;
  custom: CustomFont[];
  onChange: (name: string) => void;
  onAdd: (font: CustomFont) => void;
  onRemove: (font: CustomFont) => void;
}) {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const own = custom.filter(f => f.lang === lang);

  useEffect(() => { loadFont(value, own); }, [value, custom]);
  // The whole list is only fetched once someone opens it.
  useEffect(() => {
    if (open) [...own.map(f => f.name), ...GOOGLE_FONTS[lang]].forEach(n => loadFont(n, own));
  }, [open, custom]);

  const match = (n: string) => n.toLowerCase().includes(q.trim().toLowerCase());
  const ownShown = own.filter(f => match(f.name));
  const listShown = GOOGLE_FONTS[lang].filter(match);

  const row = (name: string, added?: CustomFont) => (
    <div key={name} className={`group flex items-center rounded-lg ${name === value ? 'bg-[#4EBEE3]/10' : 'hover:bg-gray-50'}`}>
      <button type="button" role="option" aria-selected={name === value} aria-label={name}
        onClick={() => { onChange(name); setOpen(false); }}
        className="flex-1 min-w-0 flex items-center gap-3 px-3 py-2 text-left text-[#16274D] cursor-pointer" style={{ fontFamily: fontStack(name) }}>
        <Check className={`w-4 h-4 shrink-0 text-[#4EBEE3] ${name === value ? '' : 'invisible'}`} />
        <span className="flex-1 min-w-0 truncate text-[15px]">{name}</span>
        <span className="shrink-0 text-[16px] text-[#16274D]/60">{SAMPLE[lang]}</span>
      </button>
      {added && (
        <button type="button" onClick={() => onRemove(added)} title="Remove font" aria-label={`Remove ${name}`}
          className="w-8 h-8 mr-1 flex items-center justify-center rounded-lg text-[#16274D]/50 hover:text-[#EF4444] cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
  const heading = (text: string) => <div className="px-3 pt-2 pb-1 text-[11px] font-medium text-[#16274D]/50">{text}</div>;

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[12px] font-medium text-[#16274D]/70">{label}</span>
      <Popover open={open} onOpenChange={o => { setOpen(o); if (!o) setQ(''); }}>
        <PopoverTrigger asChild>
          <button type="button" aria-label={`${label}: ${value}`}
            className="w-full h-[42px] flex items-center gap-2 bg-white border border-gray-200 rounded-lg px-3 text-[15px] text-[#16274D] outline-none hover:border-[#4EBEE3]/50 focus:border-[#4EBEE3] cursor-pointer">
            <span className="flex-1 truncate text-left" style={{ fontFamily: fontStack(value) }}>{value}</span>
            <ChevronDown className="w-4 h-4 shrink-0 text-[#16274D]/60" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="p-0 bg-white border-gray-200 rounded-xl font-['Poppins',sans-serif]"
          style={{ width: 'var(--radix-popover-trigger-width)', minWidth: 300 }}>
          <div className="flex items-center gap-2 px-3 h-[42px] border-b border-gray-100">
            <Search className="w-4 h-4 text-[#16274D]/40" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search fonts" aria-label="Search fonts" className="flex-1 min-w-0 text-[13px] text-[#16274D] outline-none bg-transparent" />
          </div>
          <div role="listbox" aria-label={label} className="max-h-[300px] overflow-y-auto p-1.5">
            {ownShown.length > 0 && <>{heading('Added fonts')}{ownShown.map(f => row(f.name, f))}</>}
            {listShown.length > 0 && <>{heading('Google Fonts')}{listShown.map(n => row(n))}</>}
            {!ownShown.length && !listShown.length && <div className="px-3 py-5 text-center text-[13px] text-[#16274D]/60">No font with this name in the list</div>}
          </div>
          <div className="border-t border-gray-100 p-1.5">
            <button type="button" onClick={() => { setOpen(false); setAdding(true); }}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-[13px] font-medium text-[#4EBEE3] hover:bg-[#4EBEE3]/10 cursor-pointer">
              <Plus className="w-4 h-4" /> Add font
            </button>
          </div>
        </PopoverContent>
      </Popover>
      {adding && (
        <AddFontDialog lang={lang} taken={[...GOOGLE_FONTS[lang], ...custom.map(f => f.name)]}
          onClose={() => setAdding(false)} onAdd={f => { onAdd(f); setAdding(false); }} />
      )}
    </div>
  );
}

function AddFontDialog({ lang, taken, onAdd, onClose }: { lang: FontLang; taken: string[]; onAdd: (f: CustomFont) => void; onClose: () => void }) {
  const [from, setFrom] = useState<'google' | 'file'>('google');
  const [google, setGoogle] = useState('');
  const [name, setName] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  const ready = from === 'google' ? !!google.trim() : !!name.trim() && files.length > 0;

  const addFiles = async (list: File[]) => {
    setError('');
    const good: File[] = [];
    for (const f of list) {
      try { await checkFontFile(f, lang); good.push(f); } catch (e) { setError((e as Error).message); }
    }
    if (!good.length) return;
    // One file per weight and style: a newer pick replaces the older one.
    const face = (f: File) => { const g = guessFace(f.name); return `${g.weight} ${g.style}`; };
    setFiles(old => [...new Map([...old, ...good].map(f => [face(f), f])).values()]);
    setName(n => n || guessName(good[0].name));
  };

  const add = async () => {
    if (!ready || busy) return;
    setBusy(true); setError('');
    try {
      const final = from === 'google' ? await findGoogleFont(google, lang) : name.trim().replace(/["\\]/g, '');
      if (taken.some(t => t.toLowerCase() === final.toLowerCase())) throw new Error(`${final} is already in the list.`);
      const font: CustomFont = from === 'google'
        ? { name: final, lang, source: 'google' }
        : { name: final, lang, source: 'file', files: await Promise.all(files.map(async f => ({ url: await storeFontFile(f), ...guessFace(f.name) }))) };
      onAdd(font);
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };

  return (
    <Modal title={lang === 'arabic' ? 'Add Arabic font' : 'Add English font'} onClose={onClose}
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn onClick={add} disabled={!ready || busy}>{busy ? 'Adding…' : 'Add font'}</Btn></>}>
      <div className="flex flex-col gap-4">
        <PillTabs tabs={[{ id: 'google', label: 'Google Fonts' }, { id: 'file', label: 'Upload file' }]} activeTab={from} onChange={(id: string) => { setFrom(id as 'google' | 'file'); setError(''); }} />
        {from === 'google' ? (
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-[#16274D]">
            Font name
            <input autoFocus className={inputCls} value={google} onChange={e => { setGoogle(e.target.value); setError(''); }}
              onKeyDown={e => { if (e.key === 'Enter') add(); }} placeholder={lang === 'arabic' ? 'e.g. Markazi Text' : 'e.g. Playfair Display'} />
          </label>
        ) : (
          <>
            <input ref={pick} type="file" multiple accept={FONT_ACCEPT} className="hidden" aria-label="Font files"
              onChange={e => { const l = [...(e.target.files ?? [])]; e.target.value = ''; addFiles(l); }} />
            <button type="button" onClick={() => pick.current?.click()} onDragOver={e => e.preventDefault()}
              onDrop={e => { e.preventDefault(); addFiles([...e.dataTransfer.files]); }}
              className="w-full h-[96px] flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-gray-200 hover:border-[#4EBEE3] text-[12px] text-[#16274D]/70 cursor-pointer">
              <Upload className="w-4 h-4 text-[#4EBEE3]" />
              <span><span className="text-[#4EBEE3] font-medium">Choose font files</span> or drop them here</span>
              <span className="text-[11px]">WOFF2, WOFF, TTF or OTF, up to 5 MB each. Add Regular and Bold together.</span>
            </button>
            {files.map(f => (
              <div key={f.name} className="flex items-center gap-3 text-[13px] text-[#16274D]">
                <span className="flex-1 min-w-0 truncate">{f.name}</span>
                <span className="text-[#16274D]/60">{weightLabel(f.name)}</span>
                <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles(l => l.filter(x => x !== f))} className="text-[#16274D]/50 hover:text-[#EF4444] cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
            ))}
            <label className="flex flex-col gap-1.5 text-[13px] font-medium text-[#16274D]">
              Font name
              <input className={inputCls} value={name} onChange={e => { setName(e.target.value); setError(''); }} placeholder="Name shown in the list" />
            </label>
          </>
        )}
        {error && <p role="alert" className="text-[12px] text-[#EF4444]">{error}</p>}
      </div>
    </Modal>
  );
}

const WEIGHTS: Record<string, string> = { '100': 'Thin', '200': 'Extra light', '300': 'Light', '400': 'Regular', '500': 'Medium', '600': 'Semibold', '700': 'Bold', '800': 'Extra bold', '900': 'Black', '100 900': 'All weights' };
const weightLabel = (fileName: string) => { const g = guessFace(fileName); return `${WEIGHTS[g.weight]}${g.style === 'italic' ? ' italic' : ''}`; };
