/**
 * Asset Manager — the global asset repository. Every editable cell is edited
 * in place: double-click a text cell to type, a selectable cell to choose.
 * "Active in" = the global service categories (db.categories) that list the
 * asset. Organization assignments live in orgAssets.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Package, Plus, Trash2, Check, X, Upload, Shapes } from 'lucide-react';
import { IconPickerDialog } from '../../components/caresuite/IconPicker';
import { ItemIcon } from '../../components/caresuite/careSuiteIcons';
import { toast } from 'sonner@2.0.3';
import PillTabs from '../../components/PillTabs';
import { mutate, uid, useAdminDb, can } from '../store/adminStore';
import type { Asset, AssetType } from '../store/types';
import {
  Btn, ConfirmDialog, DataTable, IconBtn, InfoBanner, Modal, PageBody, PageHeader, StatusBadge, inputCls, cx,
  type Column,
} from '../ui';
import { CheckList, plural } from './content/shared';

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

/**
 * Logo value, same model as the dashboard's CareSuite icons:
 *  - "icon:<lucide-name>"            → icon from the library
 *  - "data:image/svg+xml…"           → uploaded single-colour SVG icon (drawn as a mask)
 *  - other image URL / data URL      → uploaded image
 *  - anything else (legacy emoji)    → shown as text
 */
const ICON_PREFIX = 'icon:';
const isSvgIcon = (s: string) => /^data:image\/svg\+xml/.test(s || '');
const isImg = (s: string) => /^(https?:|data:image\/|\/)/.test((s || '').trim());

function Logo({ value, size = 32 }: { value: string; size?: number }) {
  const tile = 'inline-flex items-center justify-center rounded-md bg-[#4EBEE3]/10 text-[#4EBEE3] shrink-0';
  if (value?.startsWith(ICON_PREFIX)) return <span style={{ width: size, height: size }} className={tile}><ItemIcon name={value.slice(ICON_PREFIX.length)} size={size * 0.55} /></span>;
  if (isSvgIcon(value)) return <span style={{ width: size, height: size }} className={tile}><ItemIcon svg={value} size={size * 0.55} /></span>;
  if (isImg(value)) return <img src={value} alt="" style={{ width: size, height: size }} className="rounded-md object-cover bg-[#F8FAFC] border border-gray-100 shrink-0" />;
  return <span style={{ width: size, height: size, fontSize: size * 0.55 }} className="inline-flex items-center justify-center rounded-md bg-[#F8FAFC] border border-gray-100 shrink-0">{value || '•'}</span>;
}

type CellKey = 'icon' | 'nameEn' | 'nameAr' | 'type' | 'activeIn';

