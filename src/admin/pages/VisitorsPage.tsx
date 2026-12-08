/**
 * Web Visitors — who opened the CareInn web app, from where, and on what.
 * Totals come from visit_summary; each visit from visit_recent (IP masked).
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Globe2, RefreshCw } from 'lucide-react';
import { Btn, Card, DataTable, EmptyState, FilterSelect, Modal, PageBody, PageHeader, PermissionGuard, StatusBadge, fmtAgo, type Column } from '../ui';
import { deviceLinkConfigured, fetchVisitSummary, fetchVisits, type VisitRow, type VisitSummary } from '../lib/deviceLink';

type Place = VisitSummary['places'][number];

const DATACENTER = /amazon|aws|google|microsoft|azure|digitalocean|ovh|hetzner|linode|akamai|oracle|alibaba|tencent|cloudflare|vultr|leaseweb|contabo|choopa|m247|datacamp/i;
const BOT_UA = /bot|crawl|spider|slurp|preview|headless|python|curl|wget|httpclient|java\/|go-http|node-fetch|axios|facebookexternalhit|whatsapp|telegram|discord|skype|vercel|lighthouse|pingdom|uptime/i;

/** Person, or automated (bot / link preview / server), with the reason. */
function kindOf(v: { ua: string | null; network: string }): { bot: boolean; why: string } {
  if (v.ua && BOT_UA.test(v.ua)) return { bot: true, why: 'Automated browser or link preview' };
  if (DATACENTER.test(v.network)) return { bot: true, why: 'Comes from a data centre, not a home or mobile network' };
  if (!v.ua) return { bot: true, why: 'No browser information' };
  return { bot: false, why: 'Home or mobile network with a normal browser' };
}

function deviceOf(ua: string | null) {
  if (!ua) return '—';
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Other';
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Chrome\//.test(ua) ? 'Chrome'
    : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Other';
  return `${br} · ${os}`;
}

const when = (at: string) => new Date(at).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const host = (ref: string | null) => { if (!ref) return 'Direct'; try { return new URL(ref).hostname; } catch { return ref; } };

