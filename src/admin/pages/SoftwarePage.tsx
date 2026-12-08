/**
 * Store Manager — CareInn / Nurse Station / CareTV builds (APK, APK TV or URL).
 * Uploaded APKs are kept so they can be downloaded again; installing happens
 * through the CareInn Installer as an explicit deployment.
 */
import { useEffect, useMemo, useState } from 'react';
import { ShoppingBag, Plus, Trash2, Rocket, Upload, Download, ExternalLink } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import PillTabs from '../../components/PillTabs';
import { navigate } from '../router';
import { getSession, mutate, uid, useAdminDb, can } from '../store/adminStore';
import { deleteFile, downloadFile, listFileIds, putFile } from '../store/fileStore';
import type { PackageType, Product, SoftwareVersion } from '../store/types';
import {
  Btn, ConfirmDialog, DataTable, IconBtn, Modal, PageBody, PageHeader, PRODUCT_LABEL, StatusBadge, fmtBytes, fmtDate, inputCls, cx,
  type Column,
} from '../ui';
import { FieldLabel, isHttpUrl, plural } from './content/shared';
import { PRODUCTS, devicesRunning, hasZipMagic, parseApkName } from './content/software';

export const PACKAGE_TYPE_LABEL: Record<PackageType, string> = { apk: 'APK', 'apk-tv': 'APK TV', url: 'URL' };
const PACKAGE_TYPE_TONE: Record<PackageType, 'navy' | 'blue' | 'green'> = { apk: 'navy', 'apk-tv': 'blue', url: 'green' };
const typeOf = (s: SoftwareVersion): PackageType => s.packageType ?? 'apk';

/** "1.6.3" → 10603, used only to order versions (no separate code field). */
const versionOrder = (v: string) => v.split(/[.\-+]/).slice(0, 3).reduce((n, p) => n * 100 + (parseInt(p, 10) || 0), 0);

