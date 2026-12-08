/**
 * Admin home — the tile launcher from the original CareInn admin home.
 * Icons are taken from the reference design (src/admin/assets/home).
 */
import { navigate } from '../router';
import performance from '../assets/home/performance.png';
import assetsHub from '../assets/home/assets-hub.png';
import assetManager from '../assets/home/asset-manager.png';
import assetBuilder from '../assets/home/asset-builder.png';
import channels from '../assets/home/channels.png';
import sites from '../assets/home/sites.png';
import controlPanel from '../assets/home/control-panel.png';
import serviceManager from '../assets/home/service-manager.png';
import logs from '../assets/home/logs.png';
import onPremise from '../assets/home/on-premise.png';
import templates from '../assets/home/templates.png';
import store from '../assets/home/store.png';
import installer from '../assets/home/installer.png';
import docs from '../assets/home/docs.png';

interface Tile { id: string; en: string; ar: string; img: string }

const ROWS: Tile[][] = [
  [
    { id: 'performance', en: 'Performance Indicator', ar: 'مؤشرات الأداء', img: performance },
    { id: 'assets-hub', en: 'Assets', ar: 'الأصول', img: assetsHub },
    { id: 'assets', en: 'Asset Manager', ar: 'مدير الأصول', img: assetManager },
    { id: 'assets/builder', en: 'Asset Builder', ar: 'منشئ الخدمات', img: assetBuilder },
    { id: 'channels', en: 'Channels', ar: 'القنوات', img: channels },
  ],
  [
    { id: 'organizations', en: 'Sites', ar: 'المواقع', img: sites },
    { id: 'control-panel', en: 'Control Panel', ar: 'لوحة التحكم', img: controlPanel },
    { id: 'software', en: 'Service Manager', ar: 'مدير الإصدارات', img: serviceManager },
    { id: 'logs', en: 'Logs Manager', ar: 'مدير السجلات', img: logs },
    { id: 'infrastructure', en: 'On-Premise Services', ar: 'الخدمات المحلية', img: onPremise },
  ],
  [
    { id: 'templates', en: 'Templates / Themes', ar: 'القوالب / السمات', img: templates },
    { id: 'store', en: 'Store Manager', ar: 'مدير المتجر', img: store },
    { id: 'installer', en: 'CareInn Installer', ar: 'مثبّت كير إن', img: installer },
    { id: 'docs', en: 'CareInn Documentation', ar: 'توثيق كير إن', img: docs },
  ],
];

export default function HomePage({ isRTL }: { isRTL: boolean }) {
  return (
    <div className="relative flex-1 min-h-0 overflow-auto bg-gradient-to-br from-[#F4F8FC] via-white to-[#EAF1F8]">
      {/* soft polygon backdrop */}
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-60"
        style={{ backgroundImage: 'linear-gradient(115deg, transparent 0 38%, rgba(22,39,77,0.035) 38% 52%, transparent 52%), linear-gradient(245deg, transparent 0 60%, rgba(78,190,227,0.05) 60% 75%, transparent 75%)' }} />
      <div className="relative min-h-full flex flex-col">
        <div className="flex-1 flex flex-col items-center justify-center gap-6 py-10 px-6">
          {ROWS.map((row, i) => (
            <div key={i} className="flex flex-wrap justify-center gap-[18px]">
              {row.map(t => (
                <button key={t.id} onClick={() => navigate(`/admin/${t.id}`)}
                  className="w-[170px] h-[162px] rounded-2xl bg-white/90 border border-white shadow-[0_6px_18px_rgba(22,39,77,0.10)] hover:shadow-[0_10px_26px_rgba(22,39,77,0.18)] hover:-translate-y-0.5 transition-all flex flex-col items-center justify-center gap-4">
                  <img src={t.img} alt="" className="h-[86px] w-auto object-contain" draggable={false} />
                  <span className="text-[14px] font-semibold text-[#16274D] px-2 text-center leading-tight">{isRTL ? t.ar : t.en}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
        <div className="h-[32px] shrink-0 bg-gradient-to-r from-[#1BA8D9] to-[#16274D]" />
      </div>
    </div>
  );
}
