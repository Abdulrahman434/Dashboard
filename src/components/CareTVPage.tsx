/**
 * Device Manager → CareTV: the TVs and set-top boxes at this site. CareInn puts each one at a site in admin
 * (Device Inventory); the TV then shows that site's screens. The room and bed set here are what the TV shows
 * (device_place reads careinn-device-overrides). Online: one rule for every page (usage/deviceStatus.ts).
 * Patient ID: the MRN of the patient in the TV's room and bed, from O-sense, as on Device Manager → CareInn.
 * Patient details: a TV shows its real patient by itself; staff can stop it here, and allow one that was reset or
 * replaced (usage/screenKeys.ts).
 * Reload Content: the TV loads its screens again at once (usage/reloadContent.tsx).
 * Layout: the look of the TV's home. Default follows the TV's group, as set in Templates (services/tvLayouts.ts).
 */
import { useState } from 'react';
import { ArrowUpDown, Circle, ExternalLink, MonitorOff, Search, Tv, Wifi } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { currentSiteId } from '../backend/sync';
import { setTabletField, useTabletFields, type TabletFields } from '../usage/overrides';
import { isTvType, useSiteDevices } from '../usage/siteDevices';
import { ReloadButton, screenName } from '../usage/reloadContent';
import { usePatientAccess } from '../usage/screenKeys';
import { patientAt, useCurrentPatients, useOsensePolling } from '../osense/feed';
import { ConfirmDialog, DEVICE_TYPE_LABEL, fmtAgo } from '../admin/ui';
import { useAdminDb } from '../admin/store/adminStore';
import { layoutFor, TV_LAYOUTS, tvLayoutName, tvLayoutsOf } from '../services/tvLayouts';
import InlineEditCell from './InlineEditCell';
import TablePagination from './TablePagination';

const FONT = "font-['Poppins',sans-serif]";
const PLACE = [['roomNo', 'Room'], ['bedNo', 'Bed']] as const;
const AREA = [['building', 'Bldg'], ['floor', 'Floor']] as const;
type Conn = 'all' | 'connected' | 'disconnected';

