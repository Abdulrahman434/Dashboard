/**
 * Asset Manager — the global asset repository (apps, APKs, PDFs, URLs, web apps).
 * The `available` flag is the "Store Manager" switch: only available assets can
 * be offered to organizations. Organization assignments live in orgAssets.
 */
import { useMemo, useState } from 'react';
import { Package, Plus, Pencil, Trash2, Building2 } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import PillTabs from '../../components/PillTabs';
import { mutate, uid, useAdminDb, can } from '../store/adminStore';
import type { Asset, AssetType } from '../store/types';
import {
  Btn, ConfirmDialog, DataTable, FormDrawer, IconBtn, InfoBanner, Modal, PageBody, PageHeader, StatusBadge, Toggle,
  type Column, type FormField,
} from '../ui';
import { CheckList, IconCell, isHttpUrl, plural } from './content/shared';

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
];
const inTab = (t: AssetType, tab: string) =>
  tab === 'all' || (tab === 'apps' && (t === 'android-app' || t === 'apk')) || (tab === 'pdf' && t === 'pdf') || (tab === 'web' && (t === 'url' || t === 'web-app'));
const isApp = (t: string) => t === 'android-app' || t === 'apk';
const isWeb = (t: string) => t === 'url' || t === 'web-app';

type AssetForm = {
  type: string; nameEn: string; nameAr: string; description: string; icon: string;
  packageName: string; version: string; source: string; available: boolean;
};

