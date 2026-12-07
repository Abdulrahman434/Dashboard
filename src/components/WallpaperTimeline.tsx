/**
 * WallpaperTimeline
 * --------------------------------------------------------------------------
 * Wallpaper timelines for the Wallpaper page. A timeline is assigned to one
 * or more terminal groups (each group belongs to at most one timeline) and
 * takes precedence over the library slideshow for those groups. Groups with
 * no timeline keep the existing wallpaper behaviour.
 *
 *  - Prayer-based: six periods starting at Fajr, Sunrise, Dhuhr, Asr, Maghrib,
 *    Isha (Aladhan API, cached per day). Boundaries are not editable.
 *  - Custom time: continuous 00:00–24:00 periods with draggable boundaries.
 *
 * Transition is always a crossfade centred on the boundary
 * (`fadeMinutes`, default 2). Periods reference library wallpaper IDs only;
 * images are never duplicated.
 *
 * Storage: `careinn_wallpaper_timelines_v2` in localStorage. // TODO(backend):
 * wallpaper_timelines + wallpaper_timeline_periods, with the exclusive-group
 * and validation rules enforced server-side too.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock, Sunrise, Sun, CloudSun, Sunset, Moon, MoonStar, Plus, Pencil, Trash2,
  X, Check, Play, Scissors, AlertCircle, CheckCircle2, ImageIcon,
} from 'lucide-react';

// ── Types ────────────────────────────────────────────────────────────────────
export type TimeSlot = 'any' | 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type SlotKey = Exclude<TimeSlot, 'any'>;
export type ScheduleType = 'prayer' | 'custom';

/** Kept for the Configure modal, which merges into the same config key. */
export interface TimelineConfig { fadeMinutes: number }
export const CONFIG_KEY = 'careinn_wallpaper_config';
export function readTimelineConfig(): TimelineConfig { return { fadeMinutes: 2 }; }

export interface TimelineWallpaper { id: string; image: string; timeSlot?: TimeSlot }

export interface CustomPeriod { start: number; wallpaperId: string | null } // start in minutes from 00:00

export interface WallpaperTimelineRecord {
  id: string;
  type: ScheduleType;
  fadeMinutes: number;
  groups: string[];
  prayer: Partial<Record<SlotKey, string | null>>;
  custom: CustomPeriod[]; // sorted, first start = 0, last ends at 24:00
}

// ── Constants ────────────────────────────────────────────────────────────────
export const TIMELINES_KEY = 'careinn_wallpaper_timelines_v2';
const LEGACY_TIMELINES_KEY = 'careinn_wallpaper_timelines';
const PRAYER_CACHE_KEY = 'careinn_prayer_times_cache';
const PRAYER_CITY = { city: 'Riyadh', country: 'SA', method: 4 }; // TODO: from hospital location settings
// Same fixed groups as UnifiedVisibilityModal. TODO(backend): group management service.
export const TERMINAL_GROUPS = ['Kids', 'Adults', 'VIP'];
const FADE_OPTIONS = [1, 2, 3, 5, 10, 15];
const SNAP = 15; // minutes
const DAY = 1440;

export const TIME_SLOTS: { key: SlotKey; label: string; apiKey: string; icon: typeof Sun }[] = [
  { key: 'fajr', label: 'Fajr', apiKey: 'Fajr', icon: MoonStar },
  { key: 'sunrise', label: 'Sunrise', apiKey: 'Sunrise', icon: Sunrise },
  { key: 'dhuhr', label: 'Dhuhr', apiKey: 'Dhuhr', icon: Sun },
  { key: 'asr', label: 'Asr', apiKey: 'Asr', icon: CloudSun },
  { key: 'maghrib', label: 'Maghrib', apiKey: 'Maghrib', icon: Sunset },
  { key: 'isha', label: 'Isha', apiKey: 'Isha', icon: Moon },
];

const FALLBACK_TIMES: Record<string, string> = {
  fajr: '04:57', sunrise: '06:15', dhuhr: '11:37', asr: '14:43', maghrib: '17:08', isha: '18:38',
};

const SEGMENT_COLORS = ['#34445F', '#DDBB7A', '#66AEC7', '#C78A7A', '#263552', '#7FA88B', '#9B8DC2'];

