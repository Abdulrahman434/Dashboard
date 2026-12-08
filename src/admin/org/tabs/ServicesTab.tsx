import { toast } from 'sonner@2.0.3';
import { can } from '../../store/adminStore';
import { DataTable, Toggle, type Column } from '../../ui';
import type { OrgTabProps } from '../shared';
import { setToggle, toggleOn } from '../toggles';

/** Services a bedside terminal can show; each is switched on or off per organization. */
const SERVICES: { key: string; en: string; ar: string; on: boolean }[] = [
  { key: 'games', en: 'Games', ar: 'الألعاب', on: true },
  { key: 'religion', en: 'Religion', ar: 'الدين', on: true },
  { key: 'social', en: 'Social', ar: 'التواصل الاجتماعي', on: true },
  { key: 'call', en: 'Call', ar: 'الاتصال', on: true },
  { key: 'entertainment', en: 'Entertainment', ar: 'الترفيه', on: true },
  { key: 'i-services', en: 'I-Services', ar: 'خدمات الويب', on: true },
  { key: 'tools', en: 'Tools', ar: 'الأدوات', on: true },
  { key: 'about-us', en: 'About Us', ar: 'من نحن', on: true },
  { key: 'live-tv', en: 'Live TV', ar: 'البث المباشر', on: true },
  { key: 'nurse', en: 'Nurse', ar: 'الممرضة', on: false },
  { key: 'feedback', en: 'Feedback', ar: 'التقييم', on: true },
  { key: 'brightness', en: 'Brightness', ar: 'السطوع', on: false },
  { key: 'language', en: 'Language', ar: 'اللغة', on: false },
  { key: 'tour', en: 'Tour', ar: 'الجولة التعريفية', on: false },
  { key: 'food-order', en: 'Food Order', ar: 'طلب الطعام', on: true },
  { key: 'amenity-order', en: 'Amenity Order', ar: 'طلب المستلزمات', on: true },
  { key: 'request-track', en: 'Request Track', ar: 'تتبع الطلبات', on: true },
  { key: 'nurse-call', en: 'Nurse Call Service', ar: 'خدمة نداء الممرضة', on: true },
  { key: 'health-content', en: 'Health Content', ar: 'المحتوى الصحي', on: false },
  { key: 'my-records', en: 'My Records', ar: 'سجلاتي', on: false },
  { key: 'shortcut-services', en: 'Shortcut Services', ar: 'الخدمات المختصرة', on: true },
  { key: 'channels', en: 'Channels', ar: 'القنوات', on: true },
  { key: 'profile', en: 'Profile', ar: 'الملف الشخصي', on: true },
  { key: 'mirror', en: 'Mirror', ar: 'عرض الشاشة', on: false },
  { key: 'room-controls', en: 'Room Controls', ar: 'التحكم بالغرفة', on: false },
  { key: 'dialer', en: 'Dialer', ar: 'لوحة الاتصال', on: false },
  { key: 'careme', en: 'CareMe', ar: 'كير مي', on: true },
  { key: 'radio', en: 'Radio', ar: 'الراديو', on: false },
  { key: 'education', en: 'Education', ar: 'التثقيف', on: true },
];

type Svc = (typeof SERVICES)[number];

export default function ServicesTab({ org, db }: OrgTabProps) {
  const active = (s: Svc) => toggleOn(db, org.id, `service:${s.key}`, s.on);
  const set = (s: Svc, v: boolean) => {
    if (!setToggle(org.id, `service:${s.key}`, v, 'Service', `Service ${s.en}`)) toast.error('You do not have permission to manage content.');
  };

  const columns: Column<Svc>[] = [
    { key: 'name', header: 'Service', sort: s => s.en, render: s => <span className="font-medium">{s.en}</span> },
    { key: 'ar', header: 'Arabic', render: s => <span dir="rtl" className="text-[#6B7280]">{s.ar}</span> },
    { key: 'active', header: 'Active', sort: s => (active(s) ? 0 : 1),
      render: s => <Toggle label={`Activate ${s.en}`} checked={active(s)} disabled={!can('content.manage')} onChange={v => set(s, v)} /> },
  ];

  return (
    <DataTable rows={SERVICES} columns={columns} rowKey={s => s.key} itemLabel="services" pageSize={50}
      search={s => `${s.en} ${s.ar}`} />
  );
}
