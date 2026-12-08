/**
 * Web Visitors — how many people opened the CareInn web app, and from where.
 * Reads totals from Supabase (visit_summary): country, city and network, never IPs.
 * Full rows (IP, browser) are kept in the Supabase dashboard → Table editor → visits.
 */
import { useEffect, useState } from 'react';
import { Globe2, RefreshCw } from 'lucide-react';
import { Btn, Card, DataTable, EmptyState, FilterSelect, PageBody, PageHeader, PermissionGuard, fmtAgo, type Column } from '../ui';
import { deviceLinkConfigured, fetchVisitSummary, type VisitSummary } from '../lib/deviceLink';

type Place = VisitSummary['places'][number];

export default function VisitorsPage() {
  const [days, setDays] = useState('30');
  const [data, setData] = useState<VisitSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetchVisitSummary(Number(days)).then(d => { if (alive) { setData(d); setLoading(false); } });
    return () => { alive = false; };
  }, [days, tick]);

  const columns: Column<Place>[] = [
    { key: 'country', header: 'Country', sort: p => p.country, render: p => <span className="font-medium">{p.country}</span> },
    { key: 'city', header: 'City', sort: p => p.city, render: p => p.city || '—' },
    { key: 'network', header: 'Network', sort: p => p.network, render: p => p.network || '—' },
    { key: 'visitors', header: 'Visitors', sort: p => p.visitors, render: p => p.visitors },
    { key: 'visits', header: 'Visits', sort: p => p.visits, render: p => p.visits },
    { key: 'last', header: 'Last visit', sort: p => p.last_visit, render: p => fmtAgo(p.last_visit) },
  ];

  const countries = new Set(data?.places.map(p => p.country)).size;
  const max = Math.max(1, ...(data?.by_day.map(d => d.visits) ?? [1]));

  return (
    <div className="h-full flex flex-col">
      <PageHeader icon={<Globe2 size={18} />} title="Web Visitors" subtitle="Who opened the CareInn web app, and from where"
        actions={<Btn variant="secondary" onClick={() => setTick(n => n + 1)} disabled={loading}><RefreshCw size={15} />Refresh</Btn>} />
      <PageBody>
        <PermissionGuard perm="logs.view">
          {!deviceLinkConfigured ? <EmptyState title="Visitor tracking is not connected" /> : (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                {[['Visitors', data?.visitors], ['Visits', data?.total], ['Countries', data ? countries : undefined]].map(([label, v]) => (
                  <Card key={label as string}><div className="text-[13px] text-[#6B7280]">{label}</div><div className="text-[28px] font-semibold text-[#16274D]">{v ?? '—'}</div></Card>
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
              <DataTable rows={data?.places ?? []} columns={columns} rowKey={p => `${p.country}|${p.city}|${p.network}`} itemLabel="places" pageSize={25}
                search={p => `${p.country} ${p.city} ${p.network}`}
                emptyTitle={loading ? 'Loading…' : 'No visits in this period'}
                toolbar={<FilterSelect label="Period" value={days} onChange={v => setDays(v || '30')}
                  options={[{ value: '1', label: 'Last 24 hours' }, { value: '7', label: 'Last 7 days' }, { value: '30', label: 'Last 30 days' }, { value: '365', label: 'Last year' }]} />} />
            </>
          )}
        </PermissionGuard>
      </PageBody>
    </div>
  );
}
