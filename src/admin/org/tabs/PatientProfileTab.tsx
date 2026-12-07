import { useState } from 'react';
import { ListTree, Lock } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { can, mutate } from '../../store/adminStore';
import { Btn, Card, EmptyState, InfoBanner, Modal, PermissionGuard, StatusBadge, Toggle, cx } from '../../ui';
import type { AdminDb, PatientField, PatientSegment } from '../../store/types';
import type { OrgTabProps } from '../shared';

const isShown = (db: AdminDb, orgId: string, itemId: string) =>
  db.orgPatientSettings.find(s => s.orgId === orgId && s.itemId === itemId)?.active ?? true;

function RequiredBadge() {
  return (
    <span title="Required for identification/admission — still received and processed"
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#16274D]/5 text-[#16274D] ring-1 ring-[#16274D]/15">
      <Lock size={11} />Required for identification/admission — still received and processed
    </span>
  );
}

export default function PatientProfileTab(props: OrgTabProps) {
  return <PermissionGuard perm="patient.config"><Inner {...props} /></PermissionGuard>;
}

function Inner({ org, db }: OrgTabProps) {
  const [fieldsOf, setFieldsOf] = useState<PatientSegment | null>(null);
  const editable = can('patient.config');

  const setShown = (itemId: string, label: string, active: boolean) => {
    const ok = mutate('patient.config', { action: active ? 'Patient item shown on screen' : 'Patient item hidden from screen', resource: `Patient profile ${label}`, orgId: org.id }, d => {
      const r = d.orgPatientSettings.find(s => s.orgId === org.id && s.itemId === itemId);
      if (r) r.active = active;
      else d.orgPatientSettings.push({ orgId: org.id, itemId, active });
    });
    if (!ok) toast.error('You do not have permission to change the patient profile.');
  };

  return (
    <>
      <InfoBanner title="This page controls display only (stage 5)">
        Patient data flows through five stages: <b>1.</b> receive from HIS → <b>2.</b> parse → <b>3.</b> map → <b>4.</b> store → <b>5.</b> display. Hiding a segment or field here only removes it from the patient screen; it is still received and processed. No patient data is shown on this page.
      </InfoBanner>
      <Card pad={false} title="HL7 segments">
        {!db.patientSegments.length ? <EmptyState title="No segments defined" /> : (
          <table className="w-full text-[13px]">
            <thead className="bg-[#F8FAFC] border-b border-gray-200 text-[#16274D]">
              <tr>
                <th className="px-5 py-2.5 text-start font-semibold">Code</th>
                <th className="px-5 py-2.5 text-start font-semibold">Description (EN / AR)</th>
                <th className="px-5 py-2.5 text-start font-semibold">Show on patient screen</th>
                <th className="px-5 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-[#16274D]">
              {db.patientSegments.map(s => {
                const shown = isShown(db, org.id, s.id);
                return (
                  <tr key={s.id}>
                    <td className="px-5 py-2.5 font-mono font-medium">{s.code}</td>
                    <td className="px-5 py-2.5">
                      <div>{s.nameEn}</div><div dir="rtl" className="text-[12px] text-[#6B7280] text-start">{s.nameAr}</div>
                      {s.required && <div className="mt-1"><RequiredBadge /></div>}
                    </td>
                    <td className="px-5 py-2.5">
                      <div className="flex items-center gap-2">
                        <Toggle label={`Show ${s.code} on patient screen`} checked={shown} disabled={!editable} onChange={v => setShown(s.id, s.code, v)} />
                        <span className="text-[12px]">{shown ? 'Shown' : 'Hidden from display'}</span>
                      </div>
                    </td>
                    <td className="px-5 py-2.5 text-end">
                      <Btn variant="secondary" className="h-[30px] px-3 text-[12px]" onClick={() => setFieldsOf(s)}><ListTree size={13} />Fields ({countFields(s.fields)})</Btn>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
      {fieldsOf && (
        <Modal title={`${fieldsOf.code} — ${fieldsOf.nameEn}`} subtitle="Choose which fields are shown on the patient screen." width="max-w-3xl" onClose={() => setFieldsOf(null)}
          footer={<Btn onClick={() => setFieldsOf(null)}>Done</Btn>}>
          {!isShown(db, org.id, fieldsOf.id) && (
            <div className="mb-3"><InfoBanner title="This whole segment is hidden from display" tone="warn">Field settings apply when the segment is shown again.</InfoBanner></div>
          )}
          {fieldsOf.fields.length ? (
            <ul className="divide-y divide-gray-100">
              {fieldsOf.fields.map(f => <FieldRow key={f.id} f={f} depth={0} db={db} orgId={org.id} editable={editable} onToggle={setShown} />)}
            </ul>
          ) : <EmptyState title="No fields in this segment" />}
        </Modal>
      )}
    </>
  );
}

const countFields = (fs: PatientField[]): number => fs.reduce((n, f) => n + 1 + countFields(f.children ?? []), 0);

function FieldRow({ f, depth, db, orgId, editable, onToggle }:
  { f: PatientField; depth: number; db: AdminDb; orgId: string; editable: boolean; onToggle: (id: string, label: string, v: boolean) => void }) {
  const shown = isShown(db, orgId, f.id);
  return (
    <>
      <li className="py-2 flex items-center gap-3 text-[13px] text-[#16274D]" style={{ paddingInlineStart: depth * 24 }}>
        <span className={cx('font-mono w-[72px] shrink-0', depth > 0 && 'text-[#6B7280]')}>{depth > 0 ? '└ ' : ''}{f.code}</span>
        <div className="flex-1 min-w-0">
          <div>{f.nameEn} <span dir="rtl" className="text-[#6B7280] ms-1">{f.nameAr}</span></div>
          {f.required && <div className="mt-1"><RequiredBadge /></div>}
        </div>
        {!shown && <StatusBadge tone="gray">Hidden from display</StatusBadge>}
        <label className="flex items-center gap-2 text-[12px] whitespace-nowrap">
          Show on patient screen
          <Toggle label={`Show ${f.code} on patient screen`} checked={shown} disabled={!editable} onChange={v => onToggle(f.id, f.code, v)} />
        </label>
      </li>
      {f.children?.map(c => <FieldRow key={c.id} f={c} depth={depth + 1} db={db} orgId={orgId} editable={editable} onToggle={onToggle} />)}
    </>
  );
}
