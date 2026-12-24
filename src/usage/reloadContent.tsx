/**
 * Reload Content, the same on every Device Manager page (CareInn15, CareTV, CareSign): the screen loads its page again
 * at once, and so shows the newest version. It is the "refresh" command of admin → Remote control, sent on the site's
 * live channel (admin/lib/deviceLink.ts); a device that is not on that channel can't get it. Success is told only
 * after the screen answered.
 */
import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { sendCommand } from '../admin/lib/deviceLink';
import { currentSiteId } from '../backend/sync';
import { sampleSite } from './sample';
import type { SiteDevice } from './siteDevices';

/** How long a screen may take to answer. */
const WAIT_MS = 12_000;
/** Between two screens of one go, so a ward does not load everything in the same second. */
const STEP_MS = 150;

export interface ReloadTarget { serial: string; name: string }

/** How staff know the screen: its room and bed, else its serial. */
export const screenName = (serial: string, room?: string, bed?: string) => room ? `Room ${room}${bed ? `, bed ${bed}` : ''}` : serial;

export const SAMPLE = 'Sample: there is no real screen';

/** Why the device can't be reloaded now; undefined when it can. */
export const reloadBlocked = (d: SiteDevice | undefined, online = !!d?.online): string | undefined =>
  d?.online && d.presence ? undefined
  : !d && sampleSite() ? SAMPLE
  : online ? 'On, but not connected for commands right now' : 'Offline';

export async function reloadContent(list: ReloadTarget[]): Promise<void> {
  const site = currentSiteId();
  const answers = await Promise.all(list.map(async (t, i) => {
    await new Promise(r => setTimeout(r, i * STEP_MS));
    try { const r = await sendCommand(site, t.serial, 'refresh', {}, WAIT_MS); return { ...t, ok: r.ok, error: r.error ?? '' }; }
    catch { return { ...t, ok: false, error: 'No connection to the server' }; }
  }));
  const ok = answers.filter(a => a.ok), no = answers.filter(a => !a.ok);
  if (ok.length) toast.success(ok.length === 1 ? `${ok[0].name} is reloading` : `${ok.length} screens are reloading`, { description: 'The newest content shows in a few seconds.' });
  if (no.length) toast.error(no.length === 1 ? `${no[0].name} did not reload` : `${no.length} screens did not reload`, {
    description: no.length === 1 ? (/timed out/.test(no[0].error) ? 'The screen did not answer.' : no[0].error) : no.map(a => a.name).join(' · '),
  });
}

/** The icon button in a device's row; a row without a device is a sample. */
export function ReloadButton({ device, name }: { device?: SiteDevice; name: string }) {
  const [busy, setBusy] = useState(false);
  const why = device ? reloadBlocked(device) : SAMPLE;
  const run = async () => { if (!device) return; setBusy(true); await reloadContent([{ serial: device.serial, name }]); setBusy(false); };
  return (
    <span title={why ? `Reload Content: ${why}` : 'Reload Content'} className="inline-flex">
      <button type="button" onClick={e => { e.stopPropagation(); void run(); }} disabled={!!why || busy} aria-label={`Reload Content: ${name}`}
        className="p-1.5 rounded-lg transition-colors enabled:hover:bg-[#4EBEE3]/10 enabled:cursor-pointer disabled:cursor-not-allowed">
        <RefreshCw size={16} strokeWidth={2} className={`${why ? 'text-gray-300' : 'text-[#4EBEE3]'} ${busy ? 'animate-spin' : ''}`} />
      </button>
    </span>
  );
}
