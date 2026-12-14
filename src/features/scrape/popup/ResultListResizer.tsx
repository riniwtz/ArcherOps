import { useRef, type PointerEvent } from 'react';

export const DEFAULT_RESULT_LIST_WIDTH = 208;
export const COMPACT_RESULT_LIST_WIDTH = 144;
export const COMPACT_RESULT_LIST_THRESHOLD = 168;
const MIN_WIDTH = 116;
const MAX_WIDTH = 256;
const KEY_STEP = 12;

export function clampResultListWidth(width: number) {
  return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, width));
}

export function ResultListResizer({ width, listId, onResize, onCommit }: {
  width: number;
  listId: string;
  onResize: (width: number | null) => void;
  onCommit: (width: number) => void;
}) {
  const drag = useRef<{ pointerId: number; startX: number; width: number } | null>(null);

  function pointerWidth(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!start || event.pointerId !== start.pointerId) return null;
    return clampResultListWidth(Math.round(start.width + event.clientX - start.startX));
  }

  function cancelDrag(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointerId !== event.pointerId) return;
    drag.current = null;
    onResize(null);
  }

  return (
    <div
      role="separator" tabIndex={0} aria-label="Resize results list" aria-controls={listId} aria-orientation="vertical"
      aria-valuemin={MIN_WIDTH} aria-valuemax={MAX_WIDTH} aria-valuenow={width}
      aria-valuetext={`${width} pixels, ${width <= COMPACT_RESULT_LIST_THRESHOLD ? 'compact' : 'expanded'}`}
      title="Drag to resize, or use the left and right arrow keys"
      className="absolute inset-y-0 left-[var(--result-list-width)] z-10 hidden w-2 touch-none cursor-col-resize select-none items-center justify-center rounded-sm outline-none hover:bg-accent focus-visible:bg-accent focus-visible:ring-1 focus-visible:ring-ring min-[600px]:flex"
      onPointerDown={(event) => {
        if (event.button !== 0 || drag.current) return;
        event.preventDefault();
        event.currentTarget.focus({ preventScroll: true });
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { pointerId: event.pointerId, startX: event.clientX, width };
      }}
      onPointerMove={(event) => {
        const next = pointerWidth(event);
        if (next !== null) onResize(next);
      }}
      onPointerUp={(event) => {
        const next = pointerWidth(event);
        if (next === null) return;
        drag.current = null;
        onCommit(next);
      }}
      onPointerCancel={cancelDrag}
      onLostPointerCapture={cancelDrag}
      onKeyDown={(event) => {
        const widths: Record<string, number> = {
          ArrowLeft: width - KEY_STEP,
          ArrowRight: width + KEY_STEP,
          Home: MIN_WIDTH,
          End: MAX_WIDTH,
        };
        const next = widths[event.key];
        if (typeof next !== 'number') return;
        event.preventDefault();
        onCommit(clampResultListWidth(next));
      }}
    >
      <span className="h-8 w-0.5 rounded-full bg-muted-foreground/60" aria-hidden="true" />
    </div>
  );
}
