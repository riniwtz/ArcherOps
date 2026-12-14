import { useEffect, useRef, type PointerEvent, type RefObject } from 'react';

export const DEFAULT_RESULT_LIST_WIDTH = 208;
const MIN_WIDTH = 116;
const COLLAPSE_AT = 36;
const MAX_WIDTH = 256;
const KEY_STEP = 12;

export function clampResultListWidth(width: number) {
  if (width <= COLLAPSE_AT) return 0;
  return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, width));
}

export function ResultListResizer({ width, listId, layoutRef, onCommit }: {
  width: number;
  listId: string;
  layoutRef: RefObject<HTMLDivElement | null>;
  onCommit: (width: number) => void;
}) {
  const drag = useRef<{ pointerId: number; startX: number; width: number } | null>(null);
  const frame = useRef<number | null>(null);
  const pending = useRef(width);

  function cancelFrame() {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }

  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
  }, []);

  function pointerWidth(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;

    if (!start || event.pointerId !== start.pointerId) {
      return null;
    }

    const next = Math.round(
      start.width + event.clientX - start.startX
    );

    return clampResultListWidth(next);
  }

  function updatePreview(next: number) {
    pending.current = next;
    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      const layout = layoutRef.current;
      if (!layout) return;
      layout.style.setProperty('--result-list-width', `${pending.current}px`);
      layout.dataset.previewCollapsed = String(pending.current <= COLLAPSE_AT);
    });
  }

  function finishDrag(next: number) {
    cancelFrame();

    pending.current = next;
    drag.current = null;

    const layout = layoutRef.current;

    if (layout) {
      layout.style.setProperty(
        '--result-list-width',
        `${next}px`
      );

      layout.dataset.collapsed = String(next === 0);

      delete layout.dataset.previewCollapsed;

      void layout.offsetWidth;

      delete layout.dataset.dragging;
    }
  }

  function cancelDrag(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointerId !== event.pointerId) return;

    const committed = clampResultListWidth(pending.current);

    finishDrag(committed);
    onCommit(committed);
  }

  return (
    <div
      role="separator" tabIndex={0} aria-label="Resize results list" aria-controls={listId} aria-orientation="vertical"
      aria-valuemin={0} aria-valuemax={MAX_WIDTH} aria-valuenow={width}
      aria-valuetext={width === 0 ? 'Collapsed' : `${width} pixels`}
      title="Drag to resize, or use the left and right arrow keys"
      className="result-list-resizer absolute inset-y-0 z-20 hidden w-3 touch-none cursor-col-resize select-none items-center justify-center rounded-sm outline-none min-[600px]:flex"
      onPointerDown={(event) => {
        if (event.button !== 0 || drag.current) return;

        event.preventDefault();

        cancelFrame();

        pending.current = width;

        drag.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          width,
        };

        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.focus({ preventScroll: true });

        const layout = layoutRef.current;

        if (layout) {
          layout.dataset.dragging = 'true';

          layout.style.setProperty(
            '--result-list-width',
            `${width}px`
          );

          layout.dataset.previewCollapsed = String(width === 0);
        }
      }}
      onPointerMove={(event) => {
        const next = pointerWidth(event);
        if (next !== null) updatePreview(next);
      }}
      onPointerUp={(event) => {
        const next = pointerWidth(event);
        if (next === null) return;
        const committed = clampResultListWidth(next);
        finishDrag(committed);
        onCommit(committed);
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
      <span className="result-list-grip flex h-12 w-full items-center justify-center rounded-full border bg-card" aria-hidden="true">
        <span className="h-8 w-0.5 rounded-full bg-muted-foreground/60" />
      </span>
    </div>
  );
}
