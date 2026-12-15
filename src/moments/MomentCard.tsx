/**
 * MomentCard — draws a moment exactly as the home screen shows it, in the 675 × 380 card slot of the
 * 1920 × 1080 screen (see docs/moments-strategy.md, section 4). Used by the admin Moments Creator, the
 * hospital Moments page and, later, the bedside and TV apps.
 */
import { SERVICES, isTimed } from './catalog';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { CalendarDays, Check, Tag, ChevronLeft, ChevronRight, Clock, Home, ImageIcon, Moon } from 'lucide-react';
import { cardView, peopleView, h12, isRtl, pick, type CardView } from './resolve';
import type { CardDesign, CardType, Lang, LiveContext, Moment, Person, Platform } from './types';

export const CARD_W = 675;
export const CARD_H = 380;
export const SCREEN_W = 1920;
export const SCREEN_H = 1080;

const GLASS = 'rgba(44,52,64,0.93)';
export const fontFor = (lang: Lang) => (lang === 'en' ? "'Poppins', sans-serif" : "'Tajawal', 'Segoe UI', Tahoma, sans-serif");

/** Mix a hex colour with black (amt < 0) or white (amt > 0). */
export function shade(hex: string, amt: number) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(c => Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt));
  return `rgb(${ch.join(',')})`;
}

const clamp = (lines: number) => ({ display: '-webkit-box', WebkitLineClamp: lines, WebkitBoxOrient: 'vertical' as const, overflow: 'hidden' });

function Avatar({ p, lang, size, brand }: { p: Person; lang: Lang; size: number; brand: string }) {
  const initials = (pick(p.name, 'en') || '?').replace(/^Dr\.?\s*/i, '').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  return (
    <div style={{ width: size, height: size, borderRadius: '50%', border: '3px solid #fff', background: '#fff', overflow: 'hidden', flexShrink: 0,
      display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 6px 18px rgba(0,0,0,.25)' }}>
      {p.photo ? <img src={p.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        : <span style={{ color: brand, fontWeight: 700, fontSize: size * 0.34, fontFamily: fontFor('en') }}>{initials}</span>}
      <span className="sr-only">{pick(p.name, lang)}</span>
    </div>
  );
}

function Action({ v, platform, brand, lang }: { v: CardView; platform: Platform; brand: string; lang: Lang }) {
  if (v.cta.type === 'none' || !v.ctaLabel || platform === 'signage') return null;
  if (platform === 'tv' && (v.cta.type === 'service' || (v.cta.type === 'screen' && SERVICES.find(s => s.value === v.cta.target)?.tv === false))) return null;
  if (platform === 'tv') {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ background: brand, color: '#fff', fontSize: 14, fontWeight: 700, padding: '4px 9px', borderRadius: 7, fontFamily: fontFor('en') }}>OK</span>
        <span style={{ color: shade(brand, 0.45), fontSize: 19, fontWeight: 600 }}>{v.ctaLabel}</span>
      </div>
    );
  }
  const Arrow = isRtl(lang) ? ChevronLeft : ChevronRight;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: brand, color: '#fff', fontSize: 18, fontWeight: 600,
      height: 46, padding: '0 20px', borderRadius: 999, alignSelf: 'flex-start' }}>
      {v.ctaLabel}<Arrow size={20} />
    </span>
  );
}

function Title({ children, size = 34 }: { children: ReactNode; size?: number }) {
  return <div style={{ color: '#fff', fontSize: size, fontWeight: 700, lineHeight: 1.25, ...clamp(2) }}>{children}</div>;
}
function Sub({ children, size = 18 }: { children: ReactNode; size?: number }) {
  if (!children) return null;
  return <div style={{ color: 'rgba(255,255,255,.86)', fontSize: size, lineHeight: 1.45, marginTop: 10, ...clamp(2) }}>{children}</div>;
}

