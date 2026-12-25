/**
 * Admin store — single pub/sub store persisted to localStorage.
 *
 * Interim only: TODO(backend) replace `mutate` with API calls. The backend
 * must enforce the same rules (organization isolation, permissions, unique
 * group-per-device rules, dependency checks) — the checks here are UX only.
 */
import { useSyncExternalStore } from 'react';
import { DEVICE_TEMPLATES } from '../../data/deviceTemplates';
import { oneDefaultGroup } from '../../services/deviceGroups';
import { buildSeed, CARETV_211, ORGS } from './seed';
import type { AdminDb, ID, Role } from './types';

const KEY = 'careinn_admin_db_v1';
const SESSION_KEY = 'careinn_admin_session';

let db: AdminDb = load();
const listeners = new Set<() => void>();

function load(): AdminDb {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && raw.version === 1) {
      // add the CareInn 1.6.3 store entry to data saved before it existed
      if (!raw.software.some((x: { id: string }) => x.id === 'sw-163')) {
        const sw = buildSeed().software.find(x => x.id === 'sw-163');
        if (sw) raw.software.unshift(sw);
      }
      // add the CareInn TV app (Android TV / set-top box) to data saved before it existed
      if (!raw.software.some((x: { id: string }) => x.id === CARETV_211.id)) raw.software.push(CARETV_211);
      // The TV layouts are the ones the TVs can draw: add new ones, and replace the saved text and picture of the others.
      DEVICE_TEMPLATES.filter(t => t.device === 'tv').forEach(t => {
        const now = { id: t.id, name: t.name, deviceType: t.device, thumbnail: t.thumbnail, description: t.description };
        const i = raw.templates.findIndex((x: { id: string }) => x.id === t.id);
        if (i < 0) raw.templates.push(now); else raw.templates[i] = now;
      });
      // add device settings introduced later, and keep labels in sync
      const seedDefs = buildSeed().configDefs;
      seedDefs.forEach((def, i) => {
        const have = raw.configDefs.find((x: { key: string }) => x.key === def.key);
        if (!have) raw.configDefs.splice(Math.min(i, raw.configDefs.length), 0, def);
        else have.label = def.label;
      });
      // demo devices are gone: only real, registered terminals are kept
      raw.devices = raw.devices.filter((x: { id: string }) => !/^dev-\d+$/.test(x.id));
      if (!raw.orgToggles) raw.orgToggles = [];
      // The sites are the hospitals with a sign-in; the old sample sites are hidden (sites are never deleted).
      ORGS.forEach(o => { if (!raw.organizations.some((x: { id: string }) => x.id === o.id)) raw.organizations.push({ ...o, createdAt: new Date().toISOString() }); });
      raw.organizations.forEach((x: { id: string; demo?: boolean; hidden?: boolean }) => { if (x.demo && (x.id === 'org-north' || x.id === 'org-gulf')) x.hidden = true; });
      // One group named Default at every site. Moments may name a group by its id: such a group stays.
      const used = ['careinn_moments', 'careinn_moment_settings', 'careinn-device-overrides'].map(k => localStorage.getItem(k) ?? '').join();
      oneDefaultGroup(raw, g => used.includes(`"${g.id}"`) || used.includes(`"group":${JSON.stringify(g.name)}`));
      // Test devices from the remote-control POC are not real terminals.
      if (Array.isArray(raw.devices)) raw.devices = raw.devices.filter((d: { serial?: string }) => !/^CT-TEST-/i.test(d.serial ?? ''));
      const careinn163 = raw.software.find((x: { id: string }) => x.id === 'sw-163');
      if (careinn163 && !careinn163.downloadUrl) careinn163.downloadUrl = '/apps/careinn_1.6.3.apk';
      // Site logins are Supabase accounts now. Passwords once typed here were kept as readable text: remove them, also from the server.
      const typed = (raw.users ?? []).filter((x: { password?: string }) => 'password' in x);
      typed.forEach((x: { password?: string }) => { delete x.password; });
      if (typed.length) localStorage.setItem(KEY, JSON.stringify(raw));
      return raw;
    }
  } catch { /* ignore */ }
  const seed = buildSeed();
  try { localStorage.setItem(KEY, JSON.stringify(seed)); } catch { /* ignore */ }
  return seed;
}

// Saved in another tab, or by someone else: follow it, so the next save here starts from theirs.
if (typeof window !== 'undefined') window.addEventListener('storage', e => {
  if (e.key === KEY && e.newValue !== null) { db = load(); listeners.forEach(l => l()); }
});
if (typeof window !== 'undefined') window.addEventListener('careinn-backend-remote', e => {
  if ((e as CustomEvent).detail?.key !== KEY || localStorage.getItem(KEY) === null) return;
  db = load(); listeners.forEach(l => l());
});

function emit() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* quota — keep in memory */ }
  listeners.forEach(l => l());
}

export function useAdminDb(): AdminDb {
  return useSyncExternalStore(
    cb => { listeners.add(cb); return () => listeners.delete(cb); },
    () => db,
  );
}