export default function AssetsPage() {
  const db = useAdminDb();
  const [tab, setTab] = useState('all');
  const [cell, setCell] = useState<{ id: string; key: CellKey } | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Asset | null>(null);
  const [assigning, setAssigning] = useState<Asset | null>(null);
  const allowed = can('content.manage');

  const cats = useMemo(() => [...db.categories].sort((a, b) => a.order - b.order), [db.categories]);
  const orgCount = (id: string) => db.orgAssets.filter(x => x.assetId === id).length;
  const activeIn = (id: string) => cats.filter(c => c.assetIds.includes(id));
  const rows = useMemo(() => db.assets.filter(a => inTab(a.type, tab)), [db.assets, tab]);

  const deny = () => toast.error('You do not have permission to change assets.');
  const update = (a: Asset, patch: Partial<Asset>, what: string) => {
    mutate('content.manage', { action: 'Asset updated', resource: `Asset: ${a.nameEn}`, detail: what }, d => {
      const x = d.assets.find(y => y.id === a.id); if (x) Object.assign(x, patch);
    }) || deny();
    setCell(null);
  };
  const setCategories = (a: Asset, ids: string[]) => {
    mutate('content.manage', { action: 'Asset categories changed', resource: `Asset: ${a.nameEn}`,
      detail: `Active in: ${cats.filter(c => ids.includes(c.id)).map(c => c.nameEn).join(', ') || 'none'}` }, d => {
      d.categories.forEach(c => {
        const has = c.assetIds.includes(a.id), want = ids.includes(c.id);
        if (want && !has) c.assetIds.push(a.id);
        if (!want && has) c.assetIds = c.assetIds.filter(x => x !== a.id);
      });
    }) || deny();
    setCell(null);
  };

  const editOn = (a: Asset, key: CellKey) => () => { if (allowed) setCell({ id: a.id, key }); };
  const isEditing = (a: Asset, key: CellKey) => cell?.id === a.id && cell.key === key;
  const editable = allowed ? 'cursor-pointer rounded-md px-1 -mx-1 hover:bg-[#4EBEE3]/5' : '';

  const addAsset = (v: NewAsset) => {
    const id = uid('as');
    const ok = mutate('content.manage', { action: 'Asset created', resource: `Asset: ${v.nameEn}`, detail: `${TYPE_LABEL[v.type]}${v.source ? ` · ${v.source}` : ''}` }, d => {
      d.assets.push({ id, type: v.type, nameEn: v.nameEn, nameAr: v.nameAr, description: '', icon: v.icon, source: v.source, available: true });
      d.categories.forEach(c => { if (v.categoryIds.includes(c.id)) c.assetIds.push(id); });
    });
    if (!ok) return deny();
    toast.success('Asset added');
    setAdding(false);
  };

  const remove = (a: Asset) => {
    const orgs = orgCount(a.id);
    const catRefs = db.categories.filter(c => c.assetIds.includes(a.id)).length;
    const orgCats = db.orgCategories.filter(c => c.assetIds.includes(a.id)).length;
    const ok = mutate('content.manage', {
      action: 'Asset deleted', resource: `Asset: ${a.nameEn}`,
      detail: `Removed ${orgs} organization assignment(s), ${catRefs} category reference(s), ${orgCats} organization category reference(s)`,
    }, d => {
      d.assets = d.assets.filter(x => x.id !== a.id);
      d.orgAssets = d.orgAssets.filter(x => x.assetId !== a.id);
      d.categories.forEach(c => { c.assetIds = c.assetIds.filter(x => x !== a.id); });
      d.orgCategories.forEach(c => { c.assetIds = c.assetIds.filter(x => x !== a.id); });
    });
    ok ? toast.success('Asset deleted') : toast.error('You do not have permission to delete assets.');
  };

  const columns: Column<Asset>[] = [
    { key: 'icon', header: 'Logo', className: 'w-20', render: a => (
      <div className="relative">
        <div onDoubleClick={editOn(a, 'icon')} title={allowed ? 'Double-click to change the logo' : undefined} className={cx('inline-block', editable)}><Logo value={a.icon} /></div>
        {isEditing(a, 'icon') && <LogoEditor value={a.icon} onSave={v => update(a, { icon: v }, 'Logo changed')} onClose={() => setCell(null)} />}
      </div>
    ) },
    { key: 'nameEn', header: 'Name (EN)', sort: a => a.nameEn.toLowerCase(), render: a => isEditing(a, 'nameEn')
      ? <InlineText value={a.nameEn} onSave={v => v ? update(a, { nameEn: v }, `English name → ${v}`) : toast.error('Name cannot be empty.')} onCancel={() => setCell(null)} />
      : <span onDoubleClick={editOn(a, 'nameEn')} className={cx('font-medium', editable)}>{a.nameEn}</span> },
    { key: 'nameAr', header: 'Name (AR)', sort: a => a.nameAr, render: a => isEditing(a, 'nameAr')
      ? <InlineText rtl value={a.nameAr} onSave={v => v ? update(a, { nameAr: v }, `Arabic name → ${v}`) : toast.error('Name cannot be empty.')} onCancel={() => setCell(null)} />
      : <span dir="rtl" onDoubleClick={editOn(a, 'nameAr')} className={editable}>{a.nameAr}</span> },
    { key: 'type', header: 'Type', sort: a => a.type, render: a => isEditing(a, 'type')
      ? <select autoFocus className={inputCls} defaultValue={a.type} aria-label="Type" onBlur={() => setCell(null)}
          onChange={e => update(a, { type: e.target.value as AssetType }, `Type → ${TYPE_LABEL[e.target.value as AssetType]}`)}>
          {(Object.keys(TYPE_LABEL) as AssetType[]).map(t => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
        </select>
      : <span onDoubleClick={editOn(a, 'type')} className={editable}><StatusBadge tone={TYPE_TONE[a.type]}>{TYPE_LABEL[a.type]}</StatusBadge></span> },
    { key: 'activeIn', header: 'Active in', sort: a => activeIn(a.id).length, render: a => {
      const list = activeIn(a.id);
      return (
        <div className="relative">
          <div onDoubleClick={editOn(a, 'activeIn')} className={cx('flex flex-wrap gap-1 min-h-[24px] max-w-[260px]', editable)}
            title={allowed ? 'Double-click to choose categories' : undefined}>
            {list.length ? list.map(c => <span key={c.id} className="px-2 py-0.5 rounded-full bg-[#4EBEE3]/10 text-[#16274D] text-[12px]">{c.nameEn}</span>)
              : <span className="text-[#6B7280]">—</span>}
          </div>
          {isEditing(a, 'activeIn') && <CategoryPicker cats={cats} selected={list.map(c => c.id)} onSave={ids => setCategories(a, ids)} onClose={() => setCell(null)} />}
        </div>
      );
    } },
    { key: 'orgs', header: 'Organizations', sort: a => orgCount(a.id), render: a => (
      <button className="text-[#4EBEE3] hover:underline disabled:text-[#6B7280] disabled:no-underline" disabled={!allowed}
        title="Assign to organizations" onClick={() => setAssigning(a)}>{orgCount(a.id)}</button>
    ) },
    { key: 'actions', header: '', className: 'text-end w-14', render: a => (
      <div className="flex justify-end">
        <IconBtn label="Delete" tone="danger" perm="content.manage" onClick={() => setDeleting(a)}><Trash2 size={15} /></IconBtn>
      </div>
    ) },
  ];

  return (
    <div className="h-full flex flex-col">
      <PageHeader icon={<Package size={18} />} title="Asset Manager"
        subtitle="Global repository of apps, documents and web content. Double-click a cell to edit it."
        actions={<Btn perm="content.manage" onClick={() => setAdding(true)}><Plus size={16} />Add Asset</Btn>}>
        <PillTabs tabs={TABS} activeTab={tab} onChange={t => { setCell(null); setTab(t); }} />
      </PageHeader>
      <PageBody>
        <DataTable rows={rows} columns={columns} rowKey={a => a.id} itemLabel="assets"
          search={a => `${a.nameEn} ${a.nameAr} ${activeIn(a.id).map(c => c.nameEn).join(' ')}`}
          emptyTitle="No assets of this type" emptyHint="Add an app, PDF or web link to make it available to organizations." />
      </PageBody>

      {adding && <AddAssetModal cats={cats} defaultType={tab === 'pdf' ? 'pdf' : tab === 'web' ? 'url' : 'apk'} onAdd={addAsset} onClose={() => setAdding(false)} />}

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

function InlineText({ value, rtl, onSave, onCancel }: { value: string; rtl?: boolean; onSave: (v: string) => void; onCancel: () => void }) {
  const [v, setV] = useState(value);
  const done = useRef(false);
  const commit = () => { if (done.current) return; done.current = true; v.trim() === value ? onCancel() : onSave(v.trim()); };
  return (
    <input autoFocus dir={rtl ? 'rtl' : undefined} className={inputCls} value={v} onChange={e => setV(e.target.value)} onBlur={commit}
      onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { done.current = true; onCancel(); } }} />
  );
}

/** Close a popover on outside click / Escape. */
function usePopover(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const down = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [onClose]);
  return ref;
}

const readFile = (f: File) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(f); });

