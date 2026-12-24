/**
 * careSuiteService
 * --------------------------------------------------------------------------
 * CRUD service for the CareSuite request-management module: Team Categories,
 * Library items, Workflow steps, Teams (+ room assignment), and Requests.
 *
 * Categories, items, workflow and teams: localStorage, mirrored per site to
 * the server by backend/sync.ts. They go to the tablets and TVs through
 * servicesPublish.ts. Requests are live rows on the server (serviceRequests.ts);
 * none are kept here. Rooms are the site's real rooms (useServiceRooms).
 */
import { defaultServices, withRealServices } from './careSuiteDefaults.ts';

const CATEGORIES_KEY = 'careinn_caresuite_categories';
const LIBRARY_KEY = 'careinn_caresuite_library';
const WORKFLOW_KEY = 'careinn_caresuite_workflow';
const TEAMS_KEY = 'careinn_caresuite_teams';
/** Sample requests kept here until v6; removed, now that requests are real. */
const OLD_REQUESTS_KEY = 'careinn_caresuite_requests';
const SEEDED_KEY = 'careinn_caresuite_seeded_v5';
/** Set once the real list of services (careSuiteDefaults.ts) is in. */
const REAL_KEY = 'careinn_caresuite_seeded_v6';
const DEVICES_KEY = 'careinn_devices'; // the sample terminals
// Users (userService) may point at a category via `teamCategoryId`; cleared when that category is deleted.
const USERS_KEY = 'careinn_users';
const USER_EVENT = 'careinn:users-changed'; // mirrors userService.USER_EVENT

/** Custom event so the sidebar / User Roles / dashboards re-read after a write. */
export const CARESUITE_EVENT = 'careinn:caresuite-changed';

/** Amenity = something brought to the patient; Service = something done (cleaning, repairs). */
export type RequestType = 'Amenity' | 'Service';
/** Types stored before the Amenity / Service change, converted when read. */
const LEGACY_TYPES: Record<string, RequestType> = { 'Service Request': 'Amenity', Issue: 'Service' };
export const PATIENT_GROUPS = ['Kids', 'Adults', 'VIP'] as const;
export type Priority = 'High' | 'Medium' | 'Low';
/** The screens a service shows on: CareInn15 (bedside tablet) and CareTV. */
export type ScreenPlatform = 'bedside' | 'tv';
export const SCREEN_PLATFORMS: { value: ScreenPlatform; label: string }[] = [
  { value: 'bedside', label: 'CareInn15' },
  { value: 'tv', label: 'CareTV' },
];

/**
 * One category record serves two purposes:
 *  - `nameEn` is the internal Name (Team Assignment dropdowns, Items Manager).
 *  - `displayNameEn` / `displayNameAr` are shown on the patient-facing screen.
 * Every field added after v5 is optional and defaulted at read time, so
 * already-stored data needs no migration.
 */
export interface TeamCategory {
  id: string;
  nameEn: string;
  /** Legacy Arabic name — used as the Arabic display name when `displayNameAr` is unset. */
  nameAr?: string;
  displayNameEn?: string;
  displayNameAr?: string;
  /** Shown on the patient-facing screen. Default true. Never affects routing. */
  active?: boolean;
  /** Position on the patient-facing screen (ascending). */
  order?: number;
  /** Card colour on the patient screen: the client's brand primary (Identity Settings) or alert red. Default primary. */
  tone?: CategoryTone;
  /** Photo cards (item image) or icon cards (item icon drawn in the tone colour). Default image. */
  cardStyle?: CardStyle;
  /** Patient may pick several items and send them as one request. Default false (tap = send). */
  allowMultiple?: boolean;
  /** Uploaded single-colour SVG (data URL); used instead of `icon` when set. */
  iconSvg?: string;
  /** lucide icon name (kebab-case) shown beside the category in the patient menu. */
  icon?: string;
  /** Line under the category's display name on the patient screen (the display name is the heading). */
  subheadingEn?: string;
  subheadingAr?: string;
}

