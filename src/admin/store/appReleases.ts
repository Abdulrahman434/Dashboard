/**
 * The Store's APK files on the server (supabase/sql/app_store.sql): kept in the public bucket "app-releases" in parts,
 * with their size and SHA-256 in the table app_releases. A released CareTV app is fetched and installed by the set-top
 * boxes themselves (CareInn TV app, AppUpdates). A release has the same id as its row in the Store.
 */
import { useEffect, useState } from 'react';
import { backendOn, supabase } from '../../backend/sync';
import type { Product } from './types';

const BUCKET = 'app-releases', TABLE = 'app_releases';
/** The boxes expect exactly this size for every part but the last. */
const PART = 45 * 1024 * 1024;
const COLUMNS = 'id,product,app_name,package,version_name,version_code,file_name,size,parts,released,created_at,created_by';

export interface AppRelease {
  id: string; product: Product; app_name: string; package: string; version_name: string; version_code: number;
  file_name: string; size: number; parts: number; released: boolean; created_at: string; created_by: string | null;
}

const listeners = new Set<() => void>();
const changed = () => listeners.forEach(f => f());

export function useReleases() {
  const [state, setState] = useState<{ rows: AppRelease[]; status: 'loading' | 'ready' | 'off' | 'error' }>({ rows: [], status: backendOn ? 'loading' : 'off' });
  useEffect(() => {
    if (!backendOn) return;
    const load = () => supabase().from(TABLE).select(COLUMNS).order('created_at', { ascending: false })
      .then(({ data, error }) => setState(s => (error ? { ...s, status: 'error' } : { rows: data as AppRelease[], status: 'ready' })));
    void load();
    listeners.add(load);
    return () => { listeners.delete(load); };
  }, []);
  return state;
}

/** Saves the file to the server, then its row. Nothing is left behind when a part fails. */
export async function uploadRelease(r: { id: string; product: Product; app_name: string; package: string; version_name: string; version_code: number }, file: File, onProgress: (percent: number) => void) {
  const { data: same, error: err } = await supabase().from(TABLE).select('id').eq('package', r.package).eq('version_code', r.version_code).limit(1);
  if (err) throw new Error(err.message);
  if (same?.length) throw new Error(`Version code ${r.version_code} of ${r.package} is already on the server.`);
  const sha256 = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join('');
  const parts = Math.max(1, Math.ceil(file.size / PART)), bucket = supabase().storage.from(BUCKET);
  try {
    for (let i = 0; i < parts; i++) {
      onProgress(Math.round((i / parts) * 100));
      const { error } = await bucket.upload(`${r.id}/${i}`, file.slice(i * PART, (i + 1) * PART), { contentType: 'application/octet-stream', cacheControl: '31536000' });
      if (error) throw new Error(error.message);
    }
    const { error } = await supabase().from(TABLE).insert({ ...r, file_name: file.name, size: file.size, sha256, parts, released: false });
    if (error) throw new Error(error.message);
  } catch (e) {
    await bucket.remove(Array.from({ length: parts }, (_, i) => `${r.id}/${i}`));
    throw e;
  }
  changed();
}

/** On: the set-top boxes install it. Off: boxes that don't have it yet no longer get it. */
export async function setReleased(id: string, released: boolean) {
  const { data, error } = await supabase().from(TABLE).update({ released }).eq('id', id).select('id');
  if (error || !data?.length) throw new Error(error?.message ?? 'Not saved.');
  changed();
}

export async function deleteRelease(r: AppRelease) {
  const { data, error } = await supabase().from(TABLE).delete().eq('id', r.id).select('id');
  if (error || !data?.length) throw new Error(error?.message ?? 'Not deleted.');
  await supabase().storage.from(BUCKET).remove(Array.from({ length: r.parts }, (_, i) => `${r.id}/${i}`));
  changed();
}