async function readImage(f?: File): Promise<string | null> {
  if (!f) return null;
  if (!/^image\/(png|jpe?g|webp|gif)$/.test(f.type)) { toast.error('Upload a PNG, JPG or WebP image. For SVG, use Choose icon → Upload SVG.'); return null; }
  if (f.size > 2 * 1024 * 1024) { toast.error('Image must be 2 MB or smaller.'); return null; }
  return readFile(f);
}

/** Double-click logo popover: upload an image, or pick an icon / upload an SVG with the dashboard's icon picker. */
function LogoEditor({ value, onSave, onClose }: { value: string; onSave: (v: string) => void; onClose: () => void }) {
  const [picking, setPicking] = useState(false);
  const ref = usePopover(() => { if (!picking) onClose(); });
  return (
    <div ref={ref} className="absolute z-30 top-full mt-2 start-0 w-[280px] bg-white rounded-xl shadow-xl border border-gray-200 p-3 space-y-2">
      <div className="flex items-center gap-3 pb-1"><Logo value={value} size={40} /><span className="text-[12px] text-[#6B7280]">Image or icon</span></div>
      <label className="w-full h-[38px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#4EBEE3] text-white text-[13px] font-medium cursor-pointer hover:bg-[#3DA5CA]">
        <Upload size={15} />Upload image
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={async e => { const v = await readImage(e.target.files?.[0]); if (v) onSave(v); }} />
      </label>
      <button type="button" onClick={() => setPicking(true)}
        className="w-full h-[38px] inline-flex items-center justify-center gap-2 rounded-lg border-2 border-[#4EBEE3] text-[#4EBEE3] text-[13px] font-medium hover:bg-[#4EBEE3]/5">
        <Shapes size={15} />Choose icon
      </button>
      <IconPickerDialog open={picking} value={value.startsWith(ICON_PREFIX) ? value.slice(ICON_PREFIX.length) : undefined} color="#4EBEE3"
        onChange={n => { setPicking(false); onSave(ICON_PREFIX + n); }} onUpload={svg => { setPicking(false); onSave(svg); }} onClose={() => setPicking(false)} />
    </div>
  );
}

