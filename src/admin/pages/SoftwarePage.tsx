/**
 * Service Manager — software repository of CareInn / Nurse Station / CareTV
 * builds. Uploading only stores metadata; installing happens through the
 * CareInn Installer as an explicit deployment.
 */
import { useMemo, useState } from 'react';
import { HardDriveDownload, Plus, Trash2, Rocket, Upload } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import PillTabs from '../../components/PillTabs';
import { navigate } from '../router';
import { getSession, mutate, uid, useAdminDb, can } from '../store/adminStore';
import type { Product, SoftwareVersion } from '../store/types';
import {
  Btn, ConfirmDialog, DataTable, IconBtn, InfoBanner, Modal, PageBody, PageHeader, PRODUCT_LABEL, StatusBadge, fmtBytes, fmtDate, inputCls, cx,
  type Column,
} from '../ui';
import { FieldLabel, plural } from './content/shared';
import { CHANNEL_TONE, PRODUCTS, devicesRunning, hasZipMagic, parseApkName } from './content/software';

export default function SoftwarePage() {
  const db = useAdminDb();
  const [product, setProduct] = useState<Product>('careinn');
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<SoftwareVersion | null>(null);
  const deny = () => toast.error('You do not have permission to manage software.');

  const rows = useMemo(() => db.software.filter(s => s.product === product).sort((a, b) => b.versionCode - a.versionCode), [db.software, product]);
  const deploymentRefs = (id: string) => db.deployments.filter(d => d.versionId === id).length;

  const setChannel = (s: SoftwareVersion, channel: SoftwareVersion['channel']) =>
    mutate('software.manage', { action: 'Release channel changed', resource: `Software: ${s.packageName} ${s.versionName}`, detail: `${s.channel} → ${channel}` }, d => {
      const x = d.software.find(y => y.id === s.id); if (x) x.channel = channel;
    }) || deny();

  const remove = (s: SoftwareVersion) => {
    if (deploymentRefs(s.id)) return toast.error('This version is referenced by a deployment and cannot be deleted.');
    mutate('software.manage', { action: 'Software version deleted', resource: `Software: ${s.packageName} ${s.versionName}`, detail: s.fileName }, d => {
      d.software = d.software.filter(x => x.id !== s.id);
    }) ? toast.success('Version deleted') : deny();
  };

  const columns: Column<SoftwareVersion>[] = [
    { key: 'app', header: 'App name', sort: s => s.appName, render: s => <span className="font-medium">{s.appName}</span> },
    { key: 'pkg', header: 'Package', render: s => <span className="font-mono text-[12px]">{s.packageName}</span> },
    { key: 'vn', header: 'Version', sort: s => s.versionCode, render: s => s.versionName },
    { key: 'vc', header: 'Code', sort: s => s.versionCode, render: s => s.versionCode },
    { key: 'size', header: 'Size', sort: s => s.sizeBytes, render: s => fmtBytes(s.sizeBytes) },
    { key: 'date', header: 'Uploaded', sort: s => s.uploadedAt, render: s => fmtDate(s.uploadedAt) },
    { key: 'by', header: 'Uploaded by', render: s => <span className="text-[12px]">{s.uploadedBy}</span> },
    { key: 'channel', header: 'Channel', sort: s => s.channel, render: s => (
      <div className="flex items-center gap-2">
        <StatusBadge tone={CHANNEL_TONE[s.channel]}>{s.channel}</StatusBadge>
        <select aria-label={`Release channel for ${s.versionName}`} value={s.channel} disabled={!can('software.manage')}
          onChange={e => setChannel(s, e.target.value as SoftwareVersion['channel'])}
          className="h-7 px-1.5 border border-gray-200 rounded-md text-[12px] bg-white disabled:opacity-50">
          <option value="stable">stable</option><option value="testing">testing</option><option value="deprecated">deprecated</option>
        </select>
      </div>
    ) },
    { key: 'min', header: 'Min Android', sort: s => s.minAndroid, render: s => s.minAndroid || '—' },
    { key: 'devices', header: 'Devices running', sort: s => devicesRunning(db, s), render: s => devicesRunning(db, s) },
    { key: 'actions', header: '', className: 'text-end w-14', render: s => {
      const refs = deploymentRefs(s.id);
      return (
        <IconBtn label={refs ? `Used by ${plural(refs, 'deployment')} — cannot delete` : 'Delete version'} tone="danger" perm="software.manage"
          disabled={refs > 0} onClick={() => setDeleting(s)}><Trash2 size={15} /></IconBtn>
      );
    } },
  ];

  return (
    <div className="h-full flex flex-col">
      <PageHeader icon={<HardDriveDownload size={18} />} title="Service Manager" subtitle="Software repository for CareInn, Nurse Station and CareTV builds."
        actions={<>
          <Btn variant="secondary" onClick={() => navigate('/admin/installer')}><Rocket size={15} />Open CareInn Installer</Btn>
          <Btn perm="software.manage" onClick={() => setAdding(true)}><Plus size={16} />Add App</Btn>
        </>}>
        <PillTabs tabs={PRODUCTS.map(p => ({ id: p, label: PRODUCT_LABEL[p] }))} activeTab={product} onChange={id => setProduct(id as Product)} />
      </PageHeader>
      <PageBody>
        <InfoBanner title="Uploading never installs anything">
          Adding a version only stores it in the repository. To put it on devices, create a deployment in the CareInn Installer.
        </InfoBanner>
        <DataTable rows={rows} columns={columns} rowKey={s => s.id} itemLabel="versions" search={s => `${s.appName} ${s.packageName} ${s.versionName} ${s.versionCode}`}
          emptyTitle={`No ${PRODUCT_LABEL[product]} versions yet`} emptyHint="Use “Add App” to register an APK build." />
      </PageBody>

      {adding && <AddAppModal product={product} onClose={() => setAdding(false)} />}
      {deleting && (
        <ConfirmDialog title={`Delete ${deleting.versionName}?`} danger confirmLabel="Delete" onClose={() => setDeleting(null)} onConfirm={() => remove(deleting)}
          message={<>Version <b>{deleting.versionName}</b> (code {deleting.versionCode}) of <span className="font-mono">{deleting.packageName}</span> will be removed from the repository. Devices already running it are not affected.</>} />
      )}
    </div>
  );
}

