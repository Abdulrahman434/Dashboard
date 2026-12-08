/**
 * Device Settings — one simple list per organization: Options | Active | Reference / Detail.
 * On/off options toggle in place; a detail value is edited by double-clicking it.
 * Every change writes an organization override (version +1, sync "pending") —
 * devices pick it up on their next sync. TODO(backend): deliver + acknowledge.
 */
import { useState } from 'react';
import { toast } from 'sonner@2.0.3';
import { can, mutate } from '../../../store/adminStore';
import { DataTable, Toggle, inputCls, cx, type Column } from '../../../ui';
import type { AdminDb, ConfigDefinition } from '../../../store/types';
import { nowIso, type OrgTabProps } from '../../shared';

type Value = ConfigDefinition['defaultValue'];

function refOptions(db: AdminDb, orgId: string, def: ConfigDefinition) {
  if (def.reference === 'asset') {
    const active = new Set(db.orgAssets.filter(a => a.orgId === orgId && a.active).map(a => a.assetId));
    return db.assets.filter(a => active.has(a.id)).map(a => ({ value: a.id, label: a.nameEn }));
  }
  return db.servers.filter(s => s.orgId === orgId).map(s => ({ value: s.id, label: `${s.name} — ${s.host}` }));
}

function display(db: AdminDb, orgId: string, def: ConfigDefinition, v: Value): string {
  if (v === null || v === '') return 'Nil';
  if (def.kind === 'reference') return refOptions(db, orgId, def).find(o => o.value === v)?.label ?? 'Nil';
  return String(v);
}

export default function AssetsSettings({ org, db }: OrgTabProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const editable = can('device.manage');
  const valueOf = (def: ConfigDefinition): Value => {
    const o = db.orgConfigs.find(c => c.orgId === org.id && c.key === def.key);
    return o ? o.value : def.defaultValue;
  };

  const save = (def: ConfigDefinition, value: Value) => {
    setEditing(null);
    if (value === valueOf(def)) return;
    if (def.kind === 'number' && (value === '' || value === null || Number.isNaN(Number(value)))) return toast.error(`${def.label} needs a number.`);
    const v: Value = def.kind === 'number' ? Number(value) : value === '' && def.kind === 'reference' ? null : value;
    const ok = mutate('device.manage', { action: 'Device setting changed', resource: `Config ${def.key}`, orgId: org.id,
      detail: `${def.label} = ${def.kind === 'boolean' ? (v ? 'Active' : 'Inactive') : display(db, org.id, def, v)}` }, d => {
      const row = d.orgConfigs.find(c => c.orgId === org.id && c.key === def.key);
      if (row) Object.assign(row, { value: v, version: row.version + 1, updatedAt: nowIso(), sync: 'pending' });
      else d.orgConfigs.push({ orgId: org.id, key: def.key, value: v, version: 1, updatedAt: nowIso(), sync: 'pending' });
    });
    if (!ok) toast.error('You do not have permission to change device settings.');
  };

  const detailEditor = (def: ConfigDefinition) => {
    const v = valueOf(def);
    const common = { autoFocus: true, onBlur: () => setEditing(null), 'aria-label': def.label };
    if (def.kind === 'select' || def.kind === 'reference') {
      const opts = def.kind === 'select' ? (def.options ?? []).map(o => ({ value: o, label: o })) : refOptions(db, org.id, def);
      return (
        <select {...common} className={cx(inputCls, 'max-w-[280px]')} defaultValue={v === null ? '' : String(v)} onChange={e => save(def, e.target.value)}>
          {def.kind === 'reference' && <option value="">Nil</option>}
          {opts.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      );
    }
    return (
      <input {...common} type={def.kind === 'number' ? 'number' : 'text'} defaultValue={v === null ? '' : String(v)}
        className={cx(inputCls, 'max-w-[200px]')}
        onKeyDown={e => {
          if (e.key === 'Enter') save(def, (e.target as HTMLInputElement).value);
          if (e.key === 'Escape') setEditing(null);
        }}
        onBlur={e => save(def, e.target.value)} />
    );
  };

  const columns: Column<ConfigDefinition>[] = [
    { key: 'option', header: 'Options', sort: d => d.label, render: d => <span className="font-medium" title={d.description}>{d.label}</span> },
    { key: 'active', header: 'Active', className: 'w-32', render: d => d.kind === 'boolean'
      ? <Toggle label={d.label} checked={!!valueOf(d)} disabled={!editable} onChange={v => save(d, v)} />
      : <span className="text-[#6B7280]">—</span> },
    { key: 'detail', header: 'Reference / Detail', render: d => {
      if (d.kind === 'boolean') return <span className="text-[#6B7280]">Nil</span>;
      if (editing === d.key) return detailEditor(d);
      return (
        <span onDoubleClick={() => editable && setEditing(d.key)} title={editable ? 'Double-click to edit' : undefined}
          className={cx('text-[#16274D]', editable && 'cursor-pointer rounded-md px-1 -mx-1 hover:bg-[#4EBEE3]/5')}>
          {display(db, org.id, d, valueOf(d))}
        </span>
      );
    } },
  ];

  return (
    <DataTable rows={db.configDefs} columns={columns} rowKey={d => d.key} itemLabel="options"
      search={d => `${d.label} ${d.description}`} emptyTitle="No device settings defined" />
  );
}
