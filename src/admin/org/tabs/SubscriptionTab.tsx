import { useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { daysUntil, mutate, subscriptionStatus, uid } from '../../store/adminStore';
import { Btn, Card, DEVICE_TYPE_LABEL, FormDrawer, IconBtn, InfoBanner, Meter, fmtDate, type FormField } from '../../ui';
import type { AdminDb, DeviceType, Subscription } from '../../store/types';
import { DEVICE_TYPES, SubStatusBadge, type OrgTabProps } from '../shared';

interface Row {
  type: DeviceType;
  sub: Subscription | null;
  licensed: number;
  registered: number;
  available: number;
}

export function subscriptionRows(db: AdminDb, orgId: string): Row[] {
  return DEVICE_TYPES.map(type => {
    const sub = db.subscriptions.find(s => s.orgId === orgId && s.product === type) ?? null;
    const licensed = sub?.allowedDevices ?? 0;
    const registered = db.devices.filter(d => d.orgId === orgId && d.type === type && d.registered).length;
    return { type, sub, licensed, registered, available: licensed - registered };
  });
}

/** Subscription table; `editable` adds edit/add actions (Subscription tab). */
export function SubscriptionTable({ db, orgId, onEdit, compact }: { db: AdminDb; orgId: string; onEdit?: (r: Row) => void; compact?: boolean }) {
  const rows = subscriptionRows(db, orgId).filter(r => !compact || r.sub || r.registered > 0);
  if (!rows.length) return <p className="text-[13px] text-[#6B7280] py-4">No subscriptions for this organization yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead className="bg-[#F8FAFC] border-b border-gray-200 text-[#16274D]">
          <tr>
            <th className="px-4 py-2.5 text-start font-semibold">Product</th>
            {!compact && <th className="px-4 py-2.5 text-start font-semibold">Status</th>}
            <th className="px-4 py-2.5 text-start font-semibold">Licensed</th>
            <th className="px-4 py-2.5 text-start font-semibold">Registered</th>
            {!compact && <th className="px-4 py-2.5 text-start font-semibold">Available</th>}
            {!compact && <th className="px-4 py-2.5 text-start font-semibold">Start</th>}
            <th className="px-4 py-2.5 text-start font-semibold">Expiry</th>
            {!compact && <th className="px-4 py-2.5 text-start font-semibold">Usage</th>}
            {onEdit && <th className="px-4 py-2.5" />}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 text-[#16274D]">
          {rows.map(r => {
            const days = daysUntil(r.sub?.expiryDate ?? null);
            return (
              <tr key={r.type}>
                <td className="px-4 py-2.5 font-medium">{DEVICE_TYPE_LABEL[r.type]}</td>
                {!compact && <td className="px-4 py-2.5"><SubStatusBadge status={subscriptionStatus(r.sub?.expiryDate ?? null)} /></td>}
                <td className="px-4 py-2.5">{r.sub ? r.licensed.toLocaleString() : '—'}</td>
                <td className="px-4 py-2.5">{r.registered.toLocaleString()}</td>
                {!compact && <td className={`px-4 py-2.5 ${r.available < 0 ? 'text-red-600 font-medium' : ''}`}>
                  {r.sub ? (r.available < 0 ? `Over by ${Math.abs(r.available)}` : r.available.toLocaleString()) : '—'}
                </td>}
                {!compact && <td className="px-4 py-2.5">{fmtDate(r.sub?.startDate)}</td>}
                <td className="px-4 py-2.5">
                  {fmtDate(r.sub?.expiryDate)}
                  {days !== null && <div className="text-[11px] text-[#6B7280]">{days < 0 ? `${Math.abs(days)} days ago` : `in ${days} days`}</div>}
                </td>
                {!compact && <td className="px-4 py-2.5">{r.sub ? <Meter value={r.registered} max={r.licensed} /> : '—'}</td>}
                {onEdit && (
                  <td className="px-4 py-2.5 text-end">
                    {r.sub
                      ? <IconBtn label={`Edit ${DEVICE_TYPE_LABEL[r.type]} subscription`} perm="license.manage" onClick={() => onEdit(r)}><Pencil size={15} /></IconBtn>
                      : <Btn variant="secondary" perm="license.manage" className="h-[30px] px-3 text-[12px]" onClick={() => onEdit(r)}><Plus size={13} />Add</Btn>}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

interface Form { product: string; allowedDevices: number | ''; startDate: string; expiryDate: string }

export default function SubscriptionTab({ org, db }: OrgTabProps) {
  const [editing, setEditing] = useState<{ sub: Subscription | null; product: DeviceType | null } | null>(null);
  const taken = new Set(db.subscriptions.filter(s => s.orgId === org.id).map(s => s.product));

  const fields: FormField<Form>[] = [
    { name: 'product', label: 'Product', kind: 'select', required: true, disabled: !!editing?.sub,
      options: DEVICE_TYPES.filter(t => !taken.has(t) || t === editing?.sub?.product).map(t => ({ value: t, label: DEVICE_TYPE_LABEL[t] })) },
    { name: 'allowedDevices', label: 'Licensed capacity (devices)', kind: 'number', required: true },
    { name: 'startDate', label: 'Start date', kind: 'date', required: true },
    { name: 'expiryDate', label: 'Expiry date', kind: 'date', required: true, hint: 'Must be after the start date.' },
  ];

  const save = (v: Form) => {
    const product = v.product as DeviceType;
    const allowed = Number(v.allowedDevices);
    const sub = editing?.sub;
    const ok = mutate('license.manage', {
      action: sub ? 'Subscription updated' : 'Subscription added', resource: `Subscription ${DEVICE_TYPE_LABEL[product]}`, orgId: org.id,
      detail: `${allowed} devices, ${v.startDate} → ${v.expiryDate}`,
    }, draft => {
      if (sub) {
        const s = draft.subscriptions.find(x => x.id === sub.id);
        if (s) Object.assign(s, { allowedDevices: allowed, startDate: v.startDate, expiryDate: v.expiryDate });
      } else {
        draft.subscriptions.push({ id: uid('sub'), orgId: org.id, product, allowedDevices: allowed, startDate: v.startDate, expiryDate: v.expiryDate });
      }
    });
    if (!ok) return toast.error('You do not have permission to manage licenses.');
    toast.success('Subscription saved');
    setEditing(null);
  };

  const anySub = taken.size > 0;
  return (
    <>
      <InfoBanner title="Licensing is per product">
        Registered counts include only devices registered to this organization. Licensing is separate from software versions.
      </InfoBanner>
      <Card title="Subscriptions" pad={false}
        actions={taken.size < DEVICE_TYPES.length && (
          <Btn perm="license.manage" onClick={() => setEditing({ sub: null, product: null })}><Plus size={15} />Add subscription</Btn>
        )}>
        {!anySub && <p className="px-5 pt-4 text-[13px] text-[#6B7280]">This organization has no subscriptions yet. Add one per product.</p>}
        <SubscriptionTable db={db} orgId={org.id} onEdit={r => setEditing({ sub: r.sub, product: r.type })} />
      </Card>
      {editing && (
        <FormDrawer<Form>
          title={editing.sub ? `Edit ${DEVICE_TYPE_LABEL[editing.sub.product]} subscription` : 'Add subscription'}
          initial={{
            product: editing.sub?.product ?? editing.product ?? '',
            allowedDevices: editing.sub?.allowedDevices ?? '',
            startDate: editing.sub?.startDate ?? new Date().toISOString().slice(0, 10),
            expiryDate: editing.sub?.expiryDate ?? '',
          }}
          fields={fields}
          validate={v => {
            const n = Number(v.allowedDevices);
            if (!Number.isInteger(n) || n < 1) return 'Licensed capacity must be a whole number of at least 1.';
            if (v.expiryDate <= v.startDate) return 'Expiry date must be after the start date.';
            if (!editing.sub && taken.has(v.product as DeviceType)) return 'This product already has a subscription — edit it instead.';
            return null;
          }}
          onSave={save}
          onClose={() => setEditing(null)} />
      )}
    </>
  );
}
