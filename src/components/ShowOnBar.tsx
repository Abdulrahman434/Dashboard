/** The row above a page that owns a section of the screens: on which device types the section shows. */
import { toast } from 'sonner@2.0.3';
import { BoxCheck } from '../moments/fields';
import { SCREEN_TYPES, SECTIONS, isHidden, setShown, useHiddenSections, type SectionId } from '../services/screenSections';

export default function ShowOnBar({ section }: { section: SectionId }) {
  const hidden = useHiddenSections();
  const { label, on } = SECTIONS[section];
  return (
    <div role="group" aria-label={`Show ${label} on`}
      className="bg-white border-b border-gray-200 px-4 md:px-8 py-2.5 flex items-center gap-x-6 gap-y-2 flex-wrap shrink-0 font-['Poppins',sans-serif]">
      <span className="text-[13.5px] font-medium text-[#16274D]">Show {label} on</span>
      {SCREEN_TYPES.filter((t) => on.includes(t.value)).map((t) => {
        const shown = !isHidden(hidden, section, t.value);
        return (
          <label key={t.value} className="inline-flex items-center gap-2 cursor-pointer select-none text-[13.5px] text-[#16274D]">
            <BoxCheck checked={shown} onChange={(v) => {
              if (setShown([section], [t.value], v)) toast.success(`${label} is ${v ? 'shown' : 'hidden'} on ${t.label}`, { duration: 2000 });
            }} />
            {t.label}
          </label>
        );
      })}
    </div>
  );
}
