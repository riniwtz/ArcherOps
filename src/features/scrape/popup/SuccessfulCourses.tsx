import { useEffect, useMemo, useState } from 'react';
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

function FieldValue({ field, value, formatted }: { field: string; value: unknown; formatted: boolean }) {
  return (
    <span className={cn('block whitespace-pre-wrap wrap-anywhere', formatted && isSchedule(field) && 'whitespace-pre-line tabular-nums',
      !formatted && typeof value === 'object' && 'font-mono text-[10px]')}>
      {displayValue(field, value, formatted)}
    </span>
  );
}

function CourseDetailList({ courses, state, onChange }: {
  courses: CourseGroup[];
  state: CourseExplorerState;
  onChange: (patch: Partial<CourseExplorerState>) => void;
}) {
  function changeExpanded(visibleExpanded: string[]) {
    const hidden = state.expanded.filter((code) => !courses.some((course) => course.code === code));
    onChange({ expanded: [...hidden, ...visibleExpanded] });
  }

  return (
    <Accordion.Root type="multiple" value={state.expanded} onValueChange={changeExpanded} className="flex flex-col gap-1.5" aria-label="Saved course details">
      {courses.map(({ code, rows }) => (
        <Accordion.Item key={code} value={code} className="rounded-md border">
          <Accordion.Header className="sticky top-0 z-10">
            <Accordion.Trigger className="group flex w-full items-center gap-1.5 rounded-t-md bg-muted px-2 py-1.5 text-left font-mono font-semibold hover:bg-accent focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring data-[state=closed]:rounded-b-md">
              <ChevronRight className="size-3.5 shrink-0 transition-transform group-data-[state=open]:rotate-90 motion-reduce:transition-none" aria-hidden="true" />
              {code}
            </Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Content className="border-t">
            {rows.length ? (
              <div className="divide-y">
                {rows.map(({ number, fields }) => (
                  <div key={number} className="px-2 py-1">
                    {rows.length > 1 && <p className="pb-1 text-[10px] font-medium text-muted-foreground">Record {number}</p>}
                    <dl className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-x-2 gap-y-0.5">
                      {[...fields].map(([field, value]) => (
                        <div key={field} className="contents">
                          <dt className="wrap-anywhere text-muted-foreground">{fieldLabel(field)}</dt>
                          <dd className="min-w-0"><FieldValue field={field} value={value} formatted={state.formatted} /></dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}
              </div>
            ) : <p className="px-2 py-1 text-muted-foreground">No saved details.</p>}
          </Accordion.Content>
        </Accordion.Item>
      ))}
    </Accordion.Root>
  );
}

function CourseDetailTable({ courses, formatted }: { courses: CourseGroup[]; formatted: boolean }) {
  const columns = [...new Set(courses.flatMap(({ rows }) => rows.flatMap(({ fields }) => [...fields.keys()])))];
  const multipleRecords = courses.some(({ rows }) => rows.length > 1 || (rows[0]?.number ?? 1) > 1);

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
              {row ? columns.map((field) => (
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
}

function CourseDetailContent({ view, details, groups, visible, state, onChange }: {
  view: 'list' | 'table';
  details: CourseDetails | null | undefined;
  groups: CourseGroup[];
  visible: CourseGroup[];
  state: CourseExplorerState;
  onChange: (patch: Partial<CourseExplorerState>) => void;
}) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-1.5" aria-label="Course details explorer">
      <CourseDetailFilters groups={groups} state={state} onChange={onChange} />
      <div className="min-h-0 min-w-0 flex-1 overflow-auto overscroll-contain rounded-sm text-[11px] leading-4 focus-visible:outline focus-visible:outline-ring"
        role="region" aria-label="Successful course details" tabIndex={0}>
        {details === undefined ? <p className="text-muted-foreground" role="status">Loading course details…</p>
          : details === null ? <p className="text-destructive" role="alert">Could not load the saved course details.</p>
            : !visible.length ? <p className="text-muted-foreground">No course details match your search or filters.</p>
              : view === 'list' ? <CourseDetailList courses={visible} state={state} onChange={onChange} />
                : <CourseDetailTable courses={visible} formatted={state.formatted} />}
      </div>
    </div>
  );
}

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

  const groups = useMemo(() => details ? buildCourseGroups(result.successfulCourses, details) : [], [details, result.successfulCourses]);
  const visible = useMemo(() => filterCourseGroups(groups, state), [groups, state]);

  if (!result.successfulCourses.length) {
    return <p className="text-xs text-muted-foreground">No courses completed successfully.</p>;
  }

  const content = view !== 'grid' && <CourseDetailContent view={view} details={details} groups={groups} visible={visible} state={state} onChange={onChange} />;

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
            <Dialog>
              <ControlTip label="Use the entire popup to browse course details">
                <DialogTrigger asChild>
                  <Button size="xs" variant="outline"><Maximize2 data-icon="inline-start" aria-hidden="true" /> Full view</Button>
                </DialogTrigger>
              </ControlTip>
              <DialogContent className="inset-0 top-0 left-0 flex h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col gap-2 overflow-hidden rounded-none border-0 p-4 sm:max-w-none">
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
      ) : content}
      {result.coursesWithData.length > result.successfulCourses.length && (
        <p className="shrink-0 text-[11px] leading-4 text-muted-foreground">View JSON to see responses from partially extracted courses.</p>
      )}
    </>
  );
}
