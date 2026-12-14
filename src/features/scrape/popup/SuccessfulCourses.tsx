import { memo, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { ChevronRight, LayoutGrid, List, Maximize2, Table2 } from 'lucide-react';
import { Accordion, ToggleGroup } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { ControlTip } from '@/components/ui/control-tip';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { readScrapeResult } from '../scrape.results';
import type { ScrapeResultSummary } from '../scrape.types';
import { CourseDetailFilters } from './CourseDetailFilters';
import { buildCourseGroups, displayValue, fieldLabel, filterCourseGroups, isRecord, isSchedule, type CourseDetails, type CourseGroup } from './course-details';
import type { CourseExplorerState, CourseView } from './scrape.preferences';

const views = [
  { value: 'grid', label: 'Grid', icon: LayoutGrid },
  { value: 'list', label: 'List', icon: List },
  { value: 'table', label: 'Table', icon: Table2 },
] as const;

const FieldValue = memo(function FieldValue({ field, value, formatted }: { field: string; value: unknown; formatted: boolean }) {
  return (
    <span className={cn('block whitespace-pre-wrap wrap-anywhere', formatted && isSchedule(field) && 'whitespace-pre-wrap tabular-nums',
      !formatted && typeof value === 'object' && 'font-mono text-[10px]')}>
      {displayValue(field, value, formatted)}
    </span>
  );
});

function CourseAccordionRecords({ rows, recordPage, formatted, onPageChange }: {
  rows: CourseGroup['rows'];
  recordPage: number;
  formatted: boolean;
  onPageChange: (page: number) => void;
}) {
  return (rows.length ? (
              <div className="divide-y">
                {rows.slice(recordPage * 8, (recordPage + 1) * 8).map(({ number, fields }) => (
                  <div key={number} className="px-2 py-1">
                    {rows.length > 1 && <p className="pb-1 text-[10px] font-medium text-muted-foreground">Record {number}</p>}
                    <dl className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-x-2 gap-y-0.5">
                      {[...fields].map(([field, value]) => (
                        <div key={field} className="contents">
                          <dt className="wrap-anywhere text-muted-foreground">{fieldLabel(field)}</dt>
                          <dd className="min-w-0"><FieldValue field={field} value={value} formatted={formatted} /></dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}
                {rows.length > 8 && <div className="flex items-center gap-2 p-2"><Button size="xs" variant="outline" disabled={recordPage === 0} onClick={() => onPageChange(recordPage - 1)}>Previous</Button><span>{recordPage + 1}/{Math.ceil(rows.length / 8)}</span><Button size="xs" variant="outline" disabled={(recordPage + 1) * 8 >= rows.length} onClick={() => onPageChange(recordPage + 1)}>Next records</Button></div>}
              </div>
            ) : <p className="px-2 py-1 text-muted-foreground">No saved details.</p>);
}

const CourseDetailList = memo(function CourseDetailList({ courses, expanded, formatted, onChange }: {
  courses: CourseGroup[];
  expanded: string[];
  formatted: boolean;
  onChange: (patch: Partial<CourseExplorerState>) => void;
}) {
  const [recordLimit, setRecordLimit] = useState<Record<string, number>>({});
  function changeExpanded(visibleExpanded: string[]) {
    const hidden = expanded.filter((code) => !courses.some((course) => course.code === code));
    onChange({ expanded: [...hidden, ...visibleExpanded.filter((code) => courses.some((course) => course.code === code))] });
  }

  return (
    <Accordion.Root type="multiple" value={expanded} onValueChange={changeExpanded} className="flex flex-col gap-1.5" aria-label="Saved course details">
      {courses.map(({ code, rows }) => {
        const recordPage = Math.min(recordLimit[code] ?? 0, Math.max(0, Math.ceil(rows.length / 8) - 1));
        return (
        <Accordion.Item key={code} value={code} className="course-accordion-item">
          <Accordion.Header className="course-accordion-header sticky z-10">
            <Accordion.Trigger className="course-accordion-trigger group flex w-full items-center gap-1.5 bg-muted px-2 py-1.5 text-left font-mono font-semibold hover:bg-accent focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-2px] focus-visible:outline-ring">
              <ChevronRight className="size-3.5 shrink-0 transition-transform group-data-[state=open]:rotate-90 motion-reduce:transition-none" aria-hidden="true" />
              {code}
            </Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Content className="course-accordion-content">
            <div className="course-accordion-body">
              <CourseAccordionRecords rows={rows} recordPage={recordPage} formatted={formatted}
                onPageChange={(page) => setRecordLimit((current) => ({ ...current, [code]: page }))} />
            </div>
          </Accordion.Content>
        </Accordion.Item>
      ); })}
    </Accordion.Root>
  );
});

const CourseDetailTable = memo(function CourseDetailTable({ courses, formatted, columns, multipleRecords }: { courses: CourseGroup[]; formatted: boolean; columns: string[]; multipleRecords: boolean }) {

  return (
    <table className="w-max min-w-full border-separate border-spacing-0 text-left">
      <caption className="sr-only">Saved course details</caption>
      <thead className="sticky top-0 z-10 bg-muted [&_th]:border-b [&_th]:px-2 [&_th]:py-1 [&_th]:font-medium">
        <tr>
          <th scope="col" className="sticky left-0 bg-muted">Course</th>
          {multipleRecords && <th scope="col">Record</th>}
          {columns.map((field) => <th key={field} scope="col" className="min-w-20 max-w-52 wrap-anywhere">{fieldLabel(field)}</th>)}
          {!columns.length && <th scope="col">Details</th>}
        </tr>
      </thead>
      <tbody className="[&_td]:border-b [&_td]:px-2 [&_td]:py-1 [&_td]:align-top">
        {courses.map(({ code, rows }) => (
          (rows.length ? rows : [null]).map((row) => (
            <tr key={code + ':' + (row?.number ?? 0)}>
              <th scope="row" className="sticky left-0 border-b border-r bg-background px-2 py-1 align-top font-mono font-medium">{code}</th>
              {multipleRecords && <td>{row?.number ?? '—'}</td>}
              {row && columns.length ? columns.map((field) => (
                <td key={field} className={formatted && isSchedule(field) ? 'max-w-64' : 'max-w-52'}>
                  <FieldValue field={field} value={row.fields.get(field)} formatted={formatted} />
                </td>
              )) : <td colSpan={Math.max(1, columns.length)} className="text-muted-foreground">No saved details.</td>}
            </tr>
          ))
        ))}
      </tbody>
    </table>
  );
});

const CourseDetailContent = memo(function CourseDetailContent({ view, details, groups, visible, state, onChange, page, setPage }: {
  view: 'list' | 'table';
  details: CourseDetails | null | undefined;
  groups: CourseGroup[];
  visible: CourseGroup[];
  state: CourseExplorerState;
  onChange: (patch: Partial<CourseExplorerState>) => void;
  page: number;
  setPage: (page: number) => void;
}) {
  const columns = useMemo(() => [...new Set(visible.flatMap(({ rows }) => rows.flatMap(({ fields }) => [...fields.keys()])))], [visible]);
  const multipleRecords = useMemo(() => visible.some(({ rows }) => rows.length > 1 || (rows[0]?.number ?? 1) > 1), [visible]);
  const tableRows = useMemo(() => visible.flatMap(({ code, rows }) => rows.length ? rows.map((row) => ({ code, rows: [row] })) : [{ code, rows: [] }]), [visible]);
  const items = view === 'list' ? visible : tableRows;
  const pageSize = view === 'list' ? 15 : Math.max(1, Math.min(30, Math.floor(450 / Math.max(1, columns.length))));
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const currentPage = Math.min(page, pages - 1);
  const pageItems = useMemo(() => items.slice(currentPage * pageSize, (currentPage + 1) * pageSize), [items, currentPage, pageSize]);
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-1.5" aria-label="Course details explorer">
      <CourseDetailFilters groups={groups} state={state} onChange={onChange} />
      <div key={`${view}:${currentPage}`} className={cn("min-h-0 min-w-0 flex-1 overflow-auto overscroll-contain rounded-sm text-[11px] leading-4 focus-visible:outline focus-visible:outline-ring", view === "list" && "course-list-scroll")}
        role="region" aria-label="Successful course details" tabIndex={0}>
        {details === undefined ? <p className="text-muted-foreground" role="status">Loading course details…</p>
          : details === null ? <p className="text-destructive" role="alert">Could not load the saved course details.</p>
            : !visible.length ? <p className="text-muted-foreground">No course details match your search or filters.</p>
              : view === 'list' ? <CourseDetailList courses={pageItems} expanded={state.expanded} formatted={state.formatted} onChange={onChange} />
                : <CourseDetailTable courses={pageItems} formatted={state.formatted} columns={columns} multipleRecords={multipleRecords} />}
      </div>
      {items.length > 0 && <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 text-[11px] text-muted-foreground">
        <span aria-live="polite">{currentPage * pageSize + 1}–{Math.min(items.length, (currentPage + 1) * pageSize)} of {items.length} {view === 'list' ? 'courses' : 'records'}</span>
        <div className="flex items-center gap-1">
          <Button size="xs" variant="outline" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</Button>
          <span className="tabular-nums">{currentPage + 1}/{pages}</span>
          <Button size="xs" variant="outline" disabled={currentPage + 1 >= pages} onClick={() => setPage(currentPage + 1)}>Next</Button>
        </div>
      </div>}
    </div>
  );
});

function FormatCheckbox({ state, onChange }: { state: CourseExplorerState; onChange: (patch: Partial<CourseExplorerState>) => void }) {
  return (
    <label className="flex shrink-0 items-center gap-1.5 text-xs">
      <input type="checkbox" checked={state.formatted} onChange={(event) => onChange({ formatted: event.target.checked })} className="accent-primary" />
      Format data
    </label>
  );
}

export function SuccessfulCourses({ result, view, onViewChange, state, onChange }: {
  result: ScrapeResultSummary;
  view: CourseView;
  onViewChange: (view: CourseView) => void;
  state: CourseExplorerState;
  onChange: (patch: Partial<CourseExplorerState>) => void;
}) {
  const [details, setDetails] = useState<CourseDetails | null>();
  const [fullView, setFullView] = useState(false);
  const [returning, setReturning] = useState(false);
  function changeFullView(open: boolean) {
    setReturning(!open && !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    setFullView(open);
  }
  useEffect(() => {
    if (!returning) return;
    // Fallback if an animation is interrupted or the browser suppresses its event.
    const timer = setTimeout(() => setReturning(false), 240);
    return () => clearTimeout(timer);
  }, [returning]);
  const [page, setPage] = useState(0);
  const [groups, setGroups] = useState<CourseGroup[]>([]);
  const [indexReady, setIndexReady] = useState(false);
  const showDetails = view !== 'grid' && result.successfulCourses.length > 0;

  useEffect(() => {
    if (!showDetails || details !== undefined) return;
    let active = true;
    void readScrapeResult(result.id).then((json) => {
      const data: unknown = json === null ? null : JSON.parse(json);
      if (active) setDetails(isRecord(data) ? data : null);
    }).catch(() => { if (active) setDetails(null); });
    return () => { active = false; };
  }, [details, result.id, showDetails]);

  useEffect(() => {
    if (!details) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const indexed: CourseGroup[] = [];
    let cursor = 0;
    function batch() {
      if (cancelled || !details) return;
      const start = performance.now();
      do {
        indexed.push(...buildCourseGroups(result.successfulCourses.slice(cursor, cursor + 1), details));
        cursor++;
      } while (cursor < result.successfulCourses.length && performance.now() - start < 8);
      if (cursor < result.successfulCourses.length) timer = setTimeout(batch, 0);
      else { setGroups(indexed); setIndexReady(true); }
    }
    timer = setTimeout(batch, 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [details, result.successfulCourses]);
  const query = useDeferredValue(state.query);
  const filters = useDeferredValue(state.filters);
  const visible = useMemo(() => filterCourseGroups(groups, { ...state, query, filters }), [groups, query, filters]);

  useEffect(() => { setPage(0); }, [visible, view]);

  if (!result.successfulCourses.length) {
    return <p className="text-xs text-muted-foreground">No courses completed successfully.</p>;
  }

  const content = view !== 'grid' && <CourseDetailContent view={view} details={details === null ? null : indexReady ? details : undefined} groups={groups} visible={visible} state={state} onChange={onChange} page={page} setPage={setPage} />;

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1.5">
        <ToggleGroup.Root type="single" value={view} aria-label="Successful course view"
          onValueChange={(value) => { if (value) onViewChange(value as CourseView); }} className="flex flex-wrap gap-1">
          {views.map(({ value, label, icon: Icon }) => (
            <Button key={value} size="xs" variant={view === value ? 'secondary' : 'outline'} asChild>
              <ToggleGroup.Item value={value}>
                <Icon data-icon="inline-start" aria-hidden="true" /> {label}
              </ToggleGroup.Item>
            </Button>
          ))}
        </ToggleGroup.Root>
        {content && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <FormatCheckbox state={state} onChange={onChange} />
            <Dialog open={fullView} onOpenChange={changeFullView}>
              <ControlTip label="Use the entire popup to browse course details">
                <DialogTrigger asChild>
                  <Button size="xs" variant="outline"><Maximize2 data-icon="inline-start" aria-hidden="true" /> Full view</Button>
                </DialogTrigger>
              </ControlTip>
              <DialogContent className="course-full-view inset-0 top-0 left-0 flex h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col gap-2 overflow-hidden rounded-none border-0 p-4 sm:max-w-none"
                onAnimationEnd={(event) => {
                  if (event.target === event.currentTarget && event.animationName === 'course-full-view-out') setReturning(false);
                }}>
                <DialogHeader className="shrink-0 pr-8">
                  <DialogTitle>Successful course details</DialogTitle>
                  <DialogDescription>Browse, search, and filter the saved details for this extraction.</DialogDescription>
                </DialogHeader>
                <FormatCheckbox state={state} onChange={onChange} />
                {content}
              </DialogContent>
            </Dialog>
          </div>
        )}
      </div>
      {view === 'grid' ? (
        <ul className="flex min-h-0 flex-wrap content-start gap-1.5 overflow-auto text-[11px]" aria-label="Successful courses" tabIndex={0}>
          {result.successfulCourses.map((code) => (
            <li key={code} className="max-w-full rounded-md border px-2 py-1 font-mono wrap-anywhere">{code}</li>
          ))}
        </ul>
      ) : !fullView && !returning && content}
      {result.coursesWithData.length > result.successfulCourses.length && (
        <p className="shrink-0 text-[11px] leading-4 text-muted-foreground">View JSON to see responses from partially extracted courses.</p>
      )}
    </>
  );
}