export type CategoryTone = 'primary' | 'alert';
export type CardStyle = 'image' | 'icon';

export interface LibraryItem {
  id: string;
  nameEn: string;
  nameAr: string;
  image?: string;
  type: RequestType;
  priority: Priority;
  categoryId: string | null; // -> TeamCategory.id
  active: boolean;
  /** Patient groups that see this item; empty = every group. */
  groups: string[];
  /** Legacy single group, read into `groups`. */
  group?: string;
  /** Position within its own category (ascending). Never affects routing. */
  order?: number;
  /**
   * Removed from management and the patient screen, but the record is kept so
   * existing requests (which reference it by id) stay readable.
   */
  archived?: boolean;
  /** Uploaded single-colour SVG (data URL) for icon-style categories; used instead of `icon` when set. */
  iconSvg?: string;
  /** The item's icon: "tv:<name>" (CareTV's own icons) or a lucide name. CareTV shows it for every item, the tablet in icon-style categories. */
  icon?: string;
  /** Screens that offer the item; unset = both. */
  platforms?: ScreenPlatform[];
}

/** What the patient-facing app reads: active categories in order, each with its visible items in order. */
export interface PatientMenuCategory {
  id: string;
  displayNameEn: string;
  displayNameAr: string;
  tone: CategoryTone;
  cardStyle: CardStyle;
  allowMultiple: boolean;
  icon: string;
  iconSvg: string;
  subheadingEn: string;
  subheadingAr: string;
  items: LibraryItem[];
}

/** What happens to a deleted category's items. */
export type DeleteCategoryMode =
  | { mode: 'delete-items' }
  | { mode: 'move-items'; targetCategoryId: string }
  | { mode: 'uncategorize' };

export function categoryDisplayEn(c: TeamCategory): string {
  return c.displayNameEn || c.nameEn;
}

export function categoryDisplayAr(c: TeamCategory): string {
  return c.displayNameAr || c.nameAr || '';
}

const byOrder = (a: { order?: number }, b: { order?: number }) => (a.order ?? 0) - (b.order ?? 0);

/** Defaults for records stored before ordering / Active existed: order = stored position, active = true. */
function normaliseCategories(cats: TeamCategory[]): TeamCategory[] {
  return cats
    .map((c, i) => ({
      ...c,
      active: c.active ?? true,
      order: c.order ?? i,
      tone: c.tone ?? 'primary',
      cardStyle: c.cardStyle ?? 'image',
      allowMultiple: c.allowMultiple ?? false,
    }))
    .sort(byOrder);
}

function normaliseItems(items: LibraryItem[]): LibraryItem[] {
  return items.map((it, i) => ({
    ...it,
    order: it.order ?? i,
    type: LEGACY_TYPES[it.type as string] ?? it.type,
    platforms: it.platforms ?? ['bedside', 'tv'],
    groups: Array.isArray(it.groups) ? it.groups : it.group && it.group !== 'All' ? [it.group] : [],
  }));
}

/** Next free position at the end of a category's items. */
function nextItemOrder(items: LibraryItem[], categoryId: string | null): number {
  const inCat = items.filter((i) => i.categoryId === categoryId);
  return inCat.length ? Math.max(...inCat.map((i) => i.order ?? 0)) + 1 : 0;
}

export interface WorkflowStep {
  id: string;
  status: string;
  /** The status in Arabic, as patients see it. */
  statusAr?: string;
  allowedMinutes: number | null; // nullable "Allowed Period"
  escalationMinutes: number | null; // "Escalation after period"
}

