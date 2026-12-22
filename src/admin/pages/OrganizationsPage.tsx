import { useLiveDb } from '../lib/deviceLink';
/**
 * Sites — list of organizations (hospitals). Opening a row enters the
 * organization workspace. Sites are never deleted: they can only be hidden,
 * which keeps every license, device and setting. TODO(backend): POST /organizations.
 */
import { CITIES } from '../store/cities';
import { useEffect, useState } from 'react';
import { backendOn, openSiteDashboard } from '../../backend/sync';
import { fetchSiteKeys, rotateSiteKey, type SiteKey } from '../../usage/tablets';
import { Building2, Plus, Eye, EyeOff, LayoutList, LayoutGrid, KeyRound, Copy, MonitorSmartphone } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { useAdminDb, mutate, uid, orgDeviceStats, subscriptionStatus } from '../store/adminStore';
import type { Organization, DeploymentType, Group } from '../store/types';
import {
  PageHeader, PageBody, Btn, IconBtn, DataTable, StatusBadge, Meter, FormDrawer, EmptyState, Modal, cx, fmtDate,
  type Column, type FormField,
} from '../ui';
import { navigate } from '../router';

const STATUS_TONE = { active: 'green', trial: 'blue', suspended: 'red' } as const;
const EXPIRY_COLOR = { active: 'text-[#16274D]', expiring: 'text-amber-600', expired: 'text-red-600', none: 'text-[#6B7280]' } as const;

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join('');

function Logo({ name }: { name: string }) {
  return <div className="w-8 h-8 rounded-lg bg-[#16274D] text-white text-[12px] font-semibold flex items-center justify-center shrink-0">{initials(name)}</div>;
}

interface NewOrg { name: string; nameAr: string; city: string; status: string }

const DEFAULT_GROUPS = [
  { code: 'GEN', name: 'General', description: 'Default group for all devices' },
  { code: 'INP', name: 'Inpatient', description: 'Inpatient wards' },
  { code: 'VIP', name: 'VIP', description: 'VIP suites' },
  { code: 'NS', name: 'Nurse Station', description: 'Nurse station terminals' },
];

