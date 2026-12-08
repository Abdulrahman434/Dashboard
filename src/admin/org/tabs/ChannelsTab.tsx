import { toast } from 'sonner@2.0.3';
import { can } from '../../store/adminStore';
import { DataTable, Toggle, type Column } from '../../ui';
import type { OrgTabProps } from '../shared';
import { setToggle, toggleOn } from '../toggles';

/** Stream types this organization may use. The channels themselves are managed in Channels. */
const STREAM_TYPES = [
  { key: 'stream-url', name: 'Stream URL', hint: 'Channels played from a stream address (HLS, RTSP, UDP)' },
  { key: 'upload-video', name: 'Upload video', hint: 'Video files uploaded to CareInn' },
  { key: 'live-url', name: 'Live URL', hint: 'Live web pages and YouTube live streams' },
  { key: 'radio', name: 'Radio channels', hint: 'Audio-only radio streams' },
];

type StreamType = (typeof STREAM_TYPES)[number];

export default function ChannelsTab({ org, db }: OrgTabProps) {
  const active = (t: StreamType) => toggleOn(db, org.id, `stream:${t.key}`, true);
  const set = (t: StreamType, v: boolean) => {
    if (!setToggle(org.id, `stream:${t.key}`, v, 'Stream type', `Stream type ${t.name}`)) toast.error('You do not have permission to manage content.');
  };

  const columns: Column<StreamType>[] = [
    { key: 'name', header: 'Stream type', render: t => <span className="font-medium">{t.name}</span> },
    { key: 'hint', header: 'Used for', render: t => <span className="text-[#6B7280]">{t.hint}</span> },
    { key: 'active', header: 'Allowed', render: t => <Toggle label={`Allow ${t.name}`} checked={active(t)} disabled={!can('content.manage')} onChange={v => set(t, v)} /> },
  ];

  return <DataTable rows={STREAM_TYPES} columns={columns} rowKey={t => t.key} itemLabel="stream types" />;
}
