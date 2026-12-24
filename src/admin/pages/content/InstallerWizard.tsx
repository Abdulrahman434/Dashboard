/**
 * Installer wizard: Step 1 select app version, Step 2 select devices (one org),
 * Step 3 review and apply. State is owned by InstallerPage so selections
 * persist when moving between steps or tabs.
 */
import { useMemo, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, Check, EyeOff } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { getSession, mutate, uid, useAdminDb } from '../../store/adminStore';
import { useFleet } from '../../lib/fleet';
import type { Device, Product } from '../../store/types';
import {
  Btn, Card, DEVICE_TYPE_LABEL, EmptyState, FilterSelect, InfoBanner, PRODUCT_LABEL, StatusBadge, Toggle, cx, inputCls,
} from '../../ui';
import PillTabs from '../../../components/PillTabs';
import { FieldLabel, plural } from './shared';
import { CHANNEL_TONE, PRODUCTS, PRODUCT_DEVICE_TYPES, belowMinAndroid, isCompatible } from './software';

export interface WizardState {
  step: 1 | 2 | 3;
  product: Product;
  versionId: string | null;
  orgId: string;
  selected: string[];
  pilot: boolean;
  schedule: string; // datetime-local value or ''
  filters: { type: string; building: string; floor: string; room: string; group: string; version: string; conn: string };
}

export const emptyWizard: WizardState = {
  step: 1, product: 'careinn', versionId: null, orgId: '', selected: [], pilot: false, schedule: '',
  filters: { type: '', building: '', floor: '', room: '', group: '', version: '', conn: '' },
};

const STEPS = ['Select App', 'Select Devices', 'Apply'];

export default function InstallerWizard({ state, setState, onCreated }:
  { state: WizardState; setState: Dispatch<SetStateAction<WizardState>>; onCreated: () => void }) {
  const set = (p: Partial<WizardState>) => setState(s => ({ ...s, ...p }));
  const db = useAdminDb();
  const version = db.software.find(s => s.id === state.versionId) ?? null;
  const canNext = state.step === 1 ? !!version && version.channel !== 'deprecated' : state.step === 2 ? !!state.orgId && state.selected.length > 0 : false;

  return (
    <div className="space-y-4">
      <ol className="flex items-center gap-2">
        {STEPS.map((label, i) => {
          const n = (i + 1) as 1 | 2 | 3;
          const done = state.step > n;
          return (
            <li key={label} className="flex items-center gap-2">
              <button disabled={n > state.step} onClick={() => set({ step: n })}
                className={cx('flex items-center gap-2 px-3 py-1.5 rounded-full text-[13px] font-medium',
                  state.step === n ? 'bg-[#4EBEE3] text-white' : done ? 'bg-[#4EBEE3]/10 text-[#16274D]' : 'bg-gray-100 text-[#6B7280]')}>
                <span className={cx('w-5 h-5 rounded-full flex items-center justify-center text-[11px]', state.step === n ? 'bg-white text-[#4EBEE3]' : 'bg-white')}>
                  {done ? <Check size={12} /> : n}
                </span>
                {label}
              </button>
              {i < STEPS.length - 1 && <span className="w-6 h-px bg-gray-300" />}
            </li>
          );
        })}
      </ol>

      {state.step === 1 && <StepApp state={state} set={set} />}
      {state.step === 2 && <StepDevices state={state} set={set} setState={setState} />}
      {state.step === 3 && <StepApply state={state} set={set} onCreated={onCreated} />}

      {state.step < 3 && (
        <div className="flex justify-between">
          <Btn variant="ghost" disabled={state.step === 1} onClick={() => set({ step: (state.step - 1) as 1 | 2 })}><ArrowLeft size={15} />Back</Btn>
          <Btn disabled={!canNext} onClick={() => set({ step: (state.step + 1) as 2 | 3 })}>Next<ArrowRight size={15} /></Btn>
        </div>
      )}
    </div>
  );
}