export default function OrganizationsPage() {
  const db = useLiveDb(useAdminDb());
  const [view, setView] = useState<'table' | 'cards'>('table');
  const [adding, setAdding] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const hiddenCount = db.organizations.filter(o => o.hidden).length;
  const rows = db.organizations.filter(o => showHidden || !o.hidden);

  const open = (o: Organization) => navigate('/admin/organizations/' + o.id);

  /** Hide / show a site. Nothing is removed — licenses, devices and settings stay. */
  const setHidden = (o: Organization, hidden: boolean) => {
    const ok = mutate('org.manage', { action: hidden ? 'Site hidden' : 'Site shown', resource: `Organization ${o.code}`, orgId: o.id }, d => {
      const x = d.organizations.find(y => y.id === o.id); if (x) x.hidden = hidden;
    });
    if (!ok) return toast.error('You do not have permission to change sites');
    toast.success(hidden ? `${o.name} hidden` : `${o.name} is visible again`,
      hidden ? { action: { label: 'Undo', onClick: () => setHidden(o, false) } } : undefined);
  };

  const create = (v: NewOrg) => {
    const id = uid('org');
    const base = v.name.trim().split(/\s+/).map(w => w[0]).join('').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'SITE';
    let code = base, n = 2;
    while (db.organizations.some(o => o.code.toUpperCase() === code)) code = `${base}-${n++}`;
    const ok = mutate('org.manage', { action: 'Create organization', resource: `Organization ${code}`, orgId: id, detail: `${v.name} · 4 default groups` }, d => {
      d.organizations.push({
        id, code, name: v.name.trim(), nameAr: v.nameAr.trim(), city: v.city.trim(),
        status: v.status as Organization['status'], deploymentType: 'cloud' as DeploymentType,
        createdAt: new Date().toISOString(),
      });
      const groups: Group[] = DEFAULT_GROUPS.map(g => ({ id: uid('grp'), orgId: id, code: g.code, name: g.name, description: g.description, active: true }));
      d.groups.push(...groups);
    });
    if (ok) { toast.success(`${v.name} created`); setAdding(false); } else toast.error('You do not have permission to create organizations');
  };

  const stats = (o: Organization) => orgDeviceStats(db, o.id);
  const [keys, setKeys] = useState<SiteKey[]>([]);
  const [keyFor, setKeyFor] = useState<Organization | null>(null);
  useEffect(() => { void fetchSiteKeys().then(setKeys); }, []);
  const keyOf = (o: Organization) => keys.find(k => k.site === o.id);

  const columns: Column<Organization>[] = [
    { key: 'name', header: 'Site', sort: o => o.name, render: o => (
      <div className={cx('flex items-center gap-3', o.hidden && 'opacity-50')}><Logo name={o.name} />
        <div className="min-w-0"><div className="font-medium flex items-center gap-2">{o.name}{o.hidden && <StatusBadge tone="gray">Hidden</StatusBadge>}</div><div className="text-[12px] text-[#6B7280]" dir="rtl">{o.nameAr}</div></div>
      </div>) },
    { key: 'status', header: 'Status', sort: o => o.status, render: o => <StatusBadge tone={STATUS_TONE[o.status]} dot>{o.status}</StatusBadge> },
    { key: 'allowed', header: 'Allowed', sort: o => stats(o).allowed, render: o => <span className="font-medium">{stats(o).allowed.toLocaleString()}</span> },
    { key: 'devices', header: 'Registered / Active', sort: o => stats(o).registered, render: o => { const s = stats(o); return (
      <div className="space-y-1 min-w-[140px]">
        <div className="text-[12px]"><span className="font-medium">{s.registered.toLocaleString()}</span> registered · <span className="font-medium">{s.online.toLocaleString()}</span> active</div>
        <Meter value={s.online} max={Math.max(s.registered, 1)} />
      </div>); } },
    { key: 'expiry', header: 'License expiry', sort: o => stats(o).expiry ?? '', render: o => { const e = stats(o).expiry; return (
      <span className={EXPIRY_COLOR[subscriptionStatus(e)]}>{fmtDate(e)}</span>); } },
    ...(backendOn ? [{ key: 'tabletKey', header: 'Tablet key', sort: (o: Organization) => keyOf(o)?.created_at ?? '', render: (o: Organization) => { const k = keyOf(o); return k
      ? <span className="font-mono text-[12.5px] text-[#16274D]">•••• {k.last4}</span>
      : <span className="text-[#9CA3AF]">None</span>; } }] : []),
    { key: 'actions', header: '', className: 'w-10', render: o => (
      <span onClick={e => e.stopPropagation()} className="inline-flex">
        <IconBtn label={`Open the dashboard of ${o.name}`} perm="org.manage" onClick={() => { openSiteDashboard(o.id).catch(e => toast.error(e instanceof Error ? e.message : String(e))); }}><MonitorSmartphone size={15} /></IconBtn>
        {backendOn && <IconBtn label={`Tablet key for ${o.name}`} perm="org.manage" onClick={() => setKeyFor(o)}><KeyRound size={15} /></IconBtn>}
        {o.hidden
          ? <IconBtn label={`Show ${o.name}`} perm="org.manage" onClick={() => setHidden(o, false)}><Eye size={15} /></IconBtn>
          : <IconBtn label={`Hide ${o.name}`} tone="muted" perm="org.manage" onClick={() => setHidden(o, true)}><EyeOff size={15} /></IconBtn>}
      </span>) },
  ];

  const fields: FormField<NewOrg>[] = [
    { name: 'name', label: 'Name (English)', required: true },
    { name: 'nameAr', label: 'Name (Arabic)', required: true, dir: 'rtl' },
    { name: 'city', label: 'City', kind: 'select', required: true, options: CITIES.map(c => ({ value: c.name, label: `${c.name} · ${c.country}` })) },
    { name: 'status', label: 'Status', kind: 'select', required: true,
      options: [{ value: 'active', label: 'Active' }, { value: 'trial', label: 'Trial' }, { value: 'suspended', label: 'Suspended' }] },
  ];

  return (
    <div className="h-full flex flex-col">
      <PageHeader icon={<Building2 size={18} />} title="Sites" subtitle={`${db.organizations.length - hiddenCount} organizations`}
        actions={<Btn perm="org.manage" onClick={() => setAdding(true)}><Plus size={15} />Add New Site</Btn>} />
      <PageBody>
        {view === 'table' ? (
          <DataTable rows={rows} columns={columns} rowKey={o => o.id} itemLabel="sites"
            search={o => `${o.name} ${o.nameAr} ${o.city}`} onRowClick={open}
            emptyTitle="No sites yet" emptyHint="Add a site to start registering devices."
            toolbar={<><HiddenToggle count={hiddenCount} on={showHidden} onChange={setShowHidden} /><ViewToggle view={view} onChange={setView} /></>} />
        ) : (
          <>
            <div className="flex justify-end gap-2"><HiddenToggle count={hiddenCount} on={showHidden} onChange={setShowHidden} /><ViewToggle view={view} onChange={setView} /></div>
            {rows.length === 0 ? <EmptyState title="No sites yet" /> : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {rows.map(o => {
                  const s = stats(o); const st = subscriptionStatus(s.expiry);
                  return (
                    <button key={o.id} onClick={() => open(o)} className={cx('text-start bg-white rounded-xl border border-gray-200 shadow-sm p-4 hover:border-[#4EBEE3] transition-colors', o.hidden && 'opacity-50')}>
                      <div className="flex items-center gap-3 mb-3"><Logo name={o.name} />
                        <div className="min-w-0 flex-1"><div className="font-medium text-[#16274D] truncate">{o.name}</div><div className="text-[12px] text-[#6B7280]">{o.city}</div></div>
                        <StatusBadge tone={STATUS_TONE[o.status]} dot>{o.status}</StatusBadge>
                      </div>
                      <div className="text-[12px] text-[#6B7280] mb-1">Allowed <span className="font-medium text-[#16274D]">{s.allowed.toLocaleString()}</span></div>
                      <div className="text-[12px] text-[#16274D] mb-1">{s.registered.toLocaleString()} registered · {s.online.toLocaleString()} active</div>
                      <Meter value={s.online} max={Math.max(s.registered, 1)} />
                      <div className="text-[12px] text-[#6B7280] mt-2">License expiry: <span className={EXPIRY_COLOR[st]}>{fmtDate(s.expiry)}</span></div>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}
      </PageBody>

      {adding && (
        <FormDrawer<NewOrg> title="Add New Site" saveLabel="Create site" fields={fields}
          initial={{ name: '', nameAr: '', city: '', status: 'trial' }}
          onSave={create} onClose={() => setAdding(false)} />
      )}
      {keyFor && <TabletKeyDialog org={keyFor} current={keyOf(keyFor)} onClose={() => setKeyFor(null)} onMade={() => void fetchSiteKeys().then(setKeys)} />}
    </div>
  );
}

function HiddenToggle({ count, on, onChange }: { count: number; on: boolean; onChange: (v: boolean) => void }) {
  if (!count) return null;
  return (
    <button aria-pressed={on} onClick={() => onChange(!on)}
      className={cx('ms-auto h-[38px] px-3 rounded-lg border-2 text-[13px] inline-flex items-center gap-2', on ? 'border-[#4EBEE3] bg-[#4EBEE3]/10 text-[#16274D]' : 'border-gray-200 text-[#6B7280] hover:border-[#4EBEE3]')}>
      {on ? <Eye size={15} /> : <EyeOff size={15} />}{on ? 'Hide hidden sites' : `Show hidden (${count})`}
    </button>
  );
}

function ViewToggle({ view, onChange }: { view: 'table' | 'cards'; onChange: (v: 'table' | 'cards') => void }) {
  return (
    <div className="inline-flex rounded-lg border-2 border-gray-200 overflow-hidden" role="group" aria-label="View">
      {([['table', LayoutList, 'Table view'], ['cards', LayoutGrid, 'Card view']] as const).map(([id, Icon, label]) => (
        <button key={id} aria-label={label} aria-pressed={view === id} title={label} onClick={() => onChange(id)}
          className={cx('px-2.5 h-[34px] flex items-center', view === id ? 'bg-[#4EBEE3] text-white' : 'bg-white text-[#16274D] hover:bg-gray-50')}>
          <Icon size={16} />
        </button>
      ))}
    </div>
  );
}

/** A site's tablet key: registered tablets receive it automatically; also shown on the site's API Key page. */
function TabletKeyDialog({ org, current, onClose, onMade }: { org: Organization; current?: SiteKey; onClose: () => void; onMade: () => void }) {
  const [made, setMade] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true);
    try { setMade(await rotateSiteKey(org.id)); onMade(); toast.success(current ? 'New key made. The old key no longer works.' : 'Key made'); }
    catch (e) { toast.error(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  const copy = async () => { if (!made) return; try { await navigator.clipboard.writeText(made); toast.success('Key copied'); } catch { toast.error('Could not copy; select the key and copy it.'); } };
  return (
    <Modal title={`Tablet key — ${org.name}`} icon={<KeyRound size={18} />} onClose={onClose}
      footer={made ? <Btn onClick={onClose}>Done</Btn> : <><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn onClick={make} disabled={busy}>{busy ? 'Making…' : current ? 'Replace key' : 'Make key'}</Btn></>}>
      {made ? (
        <div className="space-y-3">
          <p className="text-[13px] text-[#16274D]">Tablets registered to this site in Device Inventory switch to it by themselves. It is also on the site's API Key page.</p>
          <div className="flex items-center gap-2">
            <code className="flex-1 px-3 py-2.5 rounded-lg bg-[#F8FAFC] border border-[#E5E7EB] font-mono text-[13px] text-[#16274D] break-all select-all">{made}</code>
            <IconBtn label="Copy key" onClick={copy}><Copy size={15} /></IconBtn>
          </div>
        </div>
      ) : current ? (
        <p className="text-[13px] text-[#16274D]">Current key ends in <span className="font-mono">{current.last4}</span>, made {fmtDate(current.created_at)}{current.created_by ? ` by ${current.created_by}` : ''}. Replacing it disconnects every tablet of this site until they get the new key.</p>
      ) : (
        <p className="text-[13px] text-[#16274D]">This site has no tablet key yet.</p>
      )}
    </Modal>
  );
}

