/**
 * Logs Manager — audit trail of every admin action (success and denied).
 * TODO(backend): GET /audit with server-side filters and export; the backend
 * is the source of truth for audit records.
 */
import { useMemo, useState } from 'react';
import { ScrollText, Download } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { useAdminDb, orgName } from '../store/adminStore';
import type { AuditLog } from '../store/types';
import { PageHeader, PageBody, Btn, DataTable, StatusBadge, FilterSelect, PermissionGuard, inputCls, type Column } from '../ui';

const CENTRAL = '__central';

const fmtTime = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });

function csvCell(v: string) {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export default function LogsPage() {
  return (
    <div className="h-full flex flex-col">
      <PageHeader icon={<ScrollText size={18} />} title="Logs Manager" subtitle="Audit trail of administrative actions" />
      <PageBody>
        <PermissionGuard perm="logs.view"><LogsTable /></PermissionGuard>
      </PageBody>
    </div>
  );
}

function LogsTable() {
  const db = useAdminDb();
  const [org, setOrg] = useState('');
  const [result, setResult] = useState('');
  const [actor, setActor] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [q, setQ] = useState('');

  const actors = useMemo(() => [...new Set(db.audit.map(a => a.actor))].sort(), [db.audit]);

  const rows = useMemo(() => {
    const fromT = from ? new Date(from + 'T00:00:00').getTime() : -Infinity;
    const toT = to ? new Date(to + 'T23:59:59.999').getTime() : Infinity;
    const s = q.trim().toLowerCase();
    return db.audit.filter(a => {
      if (org === CENTRAL ? a.orgId !== null : org && a.orgId !== org) return false;
      if (result && a.result !== result) return false;
      if (actor && a.actor !== actor) return false;
      const t = new Date(a.at).getTime();
      if (t < fromT || t > toT) return false;
      if (s && !`${a.action} ${a.resource} ${a.actor} ${a.detail ?? ''} ${orgName(db, a.orgId)}`.toLowerCase().includes(s)) return false;
      return true;
    });
  }, [db, org, result, actor, from, to, q]);

  const exportCsv = () => {
    const header = ['Time (ISO)', 'Actor', 'Organization', 'Action', 'Resource', 'Result', 'Detail'];
    const lines = rows.map(a => [a.at, a.actor, a.orgId ? orgName(db, a.orgId) : 'Central', a.action, a.resource, a.result, a.detail ?? ''].map(csvCell).join(','));
    const blob = new Blob(['﻿' + [header.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `careinn-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${rows.length} log entries`);
  };

  const filtersOn = !!(org || result || actor || from || to || q);

  const columns: Column<AuditLog>[] = [
    { key: 'at', header: 'Time', sort: a => a.at, render: a => <span className="whitespace-nowrap text-[12px]">{fmtTime(a.at)}</span> },
    { key: 'actor', header: 'Actor', sort: a => a.actor, render: a => a.actor },
    { key: 'org', header: 'Organization', sort: a => orgName(db, a.orgId), render: a => a.orgId ? orgName(db, a.orgId) : <span className="text-[#6B7280]">Central</span> },
    { key: 'action', header: 'Action', sort: a => a.action, render: a => <span className="font-medium">{a.action}</span> },
    { key: 'resource', header: 'Resource', render: a => a.resource },
    { key: 'result', header: 'Result', sort: a => a.result, render: a => <StatusBadge tone={a.result === 'success' ? 'green' : 'red'}>{a.result === 'success' ? 'Success' : 'Failure'}</StatusBadge> },
    { key: 'detail', header: 'Detail', render: a => <span className="text-[12px] text-[#6B7280] block max-w-[360px] truncate" title={a.detail}>{a.detail ?? '—'}</span> },
  ];

  return (
    <>
      <div className="flex flex-wrap items-end gap-2 bg-white rounded-xl border border-gray-200 shadow-sm px-4 py-3">
        <div className="w-full max-w-[280px]">
          <label className="block text-[12px] text-[#6B7280] mb-1">Search</label>
          <input className={inputCls} value={q} onChange={e => setQ(e.target.value)} placeholder="Action, resource, detail…" aria-label="Search logs" />
        </div>
        <FilterSelect label="Organization" value={org} onChange={setOrg}
          options={[{ value: CENTRAL, label: 'Central (no organization)' }, ...db.organizations.map(o => ({ value: o.id, label: o.name }))]} />
        <FilterSelect label="Result" value={result} onChange={setResult} options={[{ value: 'success', label: 'Success' }, { value: 'failure', label: 'Failure' }]} />
        <FilterSelect label="Actor" value={actor} onChange={setActor} options={actors.map(a => ({ value: a, label: a }))} />
        <div>
          <label className="block text-[12px] text-[#6B7280] mb-1">From</label>
          <input type="date" className={inputCls} value={from} max={to || undefined} onChange={e => setFrom(e.target.value)} aria-label="From date" />
        </div>
        <div>
          <label className="block text-[12px] text-[#6B7280] mb-1">To</label>
          <input type="date" className={inputCls} value={to} min={from || undefined} onChange={e => setTo(e.target.value)} aria-label="To date" />
        </div>
        {filtersOn && <Btn variant="ghost" onClick={() => { setOrg(''); setResult(''); setActor(''); setFrom(''); setTo(''); setQ(''); }}>Clear</Btn>}
        <Btn variant="secondary" className="ms-auto" disabled={!rows.length} onClick={exportCsv}><Download size={15} />Export CSV ({rows.length})</Btn>
      </div>
      <DataTable rows={rows} columns={columns} rowKey={a => a.id} itemLabel="entries" pageSize={25}
        emptyTitle={filtersOn ? 'No log entries match these filters' : 'No log entries yet'} />
    </>
  );
}
