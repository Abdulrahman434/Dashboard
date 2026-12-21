/** Software / deployment helpers shared by SoftwarePage and InstallerPage. */
import type { AdminDb, Device, DeploymentDeviceStatus, DeviceType, Product, SoftwareVersion } from '../../store/types';

export const PRODUCTS: Product[] = ['careinn', 'nurse-station', 'caretv'];

/** Device types each product can be installed on. */
export const PRODUCT_DEVICE_TYPES: Record<Product, DeviceType[]> = {
  careinn: ['bedside', 'tv', 'signage'],
  'nurse-station': ['nurse-station'],
  caretv: ['tv', 'set-top-box'],
};

export const isCompatible = (d: Device, p: Product) => PRODUCT_DEVICE_TYPES[p].includes(d.type);

export const devicesRunning = (db: AdminDb, sw: SoftwareVersion) =>
  db.devices.filter(d => isCompatible(d, sw.product) && d.careinnVersion === sw.versionName).length;

/** "12" / "10.1" → 12 / 10.1; unknown → NaN. */
export const androidNum = (v: string) => parseFloat(String(v ?? '').replace(/[^\d.]/g, ''));

export const belowMinAndroid = (d: Device, sw: SoftwareVersion) => {
  const have = androidNum(d.androidVersion), need = androidNum(sw.minAndroid);
  return !isNaN(have) && !isNaN(need) && have < need;
};

/** Best-effort prefill from `com.x.y_1.2.3_45.apk` or `name-1.2.3.apk`. */
export function parseApkName(fileName: string): { packageName?: string; versionName?: string; versionCode?: number } {
  const base = fileName.replace(/\.apk$/i, '');
  const a = /^([a-zA-Z][\w]*(?:\.[a-zA-Z][\w]*)+)[_-]v?(\d+(?:\.\d+)*(?:[-+][\w.]+)?)(?:[_-](\d+))?$/.exec(base);
  if (a) return { packageName: a[1], versionName: a[2], versionCode: a[3] ? Number(a[3]) : undefined };
  const b = /^(.+?)[_-]v?(\d+(?:\.\d+)+(?:-[\w.]+)?)$/.exec(base);
  if (b) return { versionName: b[2] };
  return {};
}

/** Reads the first bytes and checks the ZIP signature "PK" (APKs are ZIP archives). */
export async function hasZipMagic(file: File): Promise<boolean> {
  try {
    const buf = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    return buf.length >= 2 && buf[0] === 0x50 && buf[1] === 0x4b;
  } catch {
    return false;
  }
}

export const FINAL_STATUSES: DeploymentDeviceStatus[] = ['successful', 'failed', 'cancelled'];

export const STATUS_LABEL: Record<DeploymentDeviceStatus, string> = {
  pending: 'Pending', queued: 'Queued', downloading: 'Downloading', installing: 'Installing', successful: 'Successful',
  failed: 'Failed', 'waiting-connection': 'Waiting for connection', cancelled: 'Cancelled',
};
export const STATUS_TONE: Record<DeploymentDeviceStatus, 'green' | 'red' | 'amber' | 'gray' | 'blue' | 'navy'> = {
  pending: 'gray', queued: 'blue', downloading: 'blue', installing: 'blue', successful: 'green',
  failed: 'red', 'waiting-connection': 'amber', cancelled: 'gray',
};
export const CHANNEL_TONE: Record<SoftwareVersion['channel'], 'green' | 'amber' | 'gray'> = { stable: 'green', testing: 'amber', deprecated: 'gray' };
