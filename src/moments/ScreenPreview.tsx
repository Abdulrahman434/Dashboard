/**
 * ScreenPreview — the 1920 × 1080 patient home screen (TV / bedside / signage) with the moment card in its slot.
 * A stand-in for the real home screen so admins see the card in place; the real screens draw their own chrome.
 */
import type { ReactNode } from 'react';
import { Heart, Megaphone, Settings, Sun } from 'lucide-react';
import { CARD_H, CARD_W, Fit, SCREEN_H, SCREEN_W, fontFor, shade } from './MomentCard';
import { ampm, h12, isRtl, pick } from './resolve';
import { tri } from './catalog';
import type { Lang, LiveContext, Platform } from './types';

const GLASS = 'rgba(44,52,64,0.78)';
const L = {
  room: tri('Room', 'الغرفة', 'کمرہ'),
  greet: tri('Good afternoon', 'طاب يومك', 'سہ پہر بخیر'),
  welcome: tri('Welcome', 'أهلًا وسهلًا', 'خوش آمدید'),
  sub: tri('Wishing you good health', 'نسأل الله لك تمام الصحة والعافية', 'آپ کی اچھی صحت کے لیے دعاگو'),
  stay: tri('My stay', 'إقامتي', 'میرا قیام'),
  settings: tri('Settings', 'الإعدادات', 'ترتیبات'),
  tiles: [tri('Live TV', 'البث المباشر', 'لائیو ٹی وی'), tri('Patient services', 'خدمات المرضى', 'مریض خدمات'), tri('Patient guide', 'دليل المريض', 'مریض گائیڈ'),
    tri('Health education', 'التثقيف الصحي', 'صحت کی تعلیم'), tri('Your feedback', 'رأيك يهمنا', 'آپ کی رائے')],
  ticker: tri('Visiting hours are 4 pm to 9 pm  •  Patients first, always  •  Our hospital is smoke-free',
    'مواعيد الزيارة من ٤ مساءً حتى ٩ مساءً  •  المريض أولًا دائمًا  •  مستشفانا خالٍ من التدخين',
    'ملاقات کے اوقات شام 4 سے 9 بجے  •  مریض ہمیشہ پہلے  •  ہمارا ہسپتال تمباکو سے پاک ہے'),
};

