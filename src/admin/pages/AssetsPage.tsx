/**
 * Asset Manager — the global asset repository, merged with the Asset Builder
 * (the hospital dashboard's Applications Manager) as a tab. Rows are edited
 * inline; organization assignments live in orgAssets.
 */
import { useMemo, useState } from 'react';
import { Package, Plus, Pencil, Trash2, Check, X } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import PillTabs from '../../components/PillTabs';
import ApplicationsManagerPage from '../../components/ApplicationsManagerPage';
import { navigate, useAdminPath } from '../router';
import { mutate, uid, useAdminDb, can } from '../store/adminStore';
import type { Asset, AssetType } from '../store/types';
import {
  Btn, ConfirmDialog, DataTable, IconBtn, InfoBanner, Modal, PageBody, PageHeader, StatusBadge, inputCls,
  type Column,
} from '../ui';
import { CheckList, IconCell, plural } from './content/shared';

const TYPE_LABEL: Record<AssetType, string> = {
  'android-app': 'Android app', apk: 'APK', pdf: 'PDF', url: 'URL', 'web-app': 'Web app',
};
const TYPE_TONE: Record<AssetType, 'blue' | 'navy' | 'amber' | 'green' | 'gray'> = {
  'android-app': 'blue', apk: 'navy', pdf: 'amber', url: 'green', 'web-app': 'green',
};
const TABS = [
  { id: 'all', label: 'All' },
  { id: 'apps', label: 'Apps & APKs' },
  { id: 'pdf', label: 'PDFs' },
  { id: 'web', label: 'URLs & Web apps' },
  { id: 'builder', label: 'Asset Builder' },
];
const inTab = (t: AssetType, tab: string) =>
  tab === 'all' || (tab === 'apps' && (t === 'android-app' || t === 'apk')) || (tab === 'pdf' && t === 'pdf') || (tab === 'web' && (t === 'url' || t === 'web-app'));

type Draft = { id: string | null; type: AssetType; icon: string; nameEn: string; nameAr: string };
const NEW_ROW = '__new__';

