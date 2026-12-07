import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Save, Trash2, Undo2 } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { can, mutate } from '../../../store/adminStore';
import { Btn, Card, EmptyState, IconBtn, InfoBanner, StatusBadge, inputCls, cx } from '../../../ui';
import type { AdminDb, AssetCategory } from '../../../store/types';
import { moveItem, type OrgTabProps } from '../../shared';
import { effectiveCategory, ensureOrgCategory } from './BuilderSetting';

export default function BuilderManager({ org, db }: OrgTabProps) {
  const cats = [...db.categories].sort((a, b) => a.order - b.order);
  const [catId, setCatId] = useState(cats[0]?.id ?? '');
  const cat = cats.find(c => c.id === catId);

  if (!cats.length) return <Card><EmptyState title="No categories" hint="Create categories in the global Asset Builder first." /></Card>;

  const saved = cat ? effectiveCategory(db, org.id, cat).assetIds : [];
  return (
    <>
      <InfoBanner title="Order the services shown in each category">
        Changes apply to {org.name} only. Removing a service here never deletes the global asset. Only assets activated for this organization can be added.
      </InfoBanner>
      <div className="flex items-center gap-3">
        <label className="text-[13px] font-medium text-[#16274D]" htmlFor="bm-cat">Category</label>
        <select id="bm-cat" value={catId} onChange={e => setCatId(e.target.value)} className={cx(inputCls, 'max-w-[280px]')}>
          {cats.map(c => <option key={c.id} value={c.id}>{c.icon} {c.nameEn}</option>)}
        </select>
      </div>
      {cat && <Editor key={`${cat.id}:${saved.join(',')}`} db={db} orgId={org.id} cat={cat} saved={saved} />}
    </>
  );
}

function Editor({ db, orgId, cat, saved }: { db: AdminDb; orgId: string; cat: AssetCategory; saved: string[] }) {
  const [list, setList] = useState<string[]>(saved);
  const [pick, setPick] = useState('');
  const dirty = list.join(',') !== saved.join(',');
  const editable = can('content.manage');
  const activeIds = new Set(db.orgAssets.filter(a => a.orgId === orgId && a.active).map(a => a.assetId));
  const addable = db.assets.filter(a => a.available && activeIds.has(a.id) && !list.includes(a.id));
  const asset = (id: string) => db.assets.find(a => a.id === id);

  const save = () => {
    const ok = mutate('content.manage', { action: 'Category services updated', resource: `Category ${cat.nameEn}`, orgId,
      detail: `${list.length} service(s): ${list.map(id => asset(id)?.nameEn ?? id).join(', ')}` }, d => {
      ensureOrgCategory(d, orgId, cat).assetIds = [...list];
    });
    if (!ok) return toast.error('You do not have permission to manage content.');
    toast.success(`${cat.nameEn} saved`);
  };

  return (
    <Card pad={false} title={<span>{cat.icon} {cat.nameEn} {dirty && <StatusBadge tone="amber">Unsaved changes</StatusBadge>}</span>}
      actions={
        <div className="flex gap-2">
          <Btn variant="ghost" disabled={!dirty} onClick={() => setList(saved)}><Undo2 size={15} />Discard</Btn>
          <Btn perm="content.manage" disabled={!dirty} onClick={save}><Save size={15} />Save</Btn>
        </div>
      }>
      <div className="px-5 py-3 flex flex-wrap items-center gap-2 border-b border-gray-100">
        <select aria-label="Service to add" value={pick} onChange={e => setPick(e.target.value)} disabled={!editable || !addable.length} className={cx(inputCls, 'max-w-[280px]')}>
          <option value="">{addable.length ? 'Choose a service to add…' : 'No more activated services to add'}</option>
          {addable.map(a => <option key={a.id} value={a.id}>{a.icon} {a.nameEn}</option>)}
        </select>
        <Btn variant="secondary" disabled={!pick || !editable} onClick={() => { setList(l => [...l, pick]); setPick(''); }}><Plus size={15} />Add</Btn>
      </div>
      {list.length === 0 ? <EmptyState title="No services in this category" hint="Add services from the activated assets above." /> : (
        <ol className="divide-y divide-gray-100">
          {list.map((id, i) => {
            const a = asset(id);
            const inactive = !activeIds.has(id) || !a?.available;
            return (
              <li key={id} className="px-5 py-2.5 flex items-center gap-3 text-[13px] text-[#16274D]">
                <span className="w-6 text-[#6B7280]">{i + 1}.</span>
                <span className="text-[18px]">{a?.icon ?? '❔'}</span>
                <span className="flex-1 font-medium">{a?.nameEn ?? `Missing asset (${id})`}</span>
                {inactive && <StatusBadge tone="amber">Not active for this organization — hidden on devices</StatusBadge>}
                <IconBtn label="Move up" tone="muted" disabled={!editable || i === 0} onClick={() => setList(l => moveItem(l, i, -1))}><ArrowUp size={15} /></IconBtn>
                <IconBtn label="Move down" tone="muted" disabled={!editable || i === list.length - 1} onClick={() => setList(l => moveItem(l, i, 1))}><ArrowDown size={15} /></IconBtn>
                <IconBtn label="Remove from category" tone="danger" disabled={!editable} onClick={() => setList(l => l.filter(x => x !== id))}><Trash2 size={15} /></IconBtn>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
