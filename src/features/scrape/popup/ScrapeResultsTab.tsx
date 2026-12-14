import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ChevronRight, Download, PanelLeftClose, PanelLeftOpen, Trash2 } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { ControlTip } from '@/components/ui/control-tip';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { openScrapeExport } from '../scrape.export';
import { listScrapeResults } from '../scrape.results';
import type { ScrapeActionResponse, ScrapeMessage, ScrapeResultSummary } from '../scrape.types';
import { HistoryControls } from './HistoryControls';
import { ConfirmAction, type Confirmation } from './ConfirmAction';
import { ResultJsonDialog } from './ResultJsonDialog';
import { clampResultListWidth, DEFAULT_RESULT_LIST_WIDTH, ResultListResizer } from './ResultListResizer';
import { ScrapeErrors } from './ScrapeActivity';
import { statusLabels } from './ScrapeJobStatus';
import { SuccessfulCourses } from './SuccessfulCourses';
import { DEFAULT_COURSE_EXPLORER, matchesTime, type CourseExplorerState, type CourseView, type DetailTab, type PopupPreferences, type UpdatePopupPreferences } from './scrape.preferences';

function formatDate(at: number | null) {
  return at === null ? 'Unavailable' : new Date(at).toLocaleString();
}

function formatElapsed(ms: number | null) {
  if (ms === null) return 'Unavailable';
  if (ms < 60_000) return `${(ms / 1_000).toFixed(1)} s`;
  const seconds = Math.floor(ms / 1_000);
  return `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
}

function sessionLabel(result: ScrapeResultSummary) {
  return result.sessionName ?? (result.academicSession ? `Academic session ${result.academicSession}` : 'Archived extraction');
}

function ResultDetails({ result, tab, courseView, courseExplorer, onTabChange, onCourseViewChange, onCourseExplorerChange }: {
  result: ScrapeResultSummary;
  tab: DetailTab;
  courseView: CourseView;
  courseExplorer: CourseExplorerState;
  onTabChange: (tab: DetailTab) => void;
  onCourseViewChange: (view: CourseView) => void;
  onCourseExplorerChange: (patch: Partial<CourseExplorerState>) => void;
}) {
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  async function exportResult(format: 'json' | 'logs') {
    setBusy(true);
    setActionError('');
    try {
      await openScrapeExport(result.id, format);
    } catch {
      setActionError('Could not open the save dialog. Try again.');
    } finally {
      setBusy(false);
    }
  }

  function confirmExport(format: 'json' | 'logs') {
    setConfirmation({
      title: format === 'json' ? 'Save this result as JSON?' : 'Save logs for this result?',
      description: format === 'json' ? 'Download the saved course responses for this extraction.' : 'Download the complete activity and error log for this extraction.',
      label: format === 'json' ? 'Save JSON' : 'Save logs',
      onConfirm: () => void exportResult(format),
    });
  }

  return (
    <section
      className="result-detail-panel flex min-h-0 min-w-0 flex-col gap-2 overflow-y-auto overscroll-contain rounded-lg border p-2.5"
      aria-label="Selected result"
      tabIndex={0}
    >
      <div className="flex shrink-0 flex-wrap items-start justify-between gap-x-2 gap-y-1">
        <div className="min-w-0 flex-1 basis-28">
          <h2 className="wrap-anywhere text-sm font-semibold">{sessionLabel(result)}</h2>
          <p className={cn('text-xs', result.errorCount || result.status === 'failed' ? 'text-destructive' : 'text-muted-foreground')}>
            {result.status === 'completed' && result.errorCount ? 'Extraction complete with errors' : statusLabels[result.status]}
          </p>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <ResultJsonDialog id={result.id} />
          <ControlTip label="Download the saved course data as JSON">
            <Button variant="outline" size="xs" className="text-[10px]" disabled={busy} onClick={() => confirmExport('json')}>
              <Download data-icon="inline-start" aria-hidden="true" /> Save JSON
            </Button>
          </ControlTip>
          <ControlTip label="Download the complete log for this saved run">
            <Button variant="outline" size="xs" className="text-[10px]" disabled={busy} onClick={() => confirmExport('logs')}>
              <Download data-icon="inline-start" aria-hidden="true" /> Save logs
            </Button>
          </ControlTip>
        </div>
      </div>
      {actionError && <p className="text-sm text-destructive" role="alert">{actionError}</p>}

      <dl className="grid shrink-0 grid-cols-2 gap-2 text-xs">
        <div>
          <dt className="text-xs text-muted-foreground">Finished</dt>
          <dd>{formatDate(result.finishedAt)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Elapsed time</dt>
          <dd>{formatElapsed(result.elapsedMs)}</dd>
        </div>
      </dl>
      <Tabs value={tab} onValueChange={(value) => onTabChange(value as DetailTab)} className="min-h-28 min-w-0 flex-1 min-[600px]:min-h-0">
        <TabsList aria-label="Result details" className="result-detail-tabs grid w-full shrink-0 grid-cols-2">
          <TabsTrigger value="successful" className="gap-1 px-1 py-0.5 text-[11px]">Successful courses ({result.successfulCourses.length})</TabsTrigger>
          <TabsTrigger value="errors" className="gap-1 px-1 py-0.5 text-[11px]">Errors ({result.errorCount})</TabsTrigger>
        </TabsList>
        <TabsContent value="successful" className="flex min-h-0 min-w-0 flex-col gap-1.5 overflow-hidden">
          <SuccessfulCourses result={result} view={courseView} onViewChange={onCourseViewChange} state={courseExplorer} onChange={onCourseExplorerChange} />
        </TabsContent>
        <TabsContent value="errors" className="min-h-0 min-w-0 overflow-y-auto pr-1 [scrollbar-gutter:stable]">
          <ScrapeErrors id={result.id} expectedErrors={result.errorCount} />
        </TabsContent>
      </Tabs>
      <ConfirmAction confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </section>
  );
}

export function ScrapeResultsTab({ revision, preferences, onUpdatePreferences }: {
  revision?: string;
  preferences: PopupPreferences;
  onUpdatePreferences: UpdatePopupPreferences;
}) {
  const [results, setResults] = useState<ScrapeResultSummary[] | null>(null);
  const [error, setError] = useState(false);
  const [removedCount, setRemovedCount] = useState(0);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState('');
  const listId = useId();
  const layoutRef = useRef<HTMLDivElement>(null);
  const listWidth = clampResultListWidth(preferences.resultListWidth ?? DEFAULT_RESULT_LIST_WIDTH);
  const collapsed = listWidth === 0;

  function commitWidth(width: number) {
    if (width === preferences.resultListWidth) {
      return;
    }
    onUpdatePreferences(width > 0
      ? { resultListWidth: width, expandedResultListWidth: width }
      : { resultListWidth: width });
  }

  useEffect(() => {
    let active = true;
    void listScrapeResults().then((history) => {
      if (!active) return;
      setResults(history);
      setError(false);
    }, () => {
      if (active) setError(true);
    });
    return () => { active = false; };
  }, [revision, removedCount]);

  async function removeResult(id: string) {
    setRemoving(true);
    setRemoveError('');
    try {
      const response: ScrapeActionResponse = await browser.runtime.sendMessage({
        type: 'REMOVE_SCRAPE_RESULT', id,
      } satisfies ScrapeMessage);
      if ('error' in response) {
        setRemoveError(response.error);
      } else {
        setResults((history) => history?.filter((result) => result.id !== id) ?? null);
        onUpdatePreferences((current) => {
          const detailTabs = { ...current.detailTabs };
          const courseViews = { ...current.courseViews };
          const courseExplorer = { ...current.courseExplorer };
          delete detailTabs[id];
          delete courseViews[id];
          delete courseExplorer[id];
          return { resultId: current.resultId === id ? null : current.resultId, detailTabs, courseViews, courseExplorer,
            expandedResults: current.expandedResults?.filter((resultId) => resultId !== id) };
        });
        setRemovedCount((count) => count + 1);
      }
    } catch {
      setRemoveError('Could not remove the extraction result. Try again.');
    } finally {
      setRemoving(false);
    }
  }

  const view = preferences.results;
  const query = view.query.trim().toLowerCase();
  const visible = useMemo(() => (results ?? []).filter((result) => {
    const statusMatches = view.status === 'all' || view.status === result.status
      || (view.status === 'successful' && result.status === 'completed' && result.errorCount === 0)
      || (view.status === 'with-errors' && (result.errorCount > 0 || result.status === 'failed'));
    const searchText = [sessionLabel(result), result.academicSession, statusLabels[result.status], formatDate(result.finishedAt),
      ...(result.requestedCourses ?? result.coursesWithData)].join(' ').toLowerCase();
    return statusMatches && matchesTime(result.finishedAt ?? result.startedAt, view.time) && (!query || searchText.includes(query));
  }), [results, view, query]);
  const selected = visible.find((result) => result.id === preferences.resultId) ?? visible[0];
  const selectedId = selected?.id;
  const onTabChange = useCallback((tab: DetailTab) => {
    if (selectedId) onUpdatePreferences((current) => ({ detailTabs: { ...current.detailTabs, [selectedId]: tab } }));
  }, [selectedId, onUpdatePreferences]);
  const onCourseViewChange = useCallback((view: CourseView) => {
    if (selectedId) onUpdatePreferences((current) => ({ courseViews: { ...current.courseViews, [selectedId]: view } }));
  }, [selectedId, onUpdatePreferences]);
  const onCourseExplorerChange = useCallback((patch: Partial<CourseExplorerState>) => {
    if (selectedId) onUpdatePreferences((current) => ({ courseExplorer: { ...current.courseExplorer,
      [selectedId]: { ...(current.courseExplorer?.[selectedId] ?? DEFAULT_COURSE_EXPLORER), ...patch } } }));
  }, [selectedId, onUpdatePreferences]);
  const message = error ? 'Could not load extraction history.'
    : !results ? 'Loading extraction history…'
      : !selected ? (results.length ? 'No results match your search or filters.' : 'Saved extractions will appear here.') : '';

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 p-1">
      <div className="flex shrink-0 items-center gap-2">
        <HistoryControls name="results" placeholder="Search for a course, session, or status" timeLabel="Finished date and time" view={view}
          onChange={(results) => onUpdatePreferences({ results })} statusOptions={[
            { value: 'all', label: 'All results' },
            { value: 'successful', label: 'Successful only' },
            { value: 'with-errors', label: 'With errors' },
            { value: 'completed', label: 'Completed' },
            { value: 'failed', label: 'Failed' },
            { value: 'cancelled', label: 'Cancelled' },
            { value: 'interrupted', label: 'Interrupted' },
          ]} />
        <ControlTip label={collapsed ? 'Show the results list' : 'Hide the results list'}>
          <Button type="button" size="sm" variant="outline" aria-expanded={!collapsed} aria-controls={selected ? listId : undefined}
            onClick={() => commitWidth(collapsed ? preferences.expandedResultListWidth ?? DEFAULT_RESULT_LIST_WIDTH : 0)}>
            {collapsed ? <PanelLeftOpen data-icon="inline-start" aria-hidden="true" /> : <PanelLeftClose data-icon="inline-start" aria-hidden="true" />}
            {collapsed ? 'Expand list' : 'Collapse list'}
          </Button>
        </ControlTip>
      </div>
      {removeError && <p className="shrink-0 text-sm text-destructive" role="alert">{removeError}</p>}
      {message && <p className={cn('text-sm', error ? 'text-destructive' : 'text-muted-foreground')} role={error ? 'alert' : 'status'}>{message}</p>}
      {selected && !error && (
        <div ref={layoutRef} className="result-layout relative grid min-h-0 min-w-0 flex-1"
          data-collapsed={collapsed} style={{ '--result-list-width': `${listWidth}px` } as CSSProperties}>
          <ul id={listId} inert={collapsed} aria-hidden={collapsed} aria-label="Extraction results" tabIndex={collapsed ? -1 : 0}
            className="result-history-list flex min-h-0 min-w-0 flex-col gap-2 overflow-y-auto overscroll-contain [scrollbar-width:thin]">
            {visible.map((result) => {
              const label = sessionLabel(result);
              const date = result.finishedAt === null ? '' : ` from ${formatDate(result.finishedAt)}`;
              const expanded = preferences.expandedResults?.includes(result.id) ?? false;
              const summaryId = `${listId}-${result.id}`;
              return (
                <li
                  key={result.id}
                  className={cn('grid shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center rounded-lg border',
                    selected.id === result.id ? 'border-primary bg-accent' : 'hover:bg-muted')}
                >
                  <Button type="button" variant="ghost" size="icon-xs" className="ml-1"
                    aria-label={`${expanded ? 'Collapse' : 'Expand'} summary for ${label}${date}`} aria-controls={summaryId} aria-expanded={expanded}
                    onClick={() => onUpdatePreferences((current) => {
                      const ids = current.expandedResults ?? [];
                      return { expandedResults: ids.includes(result.id) ? ids.filter((id) => id !== result.id) : [...ids, result.id] };
                    })}>
                    <ChevronRight className={cn('transition-transform motion-reduce:transition-none', expanded && 'rotate-90')} aria-hidden="true" />
                  </Button>
                  <button
                    type="button"
                    aria-pressed={selected.id === result.id}
                    className="min-w-0 rounded-md py-2 pl-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    onClick={() => onUpdatePreferences({ resultId: result.id })}
                  >
                    <span
                      className="block truncate text-xs font-medium"
                      title={label}
                    >
                      {label}
                    </span>
                  </button>
                  <AlertDialog>
                    <ControlTip label="Remove this saved result">
                      <AlertDialogTrigger asChild>
                        <Button type="button" variant="ghost" size="icon-xs" className="m-1"
                          aria-label={`Remove result for ${label}${date}`} disabled={removing}>
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </AlertDialogTrigger>
                    </ControlTip>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Remove this extraction result?</AlertDialogTitle>
                        <AlertDialogDescription>
                          This permanently removes the saved JSON and logs for {label}{date} from ArcherOps.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Keep result</AlertDialogCancel>
                        <AlertDialogAction variant="destructive" onClick={() => void removeResult(result.id)}>Remove result</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                  <div id={summaryId} hidden={!expanded} className={cn('col-span-3 gap-0.5 border-t px-2 py-1.5 text-xs text-muted-foreground', expanded ? 'grid' : 'hidden')}>
                    <span
                      className="truncate"
                      title={formatDate(result.finishedAt)}
                    >
                      {formatDate(result.finishedAt)}
                    </span>
                    <span>{result.successfulCourses.length} successful · <span className={cn(result.errorCount > 0 && 'text-destructive')}>{result.errorCount} {result.errorCount === 1 ? 'error' : 'errors'}</span></span>
                  </div>
                </li>
              );
            })}
          </ul>
          <ResultListResizer width={listWidth} listId={listId} layoutRef={layoutRef} onCommit={commitWidth} />
          <ResultDetails key={selected.id} result={selected} tab={preferences.detailTabs[selected.id] ?? 'successful'} courseView={preferences.courseViews?.[selected.id] ?? 'grid'}
            courseExplorer={preferences.courseExplorer?.[selected.id] ?? DEFAULT_COURSE_EXPLORER}
            onTabChange={onTabChange} onCourseViewChange={onCourseViewChange} onCourseExplorerChange={onCourseExplorerChange} />
        </div>
      )}
    </div>
  );
}