export default function AssetsPage() {
  const db = useAdminDb();
  const seg = useAdminPath();
  const [tabState, setTabState] = useState('all');
  const tab = seg[1] === 'builder' ? 'builder' : tabState;
  const setTab = (t: string) => {
    setTabState(t === 'builder' ? 'all' : t);
    if ((t === 'builder') !== (seg[1] === 'builder')) navigate(t === 'builder' ? '/admin/assets/builder' : '/admin/assets');
  };
  const [draft, setDraft] = useState<Draft | null>(null);
  const [deleting, setDeleting] = useState<Asset | null>(null);
  const [assigning, setAssigning] = useState<Asset | null>(null);

  const orgCount = (id: string) => db.orgAssets.filter(x => x.assetId === id).length;
  const isNewDraft = draft?.id === null;
  const rows = useMemo(() => {
    const list = db.assets.filter(a => inTab(a.type, tab));
    if (isNewDraft) list.unshift({ id: NEW_ROW, type: 'apk', nameEn: '', nameAr: '', description: '', icon: '', source: '', available: true });
    return list;
  }, [db.assets, tab, isNewDraft]);

  const startNew = () => setDraft({ id: null, type: tab === 'pdf' ? 'pdf' : tab === 'web' ? 'url' : 'apk', icon: '', nameEn: '', nameAr: '' });
  const startEdit = (a: Asset) => setDraft({ id: a.id, type: a.type, icon: a.icon, nameEn: a.nameEn, nameAr: a.nameAr });
  const editingRow = (a: Asset) => !!draft && (draft.id === a.id || (draft.id === null && a.id === NEW_ROW));

  const saveDraft = () => {
    if (!draft) return;
    const nameEn = draft.nameEn.trim(), nameAr = draft.nameAr.trim();
    if (!nameEn || !nameAr) return toast.error('Enter the English and Arabic names.');
    const isNew = draft.id === null;
    const id = isNew ? uid('as') : draft.id!;
    const ok = mutate('content.manage', { action: isNew ? 'Asset created' : 'Asset updated', resource: `Asset: ${nameEn}` }, d => {
      if (isNew) d.assets.push({ id, type: draft.type, nameEn, nameAr, description: '', icon: draft.icon.trim() || '📦', source: '', available: true });
      else { const x = d.assets.find(a => a.id === id); if (x) Object.assign(x, { nameEn, nameAr, icon: draft.icon.trim() || x.icon }); }
    });
    if (!ok) return toast.error('You do not have permission to change assets.');
    toast.success(isNew ? 'Asset added' : 'Asset updated');
    setDraft(null);
  };

  const remove = (a: Asset) => {
    const orgs = orgCount(a.id);
    const cats = db.categories.filter(c => c.assetIds.includes(a.id)).length;
    const orgCats = db.orgCategories.filter(c => c.assetIds.includes(a.id)).length;
    const ok = mutate('content.manage', {
      action: 'Asset deleted', resource: `Asset: ${a.nameEn}`,
      detail: `Removed ${orgs} organization assignment(s), ${cats} category reference(s), ${orgCats} organization category reference(s)`,
    }, d => {
      d.assets = d.assets.filter(x => x.id !== a.id);
      d.orgAssets = d.orgAssets.filter(x => x.assetId !== a.id);
      d.categories.forEach(c => { c.assetIds = c.assetIds.filter(x => x !== a.id); });
      d.orgCategories.forEach(c => { c.assetIds = c.assetIds.filter(x => x !== a.id); });
    });
    ok ? toast.success('Asset deleted') : toast.error('You do not have permission to delete assets.');
  };

  const set = (k: keyof Draft) => (e: { target: { value: string } }) => setDraft(d => d && { ...d, [k]: e.target.value });
  const onKey = (e: { key: string }) => { if (e.key === 'Enter') saveDraft(); if (e.key === 'Escape') setDraft(null); };

  const columns: Column<Asset>[] = [
    { key: 'icon', header: 'Logo', className: 'w-20', render: a => editingRow(a)
      ? <input className={inputCls + ' !w-16 text-center'} value={draft!.icon} onChange={set('icon')} onKeyDown={onKey} placeholder="📦" aria-label="Logo" />
      : <IconCell value={a.icon} /> },
    { key: 'nameEn', header: 'Name (EN)', sort: a => a.nameEn.toLowerCase(), render: a => editingRow(a)
      ? <input autoFocus className={inputCls} value={draft!.nameEn} onChange={set('nameEn')} onKeyDown={onKey} placeholder="English name" aria-label="English name" />
      : <span className="font-medium">{a.nameEn}</span> },
    { key: 'nameAr', header: 'Name (AR)', sort: a => a.nameAr, render: a => editingRow(a)
      ? <input dir="rtl" className={inputCls} value={draft!.nameAr} onChange={set('nameAr')} onKeyDown={onKey} placeholder="الاسم بالعربية" aria-label="Arabic name" />
      : <span dir="rtl">{a.nameAr}</span> },
    { key: 'type', header: 'Type', sort: a => a.type, render: a => a.id === NEW_ROW && draft
      ? <select className={inputCls} value={draft.type} onChange={set('type')} aria-label="Type">
          {(Object.keys(TYPE_LABEL) as AssetType[]).map(t => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
        </select>
      : <StatusBadge tone={TYPE_TONE[a.type]}>{TYPE_LABEL[a.type]}</StatusBadge> },
    { key: 'orgs', header: 'Organizations', sort: a => orgCount(a.id), render: a => a.id === NEW_ROW ? <span className="text-[#6B7280]">—</span> : (
      <button className="text-[#4EBEE3] hover:underline disabled:text-[#6B7280] disabled:no-underline" disabled={!can('content.manage')}
        title="Assign to organizations" onClick={() => setAssigning(a)}>{orgCount(a.id)}</button>
    ) },
    { key: 'actions', header: '', className: 'text-end w-24', render: a => (
      <div className="flex justify-end">
        {editingRow(a) ? (<>
          <IconBtn label="Save" perm="content.manage" onClick={saveDraft}><Check size={16} /></IconBtn>
          <IconBtn label="Cancel" tone="muted" onClick={() => setDraft(null)}><X size={16} /></IconBtn>
        </>) : (<>
          <IconBtn label="Edit" perm="content.manage" onClick={() => startEdit(a)}><Pencil size={15} /></IconBtn>
          <IconBtn label="Delete" tone="danger" perm="content.manage" onClick={() => setDeleting(a)}><Trash2 size={15} /></IconBtn>
        </>)}
      </div>
    ) },
  ];

  return (
    <div className="h-full flex flex-col">
      <PageHeader icon={<Package size={18} />} title="Asset Manager"
        subtitle="Global repository of apps, documents and web content, and the Asset Builder."
        actions={tab !== 'builder' ? <Btn perm="content.manage" onClick={startNew} disabled={!!draft}><Plus size={16} />Add asset</Btn> : undefined}>
        <PillTabs tabs={TABS} activeTab={tab} onChange={t => { setDraft(null); setTab(t); }} />
      </PageHeader>
      {tab === 'builder' ? (
        <div dir="ltr" className="flex-1 min-h-0 overflow-auto bg-white"><ApplicationsManagerPage /></div>
      ) : (
        <PageBody>
          <DataTable rows={rows} columns={columns} rowKey={a => a.id} itemLabel="assets"
            search={a => `${a.nameEn} ${a.nameAr}`}
            emptyTitle="No assets of this type" emptyHint="Add an app, PDF or web link to make it available to organizations." />
        </PageBody>
      )}

      {deleting && (() => {
        const orgs = orgCount(deleting.id);
        const cats = db.categories.filter(c => c.assetIds.includes(deleting.id)).length;
        const orgCats = db.orgCategories.filter(c => c.assetIds.includes(deleting.id)).length;
        const linked = orgs + cats + orgCats > 0;
        return (
          <ConfirmDialog title={`Delete “${deleting.nameEn}”?`} danger confirmLabel={linked ? 'Delete and remove assignments' : 'Delete'}
            onClose={() => setDeleting(null)} onConfirm={() => remove(deleting)}
            message={linked ? (
              <div className="space-y-2">
                <p>This asset is still in use:</p>
                <ul className="list-disc ms-5">
                  {orgs > 0 && <li>Assigned to {plural(orgs, 'organization')}</li>}
                  {cats > 0 && <li>Referenced by {plural(cats, 'global category', 'global categories')}</li>}
                  {orgCats > 0 && <li>Referenced by {plural(orgCats, 'organization category', 'organization categories')}</li>}
                </ul>
                <p>Deleting it also removes all of these assignments. Devices stop showing it after their next sync.</p>
              </div>
            ) : 'The asset is not assigned anywhere. This cannot be undone.'} />
        );
      })()}

      {assigning && <AssignOrgsModal asset={assigning} onClose={() => setAssigning(null)} />}
    </div>
  );
}

function AssignOrgsModal({ asset, onClose }: { asset: Asset; onClose: () => void }) {
  const db = useAdminDb();
  const current = db.orgAssets.filter(x => x.assetId === asset.id).map(x => x.orgId);
  const [sel, setSel] = useState<string[]>(current);
  const added = sel.filter(x => !current.includes(x));
  const removed = current.filter(x => !sel.includes(x));

  const apply = () => {
    if (!added.length && !removed.length) return onClose();
    if (added.length && !asset.available) return toast.error('Make the asset available before assigning it to new organizations.');
    const names = (ids: string[]) => ids.map(id => db.organizations.find(o => o.id === id)?.name ?? id).join(', ');
    let ok = true;
    added.forEach(orgId => {
      ok = mutate('content.manage', { action: 'Asset assigned', resource: `Asset: ${asset.nameEn}`, orgId }, d => {
        if (!d.orgAssets.some(x => x.orgId === orgId && x.assetId === asset.id)) d.orgAssets.push({ orgId, assetId: asset.id, active: true });
      }) && ok;
    });
    removed.forEach(orgId => {
      ok = mutate('content.manage', { action: 'Asset unassigned', resource: `Asset: ${asset.nameEn}`, orgId, detail: 'Assignment removed; global asset kept' }, d => {
        d.orgAssets = d.orgAssets.filter(x => !(x.orgId === orgId && x.assetId === asset.id));
      }) && ok;
    });
    if (!ok) return toast.error('You do not have permission to change assignments.');
    toast.success([added.length && `Assigned to ${names(added)}`, removed.length && `Unassigned from ${names(removed)}`].filter(Boolean).join(' · '));
    onClose();
  };

  return (
    <Modal title="Assign to organizations" subtitle={asset.nameEn} onClose={onClose}
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn perm="content.manage" onClick={apply}>Save assignments</Btn></>}>
      <div className="space-y-3">
        {!asset.available && <InfoBanner tone="warn" title="Asset is not available in the store">Existing assignments can be removed, but new ones need the asset to be available.</InfoBanner>}
        <CheckList items={db.organizations} keyOf={o => o.id} selected={sel} onChange={setSel}
          render={o => <span className="flex-1 flex justify-between"><span>{o.name}</span><span className="text-[#6B7280] text-[12px]">{o.code}</span></span>}
          emptyText="No organizations yet." />
        <p className="text-[12px] text-[#6B7280]">New assignments start active. Unassigning removes only the organization’s link — the global asset stays.</p>
        {(added.length > 0 || removed.length > 0) && (
          <p className="text-[13px] text-[#16274D]">{added.length} to add · {removed.length} to remove</p>
        )}
      </div>
    </Modal>
  );
}
