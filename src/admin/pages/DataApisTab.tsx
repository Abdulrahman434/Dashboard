/**
 * Third-Party Integrations → APIs: data CareInn calls on a schedule (e.g. prayer times).
 * Add the endpoint, Test it for a site, click values in the response to make variables such as
 * {data.timings.Isha}. Cards use those variables (Moments Creator → Card list, source Third-party API).
 */
import { useState, type ReactNode } from 'react';
import { ChevronRight, Loader2, Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { useAdminDb } from '../store/adminStore';
import { cityByName, clockOf } from '../store/cities';
import { Btn, ConfirmDialog, DataTable, IconBtn, Modal, StatusBadge, fmtAgo, type Column } from '../ui';
import { fetchOnce, refreshApis, useApiState } from '../../moments/apis';
import { uid, updateMoments, useMomentsDb } from '../../moments/store';
import type { DataApi } from '../../moments/types';

const inputCls = "w-full h-[38px] px-3 border-2 border-gray-200 rounded-lg text-[13.5px] text-[#16274D] font-['Poppins',sans-serif] focus:outline-none focus:border-[#4EBEE3] bg-white";
const Label = ({ children }: { children: ReactNode }) => <span className="block text-[12.5px] font-medium text-[#16274D] mb-1.5">{children}</span>;

export default function DataApisTab({ adding, onAddDone }: { adding: boolean; onAddDone: () => void }) {
  const db = useMomentsDb();
  const api = useApiState();
  const [editing, setEditing] = useState<DataApi | null>(null);
  const [deleting, setDeleting] = useState<DataApi | null>(null);
  const [running, setRunning] = useState(false);
  const usedBy = (id: string) => db.cardTypes.filter(t => t.definition.api?.api_id === id).length;
  const open = adding ? { id: uid('api'), name: '', url: '', days: 7, variables: [], updated_at: '' } as DataApi : editing;

  const columns: Column<DataApi>[] = [
    { key: 'name', header: 'Name', sort: a => a.name, render: a => <span className="font-medium text-[#16274D]">{a.name}</span> },
    { key: 'vars', header: 'Variables', render: a => <span className="font-mono text-[12px] text-[#5d6678]">{a.variables.map(v => `{${v}}`).join('  ')}</span> },
    { key: 'cards', header: 'Cards', sort: a => usedBy(a.id), render: a => usedBy(a.id) || '—' },
    { key: 'last', header: 'Last fetched', render: a => {
      const r = api.ran[a.id];
      if (!r) return <span className="text-[#9CA3AF]">Never</span>;
      return r.error ? <span title={r.error}><StatusBadge tone="red">Failed · {fmtAgo(r.at)}</StatusBadge></span> : <StatusBadge tone="green">{fmtAgo(r.at)}</StatusBadge>;
    } },
    { key: 'actions', header: '', render: a => (
      <span className="flex justify-end gap-1" onClick={e => e.stopPropagation()}>
        <IconBtn label="Edit" onClick={() => setEditing(a)}><Pencil size={15} /></IconBtn>
        <IconBtn label={usedBy(a.id) ? 'Used by cards' : 'Delete'} tone="danger" disabled={usedBy(a.id) > 0} onClick={() => setDeleting(a)}><Trash2 size={15} /></IconBtn>
      </span>) },
  ];

  return (
    <>
      <div className="flex justify-end mb-3">
        <Btn variant="secondary" disabled={running || !db.apis.length} onClick={async () => { setRunning(true); await refreshApis(db.apis); setRunning(false); toast.success('Fetched'); }}>
          {running ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}Fetch now
        </Btn>
      </div>
      <DataTable rows={db.apis} columns={columns} rowKey={a => a.id} onRowClick={setEditing} itemLabel="APIs" emptyTitle="No APIs yet" />
      {open && <ApiDialog initial={open} isNew={adding} onClose={() => { setEditing(null); onAddDone(); }} />}
      {deleting && <ConfirmDialog title="Delete API" message={`Delete ${deleting.name}?`} confirmLabel="Delete" danger onClose={() => setDeleting(null)}
        onConfirm={() => { updateMoments(d => { d.apis = d.apis.filter(a => a.id !== deleting.id); }); toast.success('API deleted'); setDeleting(null); }} />}
    </>
  );
}

function ApiDialog({ initial, isNew, onClose }: { initial: DataApi; isNew: boolean; onClose: () => void }) {
  const admin = useAdminDb();
  const sites = admin.organizations.filter(o => !o.hidden);
  const [a, setA] = useState<DataApi>(structuredClone(initial));
  const [site, setSite] = useState(sites.find(o => cityByName(o.city))?.id ?? sites[0]?.id ?? '');
  const [resp, setResp] = useState<unknown>(undefined);
  const [testing, setTesting] = useState(false);
  const [err, setErr] = useState('');
  const toggle = (path: string) => setA(x => ({ ...x, variables: x.variables.includes(path) ? x.variables.filter(v => v !== path) : [...x.variables, path] }));
  const test = async () => {
    if (!/^https?:\/\//.test(a.url)) return toast.error('Enter an http:// or https:// address.');
    setTesting(true); setErr(''); setResp(undefined);
    try { setResp(await fetchOnce(a, site)); } catch (e) { setErr((e as Error).message || 'Could not reach the API'); }
    setTesting(false);
  };
  const save = () => {
    if (!a.name.trim()) return toast.error('Enter a name.');
    if (!/^https?:\/\//.test(a.url)) return toast.error('Enter an http:// or https:// address.');
    if (!a.variables.length) return toast.error('Test the API and pick at least one value.');
    const next = { ...a, name: a.name.trim(), updated_at: new Date().toISOString() };
    updateMoments(d => { const i = d.apis.findIndex(x => x.id === next.id); if (i >= 0) d.apis[i] = next; else d.apis.push(next); });
    toast.success(isNew ? 'API added' : 'Saved');
    onClose();
  };
  const city = cityByName(admin.organizations.find(o => o.id === site)?.city);
  return (
    <Modal title={isNew ? 'Add API' : a.name} width="max-w-3xl" onClose={onClose}
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save</Btn></>}>
      <div className="space-y-4">
        <label className="block"><Label>Name</Label><input className={inputCls} value={a.name} placeholder="e.g. Prayer times" onChange={e => setA({ ...a, name: e.target.value })} /></label>
        <label className="block"><Label>Endpoint (GET)</Label>
          <input className={inputCls + ' font-mono text-[12.5px]'} value={a.url} placeholder="https://…/{date}?latitude={site.lat}&longitude={site.lng}" onChange={e => setA({ ...a, url: e.target.value.trim() })} />
          <span className="flex flex-wrap gap-1.5 mt-1.5">
            {['{site.city}', '{site.country}', '{site.lat}', '{site.lng}', '{site.tz}', '{date}', '{year}', '{month}'].map(p => (
              <button key={p} type="button" onClick={() => setA({ ...a, url: a.url + p })} className="px-2 h-[24px] rounded-md bg-[#F1F5F9] text-[11.5px] font-mono text-[#16274D] hover:bg-[#4EBEE3]/15">{p}</button>
            ))}
          </span>
        </label>
        <div className="grid grid-cols-[1fr_auto_auto] gap-3 items-end">
          <label className="block"><Label>Test with site</Label>
            <select className={inputCls} value={site} onChange={e => setSite(e.target.value)}>
              {sites.map(o => <option key={o.id} value={o.id}>{o.name} · {o.city || 'no city'}</option>)}
            </select>
          </label>
          <label className="block w-[120px]"><Label>Days ahead</Label>
            <input type="number" min={1} max={31} className={inputCls} value={a.days} onChange={e => setA({ ...a, days: Math.min(31, Math.max(1, +e.target.value || 1)) })} />
          </label>
          <Btn variant="secondary" disabled={testing} onClick={test}>{testing ? <Loader2 size={15} className="animate-spin" /> : <ChevronRight size={15} />}Test</Btn>
        </div>
        {city && <div className="text-[12px] text-[#6B7280]">{city.name}, {city.country} · {city.lat}, {city.lng} · {clockOf(city.tz)}</div>}
        {err && <div className="text-[13px] text-red-600">{err}</div>}
        {a.variables.length > 0 && (
          <div><Label>Variables</Label>
            <div className="flex flex-wrap gap-1.5">
              {a.variables.map(v => (
                <span key={v} className="inline-flex items-center gap-1 h-[28px] pl-2.5 pr-1 rounded-md bg-[#4EBEE3]/12 text-[#16274D] font-mono text-[12px]">
                  {`{${v}}`}<button type="button" title="Remove" onClick={() => toggle(v)} className="p-0.5 hover:text-red-500"><X size={13} /></button>
                </span>
              ))}
            </div>
          </div>
        )}
        {resp !== undefined && (
          <div><Label>Response · click a value to use it</Label>
            <div className="border-2 border-gray-200 rounded-lg p-3 max-h-[320px] overflow-auto font-mono text-[12.5px] bg-[#F8FAFC]">
              <Tree value={resp} path="" picked={a.variables} onPick={toggle} />
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

/** The response as a tree; leaves are clickable and become variables (their path). */
function Tree({ value, path, picked, onPick, name }: { key?: string; value: unknown; path: string; picked: string[]; onPick: (p: string) => void; name?: string }) {
  const [open, setOpen] = useState(path.split('.').length < 3);
  if (value !== null && typeof value === 'object') {
    const entries = Array.isArray(value) ? value.slice(0, 31).map((v, i) => [String(i), v] as const) : Object.entries(value as Record<string, unknown>);
    return (
      <div>
        {name !== undefined && (
          <button type="button" onClick={() => setOpen(o => !o)} className="text-[#16274D] hover:text-[#4EBEE3]">
            <ChevronRight size={12} className={'inline transition-transform ' + (open ? 'rotate-90' : '')} /> {name}
          </button>
        )}
        {open && <div className={name !== undefined ? 'pl-4' : ''}>{entries.map(([k, v]) => <Tree key={k} value={v} path={path ? `${path}.${k}` : k} name={k} picked={picked} onPick={onPick} />)}</div>}
      </div>
    );
  }
  const on = picked.includes(path);
  return (
    <button type="button" onClick={() => onPick(path)} className={'block text-start w-full rounded px-1 ' + (on ? 'bg-[#4EBEE3]/20' : 'hover:bg-[#4EBEE3]/10')}>
      <span className="text-[#6B7280]">{name}: </span><span className="text-[#16274D]">{JSON.stringify(value)}</span>
    </button>
  );
}