// ── Storage ──────────────────────────────────────────────────────────────────
const newId = () => `tl_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function readTimelines(): WallpaperTimelineRecord[] {
  try {
    const raw = JSON.parse(localStorage.getItem(TIMELINES_KEY) || 'null');
    if (Array.isArray(raw)) return raw;
    // One-time migration from the earlier multi-slot draft
    const legacy = JSON.parse(localStorage.getItem(LEGACY_TIMELINES_KEY) || 'null');
    if (Array.isArray(legacy) && legacy.length) {
      const slots = legacy[0].slots || {};
      const prayer: WallpaperTimelineRecord['prayer'] = {};
      TIME_SLOTS.forEach(s => { prayer[s.key] = slots[s.key]?.[0] ?? null; });
      const migrated = [{ ...blankTimeline('prayer'), prayer, groups: [] }];
      writeTimelines(migrated);
      return migrated;
    }
  } catch { /* ignore */ }
  return [];
}

function writeTimelines(list: WallpaperTimelineRecord[]) {
  try { localStorage.setItem(TIMELINES_KEY, JSON.stringify(list)); } catch { /* ignore */ }
}

const timelineLabel = (t: WallpaperTimelineRecord, i: number) =>
  `Timeline ${i + 1} (${t.type === 'prayer' ? 'Prayer-based' : 'Custom time'})`;

/** Labels of timelines that use a wallpaper — used to block library deletes. */
export function timelinesUsingWallpaper(wallpaperId: string): string[] {
  return readTimelines()
    .map((t, i) => ({ t, label: timelineLabel(t, i) }))
    .filter(({ t }) =>
      t.type === 'prayer'
        ? Object.values(t.prayer).includes(wallpaperId)
        : t.custom.some(p => p.wallpaperId === wallpaperId))
    .map(x => x.label);
}

function blankTimeline(type: ScheduleType): WallpaperTimelineRecord {
  return {
    id: newId(),
    type,
    fadeMinutes: 2,
    groups: [],
    prayer: {},
    custom: [
      { start: 0, wallpaperId: null },
      { start: 360, wallpaperId: null },
      { start: 720, wallpaperId: null },
      { start: 1020, wallpaperId: null },
      { start: 1260, wallpaperId: null },
    ],
  };
}

// ── Time helpers ─────────────────────────────────────────────────────────────
const toMinutes = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const fmt = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const fmt12 = (min: number) => {
  const m = ((min % DAY) + DAY) % DAY;
  const h = Math.floor(m / 60);
  return `${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
};
const dur = (min: number) => {
  const h = Math.floor(min / 60), m = min % 60;
  return h && m ? `${h}h ${m}m` : h ? `${h}h` : `${m}m`;
};
const todayKey = () => new Date().toISOString().slice(0, 10);

/** Prayer times for today: cached → Aladhan API → static fallback. */
function usePrayerTimes() {
  const [times, setTimes] = useState<Record<string, string>>(FALLBACK_TIMES);
  const [live, setLive] = useState(false);
  useEffect(() => {
    try {
      const cached = JSON.parse(localStorage.getItem(PRAYER_CACHE_KEY) || 'null');
      if (cached?.date === todayKey()) { setTimes(cached.times); setLive(true); return; }
    } catch { /* ignore */ }
    const ctrl = new AbortController();
    const { city, country, method } = PRAYER_CITY;
    fetch(`https://api.aladhan.com/v1/timingsByCity?city=${city}&country=${country}&method=${method}`, { signal: ctrl.signal })
      .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(json => {
        const t = json?.data?.timings;
        if (!t) return;
        const next: Record<string, string> = {};
        TIME_SLOTS.forEach(s => { next[s.key] = String(t[s.apiKey]).slice(0, 5); });
        setTimes(next); setLive(true);
        try { localStorage.setItem(PRAYER_CACHE_KEY, JSON.stringify({ date: todayKey(), times: next })); } catch { /* ignore */ }
      })
      .catch(() => { /* keep fallback */ });
    return () => ctrl.abort();
  }, []);
  return { times, live };
}

