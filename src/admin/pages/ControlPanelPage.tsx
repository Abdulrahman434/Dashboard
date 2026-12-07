/**
 * Control Panel — central operational controls: global configuration defaults,
 * the demo "acting as" role, and demo data reset.
 * TODO(backend): PUT /config-defaults; roles come from the identity provider.
 */
import { useState } from 'react';
import { SlidersHorizontal, RotateCcw, Save, ArrowRight } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { useAdminDb, mutate, can, getSession, setSessionRole, resetDemoData, ROLE_LABELS, orgName } from '../store/adminStore';
import type { AdminDb, ConfigDefinition, Role } from '../store/types';
import { PageHeader, PageBody, Card, Btn, Toggle, StatusBadge, InfoBanner, ConfirmDialog, EmptyState, inputCls } from '../ui';

type Val = ConfigDefinition['defaultValue'];

function display(db: AdminDb, def: ConfigDefinition, v: Val) {
  if (v === null || v === '') return '—';
  if (def.kind === 'boolean') return v ? 'On' : 'Off';
  if (def.kind === 'reference') {
    if (def.reference === 'asset') return db.assets.find(a => a.id === v)?.nameEn ?? 'Missing asset';
    const s = db.servers.find(x => x.id === v);
    return s ? `${s.name} (${orgName(db, s.orgId)})` : 'Missing server';
  }
  return String(v);
}