export default function CareTVPage() {
  const site = currentSiteId();
  const all = useSiteDevices(site).filter(d => isTvType(d.type));
  const fields = useTabletFields();
  const [q, setQ] = useState('');
  const [conn, setConn] = useState<Conn>('all');
  const [sort, setSort] = useState<{ key: string; asc: boolean }>({ key: 'serial', asc: true });
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const { access, allow, stop } = usePatientAccess(site);
  const [ask, setAsk] = useState<{ serial: string; place: string; code: string | null; asking: number } | null>(null); // code: allow it; null: stop it
  useOsensePolling();
  const patients = useCurrentPatients();
  const adminDb = useAdminDb();
  const groups = adminDb.groups.filter(g => g.orgId === site), layouts = tvLayoutsOf(adminDb, site);

  const rows = all.map(d => {
    const f = fields[d.serial] ?? {}, i = d.inventory, r = d.registry?.info, a = access?.[d.serial];
    const roomNo = f.roomNo ?? i?.room ?? '', bedNo = f.bedNo ?? i?.bed ?? '';
    return {
      device: d, serial: d.serial, online: d.online, registered: d.registered, lastSeen: d.lastSeen,
      type: DEVICE_TYPE_LABEL[d.type], model: [r?.manufacturer, r?.model].filter(Boolean).join(' ') || i?.model || '',
      group: f.group ?? '', layout: f.layout ?? '', groupLayout: layoutFor(layouts, groups.find(g => g.name === f.group)?.id),
      roomNo, bedNo, mrn: patientAt(patients, roomNo, bedNo)?.mrn ?? '', building: f.building ?? i?.building ?? '', floor: f.floor ?? i?.floor ?? '',
      patient: a?.waiting ? 'Waiting' : a?.allowed ? 'Shown' : a?.stopped ? 'Stopped' : '', code: a?.waiting ?? null, asking: a?.asking ?? 0,
      allowedBy: a?.allowed?.by ?? '',
      app: r?.appVersion || i?.careinnVersion || '', ip: d.presence?.ip || r?.ip || i?.ip || '',
    };
  });
  const online = rows.filter(r => r.online).length;
  const shown = rows
    .filter(r => conn === 'all' || (conn === 'connected') === r.online)
    .filter(r => `${r.serial} ${r.type} ${r.model} ${r.roomNo} ${r.bedNo} ${r.mrn} ${r.ip} ${r.group}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => String((a as any)[sort.key]).localeCompare(String((b as any)[sort.key]), undefined, { numeric: true }) * (sort.asc ? 1 : -1));
  const pages = Math.max(1, Math.ceil(shown.length / perPage));
  const at = Math.min(page, pages);
  const visible = shown.slice((at - 1) * perPage, at * perPage);

  const save = (serial: string, key: keyof TabletFields, value: string) => {
    setTabletField(serial, { [key]: value });
    toast.success('TV updated', { description: 'The TV shows it within a minute.' });
  };

  const decide = async () => {
    if (!ask) return;
    try {
      if (ask.code) { await allow(ask.serial, ask.code); toast.success('Patient details allowed', { description: 'The TV shows its patient within a minute.' }); }
      else { await stop(ask.serial); toast.success('Patient details stopped on this TV'); }
    } catch (e) { toast.error((e as Error).message); }
  };

  // Group and layout: a list that looks like the text of the other cells until it is used.
  const pick = (r: { serial: string }, key: 'group' | 'layout', label: string, value: string, options: [string, string][], title?: string) => (
    <select value={value} onChange={e => save(r.serial, key, e.target.value)} aria-label={`${label} of ${r.serial}`} title={title}
      className={`max-w-[190px] py-1.5 pl-2 pr-1 -ml-2 rounded-lg border border-transparent hover:border-gray-300 focus:border-[#4EBEE3] focus:outline-none bg-transparent cursor-pointer text-[13px] ${value ? 'text-[#16274D]' : 'text-[#637381]'} ${FONT}`}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );

  const th = `px-3 py-4 text-left text-[13px] font-semibold text-[#16274D] ${FONT} tracking-wide`;
  const td = `px-3 py-4 text-[13px] text-[#16274D] ${FONT}`;
  const head = (key: string, label: string) => (
    <th key={key} className={`${th} cursor-pointer hover:bg-gray-100 transition-colors`} onClick={() => setSort(s => ({ key, asc: s.key === key ? !s.asc : true }))}>
      <span className="inline-flex items-center gap-2">{label}<ArrowUpDown size={14} className={sort.key === key ? 'text-[#4EBEE3]' : 'text-gray-400'} /></span>
    </th>
  );

  return (
    <div className="h-full overflow-auto p-3 md:p-5 lg:p-7">
      <div className="mb-5 md:mb-6 flex items-center gap-3">
        <div className="w-10 h-10 bg-[#4EBEE3]/10 rounded-lg flex items-center justify-center"><Tv size={20} className="text-[#4EBEE3]" /></div>
        <div className="flex-1">
          <h2 className={`text-[24px] font-semibold text-[#16274D] ${FONT}`}>CareTV</h2>
          <p className={`text-[14px] text-[#6B7280] ${FONT}`}>TVs and set-top boxes at this hospital</p>
        </div>
        <a href={`https://tv.careinn.com/?site=${encodeURIComponent(site)}`} target="_blank" rel="noreferrer"
          className={`h-[42px] px-4 inline-flex items-center gap-2 rounded-lg bg-[#4EBEE3] text-white text-[14px] font-medium hover:bg-[#3da8cc] ${FONT}`}>
          <ExternalLink size={16} />Open this hospital's TV
        </a>
      </div>

      <div className="grid grid-cols-3 gap-4 mb-6">
        {([['all', 'Total TVs', rows.length, Tv], ['connected', 'Connected', online, Wifi], ['disconnected', 'Disconnected', rows.length - online, MonitorOff]] as const).map(([id, label, n, Icon]) => (
          <button key={id} aria-pressed={conn === id} onClick={() => { setConn(id); setPage(1); }}
            className={`bg-white rounded-xl border-2 shadow-sm hover:shadow-md transition-all text-left flex items-center justify-between px-6 py-3 ${conn === id ? 'border-[#4EBEE3] ring-2 ring-[#4EBEE3]/20' : 'border-gray-200'}`}>
            <span className="flex flex-col gap-1.5">
              <span className={`text-[13px] font-medium text-[#637381] ${FONT}`}>{label}</span>
              <span className={`text-[28px] font-semibold text-[#16274D] ${FONT} leading-none`}>{n}</span>
            </span>
            <span className="flex items-center justify-center w-[52px] h-[52px] rounded-lg bg-[#4EBEE3]/10"><Icon size={22} className="text-[#4EBEE3]" /></span>
          </button>
        ))}
      </div>

      <div className="bg-white rounded-xl border-2 border-gray-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b-2 border-gray-200">
          <div className="relative max-w-sm">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={q} onChange={e => { setQ(e.target.value); setPage(1); }} placeholder="Search serial, room, patient ID or model" aria-label="Search TVs"
              className={`w-full pl-9 pr-3 py-2.5 border-2 border-gray-200 rounded-lg text-[14px] ${FONT} focus:outline-none focus:border-[#4EBEE3]`} />
          </div>
        </div>
        {visible.length ? (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr className="bg-gray-50 border-b-2 border-gray-200">
                {head('serial', 'Device ID')}{head('type', 'Type')}{head('model', 'Model')}{PLACE.map(([k, l]) => head(k, l))}{head('mrn', 'Patient ID (MRN)')}{AREA.map(([k, l]) => head(k, l))}{head('group', 'Group')}{head('layout', 'Layout')}{access && head('patient', 'Patient details')}{head('app', 'App')}{head('ip', 'IP address')}<th className={th}>Status</th><th className={`${th} text-center`}>Actions</th>
              </tr></thead>
              <tbody>
                {visible.map(r => (
                  <tr key={r.serial} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className={`${td} font-medium`}>{r.serial}</td>
                    <td className={td}>{r.type}</td>
                    <td className={td}>{r.model || '—'}</td>
                    {PLACE.map(([k]) => <td key={k} className={td}><InlineEditCell value={r[k]} placeholder="Not set" onSave={v => save(r.serial, k, v)} /></td>)}
                    <td className={td}><span title={r.mrn ? 'From O-sense: the patient in this room and bed' : 'No patient from O-sense in this room and bed'} className={r.mrn ? '' : 'text-[#9099ab]'}>{r.mrn || '—'}</span></td>
                    {AREA.map(([k]) => <td key={k} className={td}><InlineEditCell value={r[k]} placeholder="Not set" onSave={v => save(r.serial, k, v)} /></td>)}
                    <td className={td}>{pick(r, 'group', 'Group', r.group, [['', 'No group'], ...[...new Set([...groups.filter(g => g.active).map(g => g.name), ...(r.group ? [r.group] : [])])].map((g): [string, string] => [g, g])],
                      groups.length ? undefined : 'Add groups in Site Configuration → Groupings')}</td>
                    <td className={td}>{pick(r, 'layout', 'Layout', r.layout, [['', `Default (${tvLayoutName(r.groupLayout)})`], ...TV_LAYOUTS.map((t): [string, string] => [t.id, tvLayoutName(t.id)])],
                      r.layout ? 'Set for this TV only' : 'Follows its group, as set in Templates')}</td>
                    {access && (
                      <td className={`${td} whitespace-nowrap`}>
                        {r.code ? (
                          <button onClick={() => setAsk({ serial: r.serial, place: [r.roomNo && `room ${r.roomNo}`, r.bedNo && `bed ${r.bedNo}`].filter(Boolean).join(', '), code: r.code, asking: r.asking })}
                            className="px-3 py-1.5 rounded-lg bg-[#4EBEE3] hover:bg-[#3da8cc] text-white text-[13px] font-medium" title={r.patient === 'Waiting' ? 'Stopped, reset or replaced: it shows no patient until it is allowed' : undefined}>
                            Allow
                          </button>
                        ) : r.patient === 'Stopped' ? <span title="It can be allowed again once the TV is on">Stopped</span> : r.patient ? (
                          <span className="inline-flex items-center gap-2" title={r.allowedBy ? `Allowed by ${r.allowedBy}` : undefined}>Shown
                            <button onClick={() => setAsk({ serial: r.serial, place: '', code: null, asking: 0 })} className="text-[13px] text-[#4EBEE3] hover:underline">Stop</button>
                          </span>
                        ) : <span title="This TV has not asked for its patient yet">—</span>}
                      </td>
                    )}
                    <td className={td}>{r.app || '—'}</td>
                    <td className={td}>{r.ip || '—'}</td>
                    <td className={`${td} whitespace-nowrap`}>
                      {r.registered ? (
                        <span className="inline-flex items-center gap-2"><Circle size={12} strokeWidth={0} className={r.online ? 'fill-green-600' : 'fill-red-600'} />{r.online ? 'Online' : r.lastSeen ? `Offline · ${fmtAgo(r.lastSeen)}` : 'Never connected'}</span>
                      ) : (
                        <span className="inline-flex items-center gap-2" title="At this site, but not registered yet. CareInn registers it in admin → Device Inventory; until then the TV does not show this hospital.">
                          <span className="inline-flex items-center justify-center w-[18px] h-[18px] rounded-full bg-amber-400 text-white text-[12px] font-bold leading-none">!</span>Not registered
                        </span>
                      )}
                    </td>
                    <td className={`${td} text-center`}><ReloadButton device={r.device} name={screenName(r.serial, r.roomNo, r.bedNo)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex flex-col items-center text-center py-14 px-5">
            <div className="w-14 h-14 rounded-full bg-[#f7f8fb] flex items-center justify-center text-[#9099ab] mb-3"><Tv size={26} /></div>
            <div className={`font-semibold text-[#16274D] ${FONT}`}>{rows.length ? 'No TVs match' : 'No TVs at this hospital yet'}</div>
            <div className={`text-[13px] text-[#5d6678] mt-1 ${FONT}`}>{rows.length ? 'Clear the search or pick Total TVs.' : 'A TV appears here once CareInn puts it at this site.'}</div>
          </div>
        )}
        <TablePagination currentPage={at} totalItems={shown.length} itemsPerPage={perPage} onPageChange={setPage}
          onItemsPerPageChange={n => { setPerPage(n); setPage(1); }} itemLabel="TVs" />
      </div>
      {ask && (
        <ConfirmDialog onClose={() => setAsk(null)} onConfirm={() => void decide()} danger={!ask.code}
          title={ask.code ? 'Show patient details on this TV?' : 'Stop patient details on this TV?'} confirmLabel={ask.code ? 'Allow' : 'Stop'}
          message={ask.code ? (
            <>
              <p>The TV{ask.place && ` in ${ask.place}`} asks as a new screen: it was stopped, reset or replaced. Allow it only if you know why, because it then shows the patient of that bed.</p>
              {ask.asking > 1 && <p className="mt-3 font-medium text-[#B45309]">{ask.asking} screens are asking as this TV. Check the TV before you allow one.</p>}
            </>
          ) : 'The TV shows no patient name or details until it is allowed again.'} />
      )}
    </div>
  );
}
