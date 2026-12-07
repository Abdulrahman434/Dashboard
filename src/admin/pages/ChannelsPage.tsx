/**
 * Channels — global IPTV channel repository. Organizations pick channels in
 * their workspace (orgChannels); removing a channel here affects them all.
 */
import { useMemo, useState } from 'react';
import { Tv, Plus, Pencil, Trash2, Tags, Check, X } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { mutate, uid, useAdminDb, can } from '../store/adminStore';
import type { Channel } from '../store/types';
import {
  Btn, ConfirmDialog, DataTable, FilterSelect, FormDrawer, IconBtn, InfoBanner, Modal, PageBody, PageHeader, StatusBadge, Toggle, inputCls,
  type Column, type FormField,
} from '../ui';
import { IconCell, isIPv4, plural } from './content/shared';

/** udp://, rtp://, http(s):// or bare IPv4[:port]. */
function isStreamAddress(s: string) {
  const v = s.trim();
  const m = /^(udp|rtp):\/\/@?([^/:]+)(:(\d{1,5}))?\/?$/i.exec(v);
  if (m) return (isIPv4(m[2]) || /^[a-z0-9.-]+$/i.test(m[2])) && (!m[4] || (+m[4] >= 1 && +m[4] <= 65535));
  if (/^https?:\/\//i.test(v)) { try { new URL(v); return true; } catch { return false; } }
  const ip = /^([\d.]+)(:(\d{1,5}))?$/.exec(v);
  return !!ip && isIPv4(ip[1]) && (!ip[3] || (+ip[3] >= 1 && +ip[3] <= 65535));
}

type ChForm = { logo: string; nameEn: string; nameAr: string; category: string; streamUrl: string; available: boolean };

export default function ChannelsPage() {
  const db = useAdminDb();
  const [cat, setCat] = useState('');
  const [editing, setEditing] = useState<Channel | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Channel | null>(null);
  const [bulk, setBulk] = useState<{ ids: string[]; available: boolean; clear: () => void } | null>(null);
  const [managing, setManaging] = useState(false);
  const allowed = can('content.manage');
  const deny = () => toast.error('You do not have permission to change channels.');

  const rows = useMemo(() => db.channels.filter(c => !cat || c.category === cat), [db.channels, cat]);
  const orgCount = (id: string) => db.orgChannels.filter(x => x.channelId === id).length;

  const save = (v: ChForm) => {
    const isNew = editing === 'new';
    const id = isNew ? uid('ch') : (editing as Channel).id;
    const rec: Channel = { id, logo: v.logo.trim() || '📺', nameEn: v.nameEn.trim(), nameAr: v.nameAr.trim(), category: v.category, streamUrl: v.streamUrl.trim(), available: v.available };
    const ok = mutate('content.manage', { action: isNew ? 'Channel created' : 'Channel updated', resource: `Channel: ${rec.nameEn}`, detail: rec.streamUrl }, d => {
      if (isNew) d.channels.push(rec);
      else { const i = d.channels.findIndex(c => c.id === id); if (i >= 0) d.channels[i] = rec; }
    });
    if (!ok) return deny();
    toast.success(isNew ? 'Channel added' : 'Channel updated');
    setEditing(null);
  };

  const remove = (c: Channel) => {
    const n = orgCount(c.id);
    mutate('content.manage', { action: 'Channel deleted', resource: `Channel: ${c.nameEn}`, detail: n ? `Removed from ${n} organization(s)` : undefined }, d => {
      d.channels = d.channels.filter(x => x.id !== c.id);
      d.orgChannels = d.orgChannels.filter(x => x.channelId !== c.id);
    }) ? toast.success('Channel deleted') : deny();
  };

  const applyBulk = () => {
    if (!bulk) return;
    const ok = mutate('content.manage', { action: bulk.available ? 'Channels made available (bulk)' : 'Channels made unavailable (bulk)', resource: 'Channels', detail: `${bulk.ids.length} channel(s)` }, d => {
      d.channels.forEach(c => { if (bulk.ids.includes(c.id)) c.available = bulk.available; });
    });
    if (!ok) return deny();
    toast.success(`${plural(bulk.ids.length, 'channel')} updated`);
    bulk.clear();
  };

  const columns: Column<Channel>[] = [
    { key: 'logo', header: '', className: 'w-12', render: c => <IconCell value={c.logo} /> },
    { key: 'name', header: 'Name', sort: c => c.nameEn.toLowerCase(), render: c => (
      <div><div className="font-medium">{c.nameEn}</div><div className="text-[12px] text-[#6B7280]" dir="rtl" style={{ textAlign: 'start' }}>{c.nameAr}</div></div>
    ) },
    { key: 'category', header: 'Category', sort: c => c.category, render: c => <StatusBadge tone="navy">{c.category || '—'}</StatusBadge> },
    { key: 'stream', header: 'Stream URL / IP', render: c => <span className="font-mono text-[12px]">{c.streamUrl}</span> },
    { key: 'available', header: 'Available', sort: c => (c.available ? 1 : 0), render: c => (
      <Toggle label={`Available: ${c.nameEn}`} checked={c.available} disabled={!allowed}
        onChange={v => mutate('content.manage', { action: v ? 'Channel made available' : 'Channel made unavailable', resource: `Channel: ${c.nameEn}` }, d => {
          const x = d.channels.find(y => y.id === c.id); if (x) x.available = v;
        }) || deny()} />
    ) },
    { key: 'orgs', header: 'Organizations', sort: c => orgCount(c.id), render: c => orgCount(c.id) },
    { key: 'actions', header: '', className: 'text-end w-24', render: c => (
      <div className="flex justify-end">
        <IconBtn label="Edit" perm="content.manage" onClick={() => setEditing(c)}><Pencil size={15} /></IconBtn>
        <IconBtn label="Delete" tone="danger" perm="content.manage" onClick={() => setDeleting(c)}><Trash2 size={15} /></IconBtn>
      </div>
    ) },
  ];

  const initial: ChForm = editing && editing !== 'new'
    ? { logo: editing.logo, nameEn: editing.nameEn, nameAr: editing.nameAr, category: editing.category, streamUrl: editing.streamUrl, available: editing.available }
    : { logo: '', nameEn: '', nameAr: '', category: cat || db.channelCategories[0] || '', streamUrl: '', available: true };
  const fields: FormField<ChForm>[] = [
    { name: 'logo', label: 'Logo', placeholder: 'Emoji or image URL' },
    { name: 'nameEn', label: 'Name (English)', required: true },
    { name: 'nameAr', label: 'Name (Arabic)', required: true, dir: 'rtl' },
    { name: 'category', label: 'Category', kind: 'select', required: true, options: db.channelCategories.map(c => ({ value: c, label: c })) },
    { name: 'streamUrl', label: 'Stream URL / IP', required: true, placeholder: 'udp://239.0.0.1:1234', hint: 'udp://, rtp://, http(s):// or an IPv4 address with optional :port.' },
    { name: 'available', label: 'Available to organizations', kind: 'checkbox' },
  ];
  const validate = (v: ChForm) => (isStreamAddress(v.streamUrl) ? null : 'Stream must be udp://, rtp://, http(s):// or IPv4[:port].');

  return (
    <div className="h-full flex flex-col">
      <PageHeader icon={<Tv size={18} />} title="Channels" subtitle="Global IPTV channel repository offered to organizations."
        actions={<>
          <Btn variant="secondary" perm="content.manage" onClick={() => setManaging(true)}><Tags size={15} />Manage categories</Btn>
          <Btn perm="content.manage" onClick={() => setEditing('new')}><Plus size={16} />Add channel</Btn>
        </>} />
      <PageBody>
        <DataTable rows={rows} columns={columns} rowKey={c => c.id} itemLabel="channels" selectable pageSize={25}
          search={c => `${c.nameEn} ${c.nameAr} ${c.streamUrl}`}
          toolbar={<FilterSelect label="Category" value={cat} onChange={setCat} options={db.channelCategories.map(c => ({ value: c, label: c }))} />}
          bulk={(ids, clear) => (<>
            <Btn variant="secondary" perm="content.manage" onClick={() => setBulk({ ids, available: true, clear })}>Make available</Btn>
            <Btn variant="ghost" perm="content.manage" onClick={() => setBulk({ ids, available: false, clear })}>Make unavailable</Btn>
          </>)}
          emptyTitle="No channels" emptyHint="Add a channel with its multicast or HTTP stream address." />
      </PageBody>

      {editing && (
        <FormDrawer title={editing === 'new' ? 'Add channel' : 'Edit channel'}
          initial={initial} fields={fields} validate={validate} onSave={save} onClose={() => setEditing(null)} />
      )}
      {deleting && (() => {
        const n = orgCount(deleting.id);
        return (
          <ConfirmDialog title={`Delete “${deleting.nameEn}”?`} danger confirmLabel={n ? `Delete and remove from ${plural(n, 'organization')}` : 'Delete'}
            onClose={() => setDeleting(null)} onConfirm={() => remove(deleting)}
            message={n ? `This channel is used by ${plural(n, 'organization')}. Deleting it removes it from their channel lists too.` : 'This channel is not used by any organization. This cannot be undone.'} />
        );
      })()}
      {bulk && (
        <ConfirmDialog title={bulk.available ? 'Make channels available?' : 'Make channels unavailable?'}
          onClose={() => setBulk(null)} onConfirm={applyBulk}
          message={`${plural(bulk.ids.length, 'channel')} will be marked ${bulk.available ? 'available' : 'unavailable'}. Organization assignments are not changed.`} />
      )}
      {managing && <CategoriesModal onClose={() => setManaging(false)} />}
    </div>
  );
}

function CategoriesModal({ onClose }: { onClose: () => void }) {
  const db = useAdminDb();
  const [name, setName] = useState('');
  const [renaming, setRenaming] = useState<{ from: string; to: string } | null>(null);
  const deny = () => toast.error('You do not have permission to change channel categories.');
  const used = (c: string) => db.channels.filter(x => x.category === c).length;
  const exists = (c: string, except?: string) => db.channelCategories.some(x => x.toLowerCase() === c.toLowerCase() && x !== except);

  const add = () => {
    const n = name.trim();
    if (!n) return;
    if (exists(n)) return toast.error('That category already exists.');
    mutate('content.manage', { action: 'Channel category added', resource: `Channel category: ${n}` }, d => { d.channelCategories.push(n); }) ? setName('') : deny();
  };
  const rename = () => {
    if (!renaming) return;
    const to = renaming.to.trim();
    if (!to || to === renaming.from) return setRenaming(null);
    if (exists(to, renaming.from)) return toast.error('That category already exists.');
    mutate('content.manage', { action: 'Channel category renamed', resource: `Channel category: ${renaming.from}`, detail: `→ ${to}` }, d => {
      d.channelCategories = d.channelCategories.map(c => (c === renaming.from ? to : c));
      d.channels.forEach(c => { if (c.category === renaming.from) c.category = to; });
    }) ? setRenaming(null) : deny();
  };
  const remove = (c: string) => {
    if (used(c)) return toast.error(`“${c}” is used by ${plural(used(c), 'channel')}. Move them first.`);
    mutate('content.manage', { action: 'Channel category removed', resource: `Channel category: ${c}` }, d => {
      d.channelCategories = d.channelCategories.filter(x => x !== c);
    }) || deny();
  };

  return (
    <Modal title="Channel categories" subtitle="Categories group channels on the TV guide." onClose={onClose}
      footer={<Btn variant="ghost" onClick={onClose}>Done</Btn>}>
      <div className="space-y-3">
        <div className="flex gap-2">
          <input className={inputCls} value={name} placeholder="New category name" onChange={e => setName(e.target.value)} onKeyDown={e => e.key === 'Enter' && add()} />
          <Btn perm="content.manage" onClick={add} disabled={!name.trim()}><Plus size={15} />Add</Btn>
        </div>
        {db.channelCategories.length === 0 ? <p className="text-[13px] text-[#6B7280]">No categories yet.</p> : (
          <ul className="border border-gray-200 rounded-lg divide-y divide-gray-100">
            {db.channelCategories.map(c => (
              <li key={c} className="flex items-center gap-2 px-3 py-2 text-[13px] text-[#16274D]">
                {renaming?.from === c ? (
                  <>
                    <input autoFocus className={inputCls} value={renaming.to} onChange={e => setRenaming({ from: c, to: e.target.value })} onKeyDown={e => e.key === 'Enter' && rename()} />
                    <IconBtn label="Save" onClick={rename}><Check size={15} /></IconBtn>
                    <IconBtn label="Cancel" tone="muted" onClick={() => setRenaming(null)}><X size={15} /></IconBtn>
                  </>
                ) : (
                  <>
                    <span className="flex-1">{c}</span>
                    <span className="text-[12px] text-[#6B7280]">{plural(used(c), 'channel')}</span>
                    <IconBtn label="Rename" perm="content.manage" onClick={() => setRenaming({ from: c, to: c })}><Pencil size={14} /></IconBtn>
                    <IconBtn label={used(c) ? 'In use — move channels first' : 'Remove'} tone="danger" perm="content.manage" disabled={used(c) > 0} onClick={() => remove(c)}><Trash2 size={14} /></IconBtn>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
        <InfoBanner title="Removing a category">A category can only be removed when no channel uses it.</InfoBanner>
      </div>
    </Modal>
  );
}