export default function SoftwarePage() {
  const db = useAdminDb();
  const [product, setProduct] = useState<Product>('careinn');
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<SoftwareVersion | null>(null);
  const [files, setFiles] = useState<string[]>([]);
  const refreshFiles = () => listFileIds().then(setFiles).catch(() => setFiles([]));
  useEffect(() => { refreshFiles(); }, [db.software]);
  const deny = () => toast.error('You do not have permission to manage the store.');

  const rows = useMemo(() => db.software.filter(s => s.product === product).sort((a, b) => b.versionCode - a.versionCode), [db.software, product]);
  const deploymentRefs = (id: string) => db.deployments.filter(d => d.versionId === id).length;

  const attach = async (s: SoftwareVersion, f?: File) => {
    if (!f) return;
    if (!/\.apk$/i.test(f.name) || !(await hasZipMagic(f))) return toast.error('Choose a valid .apk file.');
    try { await putFile(s.id, f); } catch { return toast.error('Could not store the file in this browser.'); }
    mutate('software.manage', { action: 'APK file uploaded', resource: `Software: ${s.packageName} ${s.versionName}`, detail: f.name }, d => {
      const x = d.software.find(y => y.id === s.id); if (x) { x.fileName = f.name; x.sizeBytes = f.size; }
    }) || deny();
    refreshFiles();
    toast.success(`${f.name} uploaded`);
  };

  const download = async (s: SoftwareVersion) => {
    if (typeOf(s) === 'url') { window.open(s.url, '_blank', 'noopener'); return; }
    (await downloadFile(s.id, s.fileName).catch(() => false)) || toast.error('The APK file is not available in this browser.');
  };

  const remove = (s: SoftwareVersion) => {
    if (deploymentRefs(s.id)) return toast.error('This version is referenced by a deployment and cannot be deleted.');
    const ok = mutate('software.manage', { action: 'Software version deleted', resource: `Software: ${s.packageName} ${s.versionName}`, detail: s.fileName || s.url }, d => {
      d.software = d.software.filter(x => x.id !== s.id);
    });
    if (!ok) return deny();
    deleteFile(s.id).catch(() => {}).finally(refreshFiles);
    toast.success('Version deleted');
  };

  const columns: Column<SoftwareVersion>[] = [
    { key: 'app', header: 'App name', sort: s => s.appName, render: s => <span className="font-medium">{s.appName}</span> },
    { key: 'pkg', header: 'Package', render: s => <span className="font-mono text-[12px]">{s.packageName}</span> },
    { key: 'type', header: 'Package type', sort: s => typeOf(s), render: s => <StatusBadge tone={PACKAGE_TYPE_TONE[typeOf(s)]}>{PACKAGE_TYPE_LABEL[typeOf(s)]}</StatusBadge> },
    { key: 'vn', header: 'Version', sort: s => s.versionCode, render: s => s.versionName },
    { key: 'size', header: 'Size', sort: s => s.sizeBytes, render: s => (typeOf(s) === 'url' || !s.sizeBytes ? '—' : fmtBytes(s.sizeBytes)) },
    { key: 'date', header: 'Uploaded', sort: s => s.uploadedAt, render: s => fmtDate(s.uploadedAt) },
    { key: 'by', header: 'Uploaded by', render: s => <span className="text-[12px]">{s.uploadedBy}</span> },
    { key: 'devices', header: 'Devices running', sort: s => devicesRunning(db, s), render: s => devicesRunning(db, s) },
    { key: 'actions', header: '', className: 'text-end w-28', render: s => {
      const refs = deploymentRefs(s.id);
      const isUrl = typeOf(s) === 'url';
      const hasFile = files.includes(s.id);
      return (
        <div className="flex justify-end items-center">
          {isUrl ? (
            <IconBtn label="Open link" onClick={() => download(s)}><ExternalLink size={15} /></IconBtn>
          ) : hasFile ? (
            <IconBtn label={`Download ${s.fileName}`} onClick={() => download(s)}><Download size={15} /></IconBtn>
          ) : (
            <label title="Upload the APK file" className={cx('p-1.5 rounded-lg text-[#4EBEE3] hover:bg-[#4EBEE3]/10', can('software.manage') ? 'cursor-pointer' : 'opacity-40 pointer-events-none')}>
              <Upload size={15} />
              <input type="file" accept=".apk,application/vnd.android.package-archive" className="hidden" onChange={e => attach(s, e.target.files?.[0])} />
            </label>
          )}
          <IconBtn label={refs ? `Used by ${plural(refs, 'deployment')} — cannot delete` : 'Delete version'} tone="danger" perm="software.manage"
            disabled={refs > 0} onClick={() => setDeleting(s)}><Trash2 size={15} /></IconBtn>
        </div>
      );
    } },
  ];

  return (
    <div className="h-full flex flex-col">
      <PageHeader icon={<ShoppingBag size={18} />} title="Store Manager" subtitle="CareInn, Nurse Station and CareTV packages."
        actions={<>
          <Btn variant="secondary" onClick={() => navigate('/admin/installer')}><Rocket size={15} />Open CareInn Installer</Btn>
          <Btn perm="software.manage" onClick={() => setAdding(true)}><Plus size={16} />Add App</Btn>
        </>}>
        <PillTabs tabs={PRODUCTS.map(p => ({ id: p, label: PRODUCT_LABEL[p] }))} activeTab={product} onChange={id => setProduct(id as Product)} />
      </PageHeader>
      <PageBody>
        <DataTable rows={rows} columns={columns} rowKey={s => s.id} itemLabel="versions" search={s => `${s.appName} ${s.packageName} ${s.versionName}`}
          emptyTitle={`No ${PRODUCT_LABEL[product]} versions yet`} emptyHint="Use “Add App” to add a package." />
      </PageBody>

      {adding && <AddAppModal product={product} onClose={() => { setAdding(false); refreshFiles(); }} />}
      {deleting && (
        <ConfirmDialog title={`Delete ${deleting.versionName}?`} danger confirmLabel="Delete" onClose={() => setDeleting(null)} onConfirm={() => remove(deleting)}
          message={<>Version <b>{deleting.versionName}</b> of <span className="font-mono">{deleting.packageName}</span> will be removed from the store. Devices already running it are not affected.</>} />
      )}
    </div>
  );
}