/** Shape of a device row as stored by the Device Manager (mirrors nurseStationService.DeviceRow). */
export interface DeviceRow {
  id: string;
  deviceId: string;
  mrn: string;
  roomNo: string;
  bedNo: string;
  building: string;
  floor: string;
  poc: string;
  group: string;
  server: string;
  isConnected: boolean;
  isActive: boolean;
  tag: string;
  /** The room and bed in one key, as requests carry it (see servicePlace). */
  place?: string;
  /** Room and bed as shown on a card, e.g. "304-1". */
  label?: string;
}

export interface Team {
  id: string;
  name: string;
  categoryIds: string[]; // a team may cover more than one category
  roomDeviceIds: string[]; // real device ids; teams may share rooms
  defaultAssignedUserId: string | null;
}

export interface CSHistoryEvent {
  status: string;
  timestamp: number;
  /** Who set it (staff email); empty for the patient's own request. */
  by?: string;
}

/** One thing asked for, as it was named then. */
export interface CSRequestItem {
  id: string;
  nameEn: string;
  nameAr: string;
  categoryId: string;
  type: RequestType;
  priority: Priority;
}

/** What the patient answered on the screen after a delivery. */
export interface DeliveryRating { received: boolean; score: number | null; at: string; source?: ScreenPlatform }

export interface CSRequest {
  id: string;
  /** One request may ask for several things of one category. */
  items: CSRequestItem[];
  room: string; // display label (e.g. "304-1")
  place: string; // room and bed in one key; matches DeviceRow.place
  mrn: string;
  source: ScreenPlatform;
  serial: string;
  comment?: string;
  status: string; // matches a WorkflowStep.status
  type: RequestType;
  priority: Priority;
  createdAt: number;
  lastStatusChangeAt: number;
  assignedTeamId: string | null;
  assignedUserId: string | null;
  history: CSHistoryEvent[];
  rating?: DeliveryRating | null;
}

/** Where requests live: serviceRequests.ts connects the server's here. */
export interface RequestSource {
  list(): CSRequest[];
  update(id: string, patch: { status?: string; team_id?: string | null; user_id?: string | null }): void;
  renameStatus(from: string, to: string): void;
}
let requestSource: RequestSource = { list: () => [], update: () => {}, renameStatus: () => {} };
export const connectRequests = (source: RequestSource) => { requestSource = source; };

/** Who the request is for: the MRN, or "Demo patient" when no patient is admitted to that bed. */
export const requestPatient = (r: Pick<CSRequest, 'mrn'>): string => r.mrn || 'Demo patient';
export const requestTitle = (r: Pick<CSRequest, 'items'>): string => r.items.map((i) => i.nameEn).join(', ') || 'Unknown item';

/** Room and bed in one key: "01" and "1" are the same bed. Same rule as service_place in service_requests.sql. */
const part = (v: string) => (v ?? '').trim().toLowerCase().replace(/^0+(?=\d)/, '');
export const servicePlace = (room: string, bed: string) => `${part(room)}|${part(bed)}`;
/** How a team refers to a room: by its place, so replacing the tablet or TV in it changes nothing. */
export const roomIdOf = (place: string) => `room:${place}`;
export const placeLabel = (room: string, bed: string) => {
  const [r, b] = [room, bed].map((v) => v.trim().replace(/^0+(?=\d)/, ''));
  return r && b ? `${r}-${b}` : r || (b ? `Bed ${b}` : 'No room');
};

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