export const getDb = () => db;

export const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// ── Session (who is acting) ──────────────────────────────────────────────────
export interface AdminSession { email: string; role: Role }

export function getSession(): AdminSession {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    if (s?.email && s?.role) return s;
  } catch { /* ignore */ }
  const user = (() => { try { return JSON.parse(localStorage.getItem('careinn-user-info') || 'null'); } catch { return null; } })();
  return { email: user?.email || 'admin@careinn.demo', role: 'super-admin' };
}

export function setSessionRole(role: Role) {
  localStorage.setItem(SESSION_KEY, JSON.stringify({ ...getSession(), role }));
  db = { ...db }; // new snapshot so subscribers re-render with the new permissions
  listeners.forEach(l => l());
}

export type Permission =
  | 'org.manage' | 'license.manage' | 'device.manage' | 'device.reassign' | 'content.manage'
  | 'software.manage' | 'deploy' | 'infra.manage' | 'users.manage' | 'patient.config' | 'logs.view';

const ROLE_PERMS: Record<Role, Permission[] | '*'> = {
  'super-admin': '*',
  'org-admin': ['device.manage', 'content.manage', 'deploy', 'infra.manage', 'users.manage', 'patient.config', 'logs.view'],
  'it-admin': ['device.manage', 'deploy', 'infra.manage', 'logs.view'],
  'content-manager': ['content.manage'],
  support: ['logs.view', 'device.manage'],
  'read-only': [],
};

export const ROLE_LABELS: Record<Role, string> = {
  'super-admin': 'Super Administrator',
  'org-admin': 'Organization Administrator',
  'it-admin': 'IT Administrator',
  'content-manager': 'Content Manager',
  support: 'Technical Support',
  'read-only': 'Read-Only User',
};

export function can(p: Permission, role: Role = getSession().role) {
  const perms = ROLE_PERMS[role];
  return perms === '*' || perms.includes(p);
}

// ── Mutations ────────────────────────────────────────────────────────────────
export interface AuditInput {
  action: string;
  resource: string;
  orgId?: ID | null;
  detail?: string;
}

/**
 * Apply a change and record it in the audit log. `fn` receives a draft copy.
 * Returns false (and logs a failure) if the session lacks the permission.
 */
export function mutate(perm: Permission, audit: AuditInput, fn: (draft: AdminDb) => void): boolean {
  const session = getSession();
  const entry = {
    id: uid('log'),
    at: new Date().toISOString(),
    actor: session.email,
    orgId: audit.orgId ?? null,
    action: audit.action,
    resource: audit.resource,
    detail: audit.detail ? redact(audit.detail) : undefined,
  };
  if (!can(perm, session.role)) {
    db = { ...db, audit: [{ ...entry, result: 'failure' as const, detail: `Denied: ${ROLE_LABELS[session.role]} lacks ${perm}` }, ...db.audit] };
    emit();
    return false;
  }
  const draft: AdminDb = structuredClone(db);
  fn(draft);
  draft.audit = [{ ...entry, result: 'success' as const }, ...draft.audit].slice(0, 2000);
  db = draft;
  emit();
  return true;
}

/** Mask anything that looks like a secret before it reaches the log. */
function redact(s: string) {
  return s.replace(/(key|token|secret|password)\s*[:=]\s*\S+/gi, '$1: ••••');
}

export function resetDemoData() {
  const fresh = buildSeed();
  fresh.audit = [{ id: uid('log'), at: new Date().toISOString(), actor: getSession().email, orgId: null, action: 'Demo data reset', resource: 'Admin store', result: 'success' }, ...fresh.audit];
  db = fresh;
  emit();
}

// ── Selectors ────────────────────────────────────────────────────────────────
export const orgName = (d: AdminDb, id: ID | null) =>
  id ? d.organizations.find(o => o.id === id)?.name ?? 'Unknown' : 'Unassigned';

export function orgDeviceStats(d: AdminDb, orgId: ID) {
  const devs = d.devices.filter(x => x.orgId === orgId);
  const allowed = d.subscriptions.filter(s => s.orgId === orgId).reduce((n, s) => n + s.allowedDevices, 0);
  const expiries = d.subscriptions.filter(s => s.orgId === orgId).map(s => s.expiryDate).sort();
  return {
    total: devs.length,
    registered: devs.filter(x => x.registered).length,
    online: devs.filter(x => x.registered && x.online).length, // pass the db from useLiveDb (admin/lib/fleet)
    allowed,
    expiry: expiries[0] ?? null,
  };
}

export const daysUntil = (date: string | null) =>
  date ? Math.ceil((new Date(date).getTime() - Date.now()) / 86_400_000) : null;

export function subscriptionStatus(expiry: string | null): 'active' | 'expiring' | 'expired' | 'none' {
  const n = daysUntil(expiry);
  if (n === null) return 'none';
  if (n < 0) return 'expired';
  if (n <= 30) return 'expiring';
  return 'active';
}
