import { useState } from 'react';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, rectSortingStrategy, sortableKeyboardCoordinates, useSortable, arrayMove } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, X } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import OptionIcon from './OptionIcon';
import InfoTip from './InfoTip';
import { FeedbackOption, OPTION_TYPE_LABELS } from './feedbackOptions';

function Card({ o, n }: { o: FeedbackOption; n: number }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: o.id });
  const inactive = o.status !== 'Active';
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 20 : undefined }}
      aria-label={`${n}. ${o.nameEn}${inactive ? ', inactive' : ''}. Drag to move`}
      className={`relative flex flex-col items-center justify-between h-[132px] rounded-xl border bg-white px-3 pt-3 pb-2.5 select-none touch-none cursor-grab active:cursor-grabbing outline-none focus-visible:ring-2 focus-visible:ring-[#4EBEE3] transition-shadow ${
        isDragging ? 'border-[#4EBEE3] shadow-[0_12px_28px_rgba(22,39,77,.22)] scale-[1.03]' : 'border-[#e2e6ee] hover:border-[#c9d2e1] hover:shadow-sm'
      }`}
    >
      <span className="absolute top-2 left-2 min-w-[22px] h-[22px] px-1 rounded-full bg-[#4EBEE3] text-white text-[11.5px] font-semibold flex items-center justify-center tabular-nums">{n}</span>
      <GripVertical size={15} className="absolute top-2.5 right-2 text-[#9099ab]" aria-hidden />
      <div className={`flex-1 w-full flex flex-col items-center justify-center gap-1 pt-2 ${inactive ? 'opacity-45' : ''}`}>
        <OptionIcon icon={o.icon} size={40} />
        <span className="text-[11px] text-[#6B7280]">{OPTION_TYPE_LABELS[o.type]}</span>
      </div>
      <div className="w-full text-center text-[13px] font-semibold text-[#16274D] truncate pt-1.5 border-t border-[#f0f2f6]" title={o.nameEn}>
        {o.nameEn}
        {inactive && <span className="ml-1 text-[11px] font-normal text-[#9099ab]">· Inactive</span>}
      </div>
    </div>
  );
}

/**
 * Manage Order: drag option cards to set the order of the tiles on the
 * patient's Feedback screen. Same pattern as Order Channels.
 */
export default function FeedbackOrderModal({
  options,
  onSave,
  onClose,
}: {
  options: FeedbackOption[];
  onSave: (orderedIds: string[]) => void;
  onClose: () => void;
}) {
  const initial = options.map((o) => o.id);
  const [draft, setDraft] = useState<string[] | null>(null);
  const ids = draft ?? initial;
  const byId = new Map(options.map((o) => [o.id, o]));
  const dirty = !!draft && draft.some((id, i) => id !== initial[i]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    setDraft(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
  };

  const close = () => {
    if (dirty && !confirm('Discard the unsaved order?')) return;
    onClose();
  };
  const save = () => {
    onSave(ids);
    toast.success('Feedback order saved');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#16274D]/45 flex items-center justify-center p-4 font-['Poppins',sans-serif]" onClick={close}>
      <div role="dialog" aria-modal="true" aria-label="Manage order" className="w-full max-w-[860px] max-h-[88vh] flex flex-col bg-white rounded-2xl shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#e7e9f0]">
          <h3 className="text-[18px] font-semibold text-[#16274D]">Manage Order</h3>
          <button onClick={close} className="w-9 h-9 flex items-center justify-center rounded-[10px] text-[#5d6678] hover:bg-[#f7f8fb] cursor-pointer" title="Close" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <p className="px-5 py-3.5 flex items-center gap-1.5 text-[14px] text-[#16274D]">
          Drag options to set the order of the tiles on the patient's Feedback screen.
          <InfoTip text="Inactive options keep their place and appear when activated. Keyboard: Space to pick up, arrows to move." />
        </p>
        <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-5">
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={ids} strategy={rectSortingStrategy}>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(146px,1fr))] gap-3">
                {ids.map((id, i) => {
                  const o = byId.get(id);
                  return o ? <Card key={id} o={o} n={i + 1} /> : null;
                })}
              </div>
            </SortableContext>
          </DndContext>
        </div>
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-t border-[#e7e9f0] bg-[#f7f8fb] rounded-b-2xl">
          <span className="text-[12.5px] text-[#6B7280]">{ids.length} option{ids.length === 1 ? '' : 's'}{dirty ? ' · unsaved changes' : ''}</span>
          <div className="flex gap-2">
            <button onClick={close} className="h-[38px] px-4 rounded-[10px] border border-[#d6dae6] bg-white text-[13.5px] font-medium text-[#16274D] hover:bg-[#f3f4f6] cursor-pointer">Cancel</button>
            <button onClick={save} disabled={!dirty} className="h-[38px] px-5 rounded-[10px] bg-[#4EBEE3] hover:bg-[#3DA5CA] text-white text-[13.5px] font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">Save</button>
          </div>
        </div>
      </div>
    </div>
  );
}
