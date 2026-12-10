/**
 * Layout designer — drag the title, subtitle, badge and action button anywhere on the 675 × 380 card,
 * over an image, a video or a plain colour. Saved as plain positions (no code), so it draws the same
 * in the dashboard and on the terminals and nothing on a screen can run a script.
 */
import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { CARD_H, CARD_W, MomentCard } from './MomentCard';
import { Field, Segmented, Select, cx, inputCls } from './fields';
import { tri } from './catalog';
import type { CardDesign, CardType, DesignBox, LiveContext } from './types';

const NAMES: Record<DesignBox['key'], string> = { title: 'Title', subtitle: 'Subtitle', badge: 'Date badge', action: 'Action button' };
const W = 600;
const SCALE = W / CARD_W;

/** A sample card that shows every piece, for the designer and the layout previews. */
export function sampleCard(design: CardDesign | undefined, layout: CardType['layout']): CardType {
  const t = new Date().toISOString();
  return {
    id: 'sample', key: 'sample', name: tri('Sample'), category: 'scheduled', slot: 'moment', layout, source: 'manual-schedule', design,
    definition: { defaults: { title: tri('Your title goes here', 'العنوان هنا', ''), subtitle: tri('A short line under the title', 'سطر قصير تحت العنوان', ''),
      image: '', badge: 'today', cta: { type: 'screen', target: 'careme', label: tri('Open now', 'افتح الآن', '') } },
      people: [{ name: tri('{nurseName}', '{nurseName}', ''), role: tri('Your nurse', 'ممرضتك', ''), image: '{nurseImage}' }, { name: tri('{doctorName}', '{doctorName}', ''), role: tri('Your doctor', 'طبيبك', ''), image: '{doctorImage}' }],
      steps: [{ key: 'a', label: tri('Preparing', 'التحضير', '') }, { key: 'b', label: tri('In surgery', 'في العملية', '') }, { key: 'c', label: tri('Recovery', 'الإفاقة', '') }] },
    hospital_editable: [], platforms_allowed: ['bedside', 'tv'], status: 'published', version: 1, created_at: t, updated_at: t,
  };
}

