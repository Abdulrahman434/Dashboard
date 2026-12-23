/**
 * sectionVisibilityService.ts
 *
 * Manages global patient terminal section visibility settings (Care Overview,
 * My Care Plan, Financial, Lab Results, Imaging, Baby Camera, Discharge Plan,
 * Observations, Education) and per-patient overrides.
 *
 * The parts of CareMe and Education are one setting with the CareMe and Education Materials pages: they are read from
 * and saved to the CareInn15 column of `sections_hidden` (screenSections.ts), which the terminals follow. Financial and
 * Baby Camera, and what is set for one patient, stay in this dashboard.
 */
import { CAREME } from '../careme/catalog';
import { SECTIONS_EVENT, hiddenNow, isHidden, setShown } from './screenSections';

export type SectionKey =
  | 'careOverview'
  | 'carePlan'
  | 'financial'
  | 'labs'
  | 'imaging'
  | 'baby'
  | 'discharge'
  | 'observations'
  | 'education';

export interface SectionMeta {
  key: SectionKey;
  label: string;
  description: string;
}

export const SECTIONS_META: SectionMeta[] = [
  { key: 'careOverview', label: 'Care Overview', description: 'Patient care team, admission overview, and vitals' },
  { key: 'observations', label: 'Observations', description: 'Nursing notes, pain logs, and clinical logs' },
  { key: 'carePlan', label: 'My Care Plan', description: 'Scheduled clinical tasks and activities' },
  { key: 'labs', label: 'Lab Results', description: 'Laboratory test findings and diagnostic reports' },
  { key: 'imaging', label: 'Imaging', description: 'X-Ray, MRI, CT scan results and radiology reports' },
  { key: 'education', label: 'Education', description: 'Patient education materials and videos' },
  { key: 'baby', label: 'Baby Camera', description: 'Nursery live camera feed for newborn monitoring' },
  { key: 'discharge', label: 'Discharge Plan', description: 'Post-discharge instructions and follow-up tasks' },
  { key: 'financial', label: 'Financial', description: 'Hospital bill breakdown and insurance coverage' },
];

export type SectionVisibilityMap = Record<SectionKey, boolean>;

/** What each of these is in `sections_hidden`. */
const SHARED: Partial<Record<SectionKey, string[]>> = {
  careOverview: ['careme.team', 'careme.details'],
  observations: ['careme.vitals'],
  carePlan: ['careme.plan'],
  labs: ['careme.tests.labs'],
  imaging: ['careme.tests.imaging'],
  discharge: ['careme.discharge'],
  education: ['education'],
};
/** On the terminals: false when all of it is off, by itself, with its section, or detail by detail. */
const onTerminals = (keys: string[]): boolean => {
  const hidden = hiddenNow();
  return keys.some((key) => {
    if (isHidden(hidden, key, 'bedside')) return false;
    const c = key.split('.').length === 2 ? CAREME.find((x) => key === `careme.${x.id}`) : undefined;
    return !c || c.details.some((d) => d.on.includes('bedside') && !isHidden(hidden, `${key}.${d.id}`, 'bedside'));
  });
};
const shared = (): Partial<SectionVisibilityMap> =>
  Object.fromEntries((Object.entries(SHARED) as [SectionKey, string[]][]).map(([k, keys]) => [k, onTerminals(keys)]));

const GLOBAL_VISIBILITY_KEY = 'careinn_global_section_visibility';
const PATIENT_OVERRIDES_KEY = 'careinn_patient_section_overrides';

export const DEFAULT_GLOBAL_VISIBILITY: SectionVisibilityMap = {
  careOverview: true,
  carePlan: true,
  financial: true,
  labs: true,
  imaging: true,
  baby: true,
  discharge: true,
  observations: true,
  education: true,
};

if (typeof window !== 'undefined') {
  // Switched on the CareMe or Education page: the Nurse Station's own bedside view follows.
  window.addEventListener(SECTIONS_EVENT, () => window.dispatchEvent(new CustomEvent('careinn-global-visibility-updated')));
}

export const sectionVisibilityService = {
  getGlobalVisibility(): SectionVisibilityMap {
    try {
      const raw = localStorage.getItem(GLOBAL_VISIBILITY_KEY);
      return { ...DEFAULT_GLOBAL_VISIBILITY, ...(raw ? JSON.parse(raw) : {}), ...shared() };
    } catch {
      return { ...DEFAULT_GLOBAL_VISIBILITY, ...shared() };
    }
  },

  saveGlobalVisibility(settings: SectionVisibilityMap) {
    try {
      const before = shared();
      for (const [k, keys] of Object.entries(SHARED) as [SectionKey, string[]][]) {
        if (settings[k] === before[k]) continue;
        // Switched on: also what it sits in and what is in it, or it would stay hidden.
        const all = Object.keys(hiddenNow()).filter((h) => keys.some((key) => h.startsWith(`${key}.`) || key.startsWith(`${h}.`)));
        setShown(settings[k] ? [...keys, ...all] : keys, ['bedside'], settings[k]);
      }
      // Showing one part again shows CareMe itself: the parts that stay off are now off by themselves.
      const now = shared();
      for (const [k, keys] of Object.entries(SHARED) as [SectionKey, string[]][]) if (!settings[k] && now[k]) setShown(keys, ['bedside'], false);
      localStorage.setItem(GLOBAL_VISIBILITY_KEY, JSON.stringify(settings));
      // Reset all per-patient custom overrides so every patient returns to global selection
      localStorage.removeItem(PATIENT_OVERRIDES_KEY);
      window.dispatchEvent(new Event('storage'));
      window.dispatchEvent(new CustomEvent('careinn-global-visibility-updated'));
    } catch (e) {
      console.error('Failed to save global section visibility:', e);
    }
  },

  getAllPatientOverrides(): Record<string, SectionVisibilityMap> {
    try {
      const raw = localStorage.getItem(PATIENT_OVERRIDES_KEY);
      if (!raw) return {};
      return JSON.parse(raw);
    } catch {
      return {};
    }
  },

  getPatientVisibility(roomNo: string): SectionVisibilityMap {
    const overrides = this.getAllPatientOverrides();
    if (overrides[roomNo]) {
      return { ...this.getGlobalVisibility(), ...overrides[roomNo] };
    }
    return this.getGlobalVisibility();
  },

  hasPatientOverride(roomNo: string): boolean {
    const overrides = this.getAllPatientOverrides();
    return !!overrides[roomNo];
  },

  savePatientVisibility(roomNo: string, settings: SectionVisibilityMap) {
    try {
      const overrides = this.getAllPatientOverrides();
      overrides[roomNo] = settings;
      localStorage.setItem(PATIENT_OVERRIDES_KEY, JSON.stringify(overrides));
      window.dispatchEvent(new Event('storage'));
      window.dispatchEvent(new CustomEvent('careinn-patient-visibility-updated', { detail: { roomNo } }));
    } catch (e) {
      console.error('Failed to save patient section visibility override:', e);
    }
  },

  clearPatientOverride(roomNo: string) {
    try {
      const overrides = this.getAllPatientOverrides();
      delete overrides[roomNo];
      localStorage.setItem(PATIENT_OVERRIDES_KEY, JSON.stringify(overrides));
      window.dispatchEvent(new Event('storage'));
      window.dispatchEvent(new CustomEvent('careinn-patient-visibility-updated', { detail: { roomNo } }));
    } catch (e) {
      console.error('Failed to clear patient section visibility override:', e);
    }
  },
};