function ValueEditor({ db, def, value, onChange, disabled }: { db: AdminDb; def: ConfigDefinition; value: Val; onChange: (v: Val) => void; disabled: boolean }) {
  switch (def.kind) {
    case 'boolean':
      return <Toggle label={def.label} checked={!!value} disabled={disabled} onChange={onChange} />;
    case 'number':
      return <input type="number" className={inputCls} disabled={disabled} value={value === null ? '' : String(value)} aria-label={def.label}
        onChange={e => onChange(e.target.value === '' ? null : Number(e.target.value))} />;
    case 'select':
      return (
        <select className={inputCls} disabled={disabled} value={value === null ? '' : String(value)} aria-label={def.label} onChange={e => onChange(e.target.value || null)}>
          <option value="">Not set</option>
          {def.options?.map(o => <option key={o} value={o}>{o}</option>)}
        </select>
      );
    case 'reference': {
      const opts = def.reference === 'asset'
        ? db.assets.filter(a => a.available).map(a => ({ id: a.id, label: `${a.nameEn} (${a.type})` }))
        : db.servers.map(s => ({ id: s.id, label: `${s.name} · ${s.host} (${orgName(db, s.orgId)})` }));
      return (
        <select className={inputCls} disabled={disabled} value={value === null ? '' : String(value)} aria-label={def.label} onChange={e => onChange(e.target.value || null)}>
          <option value="">None</option>
          {opts.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      );
    }
    default:
      return <input className={inputCls} disabled={disabled} value={value === null ? '' : String(value)} aria-label={def.label} onChange={e => onChange(e.target.value)} />;
  }
}

export default function ControlPanelPage() {
  const db = useAdminDb();
  const [drafts, setDrafts] = useState<Record<string, Val>>({});
  const [resetOpen, setResetOpen] = useState(false);
  const session = getSession();
  const editable = can('org.manage');

  const save = (def: ConfigDefinition) => {
    if (!(def.key in drafts)) return;
    const next = drafts[def.key];
    if (def.kind === 'number' && next !== null && !Number.isFinite(next as number)) return toast.error('Enter a valid number');
    const ok = mutate('org.manage', {
      action: 'Update global default', resource: `Config ${def.key}`,
      detail: `${display(db, def, def.defaultValue)} → ${display(db, def, next)}`,
    }, d => {
      const target = d.configDefs.find(c => c.key === def.key);
      if (target) target.defaultValue = next;
    });
    if (ok) {
      toast.success(`${def.label} default saved. Organizations without an override pick it up on their next sync.`);
      setDrafts(({ [def.key]: _, ...rest }) => rest);
    } else toast.error('You do not have permission to change global defaults');
  };

  return (
    <div className="h-full flex flex-col">
      <PageHeader icon={<SlidersHorizontal size={18} />} title="Control Panel" subtitle="Global defaults and portal controls" />
      <PageBody>
        <Card title="Global default configuration" pad={false}>
          <div className="px-5 py-3 border-b border-gray-100 text-[13px] text-[#6B7280]">
            <div className="flex flex-wrap items-center gap-1.5 text-[#16274D] font-medium mb-1">
              Global default <ArrowRight size={13} /> Organization <ArrowRight size={13} /> Group <ArrowRight size={13} /> Device
            </div>
            The most specific value wins. A device uses its own override if set, otherwise its group's, then its organization's, then the global default below.
            Changing a default affects only organizations that have not overridden the key.
          </div>
          {db.configDefs.length === 0 ? <EmptyState title="No configuration keys defined" /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead className="bg-[#F8FAFC] text-[#16274D]"><tr>
                  <th className="px-5 py-2 text-start font-semibold">Setting</th>
                  <th className="px-4 py-2 text-start font-semibold">Type</th>
                  <th className="px-4 py-2 text-start font-semibold w-[280px]">Default value</th>
                  <th className="px-4 py-2 text-start font-semibold">Org overrides</th>
                  <th className="px-4 py-2" />
                </tr></thead>
                <tbody className="divide-y divide-gray-100 text-[#16274D]">
                  {db.configDefs.map(def => {
                    const dirty = def.key in drafts;
                    const value = dirty ? drafts[def.key] : def.defaultValue;
                    const overrides = db.orgConfigs.filter(c => c.key === def.key);
                    return (
                      <tr key={def.key} className="align-top">
                        <td className="px-5 py-3">
                          <div className="font-medium">{def.label}</div>
                          <div className="text-[12px] text-[#6B7280] max-w-[380px]">{def.description}</div>
                          <div className="text-[11px] font-mono text-gray-400 mt-0.5">{def.key}</div>
                        </td>
                        <td className="px-4 py-3"><StatusBadge tone="gray">{def.kind === 'reference' ? `${def.reference} ref` : def.kind}</StatusBadge></td>
                        <td className="px-4 py-3">
                          <ValueEditor db={db} def={def} value={value} disabled={!editable}
                            onChange={v => setDrafts(cur => ({ ...cur, [def.key]: v }))} />
                        </td>
                        <td className="px-4 py-3">
                          {overrides.length === 0 ? <span className="text-[#6B7280]">None</span> : (
                            <span title={overrides.map(o => `${orgName(db, o.orgId)}: ${display(db, def, o.value)}`).join('\n')}>
                              <StatusBadge tone="blue">{overrides.length} org{overrides.length === 1 ? '' : 's'}</StatusBadge>
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-end">
                          {dirty && <>
                            <Btn variant="ghost" className="h-[32px] px-2" onClick={() => setDrafts(({ [def.key]: _, ...rest }) => rest)}>Cancel</Btn>
                            <Btn className="h-[32px] px-3" perm="org.manage" onClick={() => save(def)}><Save size={14} />Save</Btn>
                          </>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card title="Acting as">
            <label className="block text-[13px] font-medium text-[#16274D] mb-1" htmlFor="acting-role">Role for this session</label>
            <select id="acting-role" className={inputCls} value={session.role}
              onChange={e => { setSessionRole(e.target.value as Role); toast.success(`Now acting as ${ROLE_LABELS[e.target.value as Role]}`); }}>
              {(Object.keys(ROLE_LABELS) as Role[]).map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
            </select>
            <p className="text-[12px] text-[#6B7280] mt-2">
              Preview how the portal behaves for each role. Buttons the role cannot use are disabled and denied attempts are logged.
              This is a demo switch only — real authorization must be enforced by the backend for every request.
            </p>
          </Card>
          <Card title="Demo data">
            <InfoBanner title="All data is stored in this browser" tone="warn">
              Nothing is sent to a server yet. Resetting restores the original demo organizations, devices and content and clears the audit log.
            </InfoBanner>
            <div className="mt-3"><Btn variant="danger" perm="org.manage" onClick={() => setResetOpen(true)}><RotateCcw size={15} />Reset demo data</Btn></div>
          </Card>
        </div>
      </PageBody>

      {resetOpen && (
        <ConfirmDialog danger title="Reset demo data" confirmLabel="Reset"
          message={<>This replaces everything in this browser — {db.organizations.length} organizations, {db.devices.length} devices, all assignments, configuration and {db.audit.length} audit entries — with the original demo data. It cannot be undone.</>}
          onConfirm={() => { resetDemoData(); setDrafts({}); toast.success('Demo data restored'); }}
          onClose={() => setResetOpen(false)} />
      )}
    </div>
  );
}