export function Designer({ design, onChange, brand, ctx }: { design: CardDesign; onChange: (d: CardDesign) => void; brand: string; ctx: LiveContext }) {
  const [sel, setSel] = useState<DesignBox['key']>('title');
  const area = useRef<HTMLDivElement>(null);
  const card = useMemo(() => sampleCard(design, 'designed'), [design]);
  const box = design.boxes.find(b => b.key === sel)!;
  const setBox = (key: DesignBox['key'], p: Partial<DesignBox>) => onChange({ ...design, boxes: design.boxes.map(b => (b.key === key ? { ...b, ...p } : b)) });

  const drag = (key: DesignBox['key'], e: RPointerEvent) => {
    e.preventDefault();
    setSel(key);
    const b = design.boxes.find(x => x.key === key)!;
    const r = area.current!.getBoundingClientRect();
    const sx = e.clientX, sy = e.clientY;
    const move = (ev: PointerEvent) => {
      const x = Math.round(Math.min(100 - b.w, Math.max(0, b.x + ((ev.clientX - sx) / r.width) * 100)));
      const y = Math.round(Math.min(95, Math.max(0, b.y + ((ev.clientY - sy) / r.height) * 100)));
      setBox(key, { x, y });
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 flex-wrap">
        <Segmented size="sm" value={design.background} onChange={v => onChange({ ...design, background: v })}
          options={[{ value: 'image', label: 'Image' }, { value: 'video', label: 'Video' }, { value: 'color', label: 'Colour' }]} />
        {design.background === 'color' ? (
          <span className="inline-flex items-center gap-2 text-[12.5px] text-[#16274D]">
            <button type="button" onClick={() => onChange({ ...design, color: 'brand' })} className={cx('h-[30px] px-2 rounded-lg border-2', design.color === 'brand' ? 'border-[#4EBEE3]' : 'border-gray-200')}>Brand</button>
            <input type="color" aria-label="Background colour" className="w-[36px] h-[30px] rounded border border-gray-300 cursor-pointer" value={design.color === 'brand' ? brand : design.color} onChange={e => onChange({ ...design, color: e.target.value })} />
          </span>
        ) : (
          <label className="inline-flex items-center gap-2 text-[12.5px] text-[#16274D]">Darken
            <input type="range" min={0} max={0.9} step={0.05} value={design.shade} onChange={e => onChange({ ...design, shade: +e.target.value })} />
          </label>
        )}
        <span className="text-[12px] text-[#6B7280]">{design.background === 'image' ? 'Each card adds its own image.' : design.background === 'video' ? 'Each card adds its own video.' : ''}</span>
      </div>

      <div ref={area} className="relative rounded-[18px] overflow-hidden bg-[#5E86B0] select-none" style={{ width: W, height: CARD_H * SCALE }}>
        <div style={{ width: CARD_W, height: CARD_H, transform: `scale(${SCALE})`, transformOrigin: 'top left', pointerEvents: 'none' }}>
          <MomentCard type={card} lang="en" platform="bedside" brand={brand} ctx={ctx} />
        </div>
        {design.boxes.filter(b => b.show).map(b => (
          <div key={b.key} onPointerDown={e => drag(b.key, e)} title={`Drag the ${NAMES[b.key].toLowerCase()}`}
            className={cx('absolute cursor-move rounded border-2 border-dashed', sel === b.key ? 'border-[#4EBEE3] bg-[#4EBEE3]/10' : 'border-white/50 hover:border-white')}
            style={{ left: `${b.x}%`, top: `${b.y}%`, width: `${b.w}%`, height: Math.max(22, b.size * SCALE * (b.key === 'badge' ? 2 : b.key === 'action' ? 2.6 : 1.4)) }}>
            <span className="absolute -top-[18px] left-0 text-[10.5px] font-semibold text-white bg-[#16274D]/80 px-1.5 rounded">{NAMES[b.key]}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-[150px_minmax(0,1fr)] gap-4">
        <div className="space-y-1">
          {design.boxes.map(b => (
            <button key={b.key} type="button" onClick={() => setSel(b.key)}
              className={cx('w-full flex items-center justify-between h-[32px] px-2.5 rounded-lg text-[12.5px] font-medium', sel === b.key ? 'bg-[#4EBEE3]/10 text-[#1E6F8C]' : 'text-[#16274D] hover:bg-gray-50')}>
              {NAMES[b.key]}
              <input type="checkbox" className="w-4 h-4 accent-[#4EBEE3]" checked={b.show} onClick={e => e.stopPropagation()} onChange={e => setBox(b.key, { show: e.target.checked })} aria-label={`Show ${NAMES[b.key]}`} />
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 content-start">
          <Field label="Text size (px)"><input type="number" min={10} max={80} className={inputCls} value={box.size} onChange={e => setBox(sel, { size: Math.min(80, Math.max(10, +e.target.value || 10)) })} /></Field>
          <Field label="Width (%)"><input type="number" min={10} max={100} className={inputCls} value={box.w} onChange={e => setBox(sel, { w: Math.min(100 - box.x, Math.max(10, +e.target.value || 10)) })} /></Field>
          <Field label="Align"><Select value={box.align} onChange={v => setBox(sel, { align: v as DesignBox['align'] })} options={[{ value: 'start', label: 'Start' }, { value: 'center', label: 'Centre' }, { value: 'end', label: 'End' }]} /></Field>
          <Field label={sel === 'action' || sel === 'badge' ? 'Colour' : 'Text colour'}>
            <span className="inline-flex items-center gap-2">
              <button type="button" onClick={() => setBox(sel, { color: 'brand' })} className={cx('h-[32px] px-2 rounded-lg border-2 text-[12px]', box.color === 'brand' ? 'border-[#4EBEE3]' : 'border-gray-200')}>Brand</button>
              <input type="color" aria-label="Colour" className="w-[40px] h-[32px] rounded border border-gray-300 cursor-pointer" value={box.color === 'brand' ? brand : box.color} onChange={e => setBox(sel, { color: e.target.value })} />
            </span>
          </Field>
        </div>
      </div>
    </div>
  );
}