function NoImage({ brand }: { brand: string }) {
  return (
    <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(135deg, ${shade(brand, 0.15)}, ${shade(brand, -0.55)})`,
      display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <ImageIcon size={64} color="rgba(255,255,255,.35)" />
    </div>
  );
}

export interface MomentCardProps {
  type: CardType;
  moment?: Moment | null;
  lang: Lang;
  platform: Platform;
  brand: string;
  ctx: LiveContext;
}

/** The card at its native 675 × 380 size. Wrap it in <Scaled> to draw it smaller. */
export function MomentCard({ type, moment = null, lang, platform, brand, ctx }: MomentCardProps) {
  const v = cardView(type, moment, lang, ctx);
  const dir = isRtl(lang) ? 'rtl' : 'ltr';
  const base = { width: CARD_W, height: CARD_H, borderRadius: 24, overflow: 'hidden', position: 'relative' as const,
    fontFamily: fontFor(lang), boxShadow: '0 18px 40px rgba(10,20,40,.35)', textAlign: 'start' as const };

  if (isTimed(v.layout)) {
    const src = (moment?.slots ?? type.definition.slots ?? []).find(s => s.image)?.image;
    return (
      <div style={{ ...base, background: '#1b2433' }}>
        {src ? <img src={src} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} /> : <NoImage brand={brand} />}
      </div>
    );
  }

  if (v.layout === 'people') {
    const people = peopleView(type, ctx, lang);
    return (
      <div dir={dir} style={{ ...base, display: 'flex' }}>
        <div style={{ width: 290, background: `linear-gradient(160deg, ${brand}, ${shade(brand, -0.38)})`, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', gap: 18, padding: 18 }}>
          {people.map((p, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
              <Avatar p={p} lang={lang} size={people.length > 1 ? 92 : 120} brand={brand} />
              <div style={{ color: '#fff', fontWeight: 700, fontSize: 18, marginTop: 8 }}>{pick(p.name, lang) || p.name.en}</div>
              <div style={{ color: 'rgba(255,255,255,.85)', fontSize: 13 }}>{pick(p.role, lang) || p.role.en}</div>
            </div>
          ))}
        </div>
        <div style={{ flex: 1, background: GLASS, padding: '40px 36px 30px', display: 'flex', flexDirection: 'column' }}>
          <Title>{v.title}</Title>
          <Sub size={19}>{v.subtitle}</Sub>
          <div style={{ flex: 1 }} />
          <Action v={v} platform={platform} brand={brand} lang={lang} />
        </div>
      </div>
    );
  }

  if (v.layout === 'designed') return <DesignedCard v={v} design={type.design} lang={lang} platform={platform} brand={brand} ctx={ctx} base={base} dir={dir} />;

  if (v.layout === 'image-full-dark') {
    const badge = badgeFor(v, ctx, lang);
    return (
      <div dir={dir} style={{ ...base, background: '#1b2433' }}>
        {v.image ? <img src={v.image} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} /> : <NoImage brand={brand} />}
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(8,12,20,.92) 0%, rgba(8,12,20,.55) 45%, rgba(8,12,20,.05) 80%)' }} />
        {badge && (
          <div style={{ position: 'absolute', top: 26, insetInlineStart: 28, display: 'flex', alignItems: 'center', gap: 10, background: brand, color: '#fff',
            height: 48, padding: '0 20px', borderRadius: 999, boxShadow: '0 6px 16px rgba(0,0,0,.25)' }}>
            <badge.Icon size={21} />
            {'pre' in badge && badge.pre && <span style={{ fontSize: 17, fontWeight: 500 }}>{badge.pre}</span>}
            <span style={{ fontSize: 26, fontWeight: 700, fontFamily: fontFor('en') }}>{badge.big}</span>
            {badge.small && <span style={{ fontSize: 17, fontWeight: 500 }}>{badge.small}</span>}
          </div>
        )}
        <div style={{ position: 'absolute', insetInline: 0, bottom: 0, padding: '0 36px 30px' }}>
          <Title>{v.title}</Title>
          <Sub>{v.subtitle}</Sub>
          <div style={{ marginTop: 14 }}><Action v={v} platform={platform} brand={brand} lang={lang} /></div>
        </div>
      </div>
    );
  }

  if (v.layout === 'image-left-gradient') {
    return (
      <div dir={dir} style={{ ...base, background: GLASS }}>
        <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '60%' }}>
          {v.image ? <img src={v.image} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <NoImage brand={brand} />}
        </div>
        <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(to right, rgba(44,52,64,0) 15%, ${GLASS} 60%)` }} />
        <div style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: '52%', padding: '34px 34px 30px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <Title size={30}>{v.title}</Title>
          <Sub size={17}>{v.subtitle}</Sub>
          <div style={{ marginTop: 18 }}><Action v={v} platform={platform} brand={brand} lang={lang} /></div>
        </div>
      </div>
    );
  }

  if (v.layout === 'countdown') {
    const left = ctx.prayer?.minutesLeft ?? 12;
    const unit = lang === 'ar' ? 'دقيقة' : lang === 'ur' ? 'منٹ' : 'min';
    return (
      <div dir={dir} style={{ ...base, display: 'flex' }}>
        <div style={{ width: 250, background: `linear-gradient(160deg, ${brand}, ${shade(brand, -0.38)})`, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
          <Clock size={36} />
          <div style={{ fontSize: 96, fontWeight: 700, lineHeight: 1, marginTop: 10, fontFamily: fontFor('en') }}>{left}</div>
          <div style={{ fontSize: 22, fontWeight: 500, marginTop: 4 }}>{unit}</div>
        </div>
        <div style={{ flex: 1, background: GLASS, padding: '40px 36px 30px', display: 'flex', flexDirection: 'column' }}>
          <Title>{v.title}</Title>
          <Sub size={19}>{v.subtitle}</Sub>
          {ctx.prayer && <div style={{ color: shade(brand, 0.45), fontSize: 22, fontWeight: 600, marginTop: 14, fontFamily: fontFor('en') }}>{ctx.prayer.at}</div>}
          <div style={{ flex: 1 }} />
          <Action v={v} platform={platform} brand={brand} lang={lang} />
        </div>
      </div>
    );
  }

  // journey-stepper
  const steps = type.definition.steps ?? [];
  const cur = Math.max(0, steps.findIndex(s => s.key === ctx.journeyStep));
  return (
    <div dir={dir} style={{ ...base, background: GLASS, padding: '38px 36px 30px', display: 'flex', flexDirection: 'column' }}>
      <Title size={32}>{v.title}</Title>
      <Sub>{v.subtitle}</Sub>
      <div style={{ flex: 1 }} />
      <div style={{ display: 'flex', alignItems: 'flex-start' }}>
        {steps.map((s, i) => {
          const done = i < cur; const on = i === cur;
          return (
            <div key={s.key} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', position: 'relative' }}>
              {i > 0 && <div style={{ position: 'absolute', top: 18, insetInlineEnd: '50%', width: '100%', height: 4, background: i <= cur ? brand : 'rgba(255,255,255,.18)' }} />}
              <div style={{ position: 'relative', width: 40, height: 40, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: done || on ? brand : 'rgba(255,255,255,.12)', border: on ? '4px solid rgba(255,255,255,.9)' : '2px solid rgba(255,255,255,.25)',
                color: '#fff', fontWeight: 700, fontSize: 16, fontFamily: fontFor('en') }}>
                {done ? <Check size={20} strokeWidth={3} /> : i + 1}
              </div>
              <div style={{ color: on ? '#fff' : 'rgba(255,255,255,.7)', fontWeight: on ? 700 : 500, fontSize: 16, marginTop: 10, textAlign: 'center' }}>
                {pick(s.label, lang) || s.label.en}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Draw fixed-size content (card or screen) at a smaller width. */
export function Scaled({ w, h, width, children, className }: { w: number; h: number; width: number; children: ReactNode; className?: string }) {
  const s = width / w;
  return (
    <div className={className} style={{ width, height: h * s, position: 'relative', overflow: 'hidden' }}>
      <div style={{ width: w, height: h, transform: `scale(${s})`, transformOrigin: 'top left', position: 'absolute', left: 0, top: 0 }}>{children}</div>
    </div>
  );
}

/** Fills the parent's width. */
export function Fit({ w, h, children, className }: { w: number; h: number; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el); setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return <div ref={ref} className={className}>{width > 0 && <Scaled w={w} h={h} width={width}>{children}</Scaled>}</div>;
}

/** The badge content for a card: date ("Thursday · 10 December"), prayer or time. */
function badgeFor(v: CardView, ctx: LiveContext, lang: Lang) {
  const loc = lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : lang === 'ur' ? 'ur-PK' : 'en-GB';
  const date = (d: Date, Icon: typeof Home) => ({ Icon, pre: `${d.toLocaleDateString(loc, { weekday: 'long' })} ·`, big: String(d.getDate()), small: d.toLocaleDateString(loc, { month: 'long' }) });
  return v.badge === 'event-date' ? date(ctx.dischargeDate, Home)
    : v.badge === 'today' ? date(ctx.now, CalendarDays)
    : v.badge === 'prayer' && ctx.prayer ? { Icon: Moon, pre: '', big: h12(ctx.prayer.at), small: pick(ctx.prayer.name, lang) || ctx.prayer.name.en }
    : v.badge === 'time' && v.time ? { Icon: Clock, pre: '', big: h12(v.time), small: '' }
    : v.badge === 'name' && v.name ? { Icon: Tag, pre: '', big: v.name, small: '' }
    : null;
}

/** A card drawn from the layout designer: background, then each piece at its saved place. */
function DesignedCard({ v, design, lang, platform, brand, ctx, base, dir }: {
  v: CardView; design?: CardDesign; lang: Lang; platform: Platform; brand: string; ctx: LiveContext; base: CSSProperties; dir: string;
}) {
  const d = design ?? { background: 'image', color: 'brand', shade: 0.45, boxes: [] };
  const col = (c: string) => (c === 'brand' ? brand : c);
  const badge = badgeFor(v, ctx, lang);
  return (
    <div dir={dir} style={{ ...base, background: d.background === 'color' ? col(d.color) : '#1b2433' }}>
      {d.background === 'image' && (v.image ? <img src={v.image} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} /> : <NoImage brand={brand} />)}
      {d.background === 'video' && (v.video ? <video src={v.video} autoPlay muted loop playsInline style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} /> : <NoImage brand={brand} />)}
      {d.background !== 'color' && d.shade > 0 && <div style={{ position: 'absolute', inset: 0, background: `rgba(8,12,20,${d.shade})` }} />}
      {d.boxes.filter(b => b.show).map(b => {
        const box: CSSProperties = { position: 'absolute', left: `${b.x}%`, top: `${b.y}%`, width: `${b.w}%`, display: 'flex',
          justifyContent: b.align === 'center' ? 'center' : b.align === 'end' ? 'flex-end' : 'flex-start', textAlign: b.align === 'center' ? 'center' : b.align };
        if (b.key === 'title') return v.title ? <div key={b.key} style={box}><div style={{ color: col(b.color), fontSize: b.size, fontWeight: 700, lineHeight: 1.25, ...clamp(2) }}>{v.title}</div></div> : null;
        if (b.key === 'subtitle') return v.subtitle ? <div key={b.key} style={box}><div style={{ color: col(b.color), fontSize: b.size, lineHeight: 1.45, opacity: 0.9, ...clamp(2) }}>{v.subtitle}</div></div> : null;
        if (b.key === 'badge') return badge ? (
          <div key={b.key} style={box}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: brand, color: col(b.color), height: b.size * 2, padding: `0 ${b.size * 0.8}px`, borderRadius: 999, boxShadow: '0 6px 16px rgba(0,0,0,.25)' }}>
              <badge.Icon size={b.size * 0.9} />
              {badge.pre && <span style={{ fontSize: b.size * 0.75, fontWeight: 500 }}>{badge.pre}</span>}
              <span style={{ fontSize: b.size, fontWeight: 700, fontFamily: fontFor('en') }}>{badge.big}</span>
              {badge.small && <span style={{ fontSize: b.size * 0.75, fontWeight: 500 }}>{badge.small}</span>}
            </div>
          </div>
        ) : null;
        return <div key={b.key} style={box}><Action v={v} platform={platform} brand={col(b.color)} lang={lang} /></div>;
      })}
    </div>
  );
}