function AddAppModal({ product, onClose }: { product: Product; onClose: () => void }) {
  const db = useAdminDb();
  const existing = db.software.filter(s => s.product === product);
  const [file, setFile] = useState<File | null>(null);
  const [checking, setChecking] = useState(false);
  const [f, setF] = useState({ type: 'apk' as PackageType, appName: existing[0]?.appName ?? '', packageName: existing[0]?.packageName ?? '', versionName: '', url: '' });
  const [err, setErr] = useState<string | null>(null);
  const set = (p: Partial<typeof f>) => setF(c => ({ ...c, ...p }));
  const isUrl = f.type === 'url';

  const pick = async (fl: File | null) => {
    setFile(null); setErr(null);
    if (!fl) return;
    if (!/\.apk$/i.test(fl.name)) return setErr('Only .apk files are accepted.');
    setChecking(true);
    const ok = await hasZipMagic(fl);
    setChecking(false);
    if (!ok) return setErr('This file is not a valid APK.');
    setFile(fl);
    const guess = parseApkName(fl.name);
    set({ packageName: f.packageName || guess.packageName || '', versionName: guess.versionName ?? f.versionName });
  };

  const submit = async () => {
    const pkg = f.packageName.trim(), ver = f.versionName.trim();
    if (!isUrl && !file) return setErr('Choose an APK file.');
    if (isUrl && !isHttpUrl(f.url)) return setErr('Enter a valid http:// or https:// URL.');
    if (!f.appName.trim()) return setErr('App name is required.');
    if (!/^[a-zA-Z][\w]*(\.[a-zA-Z][\w]*)+$/.test(pkg)) return setErr('Package name must look like com.vendor.app.');
    if (!ver) return setErr('Version is required.');
    if (db.software.some(s => s.packageName === pkg && s.versionName === ver && typeOf(s) === f.type)) return setErr(`Version ${ver} of ${pkg} already exists.`);

    const rec: SoftwareVersion = {
      id: uid('sw'), product, appName: f.appName.trim(), packageName: pkg, versionName: ver, versionCode: versionOrder(ver),
      packageType: f.type, url: isUrl ? f.url.trim() : undefined,
      sizeBytes: file?.size ?? 0, fileName: file?.name ?? '', uploadedAt: new Date().toISOString(), uploadedBy: getSession().email,
      channel: 'stable', minAndroid: '', releaseNotes: '',
    };
    if (file) { try { await putFile(rec.id, file); } catch { return setErr('Could not store the file in this browser.'); } }
    const ok = mutate('software.manage', { action: 'Software version added', resource: `Software: ${pkg} ${ver}`, detail: `${PACKAGE_TYPE_LABEL[f.type]} · ${file?.name ?? rec.url}` }, d => {
      d.software.push(rec);
    });
    if (!ok) return setErr('You do not have permission to manage the store.');
    toast.success(`${rec.appName} ${ver} added`);
    onClose();
  };

  return (
    <Modal title={`Add App — ${PRODUCT_LABEL[product]}`} onClose={onClose} width="max-w-xl"
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn perm="software.manage" disabled={checking} onClick={submit}>Add App</Btn></>}>
      <div className="space-y-4">
        <FieldLabel label="Package type" required>
          <select className={inputCls} value={f.type} onChange={e => { set({ type: e.target.value as PackageType }); setFile(null); setErr(null); }}>
            {(Object.keys(PACKAGE_TYPE_LABEL) as PackageType[]).map(t => <option key={t} value={t}>{PACKAGE_TYPE_LABEL[t]}</option>)}
          </select>
        </FieldLabel>
        {isUrl ? (
          <FieldLabel label="URL" required><input className={inputCls} value={f.url} onChange={e => set({ url: e.target.value })} placeholder="https://…" /></FieldLabel>
        ) : (
          <FieldLabel label="APK file" required hint={checking ? 'Checking file…' : file ? `${file.name} · ${fmtBytes(file.size)}` : undefined}>
            <label className={cx(inputCls, 'flex items-center gap-2 cursor-pointer')}>
              <Upload size={15} className="text-[#4EBEE3]" />
              <span className="truncate">{file ? file.name : 'Choose file…'}</span>
              <input type="file" accept=".apk,application/vnd.android.package-archive" className="hidden" onChange={e => pick(e.target.files?.[0] ?? null)} />
            </label>
          </FieldLabel>
        )}
        <div className="grid grid-cols-2 gap-3">
          <FieldLabel label="App name" required><input className={inputCls} value={f.appName} onChange={e => set({ appName: e.target.value })} /></FieldLabel>
          <FieldLabel label="Package name" required>
            <input className={cx(inputCls, 'font-mono')} value={f.packageName} onChange={e => set({ packageName: e.target.value })} placeholder="com.vendor.app" />
          </FieldLabel>
          <FieldLabel label="Version" required><input className={inputCls} value={f.versionName} onChange={e => set({ versionName: e.target.value })} placeholder="1.6.3" /></FieldLabel>
        </div>
        {err && <p className="text-[13px] text-red-600">{err}</p>}
      </div>
    </Modal>
  );
}
