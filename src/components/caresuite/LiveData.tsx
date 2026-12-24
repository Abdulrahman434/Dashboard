import { setSample } from '../../services/sampleRequests';
import type { LiveStatus } from '../../services/serviceRequests';
import { realOnly } from '../../usage/realOnly';
import { cx, Toggle } from './careSuiteAtoms';

/** What the page shows right now: sample data, live data, or why it is not live. */
export function DataPill({ sample, live }: { sample: boolean; live: { status: LiveStatus; error: string | null } }) {
  const ok = !sample && live.status === 'live';
  const label = sample ? 'Sample data · View only' : ok ? 'Live Data' : live.status === 'connecting' ? 'Connecting…' : 'Not live';
  return (
    <span
      title={sample ? undefined : live.error ?? undefined}
      className={cx('inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full select-none shrink-0', ok ? 'text-[#1f9e75] bg-[#e7f6f0]' : 'text-[#b9770b] bg-[#fbf1de]')}
    >
      <span className={cx('w-1.5 h-1.5 rounded-full', ok ? 'bg-[#1f9e75] animate-pulse' : 'bg-[#b9770b]')} />
      {label}
    </span>
  );
}

/** Shows made-up data in this browser tab, in CareSuite, the Kitchen and the Nurse Station together. */
export function SampleSwitch({ sample, what, onSwitch }: { sample: boolean; what: string; onSwitch?: () => void }) {
  if (realOnly()) return null;
  return (
    <div className="flex items-center gap-2 text-[13px] text-[#5d6678] select-none" title={`Shows made-up ${what}, only to look at. Nothing here is sent or saved.`}>
      Sample data
      <Toggle on={sample} onClick={() => { onSwitch?.(); setSample(!sample); }} />
    </div>
  );
}
