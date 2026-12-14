import { memo, useDeferredValue, useEffect, useId, useMemo, useState } from 'react';
import { Braces } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ControlTip } from '@/components/ui/control-tip';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { readScrapeResult } from '../scrape.results';
import { jsonPageOffsets } from './json-pages';

const MIN_FONT_SIZE = 8;
const MAX_FONT_SIZE = 20;
const DEFAULT_FONT_SIZE = 10;

const ResultJson = memo(function ResultJson({ id, wrap, fontSize }: { id: string; wrap: boolean; fontSize: number }) {
  const [json, setJson] = useState<string | null | undefined>();
  const [page, setPage] = useState(0);
  const offsets = useMemo(() => jsonPageOffsets(json ?? ''), [json]);
  const pages = Math.max(1, offsets.length - 1);
  const current = Math.min(page, pages - 1);
  const text = json?.slice(offsets[current], offsets[current + 1]) ?? '';

  useEffect(() => {
    let active = true;
    void readScrapeResult(id).catch(() => null).then((value) => {
      if (active) setJson(value);
    });
    return () => { active = false; };
  }, [id]);

  if (json === undefined) return <p className="text-sm" role="status">Loading JSON…</p>;
  if (json === null) return <p className="text-sm text-destructive" role="alert">Could not load this JSON result.</p>;

  return (
    <div className="flex min-h-0 min-w-0 flex-col gap-2">
      <pre key={current} className={cn('min-h-0 flex-1 overflow-auto rounded-md border bg-muted p-3 [contain:layout_paint]', wrap ? 'wrap-anywhere whitespace-pre-wrap' : 'whitespace-pre')}
        style={{ fontSize, lineHeight: 1.5 }} tabIndex={0} aria-label="Extraction JSON, current page">
        <code>{text}</code>
      </pre>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 text-xs text-muted-foreground">
        <span aria-live="polite">Page {current + 1} of {pages} · {json.length.toLocaleString()} characters</span>
        <div className="flex gap-1">
          <Button size="xs" variant="outline" disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</Button>
          <Button size="xs" variant="outline" disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}>Next</Button>
        </div>
      </div>
      <p className="text-[10px] text-muted-foreground">Save JSON exports the entire original result, not just this page.</p>
    </div>
  );
});

export function ResultJsonDialog({ id }: { id: string }) {
  const [wrap, setWrap] = useState(false);
  const [fontSize, setFontSize] = useState(DEFAULT_FONT_SIZE);
  const sliderId = useId();
  const renderedFontSize = useDeferredValue(fontSize);

  return (
    <Dialog>
      <ControlTip label="Preview the saved course data">
        <DialogTrigger asChild>
          <Button variant="outline" size="xs" className="text-[10px]"><Braces data-icon="inline-start" aria-hidden="true" /> View JSON</Button>
        </DialogTrigger>
      </ControlTip>
      <DialogContent className="h-[calc(100dvh-2rem)] max-h-[calc(100dvh-2rem)] min-w-0 grid-rows-[auto_auto_minmax(0,1fr)] gap-3 overflow-hidden sm:max-w-[42rem]">
        <DialogHeader>
          <DialogTitle>Extraction JSON</DialogTitle>
          <DialogDescription>All responses collected for this extraction, grouped by course code.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={wrap} onChange={(event) => setWrap(event.target.checked)} className="accent-primary" /> Wrap lines
          </label>
          <label htmlFor={sliderId} className="flex items-center gap-2">
            Font size
            <input id={sliderId} type="range" min={MIN_FONT_SIZE} max={MAX_FONT_SIZE} step={1} value={fontSize}
              onChange={(event) => setFontSize(event.target.valueAsNumber)} className="w-23 accent-primary" aria-valuetext={`${fontSize} pixels`} />
            <output htmlFor={sliderId} className="w-8 tabular-nums text-muted-foreground">{fontSize} px</output>
          </label>
        </div>
        <ResultJson id={id} wrap={wrap} fontSize={renderedFontSize} />
      </DialogContent>
    </Dialog>
  );
}
