/**
 * Moments Developer Guide — the target-design guide for the development team, shown in the admin
 * portal from docs/moments-spec: the guide page, the API reference and the machine-readable files.
 * The files are bundled from that folder (loaded only when this page opens), so there is no copy to
 * keep in step and nothing is served at a public URL. After editing GUIDE.md or updates.json run
 * `node scripts/build-moments-guide.mjs` to rebuild guide.html.
 */
import { useEffect, useRef, useState } from 'react';
import { FileCode2, Download } from 'lucide-react';
import { PageHeader, PageBody, DataTable, LoadingState, IconBtn, type Column } from '../ui';
import PillTabs from '../../components/PillTabs';
import updatesRaw from '../../../docs/moments-spec/updates.json?raw';

const LOAD: Record<string, () => Promise<{ default: string }>> = {
  'guide.html': () => import('../../../docs/moments-spec/guide.html?raw'),
  'api.html': () => import('../../../docs/moments-spec/api.html?raw'),
  'GUIDE.md': () => import('../../../docs/moments-spec/GUIDE.md?raw'),
  'moments.schema.json': () => import('../../../docs/moments-spec/moments.schema.json?raw'),
  'openapi.yaml': () => import('../../../docs/moments-spec/openapi.yaml?raw'),
  'asyncapi.yaml': () => import('../../../docs/moments-spec/asyncapi.yaml?raw'),
  'tables.sql': () => import('../../../docs/moments-spec/tables.sql?raw'),
  'tables.mysql.sql': () => import('../../../docs/moments-spec/tables.mysql.sql?raw'),
  'seed.json': () => import('../../../docs/moments-spec/seed.json?raw'),
  'updates.json': () => import('../../../docs/moments-spec/updates.json?raw'),
};

interface SpecFile { name: string; reader: string; what: string; type: string }
const FILES: SpecFile[] = [
  { name: 'guide.html', reader: 'People', what: 'The guide as one page, with drawn screens and diagrams', type: 'text/html' },
  { name: 'api.html', reader: 'People', what: 'Every endpoint as a browsable page', type: 'text/html' },
  { name: 'GUIDE.md', reader: 'People', what: 'The guide as text (the page is built from it)', type: 'text/markdown' },
  { name: 'moments.schema.json', reader: 'Machines', what: 'JSON Schema 2020-12: every data shape; generate types from it', type: 'application/json' },
  { name: 'openapi.yaml', reader: 'Machines', what: 'OpenAPI 3.1: every HTTP endpoint (central, hospital, device, HIS)', type: 'application/yaml' },
  { name: 'asyncapi.yaml', reader: 'Machines', what: 'AsyncAPI 3.1: messages pushed to screens and dashboards', type: 'application/yaml' },
  { name: 'tables.mysql.sql', reader: 'Machines', what: 'MySQL 8 tables and constraints (the backend database)', type: 'application/sql' },
  { name: 'tables.sql', reader: 'Machines', what: 'The same tables for PostgreSQL, with access rules', type: 'application/sql' },
  { name: 'seed.json', reader: 'Machines', what: 'Built-in card layouts, card types and the prayer-times API, loaded at setup', type: 'application/json' },
  { name: 'updates.json', reader: 'Both', what: 'What changed in each version of the guide', type: 'application/json' },
];

const latest = (JSON.parse(updatesRaw) as { releases: { version: string; date: string }[] }).releases[0];
const updated = new Date(latest.date + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

async function download(name: string) {
  const f = FILES.find(x => x.name === name);
  if (!f) return;
  const text = (await LOAD[name]()).default;
  const url = URL.createObjectURL(new Blob([text], { type: f.type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type Tab = 'guide' | 'api' | 'files';

export default function MomentsGuidePage() {
  const [tab, setTab] = useState<Tab>('guide');
  const [url, setUrl] = useState<string | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);

  // Show the guide or the API page in a frame of its own (a blob page, so its in-page links work).
  useEffect(() => {
    if (tab === 'files') return;
    let live = true, made: string | null = null;
    setUrl(null);
    LOAD[tab === 'guide' ? 'guide.html' : 'api.html']().then(m => {
      if (!live) return;
      const html = m.default.replace('<html lang="en">', '<html lang="en" data-theme="light">');
      made = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
      setUrl(made);
    });
    return () => { live = false; if (made) URL.revokeObjectURL(made); };
  }, [tab]);

  // The guide's file links ask this page for the file (they cannot reach it from inside the frame).
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || e.data?.type !== 'careinn-guide:file') return;
      const name = String(e.data.name);
      if (name === 'api.html') setTab('api');
      else if (name === 'guide.html') setTab('guide');
      else if (LOAD[name]) download(name);
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  const columns: Column<SpecFile>[] = [
    { key: 'name', header: 'File', render: f => <span className="font-mono text-[13px]">{f.name}</span>, sort: f => f.name },
    { key: 'reader', header: 'For', render: f => f.reader, sort: f => f.reader },
    { key: 'what', header: 'What it is', render: f => f.what },
    { key: 'act', header: '', className: 'w-12', render: f => (
      <IconBtn label={`Download ${f.name}`} onClick={() => download(f.name)}><Download size={16} /></IconBtn>
    ) },
  ];

  return (
    <div className="h-full flex flex-col">
      <PageHeader icon={<FileCode2 size={18} />} title="Moments Developer Guide"
        subtitle="Target design for building Moments: guide, API and data shapes"
        actions={<span className="text-[13px] text-[#6B7280]">v{latest.version} · updated {updated}</span>}>
        <PillTabs tabs={[{ id: 'guide', label: 'Guide' }, { id: 'api', label: 'API reference' }, { id: 'files', label: 'Files' }]}
          activeTab={tab} onChange={t => setTab(t as Tab)} />
      </PageHeader>
      {tab === 'files' ? (
        <PageBody>
          <DataTable rows={FILES} columns={columns} rowKey={f => f.name} itemLabel="files"
            search={f => `${f.name} ${f.what}`} pageSize={20} />
        </PageBody>
      ) : (
        <div className="flex-1 min-h-0 bg-[#F4F6F9]">
          {url
            ? <iframe ref={frame} key={url} src={url} title={tab === 'guide' ? 'Moments developer guide' : 'Moments API reference'} className="w-full h-full border-0 block" />
            : <LoadingState />}
        </div>
      )}
    </div>
  );
}
