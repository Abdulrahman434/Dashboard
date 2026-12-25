/**
 * Moments — types for the tables in docs/moments-schema.html.
 * Shared by the admin portal (Moments Creator) and the hospital dashboard (Moments).
 */
export type Lang = 'en' | 'ar' | 'ur';
import type { ScreenIdentity } from '../services/identitySettings';
import type { ScreenProfile } from '../services/profileScreens';
import type { ScreenChannels } from '../services/channelScreens';
import type { ScreenFeedback } from '../services/feedbackDefaults';
export type Tri = { en: string; ar: string; ur: string };
export type Platform = 'bedside' | 'tv' | 'signage';
export type Category = 'automatic' | 'scheduled';
export type Layout = 'image-left-gradient' | 'image-full-dark' | 'people' | 'countdown' | 'journey-stepper' | 'designed' | 'wallpapers' | 'screen-saver';

/** One piece of a designed card, placed in % of the 675 × 380 card. */
export interface DesignBox {
  key: 'title' | 'subtitle' | 'badge' | 'action';
  show: boolean;
  x: number; y: number; w: number;      // % of the card
  size: number;                        // text size in px at card size
  align: 'start' | 'center' | 'end';
  color: string;                       // hex, or 'brand'
}
/** A layout drawn in the designer: a background plus the pieces wherever they were dragged. */
export interface CardDesign {
  background: 'image' | 'video' | 'color';
  color: string;                       // background colour (hex or 'brand') when background is 'color'
  shade: number;                       // 0–0.9 darkening over an image or video, so text stays readable
  boxes: DesignBox[];
}
export type Source = 'manual-schedule' | 'recurrence' | 'adhan-api' | 'his' | 'external-feed' | 'third-party';
export type Priority = 'critical' | 'high' | 'normal' | 'low';
/** How long a card of each priority stays on screen before the next: minutes, or 'always' (stays until it ends). */
export type Rotation = Record<Priority, number | 'always'>;
/** Fields a hospital may change on a moment of this card type. */
export type Editable = 'active' | 'priority' | 'wards' | 'platforms' | 'title' | 'subtitle' | 'image' | 'cta' | 'schedule';
/** Image shapes a card can carry; screens use the closest one uploaded. */
export type Ratio = '16:9' | '4:3' | '3:1' | '3:4' | '9:16' | '1:3';
export type ImageSet = Partial<Record<Ratio, string>>;

/** One image of a Wallpapers or Screen saver moment. start / end: HH:MM, a prayer key (fajr … isha) or sunrise. May run past midnight. */
export interface ImageSlot {
  id: string; image: string; start: string; end: string;
  /** Backgrounds and Wallpapers: the greeting and the line under it while this image shows. Empty = the usual one for the time of day. */
  title?: Partial<Tri>; subtitle?: Partial<Tri>;
}

export type Badge = 'none' | 'event-date' | 'today' | 'prayer' | 'time' | 'name';

/**
 * One action per card, off unless switched on.
 * screen  = System: open a CareInn screen (SERVICES key).
 * service = an app (APK package), web link, PDF or image.
 * stream  = live UDP, live URL or an uploaded video.
 */
export type CtaType = 'none' | 'screen' | 'service' | 'stream';
export type CtaKind = 'apk' | 'url' | 'pdf' | 'image' | 'udp' | 'live' | 'video';
export interface Cta { type: CtaType; kind?: CtaKind; target: string; label: Tri }

export interface HisTrigger {
  his_event: string;
  /** e.g. "0m", "2h" */
  delay: string;
  period: { mode: 'until_event' | 'duration' | 'once'; value: string };
  cancel_on: string[];
  conditions: { patientClass: string[] };
  /** event = show right away when the event arrives; time = check once a day at `at`. */
  start?: 'event' | 'time';
  /** Fixed time: shown from `at` until `end` (HH:MM). On an event: shown for period.value (HH:MM). */
  at?: string;
  end?: string;
  /** Fixed time only: how it repeats. weekly uses `days` (0=Sun); date and once use `date` (YYYY-MM-DD). */
  repeat?: 'daily' | 'weekly' | 'date' | 'once';
  days?: number[];
  date?: string;
  date_end?: string;
  /** Hide the card again on one of cancel_on, and only if this condition holds (empty = always). */
  cancel_condition?: string;
  /** Optional rule, e.g. "{dischargeInDays} = 1 & {gender} = F". Kept with the card type; checked on the screen. */
  condition?: string;
}

export interface Timing {
  time: string;            // HH:MM
  days_of_week: number[];  // 0–6, Sunday = 0
  show_before_min: number;
  show_for_min: number;
}

