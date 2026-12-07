import { useState } from 'react';
import { RotateCcw, Save } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { can, mutate } from '../../../store/adminStore';
import { Btn, Card, ConfirmDialog, InfoBanner, StatusBadge, Toggle, cx, fmtAgo, inputCls } from '../../../ui';
import type { AdminDb, ConfigDefinition, OrgConfig } from '../../../store/types';
import { SyncBadge, nowIso, type OrgTabProps } from '../../shared';

type Value = ConfigDefinition['defaultValue'];

function refOptions(db: AdminDb, orgId: string, def: ConfigDefinition) {
  if (def.reference === 'asset') {
    const active = new Set(db.orgAssets.filter(a => a.orgId === orgId && a.active).map(a => a.assetId));
    return db.assets.filter(a => active.has(a.id)).map(a => ({ value: a.id, label: `${a.nameEn} (${a.type})` }));
  }
  return db.servers.filter(s => s.orgId === orgId).map(s => ({ value: s.id, label: `${s.name} — ${s.host}${s.active ? '' : ' (inactive)'}` }));
}

function display(db: AdminDb, orgId: string, def: ConfigDefinition, v: Value): string {
  if (def.kind === 'boolean') return v ? 'On' : 'Off';
  if (v === null || v === '') return 'Not set';
  if (def.kind === 'reference') return refOptions(db, orgId, def).find(o => o.value === v)?.label ?? `Missing reference (${String(v)})`;
  return String(v);
}