export default function VisitorsPage() {
  const [days, setDays] = useState('30');
  const [data, setData] = useState<VisitSummary | null>(null);
  const [visits, setVisits] = useState<VisitRow[] | null>(null);
  const [kind, setKind] = useState('');
  const [open, setOpen] = useState<VisitRow | null>(null);
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    Promise.all([fetchVisitSummary(Number(days)), fetchVisits(Number(days))]).then(([s, v]) => {
      if (!alive) return;
      setData(s); setVisits(v); setLoading(false);
    });
    return () => { alive = false; };
  }, [days, tick]);

  const placeColumns: Column<Place>[] = [
    { key: 'country', header: 'Country', sort: p => p.country, render: p => <span className="font-medium">{p.country}</span> },
    { key: 'city', header: 'City', sort: p => p.city, render: p => p.city || '—' },
    { key: 'network', header: 'Network', sort: p => p.network, render: p => p.network || '—' },
    { key: 'kind', header: 'Kind', render: p => DATACENTER.test(p.network) ? <StatusBadge tone="amber">Data centre</StatusBadge> : <StatusBadge tone="green">Home / mobile</StatusBadge> },
    { key: 'visitors', header: 'Visitors', sort: p => p.visitors, render: p => p.visitors },
    { key: 'visits', header: 'Visits', sort: p => p.visits, render: p => p.visits },
    { key: 'last', header: 'Last visit', sort: p => p.last_visit, render: p => fmtAgo(p.last_visit) },
  ];

  const visitColumns: Column<VisitRow>[] = [
    { key: 'at', header: 'Time', sort: v => v.at, render: v => <span className="whitespace-nowrap">{when(v.at)}</span> },
    { key: 'kind', header: 'Kind', render: v => kindOf(v).bot ? <StatusBadge tone="amber">Bot / server</StatusBadge> : <StatusBadge tone="green">Person</StatusBadge> },
    { key: 'place', header: 'Place', sort: v => v.country, render: v => [v.city, v.country].filter(Boolean).join(', ') },
    { key: 'network', header: 'Network', render: v => <span className="text-[12px]">{v.network || '—'}</span> },
    { key: 'device', header: 'Browser', render: v => deviceOf(v.ua) },
    { key: 'page', header: 'Page', render: v => <span className="font-mono text-[12px]">{v.path || '/'}</span> },
    { key: 'from', header: 'Came from', render: v => <span className="text-[12px]">{host(v.referrer)}</span> },
  ];

  const rows = (visits ?? []).filter(v => !kind || (kind === 'bot') === kindOf(v).bot);
  const people = (visits ?? []).filter(v => !kindOf(v).bot).length;
  const countries = new Set(data?.places.map(p => p.country)).size;
  const max = Math.max(1, ...(data?.by_day.map(d => d.visits) ?? [1]));

  return (
    <div className="h-full flex flex-col">
      <PageHeader icon={<Globe2 size={18} />} title="Web Visitors"
        actions={<>
          <FilterSelect label="Period" value={days} onChange={v => setDays(v || '30')}
            options={[{ value: '1', label: 'Last 24 hours' }, { value: '7', label: 'Last 7 days' }, { value: '30', label: 'Last 30 days' }, { value: '365', label: 'Last year' }]} />
          <Btn variant="secondary" onClick={() => setTick(n => n + 1)} disabled={loading}><RefreshCw size={15} />Refresh</Btn>
        </>} />
      <PageBody>
        <PermissionGuard perm="logs.view">
          {!deviceLinkConfigured ? <EmptyState title="Visitor tracking is not connected" /> : (
            <>
              <div className="grid gap-4 sm:grid-cols-4">
                {([['Visitors', data?.visitors], ['Visits', data?.total], ['Visits by people', visits ? people : undefined], ['Countries', data ? countries : undefined]] as [string, ReactNode][]).map(([label, v]) => (
                  <Card key={label}><div className="text-[13px] text-[#6B7280]">{label}</div><div className="text-[28px] font-semibold text-[#16274D]">{v ?? '—'}</div></Card>
                ))}
              </div>
              {!!data?.by_day.length && (
                <Card title="Visits per day">
                  <div className="flex items-end gap-1 h-[120px]" role="img" aria-label="Visits per day">
                    {data.by_day.map(d => (
                      <div key={d.day} className="flex-1 bg-[#4EBEE3] rounded-t" style={{ height: `${(d.visits / max) * 100}%` }} title={`${d.day}: ${d.visits}`} />
                    ))}
                  </div>
                </Card>
              )}

              <Card title="Visits" pad={false}>
                {visits === null && !loading ? <EmptyState title="Visit details are not enabled" hint="Run docs/supabase-visits-detail.sql in Supabase." /> : (
                  <DataTable rows={rows} columns={visitColumns} rowKey={v => `${v.at}|${v.ip_masked}|${v.path}`} itemLabel="visits" pageSize={25}
                    onRowClick={setOpen} search={v => `${v.country} ${v.city} ${v.network} ${v.path} ${v.ua}`}
                    emptyTitle={loading ? 'Loading…' : 'No visits in this period'}
                    toolbar={<FilterSelect label="Kind" value={kind} onChange={setKind}
                      options={[{ value: 'person', label: 'Person' }, { value: 'bot', label: 'Bot / server' }]} />} />
                )}
              </Card>

              <Card title="By place" pad={false}>
                <DataTable rows={data?.places ?? []} columns={placeColumns} rowKey={p => `${p.country}|${p.city}|${p.network}`} itemLabel="places" pageSize={25}
                  search={p => `${p.country} ${p.city} ${p.network}`} emptyTitle={loading ? 'Loading…' : 'No visits in this period'} />
              </Card>
            </>
          )}
        </PermissionGuard>
      </PageBody>

      {open && (() => {
        const k = kindOf(open);
        const props: [string, ReactNode][] = [
          ['Time', new Date(open.at).toLocaleString('en-GB')],
          ['Kind', <>{k.bot ? <StatusBadge tone="amber">Bot / server</StatusBadge> : <StatusBadge tone="green">Person</StatusBadge>}<span className="ms-2 text-[#6B7280]">{k.why}</span></>],
          ['Place', [open.city, open.country].filter(Boolean).join(', ') || '—'],
          ['Network', open.network || '—'],
          ['IP (masked)', <span className="font-mono">{open.ip_masked || '—'}</span>],
          ['Browser', deviceOf(open.ua)],
          ['Screen', open.screen || '—'],
          ['Language', open.lang || '—'],
          ['Time zone', open.tz || '—'],
          ['Opened from', open.source === 'apk' ? 'CareInn app' : 'Web browser'],
          ['Page', <span className="font-mono">{open.path || '/'}</span>],
          ['Came from', open.referrer || 'Direct (typed or bookmarked)'],
          ['Browser details', <span className="font-mono text-[11px] break-all">{open.ua || '—'}</span>],
        ];
        return (
          <Modal title="Visit" onClose={() => setOpen(null)} width="max-w-2xl">
            <dl className="grid grid-cols-[140px_1fr] gap-x-4 gap-y-2 text-[13px]">
              {props.map(([a, b]) => <div key={a} className="contents"><dt className="text-[#6B7280]">{a}</dt><dd className="text-[#16274D]">{b}</dd></div>)}
            </dl>
          </Modal>
        );
      })()}
    </div>
  );
}