// ── Validation ───────────────────────────────────────────────────────────────
function validate(t: WallpaperTimelineRecord, times: Record<string, string>, others: WallpaperTimelineRecord[]): string[] {
  const errs: string[] = [];
  if (!t.groups.length) errs.push('Select at least one group.');
  const clash = t.groups.filter(g => others.some(o => o.groups.includes(g)));
  if (clash.length) errs.push(`${clash.join(', ')} already belong to another timeline.`);

  if (t.type === 'prayer') {
    const missing = TIME_SLOTS.filter(s => !t.prayer[s.key]).map(s => s.label);
    if (missing.length) errs.push(`Choose a wallpaper for ${missing.join(', ')}.`);
    const starts = TIME_SLOTS.map(s => toMinutes(times[s.key]));
    const shortest = Math.min(...starts.map((s, i) => ((starts[(i + 1) % 6] - s + DAY) % DAY) || DAY));
    if (t.fadeMinutes >= shortest) errs.push(`Transition period must be shorter than the shortest prayer period (${dur(shortest)}).`);
  } else {
    const p = t.custom;
    if (!p.length || p[0].start !== 0) errs.push('The timeline must start at 00:00.');
    const lens = p.map((x, i) => (p[i + 1]?.start ?? DAY) - x.start);
    if (lens.some(l => l <= 0)) errs.push('Periods cannot overlap or be empty.');
    if (p.some(x => !x.wallpaperId)) errs.push('Every period needs a wallpaper.');
    const shortest = Math.min(...lens);
    if (p.length > 1 && t.fadeMinutes >= shortest) {
      errs.push(`Transition period (${t.fadeMinutes} min) must be shorter than the shortest period (${dur(shortest)}) so fades never overlap.`);
    }
  }
  return errs;
}