export default function AssetsPage() {
  const db = useAdminDb();
  const [tab, setTab] = useState('all');
  const [editing, setEditing] = useState<Asset | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Asset | null>(null);
  const [assigning, setAssigning] = useState<Asset | null>(null);

  const rows = useMemo(() => db.assets.filter(a => inTab(a.type, tab)), [db.assets, tab]);
  const orgCount = (id: string) => db.orgAssets.filter(x => x.assetId === id).length;

  const setAvailable = (a: Asset, available: boolean) => {
    mutate('content.manage', { action: available ? 'Asset made available' : 'Asset withdrawn from store', resource: `Asset: ${a.nameEn}` }, d => {
      const x = d.assets.find(y => y.id === a.id); if (x) x.available = available;
    }) || toast.error('You do not have permission to change assets.');
  };

  const save = (v: AssetForm) => {
    const type = v.type as AssetType;
    const clean: Omit<Asset, 'id'> = {
      type, nameEn: v.nameEn.trim(), nameAr: v.nameAr.trim(), description: v.description.trim(), icon: v.icon.trim() || '📦',
      packageName: isApp(type) ? v.packageName.trim() : undefined,
      version: isApp(type) ? v.version.trim() : undefined,
      source: v.source.trim(), available: v.available,
    };
    const isNew = editing === 'new';
    const id = isNew ? uid('as') : (editing as Asset).id;
    const ok = mutate('content.manage', { action: isNew ? 'Asset created' : 'Asset updated', resource: `Asset: ${clean.nameEn}`, detail: `${TYPE_LABEL[type]} · ${clean.source}` }, d => {
      if (isNew) d.assets.push({ id, ...clean });
      else { const i = d.assets.findIndex(a => a.id === id); if (i >= 0) d.assets[i] = { id, ...clean }; }
    });
    if (!ok) return toast.error('You do not have permission to change assets.');
    toast.success(isNew ? 'Asset added' : 'Asset updated');
    setEditing(null);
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

  const columns: Column<Asset>[] = [
    { key: 'icon', header: '', render: a => <IconCell value={a.icon} />, className: 'w-12' },
    { key: 'name', header: 'Name', sort: a => a.nameEn.toLowerCase(), render: a => (
      <div className="min-w-[140px]">
        <div className="font-medium">{a.nameEn}</div>
        <div className="text-[12px] text-[#6B7280]" dir="rtl" style={{ textAlign: 'start' }}>{a.nameAr}</div>
      </div>
    ) },
    { key: 'type', header: 'Type', sort: a => a.type, render: a => <StatusBadge tone={TYPE_TONE[a.type]}>{TYPE_LABEL[a.type]}</StatusBadge> },
    { key: 'pkg', header: 'Package / version', render: a => isApp(a.type)
      ? <div><div className="font-mono text-[12px]">{a.packageName || '—'}</div><div className="text-[12px] text-[#6B7280]">v{a.version || '—'}</div></div>
      : <span className="text-[#6B7280]">—</span> },
    { key: 'source', header: 'File / URL', render: a => <span className="block max-w-[240px] truncate text-[12px]" title={a.source}>{a.source}</span> },
    { key: 'available', header: 'Available', sort: a => (a.available ? 1 : 0), render: a => (
      <Toggle label={`Available: ${a.nameEn}`} checked={a.available} disabled={!can('content.manage')} onChange={v => setAvailable(a, v)} />
    ) },
    { key: 'orgs', header: 'Organizations', sort: a => orgCount(a.id), render: a => (
      <button className="text-[#4EBEE3] hover:underline disabled:text-[#6B7280] disabled:no-underline" disabled={!can('content.manage')}
        onClick={() => setAssigning(a)}>{orgCount(a.id)}</button>
    ) },
    { key: 'actions', header: '', className: 'text-end w-28', render: a => (
      <div className="flex justify-end">
        <IconBtn label="Assign to organizations" perm="content.manage" onClick={() => setAssigning(a)}><Building2 size={15} /></IconBtn>
        <IconBtn label="Edit" perm="content.manage" onClick={() => setEditing(a)}><Pencil size={15} /></IconBtn>
        <IconBtn label="Delete" tone="danger" perm="content.manage" onClick={() => setDeleting(a)}><Trash2 size={15} /></IconBtn>
      </div>
    ) },
  ];

  const initial: AssetForm = editing && editing !== 'new'
    ? { type: editing.type, nameEn: editing.nameEn, nameAr: editing.nameAr, description: editing.description, icon: editing.icon,
        packageName: editing.packageName ?? '', version: editing.version ?? '', source: editing.source, available: editing.available }
    : { type: tab === 'pdf' ? 'pdf' : tab === 'web' ? 'url' : 'android-app', nameEn: '', nameAr: '', description: '', icon: '', packageName: '', version: '', source: '', available: true };

  const fields: FormField<AssetForm>[] = [
    { name: 'type', label: 'Type', kind: 'select', required: true, options: (Object.keys(TYPE_LABEL) as AssetType[]).map(t => ({ value: t, label: TYPE_LABEL[t] })) },
    { name: 'nameEn', label: 'Name (English)', required: true },
    { name: 'nameAr', label: 'Name (Arabic)', required: true, dir: 'rtl' },
    { name: 'description', label: 'Description', kind: 'textarea' },
    { name: 'icon', label: 'Icon', placeholder: 'Emoji (e.g. 📖) or image URL' },
    { name: 'packageName', label: 'Package name', required: true, placeholder: 'com.vendor.app', show: v => isApp(v.type) },
    { name: 'version', label: 'Version', required: true, placeholder: '1.0.0', show: v => isApp(v.type) },
    { name: 'source', label: 'File name', required: true, placeholder: 'app.apk', show: v => isApp(v.type), hint: 'TODO(backend): upload the file to secure storage. Only the name is stored for now.' },
    { name: 'source', label: 'File name', required: true, placeholder: 'document.pdf', show: v => v.type === 'pdf', hint: 'TODO(backend): upload the PDF to secure storage.' },
    { name: 'source', label: 'URL', kind: 'url', required: true, placeholder: 'https://…', show: v => isWeb(v.type) },
    { name: 'available', label: 'Available to organizations (store)', kind: 'checkbox' },
  ];

  const validate = (v: AssetForm) => {
    if (isApp(v.type)) {
      if (!/^[a-zA-Z][\w]*(\.[a-zA-Z][\w]*)+$/.test(v.packageName.trim())) return 'Package name must look like com.vendor.app.';
      if (!/\.(apk|apks|xapk)$/i.test(v.source.trim())) return 'App file name must end in .apk.';
    }
    if (v.type === 'pdf' && !/\.pdf$/i.test(v.source.trim())) return 'PDF file name must end in .pdf.';
    if (isWeb(v.type) && !isHttpUrl(v.source)) return 'Enter a valid http:// or https:// URL.';
    return null;
  };

  return (
    <div className="h-full flex flex-col">
      <PageHeader icon={<Package size={18} />} title="Asset Manager"
        subtitle="Global repository of apps, documents and web content. Available assets can be offered to organizations."
        actions={<Btn perm="content.manage" onClick={() => setEditing('new')}><Plus size={16} />Add asset</Btn>}>
        <PillTabs tabs={TABS} activeTab={tab} onChange={setTab} />
      </PageHeader>
      <PageBody>
        <InfoBanner title="Store availability">
          Turning “Available” off hides an asset from the organization store; organizations that already have it keep their assignment until you unassign it.
        </InfoBanner>
        <DataTable rows={rows} columns={columns} rowKey={a => a.id} itemLabel="assets"
          search={a => `${a.nameEn} ${a.nameAr} ${a.packageName ?? ''} ${a.source}`}
          emptyTitle="No assets of this type" emptyHint="Add an app, PDF or web link to make it available to organizations." />
      </PageBody>

      {editing && (
        <FormDrawer title={editing === 'new' ? 'Add asset' : 'Edit asset'}
          initial={initial} fields={fields} validate={validate} onSave={save} onClose={() => setEditing(null)} />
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