// ── Step 1 ───────────────────────────────────────────────────────────────────
function StepApp({ state, set }: { state: WizardState; set: (p: Partial<WizardState>) => void }) {
  const db = useAdminDb();
  const rows = db.software.filter(s => s.product === state.product).sort((a, b) => b.versionCode - a.versionCode);
  const sel = rows.find(r => r.id === state.versionId);
  return (
    <Card pad={false}>
      <PillTabs tabs={PRODUCTS.map(p => ({ id: p, label: PRODUCT_LABEL[p] }))} activeTab={state.product}
        onChange={id => id !== state.product && set({ product: id as Product, versionId: null, selected: [], filters: { ...emptyWizard.filters } })} />
      {rows.length === 0 ? <EmptyState title={`No ${PRODUCT_LABEL[state.product]} versions`} hint="Add one in the Service Manager first." /> : (
        <table className="w-full text-[13px] text-[#16274D]">
          <thead className="bg-[#F8FAFC] border-b border-gray-200">
            <tr><th className="w-10" /><th className="px-4 py-2.5 text-start font-semibold">Package</th><th className="px-4 py-2.5 text-start font-semibold">Version</th>
              <th className="px-4 py-2.5 text-start font-semibold">Code</th><th className="px-4 py-2.5 text-start font-semibold">Channel</th><th className="px-4 py-2.5 text-start font-semibold">Min Android</th></tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map(r => {
              const disabled = r.channel === 'deprecated';
              return (
                <tr key={r.id} className={cx(disabled ? 'opacity-50' : 'hover:bg-[#F8FAFC] cursor-pointer', state.versionId === r.id && 'bg-[#4EBEE3]/10')}
                  onClick={() => !disabled && set({ versionId: r.id })} title={disabled ? 'Deprecated versions cannot be deployed' : undefined}>
                  <td className="px-4 py-2.5"><input type="radio" name="version" disabled={disabled} checked={state.versionId === r.id} onChange={() => set({ versionId: r.id })} className="accent-[#4EBEE3]" aria-label={`Select ${r.versionName}`} /></td>
                  <td className="px-4 py-2.5 font-mono text-[12px]">{r.packageName}</td>
                  <td className="px-4 py-2.5 font-medium">{r.versionName}</td>
                  <td className="px-4 py-2.5">{r.versionCode}</td>
                  <td className="px-4 py-2.5"><StatusBadge tone={CHANNEL_TONE[r.channel]}>{r.channel}</StatusBadge></td>
                  <td className="px-4 py-2.5">{r.minAndroid}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {sel?.channel === 'testing' && (
        <div className="p-4 border-t border-gray-100">
          <InfoBanner tone="warn" title="Testing build selected">This version is on the testing channel. Deploy it to a small pilot group first.</InfoBanner>
        </div>
      )}
    </Card>
  );
}

// ── Step 2 ───────────────────────────────────────────────────────────────────
function StepDevices({ state, set, setState }:
  { state: WizardState; set: (p: Partial<WizardState>) => void; setState: Dispatch<SetStateAction<WizardState>> }) {
  const db = useAdminDb();
  const f = state.filters;
  const setF = (p: Partial<WizardState['filters']>) => setState(s => ({ ...s, filters: { ...s.filters, ...p } }));
  const groupName = (d: Device) => d.groupIds.map(g => db.groups.find(x => x.id === g && x.orgId === d.orgId)?.name).filter(Boolean).join(', ') || '—';

  // A deployment names inventory devices; ones that only reported themselves ("reg-") join it from Device Inventory first.
  const { devices: fleet } = useFleet(db);
  const orgDevices = useMemo(() => fleet.filter(d => !d.id.startsWith('reg-') && d.orgId === state.orgId && d.registered && isCompatible(d, state.product)), [fleet, state.orgId, state.product]);
  const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort().map(v => ({ value: v, label: v }));
  const rows = orgDevices.filter(d =>
    (!f.type || d.type === f.type) && (!f.building || d.building === f.building) && (!f.floor || d.floor === f.floor) &&
    (!f.room || d.room === f.room) && (!f.group || d.groupIds.includes(f.group)) && (!f.version || d.careinnVersion === f.version) &&
    (!f.conn || (f.conn === 'online') === d.online));
  const rowIds = rows.map(r => r.id);
  const allOn = rowIds.length > 0 && rowIds.every(id => state.selected.includes(id));
  const toggle = (id: string) => set({ selected: state.selected.includes(id) ? state.selected.filter(x => x !== id) : [...state.selected, id] });

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-end gap-4">
          <div className="w-72">
            <FieldLabel label="Organization" required hint="One organization per deployment.">
              <select className={inputCls} value={state.orgId}
                onChange={e => set({ orgId: e.target.value, selected: [], filters: { ...emptyWizard.filters } })}>
                <option value="">Select organization…</option>
                {db.organizations.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </FieldLabel>
          </div>
          <div className="flex items-center gap-3 pb-1">
            <Toggle label="Pilot rollout" checked={state.pilot} onChange={v => set({ pilot: v })} />
            <div>
              <div className="text-[13px] font-medium text-[#16274D]">Pilot rollout</div>
              <div className="text-[12px] text-[#6B7280]">Mark as a pilot. Suggested: 5 devices or fewer.</div>
            </div>
          </div>
        </div>
        {state.pilot && state.selected.length > 5 && (
          <div className="mt-3"><InfoBanner tone="warn" title={`${state.selected.length} devices selected for a pilot`}>Pilots work best with 5 devices or fewer.</InfoBanner></div>
        )}
      </Card>

      {!state.orgId ? (
        <div className="bg-white rounded-xl border border-gray-200"><EmptyState title="Select an organization" hint="Devices are listed after you choose the organization." /></div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b border-gray-100">
            <FilterSelect label="Type" value={f.type} onChange={v => setF({ type: v })} options={PRODUCT_DEVICE_TYPES[state.product].map(t => ({ value: t, label: DEVICE_TYPE_LABEL[t] }))} />
            <FilterSelect label="Building" value={f.building} onChange={v => setF({ building: v })} options={uniq(orgDevices.map(d => d.building))} />
            <FilterSelect label="Floor" value={f.floor} onChange={v => setF({ floor: v })} options={uniq(orgDevices.map(d => d.floor))} />
            <FilterSelect label="Room" value={f.room} onChange={v => setF({ room: v })} options={uniq(orgDevices.map(d => d.room))} />
            <FilterSelect label="Group" value={f.group} onChange={v => setF({ group: v })} options={db.groups.filter(g => g.orgId === state.orgId).map(g => ({ value: g.id, label: g.name }))} />
            <FilterSelect label="Version" value={f.version} onChange={v => setF({ version: v })} options={uniq(orgDevices.map(d => d.careinnVersion))} />
            <FilterSelect label="Connection" value={f.conn} onChange={v => setF({ conn: v })} options={[{ value: 'online', label: 'Online' }, { value: 'offline', label: 'Offline' }]} />
            <span className="ms-auto text-[13px] text-[#16274D]">{state.selected.length} selected</span>
            {state.selected.length > 0 && <Btn variant="ghost" onClick={() => set({ selected: [] })}>Clear</Btn>}
          </div>
          <div className="overflow-auto max-h-[480px]">
            <table className="w-full text-[13px] text-[#16274D]">
              <thead className="bg-[#F8FAFC] border-b border-gray-200 sticky top-0">
                <tr>
                  <th className="w-10 px-4 py-2.5">
                    <input type="checkbox" aria-label="Select all shown" className="admin-check" checked={allOn}
                      onChange={() => set({ selected: allOn ? state.selected.filter(x => !rowIds.includes(x)) : [...new Set([...state.selected, ...rowIds])] })} />
                  </th>
                  {['Device ID', 'Connection', 'Type', 'PoC (group)', 'Room', 'Bed', 'Building', 'Current version', 'Patient'].map(h =>
                    <th key={h} className="px-4 py-2.5 text-start font-semibold whitespace-nowrap">{h}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map(d => (
                  <tr key={d.id} className={cx('hover:bg-[#F8FAFC] cursor-pointer', state.selected.includes(d.id) && 'bg-[#4EBEE3]/5')} onClick={() => toggle(d.id)}>
                    <td className="px-4 py-2" onClick={e => e.stopPropagation()}>
                      <input type="checkbox" aria-label={`Select ${d.deviceId}`} className="admin-check" checked={state.selected.includes(d.id)} onChange={() => toggle(d.id)} />
                    </td>
                    <td className="px-4 py-2 font-mono text-[12px]">{d.deviceId}</td>
                    <td className="px-4 py-2">{d.online ? <StatusBadge tone="green" dot>Online</StatusBadge> : <StatusBadge tone="gray" dot>Offline</StatusBadge>}</td>
                    <td className="px-4 py-2">{DEVICE_TYPE_LABEL[d.type]}</td>
                    <td className="px-4 py-2">{groupName(d)}</td>
                    <td className="px-4 py-2">{d.room || '—'}</td>
                    <td className="px-4 py-2">{d.bed || '—'}</td>
                    <td className="px-4 py-2">{d.building || '—'}</td>
                    <td className="px-4 py-2">{d.careinnVersion}</td>
                    <td className="px-4 py-2">
                      <span className="inline-flex items-center gap-1 text-[#6B7280]" title="Patient identifiers are hidden. Viewing them requires patient-data permission in the organization workspace.">
                        <EyeOff size={13} />Hidden
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && <EmptyState title="No compatible devices" hint={`Only registered ${PRODUCT_DEVICE_TYPES[state.product].map(t => DEVICE_TYPE_LABEL[t]).join(' / ')} devices of this organization are listed. Adjust the filters.`} />}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Step 3 ───────────────────────────────────────────────────────────────────
function StepApply({ state, set, onCreated }: { state: WizardState; set: (p: Partial<WizardState>) => void; onCreated: () => void }) {
  const db = useAdminDb();
  const version = db.software.find(s => s.id === state.versionId);
  const org = db.organizations.find(o => o.id === state.orgId);
  // Only keep selections that still belong to the org (defensive against data changes).
  const { devices: fleet } = useFleet(db);
  const devices = fleet.filter(d => state.selected.includes(d.id) && d.orgId === state.orgId);
  if (!version || !org || devices.length === 0) {
    return <InfoBanner tone="warn" title="Nothing to deploy">Go back and choose a version, an organization and at least one device.</InfoBanner>;
  }
  const online = devices.filter(d => d.online);
  const offline = devices.filter(d => !d.online);
  const lowAndroid = devices.filter(d => belowMinAndroid(d, version));
  const same = devices.filter(d => d.careinnVersion === version.versionName);
  const incompatible = devices.filter(d => !isCompatible(d, version.product));
  const scheduleIso = state.schedule ? new Date(state.schedule).toISOString() : null;
  const scheduleInPast = !!scheduleIso && new Date(scheduleIso).getTime() < Date.now();

  const confirm = () => {
    if (incompatible.length) return toast.error('Some selected devices are not compatible with this product.');
    if (scheduleInPast) return toast.error('The scheduled time is in the past.');
    const now = new Date().toISOString();
    const ok = mutate('deploy', {
      action: state.pilot ? 'Pilot deployment created' : 'Deployment created',
      resource: `Deployment: ${version.packageName} ${version.versionName}`, orgId: org.id,
      detail: `${devices.length} device(s): ${online.length} queued, ${offline.length} waiting for connection${scheduleIso ? ` · scheduled ${scheduleIso}` : ''}`,
    }, d => {
      d.deployments.unshift({
        id: uid('dep'), orgId: org.id, versionId: version.id, createdAt: now, createdBy: getSession().email, scheduledFor: scheduleIso, pilot: state.pilot,
        targets: devices.map(dv => ({ deviceId: dv.id, status: dv.online ? 'queued' : 'waiting-connection', updatedAt: now })),
      });
    });
    if (!ok) return toast.error('You do not have permission to deploy software.');
    toast.success('Deployment created. Devices will update as they acknowledge.');
    onCreated();
  };

  const Row = ({ k, v }: { k: string; v: ReactNode }) => (
    <div className="flex justify-between gap-4 py-1.5 text-[13px]"><span className="text-[#6B7280]">{k}</span><span className="text-[#16274D] font-medium text-end">{v}</span></div>
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
      <Card title="Summary">
        <Row k="App" v={`${version.appName} (${PRODUCT_LABEL[version.product]})`} />
        <Row k="Package" v={<span className="font-mono text-[12px]">{version.packageName}</span>} />
        <Row k="Version" v={<span>{version.versionName} · code {version.versionCode} <StatusBadge tone={CHANNEL_TONE[version.channel]}>{version.channel}</StatusBadge></span>} />
        <Row k="Organization" v={org.name} />
        <Row k="Selected devices" v={devices.length} />
        <Row k="Online (will be queued)" v={online.length} />
        <Row k="Offline (waiting for connection)" v={offline.length} />
        <Row k="Rollout" v={state.pilot ? 'Pilot' : 'Standard'} />
        <div className="pt-3">
          <FieldLabel label="Schedule (optional)" hint="Leave empty to queue now. Devices install after the time when they are online.">
            <input type="datetime-local" className={inputCls} value={state.schedule} onChange={e => set({ schedule: e.target.value })} />
          </FieldLabel>
          {scheduleInPast && <p className="text-[12px] text-red-600 mt-1">The scheduled time is in the past.</p>}
        </div>
      </Card>
      <div className="space-y-3">
        <Card title="Compatibility checks">
          {lowAndroid.length + same.length + offline.length + incompatible.length === 0 ? (
            <p className="text-[13px] text-emerald-700 flex items-center gap-1.5"><Check size={15} />No issues found.</p>
          ) : (
            <ul className="space-y-2 text-[13px] text-[#16274D]">
              {incompatible.length > 0 && <Warn red>{plural(incompatible.length, 'device')} not compatible with {PRODUCT_LABEL[version.product]} — go back and deselect them.</Warn>}
              {lowAndroid.length > 0 && <Warn>{plural(lowAndroid.length, 'device')} below Android {version.minAndroid}: {lowAndroid.slice(0, 6).map(d => d.deviceId).join(', ')}{lowAndroid.length > 6 ? '…' : ''}. Installation will likely fail.</Warn>}
              {same.length > 0 && <Warn>{plural(same.length, 'device')} already on {version.versionName}.</Warn>}
              {offline.length > 0 && <Warn>{plural(offline.length, 'device')} offline — they wait until they reconnect.</Warn>}
            </ul>
          )}
        </Card>
        <InfoBanner title="No device bridge yet">
          Confirming creates the deployment only. Devices stay queued / waiting for connection until they acknowledge — nothing is marked successful automatically.
        </InfoBanner>
        <div className="flex justify-between">
          <Btn variant="ghost" onClick={() => set({ step: 2 })}><ArrowLeft size={15} />Back</Btn>
          <Btn perm="deploy" disabled={incompatible.length > 0 || scheduleInPast} onClick={confirm}><Check size={15} />Confirm deployment</Btn>
        </div>
      </div>
    </div>
  );
}

function Warn({ children, red }: { children: ReactNode; red?: boolean }) {
  return <li className="flex items-start gap-2"><AlertTriangle size={14} className={cx('mt-0.5 shrink-0', red ? 'text-red-600' : 'text-amber-600')} />{children}</li>;
}