// ── Small dialogs ────────────────────────────────────────────────────────────
function Modal({ children, onClose, width = 'max-w-3xl' }: { children: React.ReactNode; onClose: () => void; width?: string }) {
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className={`bg-white rounded-2xl w-full ${width} max-h-[90vh] overflow-hidden shadow-2xl flex flex-col`} onClick={e => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

function WallpaperPicker({ wallpapers, current, onSelect, onClose }: {
  wallpapers: TimelineWallpaper[]; current: string | null; onSelect: (id: string) => void; onClose: () => void;
}) {
  const [picked, setPicked] = useState<string | null>(current);
  return (
    <Modal onClose={onClose}>
      <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
        <h3 className="text-[18px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">Select wallpaper</h3>
        <button onClick={onClose} aria-label="Close" className="p-2 hover:bg-gray-100 rounded-lg"><X size={18} className="text-gray-600" /></button>
      </div>
      <div className="p-6 overflow-y-auto">
        {wallpapers.length === 0 ? (
          <p className="text-[14px] text-[#6B7280] font-['Poppins',sans-serif]">The Wallpaper Library is empty. Add wallpapers in the library first.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {wallpapers.map((w, i) => (
              <button
                key={w.id}
                onClick={() => setPicked(w.id)}
                aria-pressed={picked === w.id}
                className={`relative rounded-lg overflow-hidden border-2 transition-all ${picked === w.id ? 'border-[#4EBEE3] ring-2 ring-[#4EBEE3]/30' : 'border-transparent hover:border-[#4EBEE3]/50'}`}
              >
                <img src={w.image} alt={`Wallpaper ${i + 1}`} className="w-full aspect-video object-cover" />
                {picked === w.id && (
                  <span className="absolute top-1.5 right-1.5 bg-[#4EBEE3] text-white rounded-full p-1"><Check size={12} strokeWidth={3} /></span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3 font-['Poppins',sans-serif] text-[14px]">
        <button onClick={onClose} className="h-[40px] px-6 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-medium">Cancel</button>
        <button
          disabled={!picked}
          onClick={() => picked && onSelect(picked)}
          className="h-[40px] px-6 bg-[#4EBEE3] hover:bg-[#3da5ca] disabled:opacity-50 text-white rounded-lg font-medium"
        >
          Select
        </button>
      </div>
    </Modal>
  );
}

/** Accelerated crossfade demo — local only, never pushed to devices. */
function FadePreview({ frames, onClose }: { frames: { label: string; image?: string }[]; onClose: () => void }) {
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setIdx(i => (i + 1) % frames.length), 3000);
    return () => clearInterval(id);
  }, [frames.length]);
  return (
    <Modal onClose={onClose} width="max-w-4xl">
      <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
        <div>
          <h3 className="text-[18px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">Fade preview</h3>
          <p className="text-[12px] text-[#6B7280] font-['Poppins',sans-serif]">Sped up for preview. Shown here only. Devices are not affected.</p>
        </div>
        <button onClick={onClose} aria-label="Close" className="p-2 hover:bg-gray-100 rounded-lg"><X size={18} className="text-gray-600" /></button>
      </div>
      <div className="p-6">
        {/* Stacked images crossfade: the outgoing image stays visible underneath, so there is never a black frame */}
        <div className="relative aspect-video rounded-xl overflow-hidden bg-[#E5E7EB]">
          {frames.map((f, i) => (
            <img
              key={i}
              src={f.image}
              alt={f.label}
              className="absolute inset-0 w-full h-full object-cover"
              style={{ opacity: i === idx ? 1 : 0, transition: 'opacity 1500ms ease-in-out' }}
            />
          ))}
          <span className="absolute left-3 bottom-3 px-3 py-1 rounded-full bg-black/55 text-white text-[13px] font-['Poppins',sans-serif]">
            {frames[idx]?.label}
          </span>
        </div>
      </div>
    </Modal>
  );
}

function ConfirmRemove({ label, onConfirm, onClose }: { label: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <Modal onClose={onClose} width="max-w-md">
      <div className="p-6 font-['Poppins',sans-serif]">
        <h3 className="text-[18px] font-semibold text-[#16274D] mb-2">Remove timeline?</h3>
        <p className="text-[14px] text-[#6B7280]">
          {label} will be removed. Its groups go back to their regular wallpaper settings. Wallpapers stay in the library.
        </p>
      </div>
      <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3 font-['Poppins',sans-serif] text-[14px]">
        <button onClick={onClose} className="h-[40px] px-6 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-medium">Cancel</button>
        <button onClick={onConfirm} className="h-[40px] px-6 bg-red-500 hover:bg-red-600 text-white rounded-lg font-medium">Remove</button>
      </div>
    </Modal>
  );
}

// ── Prayer editor ────────────────────────────────────────────────────────────
function PrayerEditor({ draft, times, byId, onPick }: {
  draft: WallpaperTimelineRecord; times: Record<string, string>;
  byId: Map<string, TimelineWallpaper>; onPick: (slot: SlotKey) => void;
}) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
      {TIME_SLOTS.map((s, i) => {
        const start = toMinutes(times[s.key]);
        const end = toMinutes(times[TIME_SLOTS[(i + 1) % 6].key]);
        const id = draft.prayer[s.key];
        const w = id ? byId.get(id) : undefined;
        const Icon = s.icon;
        return (
          <div key={s.key} className="rounded-lg border-2 border-[#E5E7EB] bg-white p-3">
            <div className="flex items-center gap-1.5 text-[14px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">
              <Icon size={15} className="text-[#4EBEE3]" /> {s.label}
            </div>
            <div className="text-[12px] text-[#6B7280] font-['Poppins',sans-serif] mb-2">{fmt12(start)} – {fmt12(end)}</div>
            {w ? (
              <div className="relative">
                <img src={w.image} alt={`${s.label} wallpaper`} className="w-full h-[84px] object-cover rounded-md border border-[#E5E7EB]" />
                <button
                  onClick={() => onPick(s.key)}
                  aria-label={`Change ${s.label} wallpaper`}
                  className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-white/95 text-[#16274D] flex items-center justify-center shadow hover:bg-white"
                >
                  <Pencil size={13} />
                </button>
              </div>
            ) : (
              <button
                onClick={() => onPick(s.key)}
                className="w-full h-[84px] rounded-md border-2 border-dashed border-[#4EBEE3]/60 text-[#4EBEE3] text-[12px] font-['Poppins',sans-serif] flex flex-col items-center justify-center gap-1 hover:bg-[#4EBEE3]/5"
              >
                <ImageIcon size={16} /> Choose wallpaper
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── Custom editor ────────────────────────────────────────────────────────────
function CustomEditor({ draft, byId, onChange, onPick }: {
  draft: WallpaperTimelineRecord; byId: Map<string, TimelineWallpaper>;
  onChange: (periods: CustomPeriod[]) => void; onPick: (index: number) => void;
}) {
  const barRef = useRef<HTMLDivElement>(null);
  const periods = draft.custom;
  const endOf = (i: number) => periods[i + 1]?.start ?? DAY;

  /** Move boundary i (start of period i, i ≥ 1); the neighbouring period adjusts automatically. */
  const setBoundary = (i: number, minute: number) => {
    const lo = periods[i - 1].start + SNAP;
    const hi = endOf(i) - SNAP;
    const v = Math.max(lo, Math.min(hi, Math.round(minute / SNAP) * SNAP));
    onChange(periods.map((p, k) => (k === i ? { ...p, start: v } : p)));
  };
  // drag listeners always call the latest version (periods change while dragging)
  const setBoundaryRef = useRef(setBoundary);
  setBoundaryRef.current = setBoundary;

  const startDrag = (i: number) => (e: React.PointerEvent) => {
    e.preventDefault();
    const rect = barRef.current!.getBoundingClientRect();
    const move = (ev: PointerEvent) => setBoundaryRef.current(i, ((ev.clientX - rect.left) / rect.width) * DAY);
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const split = (i: number) => {
    const len = endOf(i) - periods[i].start;
    if (len < SNAP * 2) return;
    const mid = periods[i].start + Math.round(len / 2 / SNAP) * SNAP;
    const next = [...periods];
    next.splice(i + 1, 0, { start: mid, wallpaperId: periods[i].wallpaperId });
    onChange(next);
  };

  const remove = (i: number) => {
    if (periods.length <= 1) return;
    // First period removed → the next one extends back to 00:00; otherwise the previous one extends forward.
    const next = periods.filter((_, k) => k !== i);
    if (i === 0) next[0] = { ...next[0], start: 0 };
    onChange(next);
  };

  const addPeriod = () => {
    let longest = 0;
    periods.forEach((p, i) => { if (endOf(i) - p.start > endOf(longest) - periods[longest].start) longest = i; });
    split(longest);
  };

  const timeInput = (value: number, onSet: (m: number) => void, label: string, disabled?: boolean) => (
    <input
      type="time"
      step={SNAP * 60}
      aria-label={label}
      disabled={disabled}
      value={fmt(value)}
      onChange={e => e.target.value && onSet(toMinutes(e.target.value))}
      className="px-2 py-1 border-2 border-gray-200 rounded-lg text-[13px] focus:outline-none focus:border-[#4EBEE3] disabled:bg-gray-50 disabled:text-[#6B7280] w-[110px]"
    />
  );

  return (
    <div className="font-['Poppins',sans-serif]">
      {/* Visual 24h bar */}
      <div ref={barRef} className="relative h-[72px] rounded-lg overflow-hidden flex select-none">
        {periods.map((p, i) => {
          const w = p.wallpaperId ? byId.get(p.wallpaperId) : undefined;
          const len = endOf(i) - p.start;
          return (
            <button
              key={i}
              onClick={() => onPick(i)}
              title={`${fmt(p.start)} – ${fmt(endOf(i))} · click to change wallpaper`}
              className="relative h-full border-r-2 border-white last:border-r-0 overflow-hidden text-white"
              style={{ width: `${(len / DAY) * 100}%`, background: SEGMENT_COLORS[i % SEGMENT_COLORS.length] }}
            >
              {w && <img src={w.image} alt="" className="absolute inset-0 w-full h-full object-cover" />}
              <span className="absolute inset-0 bg-black/30" />
              <span className="relative block text-[12px] font-semibold leading-tight px-1 truncate">{fmt(p.start)}–{fmt(endOf(i))}</span>
              <span className="relative block text-[11px] opacity-90">{dur(len)}</span>
              {!w && <span className="relative block text-[10px] text-[#FDE68A]">No wallpaper</span>}
            </button>
          );
        })}
        {periods.slice(1).map((p, k) => (
          <div
            key={`h${k}`}
            role="slider"
            aria-label={`Boundary at ${fmt(p.start)}`}
            aria-valuemin={0}
            aria-valuemax={DAY}
            aria-valuenow={p.start}
            onPointerDown={startDrag(k + 1)}
            className="absolute top-0 h-full w-4 -ml-2 cursor-ew-resize flex items-center justify-center z-10 group touch-none"
            style={{ left: `${(p.start / DAY) * 100}%` }}
          >
            <span className="w-1.5 h-9 rounded-full bg-white shadow ring-1 ring-black/10 group-hover:h-11 transition-all" />
          </div>
        ))}
      </div>
      <div className="relative h-5 mt-1 text-[11px] text-[#6B7280]">
        {[0, 360, 720, 1080, 1440].map((m, i, arr) => (
          <span
            key={m}
            className={`absolute ${i === 0 ? '' : i === arr.length - 1 ? '-translate-x-full' : '-translate-x-1/2'}`}
            style={{ left: `${(m / DAY) * 100}%` }}
          >
            {fmt(m)}
          </span>
        ))}
      </div>

      {/* Period rows */}
      <div className="mt-3 divide-y divide-[#E5E7EB] border border-[#E5E7EB] rounded-lg bg-white">
        {periods.map((p, i) => {
          const w = p.wallpaperId ? byId.get(p.wallpaperId) : undefined;
          return (
            <div key={i} className="flex flex-wrap items-center gap-3 px-3 py-2 text-[13px] text-[#16274D]">
              <button
                onClick={() => onPick(i)}
                aria-label={`Choose wallpaper for period ${i + 1}`}
                className="relative w-[72px] h-[40px] rounded-md overflow-hidden border border-[#E5E7EB] flex items-center justify-center bg-[#F8FAFC] text-[#4EBEE3] shrink-0"
              >
                {w ? <img src={w.image} alt="" className="w-full h-full object-cover" /> : <ImageIcon size={16} />}
                <span className="absolute bottom-0.5 right-0.5 w-5 h-5 rounded-full bg-white/95 text-[#16274D] flex items-center justify-center shadow"><Pencil size={10} /></span>
              </button>
              {timeInput(p.start, m => setBoundary(i, m), `Start of period ${i + 1}`, i === 0)}
              <span className="text-[#6B7280]">to</span>
              {i === periods.length - 1
                ? <span className="w-[110px] px-2 text-[#6B7280]">24:00</span>
                : timeInput(endOf(i), m => setBoundary(i + 1, m), `End of period ${i + 1}`)}
              <span className="text-[12px] text-[#6B7280] w-[60px]">{dur(endOf(i) - p.start)}</span>
              <div className="ml-auto flex items-center gap-1">
                <button onClick={() => split(i)} aria-label={`Split period ${i + 1}`} title="Split this period" className="p-1.5 rounded-md hover:bg-[#4EBEE3]/10 text-[#4EBEE3]"><Scissors size={15} /></button>
                <button onClick={() => remove(i)} aria-label={`Remove period ${i + 1}`} disabled={periods.length <= 1} title="Remove this period" className="p-1.5 rounded-md hover:bg-red-50 text-[#EF4444] disabled:opacity-30"><Trash2 size={15} /></button>
              </div>
            </div>
          );
        })}
      </div>
      <button onClick={addPeriod} className="mt-3 text-[13px] font-medium text-[#4EBEE3] flex items-center gap-1 hover:underline">
        <Plus size={14} /> Add period
      </button>
    </div>
  );
}

// ── Main section ─────────────────────────────────────────────────────────────
interface Props {
  wallpapers: TimelineWallpaper[];
  /** Incremented by the page's "Add Timeline" button. */
  addSignal?: number;
}

export function WallpaperTimeline({ wallpapers, addSignal = 0 }: Props) {
  const { times, live } = usePrayerTimes();
  const [timelines, setTimelines] = useState<WallpaperTimelineRecord[]>(readTimelines);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<WallpaperTimelineRecord | null>(null);
  const [picker, setPicker] = useState<{ slot?: SlotKey; index?: number } | null>(null);
  const [preview, setPreview] = useState(false);
  const [removeId, setRemoveId] = useState<string | null>(null);

  const byId = useMemo(() => new Map(wallpapers.map(w => [w.id, w])), [wallpapers]);

  const save = (list: WallpaperTimelineRecord[]) => { setTimelines(list); writeTimelines(list); };

  const isNew = !!draft && !timelines.some(t => t.id === draft.id);
  const others = draft ? timelines.filter(t => t.id !== draft.id) : timelines;
  const errors = draft ? validate(draft, times, others) : [];

  const openEditor = (t: WallpaperTimelineRecord) => { setEditingId(t.id); setDraft(JSON.parse(JSON.stringify(t))); };
  const openNew = () => { const t = blankTimeline('prayer'); setEditingId(t.id); setDraft(t); };
  const close = () => { setEditingId(null); setDraft(null); };

  useEffect(() => {
    if (addSignal && !draft) openNew();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addSignal]);

  const commit = () => {
    if (!draft || errors.length) return;
    save(isNew ? [...timelines, draft] : timelines.map(t => (t.id === draft.id ? draft : t)));
    close();
  };

  const patch = (p: Partial<WallpaperTimelineRecord>) => setDraft(d => (d ? { ...d, ...p } : d));

  const groupOwner = (g: string) => {
    const i = timelines.findIndex(t => t.id !== draft?.id && t.groups.includes(g));
    return i >= 0 ? timelineLabel(timelines[i], i) : null;
  };

  const previewFrames = draft
    ? (draft.type === 'prayer'
        ? TIME_SLOTS.map(s => ({ label: s.label, id: draft.prayer[s.key] }))
        : draft.custom.map((p, i) => ({ label: `${fmt(p.start)} – ${fmt(draft.custom[i + 1]?.start ?? DAY)}`, id: p.wallpaperId })))
      .map(f => ({ label: f.label, image: f.id ? byId.get(f.id)?.image : undefined }))
      .filter(f => f.image)
    : [];

  const editorRow = draft && (
    <tr>
      <td colSpan={4} className="px-6 py-5 bg-[#F8FAFC] border-t border-[#E5E7EB]">
        <div className="flex flex-col gap-5 font-['Poppins',sans-serif] text-[13px] text-[#16274D]">
          {/* Settings row */}
          <div className="flex flex-wrap items-start gap-6">
            <div>
              <div className="text-[12px] text-[#6B7280] mb-1.5">Schedule type</div>
              <div className="inline-flex rounded-lg border-2 border-[#4EBEE3] overflow-hidden" role="group" aria-label="Schedule type">
                {(['prayer', 'custom'] as ScheduleType[]).map(k => (
                  <button
                    key={k}
                    onClick={() => patch({ type: k })}
                    aria-pressed={draft.type === k}
                    className={`px-4 py-1.5 font-medium transition-colors ${draft.type === k ? 'bg-[#4EBEE3] text-white' : 'bg-white text-[#4EBEE3] hover:bg-[#4EBEE3]/5'}`}
                  >
                    {k === 'prayer' ? 'Prayer-based' : 'Custom time'}
                  </button>
                ))}
              </div>
            </div>
            <label className="block">
              <div className="text-[12px] text-[#6B7280] mb-1.5">Transition period (fade)</div>
              <select
                value={draft.fadeMinutes}
                onChange={e => patch({ fadeMinutes: Number(e.target.value) })}
                className="px-3 py-1.5 border-2 border-gray-200 rounded-lg bg-white focus:outline-none focus:border-[#4EBEE3]"
              >
                {FADE_OPTIONS.map(n => <option key={n} value={n}>{n} min</option>)}
              </select>
            </label>
            <div>
              <div className="text-[12px] text-[#6B7280] mb-1.5">Visibility</div>
              <div className="flex flex-wrap gap-2">
                {TERMINAL_GROUPS.map(g => {
                  const owner = groupOwner(g);
                  const on = draft.groups.includes(g);
                  return (
                    <button
                      key={g}
                      disabled={!!owner}
                      aria-pressed={on}
                      title={owner ? `Already used by ${owner}` : undefined}
                      onClick={() => patch({ groups: on ? draft.groups.filter(x => x !== g) : [...draft.groups, g] })}
                      className={`px-3 py-1.5 rounded-lg border-2 flex items-center gap-1.5 transition-colors ${
                        owner ? 'border-gray-200 bg-gray-50 text-gray-400 cursor-not-allowed'
                          : on ? 'border-[#4EBEE3] bg-[#4EBEE3]/10 text-[#16274D]' : 'border-gray-200 bg-white hover:border-[#4EBEE3]'
                      }`}
                    >
                      <span className={`w-4 h-4 rounded border-2 flex items-center justify-center ${on ? 'bg-[#4EBEE3] border-[#4EBEE3]' : 'border-gray-300'}`}>
                        {on && <Check size={10} strokeWidth={3} className="text-white" />}
                      </span>
                      {g}
                      {owner && <span className="text-[11px]">· in {owner}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Schedule editor */}
          {draft.type === 'prayer' ? (
            <div>
              <p className="text-[12px] text-[#6B7280] mb-2">
                Times follow today's prayer times for {PRAYER_CITY.city}{!live && ' (default times, offline)'} and update daily.
                Each fade is centred on the prayer time.
              </p>
              <PrayerEditor draft={draft} times={times} byId={byId} onPick={slot => setPicker({ slot })} />
            </div>
          ) : (
            <CustomEditor draft={draft} byId={byId} onChange={custom => patch({ custom })} onPick={index => setPicker({ index })} />
          )}

          {/* Validation + actions */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {errors.length ? (
              <ul className="flex-1 min-w-[240px] text-[12px] text-[#B45309] space-y-0.5">
                {errors.map(e => <li key={e} className="flex items-start gap-1.5"><AlertCircle size={13} className="mt-0.5 shrink-0" />{e}</li>)}
              </ul>
            ) : (
              <p className="flex-1 text-[12px] text-[#16A34A] flex items-center gap-1.5">
                <CheckCircle2 size={14} /> Full day covered. No gaps or overlaps.
              </p>
            )}
            <button
              onClick={() => setPreview(true)}
              disabled={previewFrames.length < 2}
              className="h-[38px] px-4 rounded-lg border-2 border-[#4EBEE3] text-[#4EBEE3] font-medium flex items-center gap-1.5 hover:bg-[#4EBEE3]/5 disabled:opacity-40"
            >
              <Play size={14} /> Preview
            </button>
            <button onClick={close} className="h-[38px] px-5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-medium">Cancel</button>
            <button
              onClick={commit}
              disabled={errors.length > 0}
              className="h-[38px] px-5 bg-[#4EBEE3] hover:bg-[#3da5ca] disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg font-medium"
            >
              Save
            </button>
          </div>
        </div>
      </td>
    </tr>
  );

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
      <table className="w-full">
        <thead className="bg-[#F8FAFC] border-b border-[#E5E7EB]">
          <tr className="text-[13px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">
            <th className="py-3 px-6 text-left">Schedule Type</th>
            <th className="py-3 px-6 text-center">Transition Period</th>
            <th className="py-3 px-6 text-center">Visibility</th>
            <th className="py-3 px-6 text-center">Actions</th>
          </tr>
        </thead>
        <tbody className="font-['Poppins',sans-serif] text-[14px] text-[#16274D]">
          {timelines.length === 0 && !isNew && (
            <tr><td colSpan={4} className="py-5 px-6 text-center text-[13px] text-[#6B7280]">No timelines yet. All groups use the wallpaper library settings.</td></tr>
          )}
          {timelines.map((t, i) => (
            <Rows key={t.id}>
              <tr className={`${i ? 'border-t border-[#E5E7EB]' : ''} ${editingId === t.id ? 'bg-[#4EBEE3]/5' : 'hover:bg-[#F8FAFC]'}`}>
                <td className="py-3 px-6">{t.type === 'prayer' ? 'Prayer-based' : 'Custom Time'}</td>
                <td className="py-3 px-6 text-center">{t.fadeMinutes} min</td>
                <td className="py-3 px-6 text-center">
                  <span
                    title={t.groups.join(', ') || 'No groups'}
                    className="inline-flex items-center px-3 py-1 rounded-md border-2 border-[#4EBEE3] text-[#4EBEE3] text-[13px] font-medium"
                  >
                    Set ({t.groups.length}/{TERMINAL_GROUPS.length})
                  </span>
                </td>
                <td className="py-3 px-6">
                  <div className="flex items-center justify-center gap-2">
                    <button onClick={() => openEditor(t)} disabled={!!draft} aria-label="Edit timeline" title="Edit" className="p-2 rounded-lg hover:bg-[#4EBEE3]/10 text-[#4EBEE3] disabled:opacity-40">
                      <Pencil size={16} />
                    </button>
                    <button onClick={() => setRemoveId(t.id)} disabled={!!draft} aria-label="Remove timeline" title="Remove" className="p-2 rounded-lg hover:bg-red-50 text-[#EF4444] disabled:opacity-40">
                      <Trash2 size={16} />
                    </button>
                  </div>
                </td>
              </tr>
              {editingId === t.id && editorRow}
            </Rows>
          ))}
          {isNew && (
            <>
              <tr className="border-t border-[#E5E7EB] bg-[#4EBEE3]/5">
                <td className="py-3 px-6 font-medium" colSpan={4}>New timeline</td>
              </tr>
              {editorRow}
            </>
          )}
        </tbody>
      </table>

      {picker && draft && (
        <WallpaperPicker
          wallpapers={wallpapers}
          current={picker.slot ? draft.prayer[picker.slot] ?? null : draft.custom[picker.index!]?.wallpaperId ?? null}
          onClose={() => setPicker(null)}
          onSelect={id => {
            if (picker.slot) patch({ prayer: { ...draft.prayer, [picker.slot]: id } });
            else patch({ custom: draft.custom.map((p, i) => (i === picker.index ? { ...p, wallpaperId: id } : p)) });
            setPicker(null);
          }}
        />
      )}
      {preview && <FadePreview frames={previewFrames} onClose={() => setPreview(false)} />}
      {removeId && (
        <ConfirmRemove
          label={timelineLabel(timelines.find(t => t.id === removeId)!, timelines.findIndex(t => t.id === removeId))}
          onClose={() => setRemoveId(null)}
          onConfirm={() => { save(timelines.filter(t => t.id !== removeId)); setRemoveId(null); }}
        />
      )}
    </div>
  );
}

function Rows({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
