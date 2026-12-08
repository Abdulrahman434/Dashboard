/**
 * Moments — types for the tables in docs/moments-schema.html.
 * Shared by the admin portal (Moments Creator) and the hospital dashboard (Moments).
 */
export type Lang = 'en' | 'ar' | 'ur';
export type Tri = { en: string; ar: string; ur: string };
export type Platform = 'bedside' | 'tv' | 'signage';
export type Category = 'automatic' | 'scheduled';
export type Layout = 'image-left-gradient' | 'image-full-dark' | 'people' | 'countdown' | 'journey-stepper';
export type Source = 'manual-schedule' | 'recurrence' | 'adhan-api' | 'his' | 'external-feed';
export type Priority = 'high' | 'normal' | 'low';
/** Fields a hospital may change on a moment of this card type. */
export type Editable = 'active' | 'priority' | 'wards' | 'platforms' | 'title' | 'subtitle' | 'image' | 'cta' | 'schedule';
export type Badge = 'none' | 'event-date' | 'today' | 'prayer' | 'time';

export interface Cta { type: 'none' | 'screen' | 'url'; target: string; label: Tri }

export interface HisTrigger {
  his_event: string;
  /** e.g. "0m", "2h" */
  delay: string;
  period: { mode: 'until_event' | 'duration' | 'once'; value: string };
  cancel_on: string[];
  conditions: { patientClass: string[] };
}

export interface Timing {
  time: string;            // HH:MM
  days_of_week: number[];  // 0–6, Sunday = 0
  show_before_min: number;
  show_for_min: number;
  max_per_day: number;
}

export interface Definition {
  trigger?: HisTrigger;                       // source "his"
  timing?: Timing;                            // scheduled / recurrence default timing
  prayer?: { prayers: string[]; show_before_min: number; show_for_min: number }; // source "adhan-api"
  steps?: { key: string; label: Tri }[];      // layout "journey-stepper"
  defaults: { title: Tri; subtitle: Tri; image: string; badge: Badge; cta: Cta };
}

export interface CardType {
  id: string;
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
  hospital_id: string;
  card_type_id: string;
  active: boolean;
  priority: Priority;
  platforms: Platform[];
  wards: string[];               // empty = all wards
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
  max_per_day?: number;
  created_by: string;
  updated_at: string;
}

export interface MomentSettings {
  hospital_id: string;
  adhan_city: string;
  lat: number;
  lng: number;
  adhan_method: string;
  quiet_hours_start: string;
  quiet_hours_end: string;
  default_show_for_min: number;
  signage_allowed: boolean;
}

export interface MomentsDb {
  cardTypes: CardType[];
  integrations: HospitalIntegration[];
  feeds: ExternalFeed[];
  moments: Moment[];
  settings: MomentSettings[];
}

/** Live data a screen fills in at display time (never stored in the CMS). */
export interface Person { name: Tri; role: Tri; photo: string }
export interface LiveContext {
  patientName: Tri;
  room: string;
  careTeam: Person[];
  dischargeDate: Date;
  journeyStep: string | null;
  prayer: { name: Tri; at: string; minutesLeft: number } | null;
  now: Date;
}