export interface Definition {
  /** Wallpapers and Screen saver cards: the images to start from. */
  slots?: ImageSlot[];
  trigger?: HisTrigger;                       // source "his"
  timing?: Timing;                            // scheduled / recurrence default timing
  prayer?: { prayers: string[]; show_before_min: number; show_for_min: number }; // source "adhan-api" (older prayer card)
  /** Source "third-party": the time comes from a data API variable, e.g. {data.timings.Isha}. */
  api?: ApiTiming;
  /** Journey steps: each moves on by a HIS event or an API call (GET url), with an optional condition. */
  steps?: { key: string; label: Tri; event?: string; url?: string; condition?: string }[];
  defaults: { title: Tri; subtitle: Tri; image: string; images?: ImageSet; badge: Badge; cta: Cta; video?: string };
  /**
   * People card: up to two people, in the order shown. Name, role and image use values, e.g. {nurseName}, {doctorImage}.
   * A person whose name comes back empty is left out; with nobody left the card doesn't show.
   */
  people?: PersonSlot[];
}
export interface PersonSlot { name: Tri; role: Tri; image: string }

/** A card layout: the look, where the data comes from, and what hospitals may change. Cards are made from layouts. */
/** A card layout is only the design: where the image, title, subtitle, badge, people and action sit. */
export interface CardLayout {
  id: string;
  name: string;
  layout: Layout;
  /** Hospitals may build their own recurring moments on this layout (Moments → Schedule moments → Add). */
  hospital_use?: boolean;
  /** Only for layout 'designed'. */
  design?: CardDesign;
  /** Screens the layout may show on, and what hospitals may change; cards made from it follow these. */
  platforms_allowed?: Platform[];
  hospital_editable?: Editable[];
  /** Older layouts carried a source; it now lives on each card. */
  source?: Source;
  /** Built in (prayer): shown, never edited. */
  standard?: boolean;
  updated_at: string;
}

export interface CardType {
  id: string;
  /** The card layout this card was made from. */
  layout_id?: string;
  /** For an External API card: the API it reads. */
  feed_id?: string;
  /** Cards in the same group are listed, switched on and off together (e.g. "Prayer times"). */
  group?: string;
  /** A hospital's own recurring card, built on a layout open to hospitals. Only that hospital sees it. */
  hospital_id?: string;
  /** Backgrounds: sites added later that already got their ready-made moment, so a deleted one doesn't come back. */
  later_sites?: string[];
  /** Copied from its layout when the layout is 'designed'. */
  design?: CardDesign;
  key: string;
  name: Tri;
  category: Category;
  slot: 'moment';
  layout: Layout;
  source: Source;
  definition: Definition;
  hospital_editable: Editable[];
  platforms_allowed: Platform[];
  status: 'draft' | 'published';
  version: number;
  created_at: string;
  updated_at: string;
}

export interface HospitalIntegration {
  hospital_id: string;
  card_type_id: string;
  available: boolean;
  /** Overrides of HIS codes, e.g. { "recovery": "A10:PACU" } or { "trigger": "A16" } */
  event_mapping: Record<string, string>;
  conditions_override: { wards: string[]; patientClass: string[] };
  fallback: 'nurse' | 'none';
  notes: string;
  updated_at: string;
}

export interface ExternalFeed {
  id: string;
  hospital_id: string | null;   // null = all hospitals
  name: string;
  card_type_id: string;
  endpoint_url: string;
  /** Write-only: the secret itself is never kept in the browser. */
  webhook_secret_set: boolean;
  field_mapping: Record<string, string>;
  active: boolean;
  last_sync_at: string | null;
  last_error: string | null;
}

export interface Moment {
  id: string;
  /** The hospital's badge for this moment; falls back to the card's. */
  badge?: Badge;
  /** The hospital's images by shape; any one fills the others. */
  images?: ImageSet;
  /** The hospital's own name for the card, shown by the 'name' badge; falls back to the card name. */
  name?: Partial<Tri>;
  /** Video for a designed card with a video background. */
  video_url?: string | null;
  /** Card colour: 'brand' (default, the hospital's primary colour), 'accent' (its secondary colour) or a hex colour. */
  color?: string;
  /** Wallpapers and Screen saver moments: the images, each with its own times. */
  slots?: ImageSlot[];
  /** Minutes one image takes to fade into the next, from the next one's start. TV only. */
  fade_min?: number;
  /** Wallpapers: the same images are the screen saver too, unless a Screen saver moment is on. */
  as_screen_saver?: boolean;
  hospital_id: string;
  card_type_id: string;
  active: boolean;
  priority: Priority;
  platforms: Platform[];
  wards: string[];               // older moments; groups replace it
  /** Device groups (admin → Devices) this moment shows on; empty = every screen. */
  groups?: string[];
  title: Partial<Tri>;           // missing language = card type default
  subtitle: Partial<Tri>;
  image_url: string | null;      // null = card type default
  cta: Cta | null;               // null = card type default
  // Scheduled moments only
  time?: string;
  days_of_week?: number[];
  start_date?: string | null;
  end_date?: string | null;
  show_before_min?: number;
  show_for_min?: number;
  /** One soft chime on the bedside screen when the moment starts. */
  ring?: boolean;
  /** Only when: shows only while this is true, inside its time, days and dates. Same rules as card conditions, e.g. {gender} = M. */
  condition?: string;
  created_by: string;
  updated_at: string;
}