/** The parts joined again into the APK that was uploaded. */
export async function releaseFile(r: AppRelease): Promise<Blob> {
  const parts: Blob[] = [];
  for (let i = 0; i < r.parts; i++) {
    const res = await fetch(supabase().storage.from(BUCKET).getPublicUrl(`${r.id}/${i}`).data.publicUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    parts.push(await res.blob());
  }
  const file = new Blob(parts, { type: 'application/vnd.android.package-archive' });
  if (file.size !== Number(r.size)) throw new Error('The file on the server is not complete.');
  return file;
}

// ── Reading an APK ───────────────────────────────────────────────────────────

export interface ApkInfo { package: string; versionName: string; versionCode: number; /** Processor folders, empty when it runs on all. */ abis: string[] }

/** Package and version as written in the APK itself; null when the file can't be read. */
export async function readApk(file: Blob): Promise<ApkInfo | null> {
  try {
    const tailAt = Math.max(0, file.size - 65557), tail = new DataView(await file.slice(tailAt).arrayBuffer());
    let end = tail.byteLength - 22;
    while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) return null;
    const count = tail.getUint16(end + 10, true), size = tail.getUint32(end + 12, true), at = tail.getUint32(end + 16, true);
    const dir = new DataView(await file.slice(at, at + size).arrayBuffer()), text = new TextDecoder(), abis = new Set<string>();
    let manifest: ArrayBuffer | null = null;
    for (let i = 0, p = 0; i < count; i++) {
      const nameLen = dir.getUint16(p + 28, true), name = text.decode(new Uint8Array(dir.buffer, p + 46, nameLen));
      const lib = /^lib\/([^/]+)\//.exec(name);
      if (lib) abis.add(lib[1]);
      if (name === 'AndroidManifest.xml') {
        const packed = dir.getUint16(p + 10, true) === 8, len = dir.getUint32(p + 20, true), local = dir.getUint32(p + 42, true);
        const head = new DataView(await file.slice(local, local + 30).arrayBuffer());
        const data = file.slice(local + 30 + head.getUint16(26, true) + head.getUint16(28, true)).slice(0, len);
        manifest = await (packed ? new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))) : new Response(data)).arrayBuffer();
      }
      p += 46 + nameLen + dir.getUint16(p + 30, true) + dir.getUint16(p + 32, true);
    }
    const m = manifest && manifestInfo(new DataView(manifest));
    return m ? { ...m, abis: [...abis] } : null;
  } catch {
    return null;
  }
}

/** Android's binary XML: the text table, then the first element with its attributes. */
function manifestInfo(v: DataView): Omit<ApkInfo, 'abis'> | null {
  let strings: (i: number) => string = () => '';
  for (let p = 8; p < v.byteLength; p += v.getUint32(p + 4, true)) {
    const type = v.getUint16(p, true);
    if (type === 0x0001) {
      const base = p, utf8 = (v.getUint32(p + 16, true) & 0x100) !== 0, data = p + v.getUint32(p + 20, true);
      strings = i => {
        let q = data + v.getUint32(base + 28 + i * 4, true);
        const len = () => { const b = v.getUint8(q++); return b & 0x80 ? ((b & 0x7f) << 8) | v.getUint8(q++) : b; };
        if (utf8) { len(); const n = len(); return new TextDecoder().decode(new Uint8Array(v.buffer, q, n)); }
        const n = v.getUint16(q, true);
        return new TextDecoder('utf-16le').decode(new Uint8Array(v.buffer, q + 2, n * 2));
      };
    } else if (type === 0x0102) {
      const out = { package: '', versionName: '', versionCode: 0 }, n = v.getUint16(p + 28, true);
      for (let i = 0, a = p + 16 + v.getUint16(p + 24, true); i < n; i++, a += 20) {
        const name = strings(v.getUint32(a + 4, true)), kind = v.getUint8(a + 15), value = v.getUint32(a + 16, true);
        if (name === 'package') out.package = strings(value);
        else if (name === 'versionName' && kind === 3) out.versionName = strings(value);
        else if (name === 'versionCode' && kind >= 0x10) out.versionCode = value;
      }
      return out.package && out.versionCode ? out : null;
    }
  }
  return null;
}
