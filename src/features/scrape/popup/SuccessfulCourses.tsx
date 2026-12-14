import { useEffect, useState } from 'react';
import { LayoutGrid, List, Table2 } from 'lucide-react';
import { ToggleGroup } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { readScrapeResult } from '../scrape.results';
import type { ScrapeResultSummary } from '../scrape.types';
import type { CourseView } from './scrape.preferences';

type CourseDetails = Record<string, unknown>;
type ResponseFields = Map<string, unknown>;

const views = [
  { value: 'grid', label: 'Grid', icon: LayoutGrid },
  { value: 'list', label: 'List', icon: List },
  { value: 'table', label: 'Table', icon: Table2 },
] as const;

function isRecord(value: unknown): value is CourseDetails {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fieldsFor(response: unknown): ResponseFields {
  if (isRecord(response) && Object.keys(response).length) return new Map(Object.entries(response));
  return new Map([['Response data', response]]);
}

function fieldLabel(field: string) {
  return field.replace(/([a-z\d])([A-Z])/g, '$1 $2').replaceAll('_', ' ');
}

function FieldValue({ value }: { value: unknown }) {
  if (typeof value === 'object' && value !== null) {
    return <pre className="min-w-0 font-mono text-[10px] leading-3.5 wrap-anywhere whitespace-pre-wrap">{JSON.stringify(value, null, 2)}</pre>;
  }
  return <span className="wrap-anywhere whitespace-pre-wrap">{value === undefined || value === '' ? '—' : String(value)}</span>;
}

function CourseDetailList({ courses }: { courses: { code: string; responses: ResponseFields[] }[] }) {
  return (
    <ul className="flex flex-col gap-1.5" aria-label="Saved course details">
      {courses.map(({ code, responses }) => (
        <li key={code} className="overflow-hidden rounded-md border">
          <h3 className="border-b bg-muted px-2 py-1 font-mono text-[11px] font-semibold">{code}</h3>
          {responses.length ? (
            <div className="divide-y">
              {responses.map((fields, index) => (
                <div key={index} className="px-2 py-1">
                  {responses.length > 1 && <p className="pb-1 text-[10px] font-medium text-muted-foreground">Record {index + 1}</p>}
                  <dl className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-x-2 gap-y-0.5">
                    {[...fields].map(([field, value]) => (
                      <div key={field} className="contents">
                        <dt className="wrap-anywhere text-muted-foreground">{fieldLabel(field)}</dt>
                        <dd className="min-w-0"><FieldValue value={value} /></dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
          ) : <p className="px-2 py-1 text-muted-foreground">No saved details.</p>}
        </li>
      ))}
    </ul>
  );
}

function CourseDetailTable({ courses }: { courses: { code: string; responses: ResponseFields[] }[] }) {
  const columns = [...new Set(courses.flatMap(({ responses }) => responses.flatMap((fields) => [...fields.keys()])))];
  const multipleResponses = courses.some(({ responses }) => responses.length > 1);

  return (
    <table className="w-max min-w-full border-separate border-spacing-0 text-left">
      <caption className="sr-only">Saved course details</caption>
      <thead className="sticky top-0 z-10 bg-muted [&_th]:border-b [&_th]:px-2 [&_th]:py-1 [&_th]:font-medium">
        <tr>
          <th scope="col" className="sticky left-0 bg-muted">Course</th>
          {multipleResponses && <th scope="col">Record</th>}
          {columns.map((field) => <th key={field} scope="col" className="min-w-20 max-w-44 wrap-anywhere">{fieldLabel(field)}</th>)}
          {!columns.length && <th scope="col">Details</th>}
        </tr>
      </thead>
      <tbody className="[&_td]:border-b [&_td]:px-2 [&_td]:py-1 [&_td]:align-top">
        {courses.map(({ code, responses }) => (
          (responses.length ? responses : [null]).map((fields, index) => (
            <tr key={`${code}:${index}`}>
              <th scope="row" className="sticky left-0 border-b border-r bg-background px-2 py-1 align-top font-mono font-medium">{code}</th>
              {multipleResponses && <td>{fields ? index + 1 : '—'}</td>}
              {fields ? columns.map((field) => (
                <td key={field} className="max-w-44"><FieldValue value={fields.get(field)} /></td>
              )) : <td colSpan={Math.max(1, columns.length)} className="text-muted-foreground">No saved details.</td>}
            </tr>
          ))
        ))}
      </tbody>
    </table>
  );
}

export function SuccessfulCourses({ result, view, onViewChange }: {
  result: ScrapeResultSummary;
  view: CourseView;
  onViewChange: (view: CourseView) => void;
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

  if (!result.successfulCourses.length) {
    return <p className="text-xs text-muted-foreground">No courses completed successfully.</p>;
  }

  const courses = showDetails && details ? result.successfulCourses.map((code) => {
    const saved = Object.hasOwn(details, code) ? details[code] : undefined;
    const responses = Array.isArray(saved) ? saved : saved === undefined ? [] : [saved];
    return {
      code,
      responses: responses.flatMap((response) => Array.isArray(response) && response.length > 0 && response.every(isRecord)
        ? response.map(fieldsFor)
        : [fieldsFor(response)]),
    };
  }) : [];

  return (
    <>
      <ToggleGroup.Root type="single" value={view} aria-label="Successful course view"
        onValueChange={(value) => { if (value) onViewChange(value as CourseView); }} className="flex shrink-0 flex-wrap gap-1">
        {views.map(({ value, label, icon: Icon }) => (
          <Button key={value} size="xs" variant={view === value ? 'secondary' : 'outline'} asChild>
            <ToggleGroup.Item value={value}>
              <Icon data-icon="inline-start" aria-hidden="true" /> {label}
            </ToggleGroup.Item>
          </Button>
        ))}
      </ToggleGroup.Root>
      <div className="min-h-0 min-w-0 flex-1 overflow-auto overscroll-contain rounded-sm text-[11px] leading-4 focus-visible:outline focus-visible:outline-ring"
        role="region" aria-label="Successful course details" tabIndex={0}>
        {view === 'grid' ? (
          <ul className="flex flex-wrap gap-1.5" aria-label="Successful courses">
            {result.successfulCourses.map((code) => (
              <li key={code} className="max-w-full rounded-md border px-2 py-1 font-mono wrap-anywhere">{code}</li>
            ))}
          </ul>
        ) : details === undefined ? <p className="text-muted-foreground" role="status">Loading course details…</p>
          : details === null ? <p className="text-destructive" role="alert">Could not load the saved course details.</p>
            : view === 'list' ? <CourseDetailList courses={courses} /> : <CourseDetailTable courses={courses} />}
      </div>
      {result.coursesWithData.length > result.successfulCourses.length && (
        <p className="shrink-0 text-[11px] leading-4 text-muted-foreground">View JSON to see responses from partially extracted courses.</p>
      )}
    </>
  );
}
