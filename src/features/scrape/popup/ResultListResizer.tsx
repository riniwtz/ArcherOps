import { useRef, type PointerEvent } from 'react';
import { cn } from '@/lib/utils';

export const DEFAULT_RESULT_LIST_WIDTH = 208;
const MIN_WIDTH = 116;
const COLLAPSE_AT = 36;
const MAX_WIDTH = 256;
const KEY_STEP = 12;

export function clampResultListWidth(width: number) {
  if (width <= COLLAPSE_AT) return 0;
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
      aria-valuemin={0} aria-valuemax={MAX_WIDTH} aria-valuenow={width}
      aria-valuetext={width === 0 ? 'Collapsed' : `${width} pixels`}
      title="Drag to resize, or use the left and right arrow keys"
      className={cn('absolute z-10 hidden touch-none cursor-col-resize select-none items-center justify-center rounded-sm outline-none hover:bg-accent focus-visible:bg-accent focus-visible:ring-1 focus-visible:ring-ring min-[600px]:flex',
        width === 0 ? '-left-2 top-1/2 h-12 w-3 -translate-y-1/2 border bg-card' : 'inset-y-0 left-[var(--result-list-width)] w-2')}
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
          ArrowLeft: width <= MIN_WIDTH ? 0 : width - KEY_STEP,
          ArrowRight: width === 0 ? MIN_WIDTH : width + KEY_STEP,
          Home: 0,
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
