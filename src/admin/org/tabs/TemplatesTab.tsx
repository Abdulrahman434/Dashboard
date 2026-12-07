import { useState } from 'react';
import { Users } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { can, mutate } from '../../store/adminStore';
import { Btn, Card, ConfirmDialog, DEVICE_TYPE_LABEL, EmptyState, FilterSelect, InfoBanner, Kpi, Modal, StatusBadge, Toggle } from '../../ui';
import type { AdminDb, ID, Template } from '../../store/types';
import { DEVICE_TYPES, StatRow, orgGroups, pct, type OrgTabProps } from '../shared';

/** Empty group list = all groups, which overlaps with everything. */
const overlaps = (a: ID[], b: ID[]) => !a.length || !b.length || a.some(g => b.includes(g));

function conflictsFor(db: AdminDb, orgId: string, t: Template, groupIds: ID[]) {
  return db.orgTemplates
    .filter(ot => ot.orgId === orgId && ot.active && ot.templateId !== t.id)
    .map(ot => ({ ot, tpl: db.templates.find(x => x.id === ot.templateId) }))
    .filter(x => x.tpl && x.tpl.deviceType === t.deviceType && overlaps(groupIds, x.ot.groupIds))
    .map(x => x.tpl as Template);
}

interface Pending { tpl: Template; active: boolean; groupIds: ID[]; conflicts: Template[] }

