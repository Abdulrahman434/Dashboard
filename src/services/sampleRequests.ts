/**
 * Sample requests for CareSuite and the Nurse Station: made up here, only to look at. The switch at the top of the
 * CareSuite Dashboard shows them in place of the real ones, in this browser tab only, until it is switched off.
 * Nothing here is saved or sent to a screen.
 */
import { CARESUITE_EVENT, type CSRequest, type ScreenPlatform, type Team, type WorkflowStep } from './careSuiteService';
import { defaultServices } from './careSuiteDefaults';
import { realOnly } from '../usage/realOnly';

const KEY = 'careinn-caresuite-sample'; // sessionStorage: localStorage would switch it on for the whole hospital
export const sampleOn = () => typeof window !== 'undefined' && sessionStorage.getItem(KEY) === '1' && !realOnly();
export function setSample(on: boolean) {
  if (on) sessionStorage.setItem(KEY, '1'); else sessionStorage.removeItem(KEY);
  window.dispatchEvent(new CustomEvent(CARESUITE_EVENT));
}

// [room, items, step it has reached, minutes ago it was sent, minutes in that step, screen, note]
const ROWS: [string, string[], number, number, number, ScreenPlatform, string?][] = [
  ['302C', ['svc-issue-bathroom'], 0, 2, 2, 'bedside', 'Sink is clogged.'],
  ['304A', ['svc-care-bathroom'], 0, 4, 4, 'tv'],
  ['300B', ['svc-item-water', 'svc-item-pillow'], 1, 9, 5, 'tv'],
  ['305A', ['svc-item-towel', 'svc-item-toiletries'], 2, 20, 12, 'bedside'],
  ['301B', ['svc-issue-ac'], 1, 40, 32, 'bedside', 'Blowing warm air since this morning.'],
  ['303D', ['svc-support-interpreter'], 2, 55, 25, 'bedside', 'Language: Urdu'],
  ['300A', ['svc-item-pillow'], 3, 90, 60, 'tv'],
  ['302E', ['svc-care-trash'], 3, 150, 118, 'bedside'],
];
const at = Date.now();
export function sampleRequests(workflow: WorkflowStep[], teams: Team[]): CSRequest[] {
  const library = new Map(defaultServices('org-demo').library.map((i) => [i.id, i]));
  const steps = workflow.length ? workflow.map((s) => s.status) : ['Sent'];
  return ROWS.map(([room, ids, step, sent, since, source, comment], n) => {
    const items = ids.map((id) => library.get(id)!).map((i) => ({ id: i.id, nameEn: i.nameEn, nameAr: i.nameAr, categoryId: i.categoryId!, type: i.type, priority: i.priority }));
    const last = Math.min(step, steps.length - 1), createdAt = at - sent * 60000, changed = at - since * 60000;
    return {
      id: `sample-${n + 1}`, items, room, place: room, mrn: '', source, serial: '', comment, status: steps[last], type: items[0].type,
      priority: (['High', 'Medium', 'Low'] as const).find((p) => items.some((i) => i.priority === p))!, createdAt, lastStatusChangeAt: changed,
      assignedTeamId: teams.find((t) => t.categoryIds.includes(items[0].categoryId))?.id ?? null, assignedUserId: null,
      history: steps.slice(0, last + 1).map((status, i) => ({ status, timestamp: last ? createdAt + ((changed - createdAt) * i) / last : createdAt })),
    };
  });
}