type NewAsset = { nameEn: string; nameAr: string; icon: string; type: AssetType; source: string; categoryIds: string[] };

const fieldCls = "w-full px-4 py-2.5 border border-gray-200 rounded-lg text-[14px] font-['Poppins',sans-serif] focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/20 focus:border-[#4EBEE3] bg-white";
const labelCls = "block text-[14px] font-medium text-[#0f1729] font-['Poppins',sans-serif] mb-2";

/** Same layout as the dashboard's Assets Hub "Add New Asset" modal. */
function AddAssetModal({ cats, defaultType, onAdd, onClose }: {
  cats: { id: string; nameEn: string; nameAr: string }[]; defaultType: AssetType; onAdd: (v: NewAsset) => void; onClose: () => void;
}) {
  const [f, setF] = useState<NewAsset>({ nameEn: '', nameAr: '', icon: '', type: defaultType, source: '', categoryIds: [] });
  const [iconName, setIconName] = useState('');
  const [picking, setPicking] = useState(false);
  const web = f.type === 'url' || f.type === 'web-app';
  const app = f.type === 'apk' || f.type === 'android-app';

  const submit = () => {
    const nameEn = f.nameEn.trim(), nameAr = f.nameAr.trim(), source = f.source.trim();
    if (!nameEn || !nameAr) return toast.error('Enter the English and Arabic names.');
    if (!f.icon) return toast.error('Upload an image or choose an icon.');
    if (web && source && !/^https?:\/\/\S+$/i.test(source)) return toast.error('Enter a valid http:// or https:// URL.');
    onAdd({ ...f, nameEn, nameAr, source });
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div dir="ltr" className="bg-white rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto text-start">
        <div className="px-6 py-5 border-b border-gray-200 flex items-center justify-between sticky top-0 bg-white z-10">
          <h2 className="text-[20px] text-[#0f1729] font-['Poppins',sans-serif]">Add New Asset</h2>
          <button onClick={onClose} aria-label="Close" className="p-2 hover:bg-gray-100 rounded-lg transition-colors"><X size={20} className="text-gray-500" /></button>
        </div>

        <div className="p-6 space-y-6">
          <div className="space-y-4">
            <div>
              <label className={labelCls}>Name (English) *</label>
              <input autoFocus className={fieldCls} value={f.nameEn} onChange={e => setF({ ...f, nameEn: e.target.value })} placeholder="Enter English name" />
            </div>
            <div>
              <label className={labelCls}>Name (Arabic) *</label>
              <input dir="rtl" className={fieldCls} value={f.nameAr} onChange={e => setF({ ...f, nameAr: e.target.value })} placeholder="أدخل الاسم بالعربية" />
            </div>
            <div>
              <label className={labelCls}>Icon *</label>
              {f.icon ? (
                <div className="border-2 border-[#4EBEE3] bg-[#4EBEE3]/5 rounded-lg p-3 flex items-center gap-3">
                  <Logo value={f.icon} size={48} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[14px] font-medium text-[#16274D] truncate">{f.icon.startsWith(ICON_PREFIX) ? iconName || f.icon.slice(ICON_PREFIX.length) : isSvgIcon(f.icon) ? 'SVG icon' : 'App Icon'}</p>
                    <p className="text-[12px] text-gray-500">{f.icon.startsWith(ICON_PREFIX) ? 'Icon from library' : isSvgIcon(f.icon) ? 'SVG uploaded' : 'Image uploaded'}</p>
                  </div>
                  <button type="button" onClick={() => setF({ ...f, icon: '' })} aria-label="Remove icon" className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <label className="border-2 border-dashed border-gray-300 rounded-lg p-4 text-center hover:border-[#4EBEE3] transition-colors cursor-pointer bg-gray-50 flex flex-col items-center gap-2">
                    <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden"
                      onChange={async e => { const v = await readImage(e.target.files?.[0]); if (v) setF({ ...f, icon: v }); }} />
                    <span className="w-10 h-10 rounded-full bg-[#4EBEE3]/10 flex items-center justify-center"><Upload size={18} className="text-[#4EBEE3]" /></span>
                    <span><span className="block text-[13px] font-medium text-[#16274D]">Click to upload icon</span><span className="block text-[12px] text-gray-500 mt-1">PNG, JPG up to 2MB</span></span>
                  </label>
                  <button type="button" onClick={() => setPicking(true)}
                    className="border-2 border-dashed border-gray-300 rounded-lg p-4 text-center hover:border-[#4EBEE3] transition-colors bg-gray-50 flex flex-col items-center gap-2">
                    <span className="w-10 h-10 rounded-full bg-[#4EBEE3]/10 flex items-center justify-center"><Shapes size={18} className="text-[#4EBEE3]" /></span>
                    <span><span className="block text-[13px] font-medium text-[#16274D]">Choose an icon</span><span className="block text-[12px] text-gray-500 mt-1">Icon library or SVG upload</span></span>
                  </button>
                </div>
              )}
              <IconPickerDialog open={picking} color="#4EBEE3" onClose={() => setPicking(false)}
                onChange={n => { setIconName(n.replace(/-/g, ' ')); setF({ ...f, icon: ICON_PREFIX + n }); setPicking(false); }}
                onUpload={svg => { setF({ ...f, icon: svg }); setPicking(false); }} />
            </div>
          </div>

          <div>
            <h3 className="text-[16px] font-medium text-[#0f1729] font-['Poppins',sans-serif] mb-4">Type</h3>
            <select className={fieldCls + ' cursor-pointer'} value={f.type} onChange={e => setF({ ...f, type: e.target.value as AssetType, source: '' })}>
              {(Object.keys(TYPE_LABEL) as AssetType[]).map(t => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
            </select>
          </div>

          <div>
            <label className={labelCls}>{web ? 'URL' : app ? 'APK file name' : 'PDF file name'}</label>
            <input className={fieldCls} value={f.source} onChange={e => setF({ ...f, source: e.target.value })}
              placeholder={web ? 'https://…' : app ? 'app.apk' : 'document.pdf'} />
            {!web && <p className="text-[12px] text-gray-500 mt-1">File upload needs the backend; only the name is saved for now.</p>}
          </div>

          <div>
            <h3 className="text-[16px] font-medium text-[#0f1729] font-['Poppins',sans-serif] mb-3">Active in</h3>
            <div className="flex flex-wrap gap-2">
              {cats.map(c => {
                const on = f.categoryIds.includes(c.id);
                return (
                  <button key={c.id} type="button" aria-pressed={on}
                    onClick={() => setF({ ...f, categoryIds: on ? f.categoryIds.filter(x => x !== c.id) : [...f.categoryIds, c.id] })}
                    className={cx('px-3 py-1.5 rounded-full text-[13px] border transition-colors', on ? 'bg-[#4EBEE3] border-[#4EBEE3] text-white' : 'border-gray-200 text-[#16274D] hover:border-[#4EBEE3]')}>
                    {c.nameEn}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-end gap-3 sticky bottom-0 bg-white">
          <button onClick={onClose} className="px-4 py-2 text-[14px] font-medium text-gray-700 hover:bg-gray-100 rounded-lg transition-colors">Cancel</button>
          <button onClick={submit} className="px-6 py-2 bg-[#4EBEE3] hover:bg-[#3DA5CA] text-white rounded-lg transition-colors text-[14px] font-medium">Add Asset</button>
        </div>
      </div>
    </div>
  );
}

function CategoryPicker({ cats, selected, onSave, onClose }: { cats: { id: string; nameEn: string; nameAr: string }[]; selected: string[]; onSave: (ids: string[]) => void; onClose: () => void }) {
  const ref = usePopover(onClose);
  const [sel, setSel] = useState(selected);
  return (
    <div ref={ref} className="absolute z-30 top-full mt-2 start-0 w-[260px] bg-white rounded-xl shadow-xl border border-gray-200 p-2">
      <div className="max-h-[240px] overflow-auto">
        {cats.map(c => (
          <label key={c.id} className="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-gray-50 text-[13px] cursor-pointer">
            <input type="checkbox" className="sr-only peer" checked={sel.includes(c.id)}
              onChange={e => setSel(e.target.checked ? [...sel, c.id] : sel.filter(x => x !== c.id))} />
            <span aria-hidden className={cx('w-4 h-4 rounded border-2 flex items-center justify-center shrink-0 peer-focus-visible:ring-2 peer-focus-visible:ring-[#4EBEE3]/40',
              sel.includes(c.id) ? 'bg-[#4EBEE3] border-[#4EBEE3] text-white' : 'border-gray-300 bg-white')}>
              {sel.includes(c.id) && <Check size={11} strokeWidth={3} />}
            </span>
            <span className="flex-1">{c.nameEn}</span><span dir="rtl" className="text-[12px] text-[#6B7280]">{c.nameAr}</span>
          </label>
        ))}
        {!cats.length && <p className="p-2 text-[12px] text-[#6B7280]">No categories yet.</p>}
      </div>
      <div className="flex justify-end gap-2 pt-2 border-t border-gray-100 mt-1">
        <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
        <Btn onClick={() => onSave(sel)}>Apply</Btn>
      </div>
    </div>
  );
}
