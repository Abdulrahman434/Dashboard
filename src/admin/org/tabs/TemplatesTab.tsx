import type { OrgTabProps } from '../shared';
import LayoutCards from '../../../components/LayoutCards';

/** The same cards as the hospital's own Templates page, over the same data (orgTemplates). */
export default function TemplatesTab({ org }: OrgTabProps) {
  return <LayoutCards key={org.id} site={org.id} header={tabs => tabs} />;
}