let idCounter = 0;
function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${(idCounter++).toString(36)}`;
}

function read<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  return safeParse<T>(localStorage.getItem(key), fallback);
}

/** Raw user records (owned by userService) — only `teamCategoryId` is read or cleared here. */
function readUsers(): { id: string; teamCategoryId?: string }[] {
  return read<{ id: string; teamCategoryId?: string }[]>(USERS_KEY, []);
}

function write<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  // TODO(backend): replace with the appropriate POST/PUT/DELETE call
  localStorage.setItem(key, JSON.stringify(value));
  window.dispatchEvent(new CustomEvent(CARESUITE_EVENT));
}

// ---- first use, and the one-time move to the real list of services --------

const DEFAULT_STATUS_AR: Record<string, string> = { Sent: 'تم الإرسال', Accepted: 'تم القبول', 'In Progress': 'قيد التنفيذ', Delivered: 'تم التسليم' };

function seedIfEmpty(): void {
  if (typeof window === 'undefined') return;
  if (localStorage.getItem(REAL_KEY)) return;
  localStorage.setItem(REAL_KEY, '1'); // first: the writes below make listeners read again
  localStorage.removeItem(OLD_REQUESTS_KEY);
  const site = localStorage.getItem('careinn-hospital-id') || 'org-demo'; // as currentSiteId (backend/sync.ts)
  if (localStorage.getItem(SEEDED_KEY)) {
    const next = withRealServices(site, normaliseCategories(read<TeamCategory[]>(CATEGORIES_KEY, [])), normaliseItems(read<LibraryItem[]>(LIBRARY_KEY, [])));
    write(CATEGORIES_KEY, next.categories);
    write(LIBRARY_KEY, next.library);
    return;
  }

  const { categories, library } = defaultServices(site);
  const workflow: WorkflowStep[] = [
    { id: 'wf-sent', status: 'Sent', allowedMinutes: 10, escalationMinutes: 15 },
    { id: 'wf-accepted', status: 'Accepted', allowedMinutes: 20, escalationMinutes: 30 },
    { id: 'wf-progress', status: 'In Progress', allowedMinutes: 45, escalationMinutes: 60 },
    { id: 'wf-delivered', status: 'Delivered', allowedMinutes: null, escalationMinutes: null },
  ];
  const teams: Team[] = [
    { id: 'team-hk-f4', name: 'Housekeeping F4', categoryIds: ['cat-need', 'cat-room-care'], roomDeviceIds: ['1', '21', '26'], defaultAssignedUserId: null },
    { id: 'team-hk-f3', name: 'Housekeeping F3', categoryIds: ['cat-need', 'cat-room-care', 'cat-issue'], roomDeviceIds: ['7', '13', '2'], defaultAssignedUserId: null },
  ];
  localStorage.setItem(SEEDED_KEY, '1');
  write(CATEGORIES_KEY, categories);
  write(LIBRARY_KEY, library);
  write(WORKFLOW_KEY, workflow);
  write(TEAMS_KEY, teams);
}

export const careSuiteService = {
  /** The sample terminals (rooms 300A …), for the sample data. Real rooms: useServiceRooms. */
  listSampleDevices(): DeviceRow[] {
    if (typeof window === 'undefined') return [];
    return safeParse<DeviceRow[]>(localStorage.getItem(DEVICES_KEY), []).map((d) => ({ ...d, place: d.roomNo, label: d.roomNo }));
  },

  // ---- Team Categories ------------------------------------------------
  /** Categories in patient-facing order, with defaults applied. */
  listCategories(): TeamCategory[] {
    seedIfEmpty();
    return normaliseCategories(read<TeamCategory[]>(CATEGORIES_KEY, []));
  },
  createCategory(input: { nameEn: string } & Partial<Omit<TeamCategory, 'id' | 'nameEn' | 'order'>>): TeamCategory {
    const cats = this.listCategories();
    const cat: TeamCategory = {
      ...input,
      id: makeId('cat'),
      nameEn: input.nameEn.trim(),
      displayNameEn: input.displayNameEn?.trim() || undefined,
      displayNameAr: input.displayNameAr?.trim() || undefined,
      active: input.active ?? true,
      order: cats.length ? Math.max(...cats.map((c) => c.order ?? 0)) + 1 : 0,
    };
    write(CATEGORIES_KEY, [...cats, cat]);
    return cat;
  },
  updateCategory(
    id: string,
    patch: Partial<Omit<TeamCategory, 'id' | 'order'>>,
  ): void {
    write(CATEGORIES_KEY, this.listCategories().map((c) => (c.id === id ? { ...c, ...patch } : c)));
  },
  /**
   * Delete a category. Every mode removes the category and strips it from all
   * teams' `categoryIds`; requests are never modified. Its items are archived
   * (records kept for request history), moved to the end of another category,
   * or left uncategorized (hidden from patients until reassigned).
   */
  deleteCategory(id: string, opts: DeleteCategoryMode): void {
    const cats = this.listCategories();
    if (opts.mode === 'move-items') {
      const target = opts.targetCategoryId;
      if (target === id || !cats.some((c) => c.id === target)) {
        throw new Error('deleteCategory: target category must be another existing category');
      }
    }
    const items = this.listLibrary();
    const moving = this.listCategoryItems(id).map((i) => i.id); // saved order
    const base = opts.mode === 'move-items' ? nextItemOrder(items, opts.targetCategoryId) : 0;
    write(LIBRARY_KEY, items.map((i) => {
      if (i.categoryId !== id) return i;
      if (opts.mode === 'delete-items') return { ...i, archived: true };
      if (opts.mode === 'uncategorize') return { ...i, categoryId: null };
      const pos = moving.indexOf(i.id);
      // archived items follow the category id too, so history lookups stay consistent
      return { ...i, categoryId: opts.targetCategoryId, order: base + (pos < 0 ? moving.length : pos) };
    }));
    write(TEAMS_KEY, this.listTeams().map((t) =>
      t.categoryIds.includes(id) ? { ...t, categoryIds: t.categoryIds.filter((c) => c !== id) } : t,
    ));
    const users = readUsers();
    if (users.some((u) => u.teamCategoryId === id)) {
      // TODO(backend): replace with the appropriate PUT call
      localStorage.setItem(USERS_KEY, JSON.stringify(users.map((u) => (u.teamCategoryId === id ? { ...u, teamCategoryId: undefined } : u))));
      window.dispatchEvent(new CustomEvent(USER_EVENT));
    }
    write(CATEGORIES_KEY, cats.filter((c) => c.id !== id));
  },
  isCategoryNameTaken(name: string, excludeId?: string): boolean {
    const n = name.trim().toLowerCase();
    return this.listCategories().some((c) => c.id !== excludeId && c.nameEn.trim().toLowerCase() === n);
  },
  /** Patient-facing order only — team assignments and items are untouched. */
  setCategoryOrder(orderedIds: string[]): void {
    const pos = new Map(orderedIds.map((id, i) => [id, i]));
    const cats = this.listCategories();
    // ids missing from the list keep their relative order after the listed ones
    const next = cats.map((c, i) => ({ ...c, order: pos.has(c.id) ? pos.get(c.id)! : orderedIds.length + i }));
    write(CATEGORIES_KEY, next.sort(byOrder).map((c, i) => ({ ...c, order: i })));
  },
  /** Non-archived item / team counts that reference a category. */
  categoryUsage(id: string): { items: number; teams: number; users: number } {
    return {
      items: this.listLibrary().filter((i) => i.categoryId === id && !i.archived).length,
      teams: this.listTeams().filter((t) => t.categoryIds.includes(id)).length,
      users: readUsers().filter((u) => u.teamCategoryId === id).length,
    };
  },
  /** The contract for the patient-facing app: active categories, display names, visible items, saved order. */
  listPatientMenu(): PatientMenuCategory[] {
    return this.listCategories()
      .filter((c) => c.active)
      .map((c) => ({
        id: c.id,
        displayNameEn: categoryDisplayEn(c),
        displayNameAr: categoryDisplayAr(c),
        tone: c.tone ?? 'primary',
        cardStyle: c.cardStyle ?? 'image',
        allowMultiple: c.allowMultiple ?? false,
        icon: c.icon || '',
        iconSvg: c.iconSvg || '',
        subheadingEn: c.subheadingEn || '',
        subheadingAr: c.subheadingAr || '',
        items: this.listCategoryItems(c.id).filter((i) => i.active),
      }));
  },

  // ---- Library items ----------------------------------------------------
  /**
   * Every item, archived ones included — request history resolves item names
   * through this. Management screens filter `archived` themselves.
   */
  listLibrary(): LibraryItem[] {
    seedIfEmpty();
    return normaliseItems(read<LibraryItem[]>(LIBRARY_KEY, []));
  },
  /** One category's non-archived items in their saved order. */
  /** Visible items in a category with no library icon and no uploaded icon. */
  itemsMissingIcon(categoryId: string): LibraryItem[] {
    return this.listCategoryItems(categoryId).filter((i) => !i.icon && !i.iconSvg);
  },
  listCategoryItems(categoryId: string): LibraryItem[] {
    return this.listLibrary()
      .filter((i) => i.categoryId === categoryId && !i.archived)
      .sort(byOrder);
  },
  /** Writes `order` for this category's items only; ids from other categories are ignored. */
  setCategoryItemOrder(categoryId: string, orderedItemIds: string[]): void {
    const inCat = new Set(this.listCategoryItems(categoryId).map((i) => i.id));
    const listed = orderedItemIds.filter((id) => inCat.has(id));
    const rest = this.listCategoryItems(categoryId).map((i) => i.id).filter((id) => !listed.includes(id));
    const pos = new Map([...listed, ...rest].map((id, i) => [id, i]));
    write(LIBRARY_KEY, this.listLibrary().map((i) => (pos.has(i.id) ? { ...i, order: pos.get(i.id)! } : i)));
  },
  createLibraryItem(input: Omit<LibraryItem, 'id'>): LibraryItem {
    const items = this.listLibrary();
    const item: LibraryItem = { ...input, id: makeId('lib'), order: nextItemOrder(items, input.categoryId) };
    write(LIBRARY_KEY, [...items, item]);
    return item;
  },
  /** A change of category appends the item to the end of its new category; nothing else about order changes. */
  updateLibraryItem(id: string, patch: Partial<Omit<LibraryItem, 'id'>>): void {
    const items = this.listLibrary();
    write(LIBRARY_KEY, items.map((i) => {
      if (i.id !== id) return i;
      const moved = 'categoryId' in patch && patch.categoryId !== i.categoryId;
      const { order: _ignored, ...rest } = patch;
      return { ...i, ...rest, ...(moved ? { order: nextItemOrder(items, patch.categoryId ?? null) } : {}) };
    }));
  },
  /** Archives the item: hidden everywhere, but the record stays so requests that reference it remain readable. */
  removeLibraryItem(id: string): void {
    write(LIBRARY_KEY, this.listLibrary().map((i) => (i.id === id ? { ...i, archived: true } : i)));
  },

  // ---- Workflow -----------------------------------------------------------
  listWorkflow(): WorkflowStep[] {
    seedIfEmpty();
    return read<WorkflowStep[]>(WORKFLOW_KEY, []).map((s) => ({ ...s, statusAr: s.statusAr ?? DEFAULT_STATUS_AR[s.status] ?? '' }));
  },
  createWorkflowStep(input: Omit<WorkflowStep, 'id'>): WorkflowStep {
    const steps = this.listWorkflow();
    const step: WorkflowStep = { ...input, id: makeId('wf') };
    write(WORKFLOW_KEY, [...steps, step]);
    return step;
  },
  updateWorkflowStep(id: string, patch: Partial<Omit<WorkflowStep, 'id'>>): void {
    // Requests carry the status by name: the open ones follow a new name.
    const old = this.listWorkflow().find((s) => s.id === id)?.status;
    if (old && patch.status && patch.status !== old) requestSource.renameStatus(old, patch.status);
    write(WORKFLOW_KEY, this.listWorkflow().map((s) => (s.id === id ? { ...s, ...patch } : s)));
  },
  removeWorkflowStep(id: string): void {
    write(WORKFLOW_KEY, this.listWorkflow().filter((s) => s.id !== id));
  },
  moveWorkflowStep(id: string, dir: -1 | 1): void {
    const steps = this.listWorkflow();
    const idx = steps.findIndex((s) => s.id === id);
    const j = idx + dir;
    if (idx < 0 || j < 0 || j >= steps.length) return;
    const next = [...steps];
    [next[idx], next[j]] = [next[j], next[idx]];
    write(WORKFLOW_KEY, next);
  },

  // ---- Teams (+ room assignment) ------------------------------------------
  listTeams(): Team[] {
    seedIfEmpty();
    return read<Team[]>(TEAMS_KEY, []);
  },
  getTeam(id: string): Team | undefined {
    return this.listTeams().find((t) => t.id === id);
  },
  createTeam(input: { name: string; categoryIds: string[]; defaultAssignedUserId?: string | null }): Team {
    const teams = this.listTeams();
    const team: Team = {
      id: makeId('team'),
      name: input.name.trim(),
      categoryIds: input.categoryIds,
      roomDeviceIds: [],
      defaultAssignedUserId: input.defaultAssignedUserId ?? null,
    };
    write(TEAMS_KEY, [...teams, team]);
    return team;
  },
  updateTeam(id: string, patch: Partial<Pick<Team, 'name' | 'categoryIds' | 'defaultAssignedUserId'>>): void {
    write(TEAMS_KEY, this.listTeams().map((t) => (t.id === id ? { ...t, ...patch } : t)));
  },
  removeTeam(id: string): void {
    write(TEAMS_KEY, this.listTeams().filter((t) => t.id !== id));
  },
  isTeamNameTaken(name: string, excludeId?: string): boolean {
    const n = name.trim().toLowerCase();
    return this.listTeams().some((t) => t.id !== excludeId && t.name.trim().toLowerCase() === n);
  },
  /** Attach a real registered device (room) to a team. Rooms may be shared across teams. */
  assignRoom(teamId: string, deviceId: string): void {
    const teams = this.listTeams();
    write(TEAMS_KEY, teams.map((t) => {
      if (t.id !== teamId) return t;
      if (t.roomDeviceIds.includes(deviceId)) return t;
      return { ...t, roomDeviceIds: [...t.roomDeviceIds, deviceId] };
    }));
  },
  unassignRoom(teamId: string, deviceId: string): void {
    const teams = this.listTeams();
    write(TEAMS_KEY, teams.map((t) => (t.id === teamId ? { ...t, roomDeviceIds: t.roomDeviceIds.filter((d) => d !== deviceId) } : t)));
  },
  /** deviceId -> team ids currently covering that room (rooms may be shared). */
  teamsForDevice(deviceId: string): Team[] {
    return this.listTeams().filter((t) => t.roomDeviceIds.includes(deviceId));
  },

  // ---- Requests (live, on the server) ---------------------------------------
  /** Newest first. The team is the one set on the request, else the one that covers its category in its room. */
  listRequests(): CSRequest[] {
    const teams = this.listTeams();
    return requestSource.list().map((r) => {
      if (r.assignedTeamId && teams.some((t) => t.id === r.assignedTeamId)) return r;
      const team = teams.find((t) => t.roomDeviceIds.includes(roomIdOf(r.place)) && r.items.some((i) => t.categoryIds.includes(i.categoryId)));
      return { ...r, assignedTeamId: team?.id ?? null };
    });
  },
  /** Moves a request on. The patient's tablet and TV show it at once. */
  setRequestStatus(id: string, status: string): void {
    requestSource.update(id, { status });
  },
  assignRequestTeam(id: string, teamId: string | null): void {
    requestSource.update(id, { team_id: teamId });
  },
  assignRequestUser(id: string, userId: string | null): void {
    requestSource.update(id, { user_id: userId });
  },
};