function ConfigRow({ db, orgId, def, override }: { db: AdminDb; orgId: string; def: ConfigDefinition; override: OrgConfig | undefined }) {
  const effective: Value = override ? override.value : def.defaultValue;
  const [draft, setDraft] = useState<Value>(effective);
  const [confirmReset, setConfirmReset] = useState(false);
  const dirty = draft !== effective;
  const editable = can('device.manage');

  const save = () => {
    if (def.kind === 'number' && (draft === '' || draft === null || Number.isNaN(Number(draft)))) return toast.error(`${def.label} needs a number.`);
    const value: Value = def.kind === 'number' ? Number(draft) : draft === '' && def.kind === 'reference' ? null : draft;
    const ok = mutate('device.manage', { action: override ? 'Configuration override updated' : 'Configuration override created',
      resource: `Config ${def.key}`, orgId, detail: `${def.label} = ${display(db, orgId, def, value)}` }, d => {
      const row = d.orgConfigs.find(c => c.orgId === orgId && c.key === def.key);
      if (row) Object.assign(row, { value, version: row.version + 1, updatedAt: nowIso(), sync: 'pending' });
      else d.orgConfigs.push({ orgId, key: def.key, value, version: 1, updatedAt: nowIso(), sync: 'pending' });
    });
    if (!ok) return toast.error('You do not have permission to change device settings.');
    toast.success(`${def.label} saved — pending delivery to devices`);
  };

  const reset = () => {
    const ok = mutate('device.manage', { action: 'Configuration override removed', resource: `Config ${def.key}`, orgId,
      detail: `${def.label} back to global default` }, d => {
      d.orgConfigs = d.orgConfigs.filter(c => !(c.orgId === orgId && c.key === def.key));
    });
    if (!ok) return toast.error('You do not have permission to change device settings.');
    toast.success(`${def.label} now inherits the global default`);
  };

  let editor;
  if (def.kind === 'boolean') {
    editor = (
      <div className="flex items-center gap-2">
        <Toggle label={def.label} checked={!!draft} disabled={!editable} onChange={v => setDraft(v)} />
        <span className="text-[13px] text-[#16274D]">{draft ? 'On' : 'Off'}</span>
      </div>
    );
  } else if (def.kind === 'select' || def.kind === 'reference') {
    const opts = def.kind === 'select' ? (def.options ?? []).map(o => ({ value: o, label: o })) : refOptions(db, orgId, def);
    editor = (
      <select aria-label={def.label} value={draft === null ? '' : String(draft)} disabled={!editable}
        onChange={e => setDraft(e.target.value === '' && def.kind === 'reference' ? null : e.target.value)} className={cx(inputCls, 'max-w-[260px]')}>
        {def.kind === 'reference' && <option value="">None</option>}
        {opts.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    );
  } else {
    editor = (
      <input aria-label={def.label} type={def.kind === 'number' ? 'number' : 'text'} disabled={!editable}
        value={draft === null ? '' : String(draft)}
        onChange={e => setDraft(def.kind === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)}
        className={cx(inputCls, 'max-w-[200px]')} />
    );
  }

  return (
    <tr className="align-top">
      <td className="px-5 py-3">
        <div className="font-medium text-[#16274D]">{def.label}</div>
        <div className="text-[12px] text-[#6B7280] max-w-md">{def.description}</div>
        {def.kind === 'reference' && refOptions(db, orgId, def).length === 0 && (
          <div className="text-[12px] text-amber-700 mt-1">No {def.reference === 'asset' ? 'activated assets' : 'servers'} in this organization to pick from.</div>
        )}
      </td>
      <td className="px-5 py-3">
        <div className="text-[13px] font-medium text-[#16274D]">{display(db, orgId, def, effective)}</div>
        {!override && <div className="text-[11px] text-[#6B7280]">Not configured — inherits default</div>}
      </td>
      <td className="px-5 py-3 space-y-1">
        {override
          ? <StatusBadge tone="navy">Organization override</StatusBadge>
          : <StatusBadge tone="gray">Global default</StatusBadge>}
        {override && <div className="text-[11px] text-[#6B7280]">v{override.version} · {fmtAgo(override.updatedAt)}</div>}
      </td>
      <td className="px-5 py-3">{override ? <SyncBadge state={override.sync} /> : <span className="text-[12px] text-[#6B7280]">—</span>}</td>
      <td className="px-5 py-3">{editor}</td>
      <td className="px-5 py-3 whitespace-nowrap text-end space-x-1 rtl:space-x-reverse">
        <Btn perm="device.manage" className="h-[32px] px-3 text-[12px]" disabled={!dirty} onClick={save}><Save size={13} />Save</Btn>
        {override && (
          <Btn variant="ghost" perm="device.manage" className="h-[32px] px-2 text-[12px]" onClick={() => setConfirmReset(true)}>
            <RotateCcw size={13} />Reset to default
          </Btn>
        )}
        {confirmReset && (
          <ConfirmDialog title="Reset to global default?" confirmLabel="Reset"
            message={<>The organization override for <b>{def.label}</b> is removed. Devices will use the global default (<b>{display(db, orgId, def, def.defaultValue)}</b>) once they receive the change.</>}
            onConfirm={reset} onClose={() => setConfirmReset(false)} />
        )}
      </td>
    </tr>
  );
}

export default function AssetsSettings({ org, db }: OrgTabProps) {
  return (
    <>
      <InfoBanner title="How settings reach devices">
        Saving creates an organization override (version +1) with sync state <b>Pending</b>. It becomes <b>Delivered</b> when a device downloads it and <b>Applied</b> only when devices acknowledge it — no device bridge is connected yet, so new changes stay Pending (TODO backend). “Off” is an explicit value; “Not configured” means the global default is inherited.
      </InfoBanner>
      <Card title="Organization configuration" pad={false}>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead className="bg-[#F8FAFC] border-b border-gray-200 text-[#16274D]">
              <tr>
                <th className="px-5 py-2.5 text-start font-semibold">Setting</th>
                <th className="px-5 py-2.5 text-start font-semibold">Effective value</th>
                <th className="px-5 py-2.5 text-start font-semibold">Origin</th>
                <th className="px-5 py-2.5 text-start font-semibold">Sync</th>
                <th className="px-5 py-2.5 text-start font-semibold">Value</th>
                <th className="px-5 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {db.configDefs.map(def => {
                const override = db.orgConfigs.find(c => c.orgId === org.id && c.key === def.key);
                // key includes version so the draft resets after a save/reset
                return <ConfigRow key={`${def.key}:${override?.version ?? 'default'}`} db={db} orgId={org.id} def={def} override={override} />;
              })}
            </tbody>
          </table>
          {!db.configDefs.length && <p className="p-5 text-[13px] text-[#6B7280]">No configuration settings are defined.</p>}
        </div>
      </Card>
    </>
  );
}