export function ScreenPreview({ platform, lang, brand, ctx, hospital, card, count = 0, index = 0, onCard }: {
  platform: Platform; lang: Lang; brand: string; ctx: LiveContext; hospital: string;
  card: ReactNode | null; count?: number; index?: number; onCard?: () => void;
}) {
  const rtl = isRtl(lang);
  const t = (x: { en: string; ar: string; ur: string }) => pick(x, lang) || x.en;
  const hhmm = ctx.now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const inMin = (n: number) => (lang === 'ar' ? `بعد ${n} دقيقة` : lang === 'ur' ? `${n} منٹ میں` : `in ${n} min`);
  const personal = platform !== 'signage';
  if (platform === 'bedside') return (
    /* The bedside shows moments on its screensaver: clock at the start, card at the end. */
    <Fit w={SCREEN_W} h={SCREEN_H} className="rounded-xl overflow-hidden shadow-lg ring-1 ring-black/10">
      <div dir={rtl ? 'rtl' : 'ltr'} style={{ width: SCREEN_W, height: SCREEN_H, position: 'relative', overflow: 'hidden', fontFamily: fontFor(lang), background: '#0B0F17', color: '#E5E9F0',
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 120, padding: 96 }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginBottom: 40 }}>
            <div style={{ width: 80, height: 80, borderRadius: 14, background: brand, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 50, fontWeight: 800 }}>+</div>
            <div style={{ fontSize: 34, fontWeight: 700, maxWidth: 420 }}>{hospital}</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 16 }}>
            <span style={{ fontSize: 210, fontWeight: 300, lineHeight: 1, fontFamily: fontFor('en'), letterSpacing: '-0.04em' }}>{h12(hhmm)}</span>
            <span style={{ fontSize: 40, opacity: 0.6 }}>{ampm(hhmm, lang)}</span>
          </div>
          <div style={{ fontSize: 36, marginTop: 24, opacity: 0.85 }}>{ctx.now.toLocaleDateString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
          {ctx.prayer && (
            <div style={{ marginTop: 36, fontSize: 34 }}>
              {t(ctx.prayer.name)} | {h12(ctx.prayer.at)} {ampm(ctx.prayer.at, lang)}
              <div style={{ fontSize: 26, opacity: 0.6, marginTop: 6 }}>{inMin(ctx.prayer.minutesLeft)}</div>
            </div>
          )}
        </div>
        <div style={{ width: CARD_W, flexShrink: 0 }}>
          {card ? <div onClick={onCard} style={{ cursor: onCard ? 'pointer' : 'default' }}>{card}</div> : (
            <div style={{ width: CARD_W, height: CARD_H, borderRadius: 24, border: '4px dashed rgba(255,255,255,.3)', display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'rgba(255,255,255,.6)', fontSize: 28, fontFamily: fontFor('en') }}>No moment right now — only the clock shows</div>
          )}
          {count > 1 && (
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 20 }}>
              {Array.from({ length: count }, (_, i) => (
                <span key={i} style={{ width: i === index ? 34 : 12, height: 12, borderRadius: 6, background: i === index ? brand : 'rgba(255,255,255,.35)' }} />
              ))}
            </div>
          )}
        </div>
        <div style={{ position: 'absolute', bottom: 48, insetInline: 0, textAlign: 'center', fontSize: 22, opacity: 0.5, fontFamily: fontFor('en') }}>Double-tap or swipe to exit</div>
      </div>
    </Fit>
  );
  return (
    <Fit w={SCREEN_W} h={SCREEN_H} className="rounded-xl overflow-hidden shadow-lg ring-1 ring-black/10">
      <div dir={rtl ? 'rtl' : 'ltr'} style={{ width: SCREEN_W, height: SCREEN_H, position: 'relative', overflow: 'hidden', fontFamily: fontFor(lang),
        background: 'linear-gradient(180deg, #4F7FB3 0%, #7EA6CF 45%, #B8CBDD 75%, #8A9BAE 100%)' }}>
        {/* buildings */}
        <div style={{ position: 'absolute', left: 760, bottom: 0, width: 420, height: 820, background: 'linear-gradient(180deg,#3E6C86,#2C4E63)', opacity: 0.55, borderRadius: '6px 6px 0 0' }} />
        <div style={{ position: 'absolute', left: 1080, bottom: 0, width: 260, height: 560, background: 'linear-gradient(180deg,#4B7891,#2F5469)', opacity: 0.5 }} />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(10,16,26,.55), rgba(10,16,26,0) 45%)' }} />

        {/* top bar: hospital at the start, clock at the end */}
        <div style={{ position: 'absolute', top: 60, insetInlineStart: 96, display: 'flex', alignItems: 'center', gap: 18 }}>
          <div style={{ width: 70, height: 70, borderRadius: 12, background: brand, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 44, fontWeight: 800 }}>+</div>
          <div style={{ color: '#16274D', fontSize: 30, fontWeight: 700, maxWidth: 520 }}>{hospital}</div>
        </div>
        <div style={{ position: 'absolute', top: 48, insetInlineEnd: 96, color: '#fff', textAlign: 'start' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
            <span style={{ fontSize: 96, fontWeight: 700, fontFamily: fontFor('en'), lineHeight: 1 }}>{h12(hhmm)} <span style={{ fontSize: 56, fontFamily: fontFor(lang) }}>{ampm(hhmm, lang)}</span></span>
            <span style={{ fontSize: 40, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>24° <Sun size={34} /></span>
          </div>
          {ctx.prayer && (
            <div style={{ marginTop: 26, background: 'rgba(30,38,50,.82)', borderRadius: 999, height: 62, padding: '0 30px', display: 'inline-flex', alignItems: 'center', gap: 12, fontSize: 26, fontWeight: 600 }}>
              <span style={{ width: 10, height: 10, borderRadius: 5, background: shade(brand, 0.3) }} />
              {t(ctx.prayer.name)} {h12(ctx.prayer.at)} {ampm(ctx.prayer.at, lang)} · {inMin(ctx.prayer.minutesLeft)}
            </div>
          )}
        </div>

        {/* greeting at the start */}
        <div style={{ position: 'absolute', top: 300, insetInlineStart: 96, color: '#fff', maxWidth: 760 }}>
          {personal && <span style={{ display: 'inline-block', background: brand, borderRadius: 10, padding: '6px 18px', fontSize: 26, fontWeight: 700 }}>{t(L.room)} {ctx.room}</span>}
          <div style={{ fontSize: 76, fontWeight: 800, marginTop: 22, lineHeight: 1.15 }}>{personal ? `${t(L.greet)} ${t(ctx.patientName)}` : t(L.welcome)}</div>
          <div style={{ fontSize: 32, marginTop: 14, opacity: 0.95 }}>{t(L.sub)}</div>
          {personal && (
            <div style={{ display: 'flex', gap: 16, marginTop: 40 }}>
              {[{ l: L.stay, I: Heart }, { l: L.settings, I: Settings }].map(({ l, I }) => (
                <span key={l.en} style={{ background: GLASS, borderRadius: 999, height: 70, padding: '0 30px', display: 'inline-flex', alignItems: 'center', gap: 12, fontSize: 28, fontWeight: 600 }}>
                  <I size={28} />{t(l)}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* moment slot at the end */}
        <div style={{ position: 'absolute', top: 300, insetInlineEnd: 96, width: CARD_W, height: CARD_H }}>
          {card ? (
            <div onClick={onCard} style={{ cursor: onCard ? 'pointer' : 'default' }}>{card}</div>
          ) : (
            <div style={{ width: CARD_W, height: CARD_H, borderRadius: 24, border: '4px dashed rgba(255,255,255,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'rgba(255,255,255,.85)', fontSize: 28, fontFamily: fontFor('en') }}>No moment right now</div>
          )}
          {count > 1 && (
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 16 }}>
              {Array.from({ length: count }, (_, i) => (
                <span key={i} style={{ width: i === index ? 34 : 12, height: 12, borderRadius: 6, background: i === index ? '#fff' : 'rgba(255,255,255,.5)' }} />
              ))}
            </div>
          )}
        </div>

        {/* tiles */}
        <div style={{ position: 'absolute', top: 760, insetInline: 96, display: 'flex', gap: 22 }}>
          {L.tiles.map((x, i) => (
            <div key={x.en} style={{ flex: 1, height: 190, borderRadius: 22, background: i === 1 ? brand : GLASS, border: i === 1 ? '5px solid #fff' : 'none',
              color: '#fff', padding: '0 28px 24px', display: 'flex', alignItems: 'flex-end', fontSize: 32, fontWeight: 700 }}>{t(x)}</div>
          ))}
        </div>

        {/* ticker */}
        <div style={{ position: 'absolute', top: 978, insetInline: 96, height: 60, borderRadius: 16, background: GLASS, display: 'flex', alignItems: 'center', overflow: 'hidden' }}>
          <div style={{ width: 72, height: 60, background: brand, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', flexShrink: 0 }}><Megaphone size={28} /></div>
          <div style={{ color: '#fff', fontSize: 24, padding: '0 24px', whiteSpace: 'nowrap' }}>{t(L.ticker)}</div>
        </div>
      </div>
    </Fit>
  );
}