function AddAppModal({ product, onClose }: { product: Product; onClose: () => void }) {
  const db = useAdminDb();
  const existing = db.software.filter(s => s.product === product);
  const lockedPkg = existing[0]?.packageName ?? '';
  const [file, setFile] = useState<File | null>(null);
  const [fileErr, setFileErr] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [f, setF] = useState({
    appName: existing[0]?.appName ?? '', packageName: lockedPkg, versionName: '', versionCode: '',
    channel: 'testing' as SoftwareVersion['channel'], minAndroid: '10', releaseNotes: '',
  });
  const [err, setErr] = useState<string | null>(null);
  const set = (p: Partial<typeof f>) => setF(c => ({ ...c, ...p }));

  const pick = async (fl: File | null) => {
    setFile(null); setFileErr(null); setErr(null);
    if (!fl) return;
    if (!/\.apk$/i.test(fl.name)) return setFileErr('Only .apk files are accepted.');
    setChecking(true);
    const ok = await hasZipMagic(fl);
    setChecking(false);
    if (!ok) return setFileErr('This file is not a valid APK (missing ZIP signature “PK”).');
    setFile(fl);
    const guess = parseApkName(fl.name);
    set({
      packageName: lockedPkg || guess.packageName || f.packageName,
      versionName: guess.versionName ?? f.versionName,
      versionCode: guess.versionCode ? String(guess.versionCode) : f.versionCode,
    });
  };

  const submit = () => {
    if (!file) return setErr('Choose an APK file.');
    const pkg = f.packageName.trim();
    const code = Number(f.versionCode);
    if (!f.appName.trim()) return setErr('App name is required.');
    if (!/^[a-zA-Z][\w]*(\.[a-zA-Z][\w]*)+$/.test(pkg)) return setErr('Package name must look like com.vendor.app.');
    if (lockedPkg && pkg !== lockedPkg) return setErr(`${PRODUCT_LABEL[product]} uses package ${lockedPkg}. A different package cannot be mixed into this product.`);
    const otherProduct = db.software.find(s => s.packageName === pkg && s.product !== product);
    if (otherProduct) return setErr(`Package ${pkg} already belongs to ${PRODUCT_LABEL[otherProduct.product]}.`);
    if (!f.versionName.trim()) return setErr('Version name is required.');
    if (!Number.isInteger(code) || code <= 0) return setErr('Version code must be a whole number greater than 0.');
    if (db.software.some(s => s.packageName === pkg && s.versionCode === code)) return setErr(`Version code ${code} already exists for ${pkg}.`);
    if (!f.minAndroid.trim()) return setErr('Minimum Android version is required.');

    const rec: SoftwareVersion = {
      id: uid('sw'), product, appName: f.appName.trim(), packageName: pkg, versionName: f.versionName.trim(), versionCode: code,
      sizeBytes: file.size, fileName: file.name, uploadedAt: new Date().toISOString(), uploadedBy: getSession().email,
      channel: f.channel, minAndroid: f.minAndroid.trim(), releaseNotes: f.releaseNotes.trim(),
    };
    // TODO(backend): upload the APK to secure storage (and verify its signature/manifest server-side). Only metadata is kept here.
    const ok = mutate('software.manage', { action: 'Software version added', resource: `Software: ${pkg} ${rec.versionName}`, detail: `code ${code} · ${file.name} · ${rec.channel}` }, d => {
      d.software.push(rec);
    });
    if (!ok) return setErr('You do not have permission to manage software.');
    toast.success(`${rec.appName} ${rec.versionName} added — deploy it from the CareInn Installer.`);
    onClose();
  };

  return (
    <Modal title={`Add App — ${PRODUCT_LABEL[product]}`} subtitle="Register a new APK build in the repository." onClose={onClose} width="max-w-xl"
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn perm="software.manage" disabled={!file || checking} onClick={submit}>Add version</Btn></>}>
      <div className="space-y-4">
        <InfoBanner tone="warn" title="TODO(backend): upload APK to secure storage">
          This demo stores only metadata (file name and size). Adding a version never installs it — use the CareInn Installer to deploy.
        </InfoBanner>
        <FieldLabel label="APK file" required hint={checking ? 'Checking file…' : file ? `${file.name} · ${fmtBytes(file.size)}` : 'Accepts .apk only.'}>
          <label className={cx(inputCls, 'flex items-center gap-2 cursor-pointer')}>
            <Upload size={15} className="text-[#4EBEE3]" />
            <span className="truncate">{file ? file.name : 'Choose file…'}</span>
            <input type="file" accept=".apk,application/vnd.android.package-archive" className="hidden" onChange={e => pick(e.target.files?.[0] ?? null)} />
          </label>
        </FieldLabel>
        {fileErr && <p className="text-[13px] text-red-600">{fileErr}</p>}
        <div className="grid grid-cols-2 gap-3">
          <FieldLabel label="App name" required><input className={inputCls} value={f.appName} onChange={e => set({ appName: e.target.value })} /></FieldLabel>
          <FieldLabel label="Package name" required hint={lockedPkg ? 'Fixed for this product.' : 'Confirm the package from the APK manifest.'}>
            <input className={cx(inputCls, 'font-mono')} value={f.packageName} disabled={!!lockedPkg} onChange={e => set({ packageName: e.target.value })} placeholder="com.vendor.app" />
          </FieldLabel>
          <FieldLabel label="Version name" required><input className={inputCls} value={f.versionName} onChange={e => set({ versionName: e.target.value })} placeholder="1.2.3" /></FieldLabel>
          <FieldLabel label="Version code" required hint={existing.length ? `Highest so far: ${Math.max(...existing.map(s => s.versionCode))}` : undefined}>
            <input type="number" min={1} step={1} className={inputCls} value={f.versionCode} onChange={e => set({ versionCode: e.target.value })} placeholder="45" />
          </FieldLabel>
          <FieldLabel label="Release channel" required>
            <select className={inputCls} value={f.channel} onChange={e => set({ channel: e.target.value as SoftwareVersion['channel'] })}>
              <option value="stable">stable</option><option value="testing">testing</option><option value="deprecated">deprecated</option>
            </select>
          </FieldLabel>
          <FieldLabel label="Minimum Android" required><input className={inputCls} value={f.minAndroid} onChange={e => set({ minAndroid: e.target.value })} placeholder="10" /></FieldLabel>
        </div>
        <FieldLabel label="Release notes">
          <textarea rows={3} className={cx(inputCls, 'h-auto py-2')} value={f.releaseNotes} onChange={e => set({ releaseNotes: e.target.value })} />
        </FieldLabel>
        {err && <p className="text-[13px] text-red-600">{err}</p>}
        <div className="flex justify-end">
          <Btn variant="ghost" onClick={() => { onClose(); navigate('/admin/installer'); }}><Rocket size={15} />Go to CareInn Installer</Btn>
        </div>
      </div>
    </Modal>
  );
}
