import { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { Info } from 'lucide-react';

const WIDTH = 224;

/**
 * Small (i) icon that explains something on hover or keyboard focus.
 * The tooltip is portalled to <body> and positioned from the icon, so a
 * scrolling drawer or card can never clip it.
 */
export default function InfoTip({ text }: { text: string }) {
  const id = useId();
  const [rect, setRect] = useState<DOMRect | null>(null);

  const show = (e: React.SyntheticEvent<HTMLElement>) => setRect(e.currentTarget.getBoundingClientRect());
  const hide = () => setRect(null);

  let style: React.CSSProperties | undefined;
  if (rect) {
    const left = Math.min(Math.max(rect.left + rect.width / 2 - WIDTH / 2, 8), window.innerWidth - WIDTH - 8);
    const above = rect.top > 90;
    style = above
      ? { left, top: rect.top - 8, transform: 'translateY(-100%)' }
      : { left, top: rect.bottom + 8 };
  }

  return (
    <>
      <button
        type="button"
        aria-label="More info"
        aria-describedby={rect ? id : undefined}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        onKeyDown={(e) => e.key === 'Escape' && hide()}
        onClick={(e) => e.stopPropagation()}
        className="text-gray-400 hover:text-[#4EBEE3] focus:text-[#4EBEE3] focus:outline-none rounded-full inline-flex"
      >
        <Info size={15} />
      </button>
      {rect &&
        createPortal(
          <span
            id={id}
            role="tooltip"
            style={{ ...style, width: WIDTH, position: 'fixed' }}
            className="pointer-events-none z-[100] px-3 py-2 rounded-lg bg-[#16274D] text-white text-[12px] leading-snug font-normal font-['Poppins',sans-serif] shadow-lg"
          >
            {text}
          </span>,
          document.body,
        )}
    </>
  );
}
