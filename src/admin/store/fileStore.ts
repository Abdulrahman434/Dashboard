/**
 * Browser-side file storage for uploaded APKs (IndexedDB), so "Download" in the
 * Store Manager returns the real file. TODO(backend): replace with server
 * storage — files here stay on this browser only.
 */
const DB_NAME = 'careinn_admin_files';
const STORE = 'files';

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => res(req.result as T);
    req.onerror = () => rej(req.error);
  });
}

export const putFile = (id: string, file: Blob) => tx<void>('readwrite', s => s.put(file, id));
export const getFile = (id: string) => tx<Blob | undefined>('readonly', s => s.get(id));
export const deleteFile = (id: string) => tx<void>('readwrite', s => s.delete(id));
export const listFileIds = () => tx<IDBValidKey[]>('readonly', s => s.getAllKeys()).then(k => k.map(String));

export async function downloadFile(id: string, fileName: string): Promise<boolean> {
  const blob = await getFile(id);
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: fileName });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return true;
}