/** The Wallpaper page's Configure choices and library, as the screens need them. */
export interface WallpaperSettings {
  show_clock: boolean;
  show_moments: boolean;
  slideshow_seconds?: number;
  /** Library images on public links. groups: names of the device groups that see it. */
  library?: { id: string; url: string; groups: string[]; is_default: boolean }[];
  /** The screen saver uploaded in Configure. A Screen saver moment comes before it; the Backgrounds photo after. */
  screen_saver?: { url: string; video: boolean; name: string } | null;
}

export interface MomentSettings {
  hospital_id: string;
  adhan_city: string;
  lat: number;
  lng: number;
  adhan_method: string;
  /** Quiet hours: no moments and no chime on screens between start and end. Missing = on. */
  quiet_hours_on?: boolean;
  quiet_hours_start: string;
  quiet_hours_end: string;
  default_show_for_min: number;
  signage_allowed: boolean;
  /** Rotation time per priority on screens (bedside Moments card and screensaver). Missing: DEFAULT_ROTATION. */
  rotation?: Rotation;
  wallpaper?: WallpaperSettings;
  /** The hospital's own name, logos, background and fonts (Identity settings). */
  identity?: ScreenIdentity;
  /** The patient TVs' identity (default + the CareTV tab of Identity settings). */
  identity_tv?: ScreenIdentity;
  /** CareSign screens' identity (default + the CareSign tab). */
  identity_sign?: ScreenIdentity;
  /** Hospital Profile (About Us on bedside and TV): categories with text and one attachment each. */
  profile?: ScreenProfile;
  /** Channels Manager: the TV channel list (number, names, type, udp/http link, logo). */
  channels?: ScreenChannels;
  /** Sections and CareMe details switched off, per device type (services/screenSections.ts). Missing = shown. */
  sections_hidden?: Record<string, Platform[]>;
  /** Survey Manager: what the Feedback button opens on bedside and TV (active options, with their surveys). */
  feedback?: ScreenFeedback;
  /** Each tablet's device group, by serial, from CareInn15. */
  device_groups?: Record<string, { id: string; name: string }>;
  /** The site's Default group: of every screen that device_groups does not name. */
  default_group?: { id: string; name: string };
  /** The TVs' home layout by device group id, 'all' for the rest: what Templates has switched on (services/tvLayouts.ts). Missing = Layout 1. */
  tv_layouts?: Record<string, string>;
  /** TVs with a home layout of their own, by serial (Device Manager → CareTV). */
  device_layouts?: Record<string, string>;
  /** ROL-3 codes that mean "nurse" in this hospital's messages (O-Sense CareConnect uses RN, NUR, NURSE). */
  nurse_role_codes?: string[];
  /** Card colour on screens: the hospital's brand identity colour, or a custom one. */
  card_color_mode?: 'brand' | 'custom';
  card_color?: string;
}

/** A hospital's staff, by the ID the hospital system sends (PV1-7.1 doctor, ROL-4.1 nurse). Photos fill {doctorImage} / {nurseImage}. */
export interface StaffMember {
  id: string;
  hospital_id: string;
  staff_id: string;
  role: 'doctor' | 'nurse' | 'other';
  name: Tri;
  photo: string;
  updated_at: string;
}

export interface MomentsDb {
  layouts: CardLayout[];
  cardTypes: CardType[];
  integrations: HospitalIntegration[];
  feeds: ExternalFeed[];
  moments: Moment[];
  settings: MomentSettings[];
  staff: StaffMember[];
  /** Data APIs CareInn calls (Third-Party Integrations), e.g. prayer times. */
  apis: DataApi[];
}

/**
 * A data API CareInn calls on a schedule. The URL may use {site.city}, {site.country}, {site.lat}, {site.lng},
 * {site.tz} and {date} (DD-MM-YYYY); each site gets its own call. Variables are paths into the response.
 */
export interface DataApi {
  id: string;
  name: string;
  url: string;
  /** Days fetched ahead each run, so a missed run still leaves times on the screens. */
  days: number;
  variables: string[];
  updated_at: string;
}

/** When a third-party card shows: around the time in a variable. offset_min < 0 = before, 0 = at, > 0 = after. */
export interface ApiTiming { api_id: string; time_var: string; offset_min: number; show_for_min: number }

/** Live data a screen fills in at display time (never stored in the CMS). */
export interface Person { name: Tri; role: Tri; photo: string; id?: string }
export interface LiveContext {
  patientName: Tri;
  room: string;
  careTeam: Person[];
  dischargeDate: Date;
  journeyStep: string | null;
  prayer: { name: Tri; at: string; minutesLeft: number } | null;
  /** Minutes to a third-party card's time ({countdown}); negative once it has passed. Previews use 10. */
  countdown?: number;
  now: Date;
}