export default function TemplatesTab({ org, db }: OrgTabProps) {
  const [type, setType] = useState('');
  const [groupEdit, setGroupEdit] = useState<{ tpl: Template; sel: ID[] } | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const groups = orgGroups(db, org.id);
  const row = (id: string) => db.orgTemplates.find(o => o.orgId === org.id && o.templateId === id);
  const activeCount = db.templates.filter(t => row(t.id)?.active).length;
  const list = db.templates.filter(t => !type || t.deviceType === type);
  const groupName = (id: ID) => groups.find(g => g.id === id)?.name ?? 'Unknown group';
  const scope = (ids: ID[]) => (ids.length ? ids.map(groupName).join(', ') : 'All groups');

  const apply = ({ tpl, active, groupIds, conflicts }: Pending) => {
    const ok = mutate('content.manage', {
      action: active ? 'Template activated' : 'Template updated', resource: `Template ${tpl.name}`, orgId: org.id,
      detail: `Groups: ${scope(groupIds)}${conflicts.length ? `; deactivated ${conflicts.map(c => c.name).join(', ')}` : ''}`,
    }, d => {
      const r = d.orgTemplates.find(o => o.orgId === org.id && o.templateId === tpl.id);
      if (r) Object.assign(r, { active, groupIds });
      else d.orgTemplates.push({ orgId: org.id, templateId: tpl.id, active, groupIds });
      d.orgTemplates.forEach(o => { if (o.orgId === org.id && conflicts.some(c => c.id === o.templateId)) o.active = false; });
    });
    if (!ok) return toast.error('You do not have permission to manage content.');
    toast.success(conflicts.length ? `${tpl.name} active; ${conflicts.length} conflicting template(s) deactivated` : `${tpl.name} saved`);
  };

  /** Validate a change against the one-template-per-group rule; ask before deactivating others. */
  const request = (tpl: Template, active: boolean, groupIds: ID[]) => {
    if (!active) {
      const ok = mutate('content.manage', { action: 'Template deactivated', resource: `Template ${tpl.name}`, orgId: org.id }, d => {
        const r = d.orgTemplates.find(o => o.orgId === org.id && o.templateId === tpl.id);
        if (r) Object.assign(r, { active: false, groupIds });
        else d.orgTemplates.push({ orgId: org.id, templateId: tpl.id, active: false, groupIds });
      });
      if (!ok) toast.error('You do not have permission to manage content.');
      return;
    }
    const conflicts = conflictsFor(db, org.id, tpl, groupIds);
    if (conflicts.length) setPending({ tpl, active, groupIds, conflicts });
    else apply({ tpl, active, groupIds, conflicts });
  };

  return (
    <>
      <StatRow>
        <Kpi label="Available templates" value={db.templates.length} />
        <Kpi label="Active for this organization" value={activeCount} />
        <Kpi label="Activation" value={`${pct(activeCount, db.templates.length)}%`} />
      </StatRow>
      <InfoBanner title="One active template per device type and group">
        For each device type, at most one active template may apply to a given group. “All groups” overlaps every group. When a change would overlap, you are asked to deactivate the conflicting template — the workspace never saves an ambiguous assignment.
      </InfoBanner>
      <div className="flex items-center gap-2">
        <FilterSelect label="Device type" value={type} onChange={setType} options={DEVICE_TYPES.map(t => ({ value: t, label: DEVICE_TYPE_LABEL[t] }))} />
      </div>
      {!list.length ? <Card><EmptyState title="No templates" hint="Templates are added globally in Templates & Themes." /></Card> : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {list.map(t => {
            const r = row(t.id);
            const active = !!r?.active;
            const gids = r?.groupIds ?? [];
            return (
              <Card key={t.id} pad={false} className={active ? 'ring-2 ring-[#4EBEE3]' : ''}>
                <div className="aspect-video bg-gray-100 rounded-t-xl overflow-hidden">
                  {t.thumbnail ? <img src={t.thumbnail} alt={`${t.name} preview`} className="w-full h-full object-cover" /> : null}
                </div>
                <div className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[14px] font-semibold text-[#16274D]">{t.name}</div>
                      <div className="text-[12px] text-[#6B7280]">{DEVICE_TYPE_LABEL[t.deviceType]}</div>
                    </div>
                    <Toggle label={`Activate ${t.name}`} checked={active} disabled={!can('content.manage')} onChange={v => request(t, v, gids)} />
                  </div>
                  <p className="text-[12px] text-[#6B7280] line-clamp-2">{t.description}</p>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1">
                      {active ? <StatusBadge tone="green">Active</StatusBadge> : <StatusBadge tone="gray">Inactive</StatusBadge>}
                      <StatusBadge tone="navy">{scope(gids)}</StatusBadge>
                    </div>
                    <Btn variant="ghost" perm="content.manage" className="h-[30px] px-2 text-[12px]" onClick={() => setGroupEdit({ tpl: t, sel: gids })}>
                      <Users size={13} />Groups
                    </Btn>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {groupEdit && (
        <Modal title={`${groupEdit.tpl.name} — groups`} subtitle="Leave all unchecked to apply to every group." onClose={() => setGroupEdit(null)}
          footer={<>
            <Btn variant="ghost" onClick={() => setGroupEdit(null)}>Cancel</Btn>
            <Btn perm="content.manage" onClick={() => { request(groupEdit.tpl, !!row(groupEdit.tpl.id)?.active, groupEdit.sel); setGroupEdit(null); }}>Save</Btn>
          </>}>
          {!groups.length ? <EmptyState title="No groups in this organization" hint="Create groups under Groups to target templates." /> : (
            <ul className="space-y-1">
              {groups.map(g => (
                <li key={g.id}>
                  <label className="flex items-center gap-3 py-1.5 text-[13px] text-[#16274D] cursor-pointer">
                    <input type="checkbox" className="w-4 h-4 accent-[#4EBEE3]" checked={groupEdit.sel.includes(g.id)}
                      onChange={() => setGroupEdit(s => s && ({ ...s, sel: s.sel.includes(g.id) ? s.sel.filter(x => x !== g.id) : [...s.sel, g.id] }))} />
                    <span className="font-medium">{g.name}</span><span className="text-[#6B7280]">{g.code}</span>
                    {!g.active && <StatusBadge tone="gray">Inactive group</StatusBadge>}
                  </label>
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}

      {pending && (
        <ConfirmDialog title="Resolve template conflict" confirmLabel="Deactivate and continue" onClose={() => setPending(null)} onConfirm={() => apply(pending)}
          message={<>
            <p><b>{pending.tpl.name}</b> ({scope(pending.groupIds)}) overlaps with the active {DEVICE_TYPE_LABEL[pending.tpl.deviceType]} template(s):</p>
            <ul className="list-disc ms-5 my-2">{pending.conflicts.map(c => <li key={c.id}>{c.name} ({scope(row(c.id)?.groupIds ?? [])})</li>)}</ul>
            <p>Continuing deactivates them for {org.name} so only one template applies to each group.</p>
          </>} />
      )}
    </>
  );
}
