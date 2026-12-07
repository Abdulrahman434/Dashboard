import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { can, mutate } from '../../../store/adminStore';
import { Card, FormDrawer, IconBtn, InfoBanner, StatusBadge, Toggle } from '../../../ui';
import type { AdminDb, AssetCategory, OrgCategory } from '../../../store/types';
import type { OrgTabProps } from '../../shared';

/** Effective org view of a category (org row, else global defaults). */
export function effectiveCategory(db: AdminDb, orgId: string, c: AssetCategory) {
  const row = db.orgCategories.find(x => x.orgId === orgId && x.categoryId === c.id);
  return {
    row,
    active: row ? row.active : c.active,
    descEn: row?.descEn ?? c.descEn,
    descAr: row?.descAr ?? c.descAr,
    assetIds: row ? row.assetIds : c.assetIds,
  };
}

/** Get or create the org row inside a mutate draft (copies global defaults on first edit). */
export function ensureOrgCategory(draft: AdminDb, orgId: string, c: AssetCategory): OrgCategory {
  let row = draft.orgCategories.find(x => x.orgId === orgId && x.categoryId === c.id);
  if (!row) {
    row = { orgId, categoryId: c.id, active: c.active, assetIds: [...c.assetIds] };
    draft.orgCategories.push(row);
  }
  return row;
}

interface DescForm { descEn: string; descAr: string }

export default function BuilderSetting({ org, db }: OrgTabProps) {
  const [editing, setEditing] = useState<AssetCategory | null>(null);
  const cats = [...db.categories].sort((a, b) => a.order - b.order);

  const setActive = (c: AssetCategory, active: boolean) => {
    const ok = mutate('content.manage', { action: active ? 'Category enabled' : 'Category disabled', resource: `Category ${c.nameEn}`, orgId: org.id }, d => {
      ensureOrgCategory(d, org.id, c).active = active;
    });
    if (!ok) toast.error('You do not have permission to manage content.');
  };

  return (
    <>
      <InfoBanner title="Categories are global; their use here is per organization">
        Turning a category off or changing its description only affects {org.name}. Icons and names come from the global Asset Builder.
      </InfoBanner>
      <Card pad={false} title="Builder categories">
        <table className="w-full text-[13px]">
          <thead className="bg-[#F8FAFC] border-b border-gray-200 text-[#16274D]">
            <tr>
              <th className="px-5 py-2.5 text-start font-semibold">Category</th>
              <th className="px-5 py-2.5 text-start font-semibold">Description (EN / AR)</th>
              <th className="px-5 py-2.5 text-start font-semibold">Origin</th>
              <th className="px-5 py-2.5 text-start font-semibold">Active</th>
              <th className="px-5 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 text-[#16274D]">
            {cats.map(c => {
              const e = effectiveCategory(db, org.id, c);
              return (
                <tr key={c.id}>
                  <td className="px-5 py-2.5">
                    <div className="flex items-center gap-2"><span className="text-[20px]">{c.icon}</span>
                      <div><div className="font-medium">{c.nameEn}</div><div dir="rtl" className="text-[12px] text-[#6B7280] text-start">{c.nameAr}</div></div>
                    </div>
                  </td>
                  <td className="px-5 py-2.5">
                    <div>{e.descEn || '—'}</div>
                    <div dir="rtl" className="text-[12px] text-[#6B7280]">{e.descAr || '—'}</div>
                  </td>
                  <td className="px-5 py-2.5">{e.row ? <StatusBadge tone="navy">Organization override</StatusBadge> : <StatusBadge tone="gray">Global default</StatusBadge>}</td>
                  <td className="px-5 py-2.5"><Toggle label={`Enable ${c.nameEn}`} checked={e.active} disabled={!can('content.manage')} onChange={v => setActive(c, v)} /></td>
                  <td className="px-5 py-2.5 text-end"><IconBtn label="Edit description" perm="content.manage" onClick={() => setEditing(c)}><Pencil size={15} /></IconBtn></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!cats.length && <p className="p-5 text-[13px] text-[#6B7280]">No categories defined in the global Asset Builder.</p>}
      </Card>
      {editing && (() => {
        const e = effectiveCategory(db, org.id, editing);
        return (
          <FormDrawer<DescForm> title={`${editing.nameEn} — description for ${org.name}`}
            initial={{ descEn: e.descEn, descAr: e.descAr }}
            fields={[
              { name: 'descEn', label: 'Description (English)', kind: 'textarea', hint: `Global: ${editing.descEn || '—'}` },
              { name: 'descAr', label: 'Description (Arabic)', kind: 'textarea', dir: 'rtl', hint: `Global: ${editing.descAr || '—'}` },
            ]}
            onSave={v => {
              const ok = mutate('content.manage', { action: 'Category description overridden', resource: `Category ${editing.nameEn}`, orgId: org.id }, d => {
                const row = ensureOrgCategory(d, org.id, editing);
                row.descEn = v.descEn.trim();
                row.descAr = v.descAr.trim();
              });
              if (!ok) return toast.error('You do not have permission to manage content.');
              toast.success('Description saved');
              setEditing(null);
            }}
            onClose={() => setEditing(null)} />
        );
      })()}
    </>
  );
}
