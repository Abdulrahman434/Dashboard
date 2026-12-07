/**
 * Asset Builder — global service categories (db.categories) and their default
 * asset lists. Organizations enable categories in their own workspace
 * (orgCategories); this page only defines the global structure.
 */
import { useMemo, useState } from 'react';
import { LayoutGrid, Plus, Pencil, Trash2, X } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { mutate, uid, useAdminDb, can } from '../store/adminStore';
import type { AssetCategory } from '../store/types';
import {
  Btn, Card, ConfirmDialog, EmptyState, FormDrawer, IconBtn, InfoBanner, Modal, PageBody, PageHeader, StatusBadge, Toggle, cx,
  type FormField,
} from '../ui';
import { CheckList, IconCell, moveItem, plural, ReorderBtns } from './content/shared';

type CatForm = { icon: string; key: string; nameEn: string; nameAr: string; descEn: string; descAr: string; active: boolean };

export default function AssetBuilderPage() {
  const db = useAdminDb();
  const cats = useMemo(() => [...db.categories].sort((a, b) => a.order - b.order), [db.categories]);
  const [selId, setSelId] = useState<string | null>(cats[0]?.id ?? null);
  const [editing, setEditing] = useState<AssetCategory | 'new' | null>(null);
  const [deleting, setDeleting] = useState<AssetCategory | null>(null);
  const [picking, setPicking] = useState(false);
  const sel = cats.find(c => c.id === selId) ?? null;
  const allowed = can('content.manage');
  const deny = () => toast.error('You do not have permission to change categories.');

  const reorder = (i: number, delta: number) => {
    const next = moveItem<AssetCategory>(cats, i, delta);
    mutate('content.manage', { action: 'Categories reordered', resource: `Category: ${cats[i].nameEn}`, detail: delta < 0 ? 'Moved up' : 'Moved down' }, d => {
      next.forEach((c, idx) => { const x = d.categories.find(y => y.id === c.id); if (x) x.order = idx + 1; });
    }) || deny();
  };

  const setActive = (c: AssetCategory, active: boolean) =>
    mutate('content.manage', { action: active ? 'Category activated' : 'Category deactivated', resource: `Category: ${c.nameEn}` }, d => {
      const x = d.categories.find(y => y.id === c.id); if (x) x.active = active;
    }) || deny();

  const save = (v: CatForm) => {
    const isNew = editing === 'new';
    const id = isNew ? uid('cat') : (editing as AssetCategory).id;
    const key = (v.key.trim() || v.nameEn).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const ok = mutate('content.manage', { action: isNew ? 'Category created' : 'Category updated', resource: `Category: ${v.nameEn.trim()}` }, d => {
      if (isNew) {
        d.categories.push({ id, key, icon: v.icon.trim() || '📁', nameEn: v.nameEn.trim(), nameAr: v.nameAr.trim(), descEn: v.descEn.trim(), descAr: v.descAr.trim(),
          active: v.active, order: Math.max(0, ...d.categories.map(c => c.order)) + 1, assetIds: [] });
      } else {
        const x = d.categories.find(c => c.id === id);
        if (x) Object.assign(x, { key, icon: v.icon.trim() || '📁', nameEn: v.nameEn.trim(), nameAr: v.nameAr.trim(), descEn: v.descEn.trim(), descAr: v.descAr.trim(), active: v.active });
      }
    });
    if (!ok) return deny();
    toast.success(isNew ? 'Category added' : 'Category updated');
    if (isNew) setSelId(id);
    setEditing(null);
  };

  const remove = (c: AssetCategory) => {
    const refs = db.orgCategories.filter(x => x.categoryId === c.id).length;
    const ok = mutate('content.manage', { action: 'Category deleted', resource: `Category: ${c.nameEn}`, detail: refs ? `Removed from ${refs} organization(s)` : undefined }, d => {
      d.categories = d.categories.filter(x => x.id !== c.id);
      d.orgCategories = d.orgCategories.filter(x => x.categoryId !== c.id);
      [...d.categories].sort((a, b) => a.order - b.order).forEach((x, i) => { x.order = i + 1; });
    });
    if (!ok) return deny();
    toast.success('Category deleted');
    if (selId === c.id) setSelId(null);
  };

  const setAssets = (c: AssetCategory, assetIds: string[], action: string, detail?: string) =>
    mutate('content.manage', { action, resource: `Category: ${c.nameEn}`, detail }, d => {
      const x = d.categories.find(y => y.id === c.id); if (x) x.assetIds = assetIds;
    }) || deny();

  const assetName = (id: string) => db.assets.find(a => a.id === id)?.nameEn ?? id;

  const initial: CatForm = editing && editing !== 'new'
    ? { icon: editing.icon, key: editing.key, nameEn: editing.nameEn, nameAr: editing.nameAr, descEn: editing.descEn, descAr: editing.descAr, active: editing.active }
    : { icon: '', key: '', nameEn: '', nameAr: '', descEn: '', descAr: '', active: true };
  const fields: FormField<CatForm>[] = [
    { name: 'icon', label: 'Icon', placeholder: 'Emoji, e.g. 🎮', hint: 'Type or paste an emoji.' },
    { name: 'nameEn', label: 'Name (English)', required: true },
    { name: 'nameAr', label: 'Name (Arabic)', required: true, dir: 'rtl' },
    { name: 'key', label: 'Key', placeholder: 'games', hint: 'Stable identifier used by devices. Generated from the English name if empty.' },
    { name: 'descEn', label: 'Description (English)', kind: 'textarea' },
    { name: 'descAr', label: 'Description (Arabic)', kind: 'textarea', dir: 'rtl' },
    { name: 'active', label: 'Active', kind: 'checkbox' },
  ];
  const validate = (v: CatForm) => {
    const key = (v.key.trim() || v.nameEn).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const selfId = editing && editing !== 'new' ? editing.id : null;
    if (!key) return 'Key cannot be empty.';
    if (db.categories.some(c => c.key === key && c.id !== selfId)) return `Another category already uses the key “${key}”.`;
    return null;
  };

  return (
    <div className="h-full flex flex-col">
      <PageHeader icon={<LayoutGrid size={18} />} title="Asset Builder" subtitle="Organize global assets into the service categories shown on the patient screen."
        actions={<Btn perm="content.manage" onClick={() => setEditing('new')}><Plus size={16} />Add category</Btn>} />
      <PageBody>
        <InfoBanner title="Asset Manager vs Asset Builder">
          Asset Manager defines <b>what exists</b> (apps, PDFs, links). Asset Builder defines <b>how it is organized</b> into categories and their default assets.
          Each organization then enables the categories it wants in its own workspace.
        </InfoBanner>
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-4 items-start">
          <Card title={`Categories (${cats.length})`} pad={false}>
            {cats.length === 0 ? (
              <EmptyState title="No categories yet" hint="Add a category such as Games or Medical information." />
            ) : (
              <ul className="divide-y divide-gray-100">
                {cats.map((c, i) => {
                  const orgRefs = db.orgCategories.filter(x => x.categoryId === c.id).length;
                  return (
                    <li key={c.id} onClick={() => setSelId(c.id)}
                      className={cx('flex items-center gap-3 px-4 py-2.5 cursor-pointer text-[13px] text-[#16274D]', c.id === selId ? 'bg-[#4EBEE3]/10' : 'hover:bg-[#F8FAFC]')}>
                      <span onClick={e => e.stopPropagation()}><ReorderBtns index={i} count={cats.length} disabled={!allowed} onMove={dl => reorder(i, dl)} /></span>
                      <IconCell value={c.icon} />
                      <div className="flex-1 min-w-0">
                        <div className="font-medium truncate">{c.nameEn} <span className="text-[#6B7280] font-normal" dir="rtl">· {c.nameAr}</span></div>
                        <div className="text-[12px] text-[#6B7280] truncate">{c.descEn || '—'}</div>
                      </div>
                      <span className="text-[12px] text-[#6B7280] whitespace-nowrap">{plural(c.assetIds.length, 'asset')}</span>
                      {orgRefs > 0 && <StatusBadge tone="navy">{plural(orgRefs, 'org')}</StatusBadge>}
                      <span onClick={e => e.stopPropagation()} className="flex items-center gap-1">
                        <Toggle label={`Active: ${c.nameEn}`} checked={c.active} disabled={!allowed} onChange={v => setActive(c, v)} />
                        <IconBtn label="Edit" perm="content.manage" onClick={() => setEditing(c)}><Pencil size={15} /></IconBtn>
                        <IconBtn label="Delete" tone="danger" perm="content.manage" onClick={() => setDeleting(c)}><Trash2 size={15} /></IconBtn>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card title={sel ? <span className="flex items-center gap-2"><IconCell value={sel.icon} size={22} />{sel.nameEn} — default assets</span> : 'Default assets'}
            actions={sel && <Btn variant="secondary" perm="content.manage" onClick={() => setPicking(true)}><Plus size={15} />Add assets</Btn>} pad={false}>
            {!sel ? (
              <EmptyState title="Select a category" hint="Pick a category on the left to manage its default assets." />
            ) : sel.assetIds.length === 0 ? (
              <EmptyState title="No assets in this category" hint="Add available assets from the global repository." />
            ) : (
              <ul className="divide-y divide-gray-100">
                {sel.assetIds.map((id, i) => {
                  const a = db.assets.find(x => x.id === id);
                  return (
                    <li key={id} className="flex items-center gap-3 px-4 py-2.5 text-[13px] text-[#16274D]">
                      <ReorderBtns index={i} count={sel.assetIds.length} disabled={!allowed}
                        onMove={dl => setAssets(sel, moveItem(sel.assetIds, i, dl), 'Category assets reordered', assetName(id))} />
                      <IconCell value={a?.icon ?? '?'} size={24} />
                      <div className="flex-1 min-w-0">
                        <div className="font-medium truncate">{a?.nameEn ?? 'Missing asset'}</div>
                        <div className="text-[12px] text-[#6B7280]">{a?.type ?? id}</div>
                      </div>
                      {a && !a.available && <StatusBadge tone="amber">Not available</StatusBadge>}
                      <IconBtn label="Remove from category" tone="danger" perm="content.manage"
                        onClick={() => setAssets(sel, sel.assetIds.filter(x => x !== id), 'Asset removed from category', assetName(id))}><X size={15} /></IconBtn>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      </PageBody>

      {editing && (
        <FormDrawer title={editing === 'new' ? 'Add category' : 'Edit category'}
          initial={initial} fields={fields} validate={validate} onSave={save} onClose={() => setEditing(null)} />
      )}

      {deleting && (() => {
        const refs = db.orgCategories.filter(x => x.categoryId === deleting.id).length;
        return (
          <ConfirmDialog title={`Delete “${deleting.nameEn}”?`} danger confirmLabel={refs ? `Delete and remove from ${plural(refs, 'organization')}` : 'Delete'}
            onClose={() => setDeleting(null)} onConfirm={() => remove(deleting)}
            message={refs
              ? <p>{plural(refs, 'organization')} {refs === 1 ? 'has' : 'have'} this category enabled in {refs === 1 ? 'its' : 'their'} workspace. Deleting it removes the category (and their asset ordering for it) from those organizations. Global assets are not deleted.</p>
              : <p>The category and its default asset list will be deleted. Global assets are not affected.</p>} />
        );
      })()}

      {picking && sel && (
        <PickAssetsModal exclude={sel.assetIds} onClose={() => setPicking(false)}
          onAdd={ids => { if (ids.length) setAssets(sel, [...sel.assetIds, ...ids], 'Assets added to category', ids.map(assetName).join(', ')); setPicking(false); }} />
      )}
    </div>
  );
}

function PickAssetsModal({ exclude, onAdd, onClose }: { exclude: string[]; onAdd: (ids: string[]) => void; onClose: () => void }) {
  const db = useAdminDb();
  const [sel, setSel] = useState<string[]>([]);
  const options = db.assets.filter(a => a.available && !exclude.includes(a.id));
  return (
    <Modal title="Add assets to category" subtitle="Only assets marked Available in Asset Manager are listed." onClose={onClose}
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn disabled={!sel.length} onClick={() => onAdd(sel)}>Add {sel.length || ''}</Btn></>}>
      <CheckList items={options} keyOf={a => a.id} selected={sel} onChange={setSel} emptyText="All available assets are already in this category."
        render={a => <span className="flex items-center gap-2 flex-1"><IconCell value={a.icon} size={22} />{a.nameEn}<span className="ms-auto text-[12px] text-[#6B7280]">{a.type}</span></span>} />
    </Modal>
  );
}
