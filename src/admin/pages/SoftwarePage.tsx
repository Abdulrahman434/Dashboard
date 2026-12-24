/**
 * Store Manager — CareInn / Nurse Station / CareTV builds (APK, APK TV or URL).
 * Uploaded APKs are kept on the server (store/appReleases.ts) so they can be downloaded again. A released CareTV
 * version is installed by the set-top boxes themselves; the others go through the CareInn Installer.
 */
import { useMemo, useState } from 'react';
import { ShoppingBag, Plus, Trash2, Rocket, Upload, Download, ExternalLink, Loader2, Tv, CircleOff } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import PillTabs from '../../components/PillTabs';
import { navigate } from '../router';
import { getSession, mutate, uid, useAdminDb, can } from '../store/adminStore';
import { deleteFile, downloadFile, putFile } from '../store/fileStore';
import { deleteRelease, readApk, releaseFile, setReleased, uploadRelease, useReleases, type ApkInfo, type AppRelease } from '../store/appReleases';
import { backendOn } from '../../backend/sync';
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

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export default function SoftwarePage() {
  const db = useAdminDb();
  const [product, setProduct] = useState<Product>('careinn');
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<SoftwareVersion | null>(null);
  const [releasing, setReleasing] = useState<SoftwareVersion | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const { rows: releases, status } = useReleases();
  const releaseOf = (id: string): AppRelease | undefined => releases.find(r => r.id === id);
  const boxes = product === 'caretv' && status !== 'off';
  const deny = () => toast.error('You do not have permission to manage the store.');

  const rows = useMemo(() => db.software.filter(s => s.product === product).sort((a, b) => b.versionCode - a.versionCode), [db.software, product]);
  const deploymentRefs = (id: string) => db.deployments.filter(d => d.versionId === id).length;

  /** Saves the APK: the uploaded copy if there is one, otherwise the package's download address. */
  const download = async (s: SoftwareVersion) => {
    if (typeOf(s) === 'url') { window.open(s.url, '_blank', 'noopener'); return; }
    setBusy(s.id);
    try {
      const release = releaseOf(s.id);
      if (release) { saveBlob(await releaseFile(release), release.file_name); return; }
      if (await downloadFile(s.id, s.fileName).catch(() => false)) return;
      if (s.downloadUrl) {
        const res = await fetch(s.downloadUrl);
        const type = res.headers.get('content-type') || '';
        if (res.ok && !type.includes('text/html')) {
          saveBlob(await res.blob(), s.fileName || `${s.packageName}_${s.versionName}.apk`);
          return;
        }
      }
      toast.error(`${s.fileName || 'The APK'} is not on the server yet.`);
    } catch {
      toast.error('Download failed. Check the connection and try again.');
    } finally {
      setBusy(null);
    }
  };

  const release = async (s: SoftwareVersion, on: boolean) => {
    setBusy(s.id);
    try {
      await setReleased(s.id, on);
      mutate('software.manage', { action: on ? 'Released to set-top boxes' : 'Release stopped', resource: `Software: ${s.packageName} ${s.versionName}` }, () => {});
      toast.success(on ? `${s.appName} ${s.versionName} is released to the set-top boxes` : `${s.appName} ${s.versionName} is no longer sent to set-top boxes`);
    } catch (e) {
      toast.error(`Not saved: ${e instanceof Error ? e.message : e}`);
    } finally {
      setBusy(null);
    }
  };

  const remove = async (s: SoftwareVersion) => {
    if (deploymentRefs(s.id)) return toast.error('This version is referenced by a deployment and cannot be deleted.');
    if (!can('software.manage')) return deny();
    const onServer = releaseOf(s.id);
    if (onServer) {
      try { await deleteRelease(onServer); } catch (e) { return toast.error(`Not deleted: ${e instanceof Error ? e.message : e}`); }
    }
    const ok = mutate('software.manage', { action: 'Software version deleted', resource: `Software: ${s.packageName} ${s.versionName}`, detail: s.fileName || s.url }, d => {
      d.software = d.software.filter(x => x.id !== s.id);
    });
    if (!ok) return deny();
    deleteFile(s.id).catch(() => {});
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
    ...(boxes ? [{ key: 'boxes', header: 'Set-top boxes', sort: s => (releaseOf(s.id) ? Number(releaseOf(s.id)!.released) : -1), render: s => {
      const r = releaseOf(s.id);
      if (!r) return '—';
      return <StatusBadge tone={r.released ? 'green' : 'gray'}>{r.released ? 'Released' : 'Not released'}</StatusBadge>;
    } } as Column<SoftwareVersion>] : []),
    { key: 'devices', header: 'Devices running', sort: s => devicesRunning(db, s), render: s => devicesRunning(db, s) },
    { key: 'actions', header: '', className: 'text-end w-28', render: s => {
      const refs = deploymentRefs(s.id);
      const isUrl = typeOf(s) === 'url';
      const onServer = releaseOf(s.id);
      return (
        <div className="flex justify-end items-center">
          {boxes && onServer && (onServer.released
            ? <IconBtn label="Stop sending to set-top boxes" tone="muted" perm="software.manage" disabled={busy === s.id} onClick={() => release(s, false)}><CircleOff size={15} /></IconBtn>
            : <IconBtn label="Release to set-top boxes" perm="software.manage" disabled={busy === s.id} onClick={() => setReleasing(s)}><Tv size={15} /></IconBtn>)}
          {isUrl ? (
            <IconBtn label="Open link" onClick={() => download(s)}><ExternalLink size={15} /></IconBtn>
          ) : (
            <IconBtn label={`Download ${s.fileName || 'APK'}`} disabled={busy === s.id} onClick={() => download(s)}>
              {busy === s.id ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
            </IconBtn>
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

      {adding && <AddAppModal product={product} onClose={() => setAdding(false)} />}
      {releasing && (
        <ConfirmDialog title={`Release ${releasing.appName} ${releasing.versionName}?`} confirmLabel="Release" onClose={() => setReleasing(null)} onConfirm={() => void release(releasing, true)}
          message={<>Every set-top box with an older version, at all sites, will download it and install it by itself once the remote has not been used for 5 minutes.</>} />
      )}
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
  const [apk, setApk] = useState<ApkInfo | null>(null);
  const [percent, setPercent] = useState<number | null>(null);
  const [f, setF] = useState({ type: (product === 'caretv' ? 'apk-tv' : 'apk') as PackageType, appName: existing[0]?.appName ?? '', packageName: existing[0]?.packageName ?? '', versionName: '', url: '' });
  const [err, setErr] = useState<string | null>(null);
  const set = (p: Partial<typeof f>) => setF(c => ({ ...c, ...p }));
  const isUrl = f.type === 'url';

  const pick = async (fl: File | null) => {
    setFile(null); setErr(null); setApk(null);
    if (!fl) return;
    if (!/\.apk$/i.test(fl.name)) return setErr('Only .apk files are accepted.');
    setChecking(true);
    const ok = await hasZipMagic(fl), info = ok ? await readApk(fl) : null;
    setChecking(false);
    if (!ok) return setErr('This file is not a valid APK.');
    if (product === 'caretv' && info?.abis.length && !info.abis.includes('armeabi-v7a')) return setErr('This APK does not run on the set-top boxes. Build it for armeabi-v7a.');
    setFile(fl);
    if (info) {
      setApk(info);
      const known = existing.find(s => s.packageName === info.package);
      return set({ packageName: info.package, versionName: info.versionName || f.versionName, appName: known?.appName ?? (f.packageName === info.package ? f.appName : '') });
    }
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
      id: file && backendOn ? crypto.randomUUID() : uid('sw'), product, appName: f.appName.trim(), packageName: pkg, versionName: ver, versionCode: versionOrder(ver),
      packageType: f.type, url: isUrl ? f.url.trim() : undefined,
      sizeBytes: file?.size ?? 0, fileName: file?.name ?? '', uploadedAt: new Date().toISOString(), uploadedBy: getSession().email,
      channel: 'stable', minAndroid: '', releaseNotes: '',
    };
    if (!can('software.manage')) return setErr('You do not have permission to manage the store.');
    if (file && backendOn) {
      if (!apk) return setErr('The version code could not be read from this APK.');
      setErr(null); setPercent(0);
      try {
        await uploadRelease({ id: rec.id, product, app_name: rec.appName, package: pkg, version_name: ver, version_code: apk.versionCode }, file, setPercent);
      } catch (e) {
        setPercent(null);
        return setErr(`Not uploaded: ${e instanceof Error ? e.message : e}`);
      }
    } else if (file) { try { await putFile(rec.id, file); } catch { return setErr('Could not store the file in this browser.'); } }
    const ok = mutate('software.manage', { action: 'Software version added', resource: `Software: ${pkg} ${ver}`, detail: `${PACKAGE_TYPE_LABEL[f.type]} · ${file?.name ?? rec.url}` }, d => {
      d.software.push(rec);
    });
    if (!ok) return setErr('You do not have permission to manage the store.');
    toast.success(`${rec.appName} ${ver} added`);
    onClose();
  };

  return (
    <Modal title={`Add App — ${PRODUCT_LABEL[product]}`} onClose={percent === null ? onClose : () => {}} width="max-w-xl"
      footer={<><Btn variant="ghost" disabled={percent !== null} onClick={onClose}>Cancel</Btn><Btn perm="software.manage" disabled={checking || percent !== null} onClick={submit}>
        {percent !== null && <Loader2 size={15} className="animate-spin" />}{percent === null ? 'Add App' : `Uploading ${percent}%`}</Btn></>}>
      <div className="space-y-4">
        <FieldLabel label="Package type" required>
          <select className={inputCls} value={f.type} onChange={e => { set({ type: e.target.value as PackageType }); setFile(null); setApk(null); setErr(null); }}>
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
            <input className={cx(inputCls, 'font-mono')} value={f.packageName} readOnly={!!apk} onChange={e => set({ packageName: e.target.value })} placeholder="com.vendor.app" />
          </FieldLabel>
          <FieldLabel label="Version" required><input className={inputCls} value={f.versionName} readOnly={!!apk?.versionName} onChange={e => set({ versionName: e.target.value })} placeholder="1.6.3" /></FieldLabel>
        </div>
        {err && <p className="text-[13px] text-red-600">{err}</p>}
      </div>
    </Modal>
  );
}
