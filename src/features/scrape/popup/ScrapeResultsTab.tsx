import { useEffect, useState } from 'react';
import { Braces, Download, Trash2 } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { ControlTip } from '@/components/ui/control-tip';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { openScrapeExport } from '../scrape.export';
import { listScrapeResults, readScrapeResult } from '../scrape.results';
import type { ScrapeActionResponse, ScrapeMessage, ScrapeResultSummary } from '../scrape.types';
import { HistoryControls } from './HistoryControls';
import { ScrapeErrors } from './ScrapeActivity';
import { statusLabels } from './ScrapeJobStatus';
import { matchesTime, type DetailTab, type PopupPreferences, type UpdatePopupPreferences } from './scrape.preferences';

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

function ResultJson({ id }: { id: string }) {
  const [json, setJson] = useState<string | null | undefined>(undefined);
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
    <pre className="max-h-[55vh] overflow-auto rounded-md border bg-muted p-3 text-xs" tabIndex={0} aria-label="Extraction JSON">
      <code>{json}</code>
    </pre>
  );
}

function ResultDetails({ result, tab, onTabChange }: { result: ScrapeResultSummary; tab: DetailTab; onTabChange: (tab: DetailTab) => void }) {
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);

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

  return (
    <section
      className="flex min-h-0 min-w-0 flex-col gap-3 overflow-y-auto overscroll-contain rounded-lg border p-3 [scrollbar-gutter:stable]"
      aria-label="Selected result"
      tabIndex={0}
    >
      <div className="flex shrink-0 flex-col gap-3">
        <div className="min-w-0">
          <h2 className="wrap-anywhere text-sm font-semibold">{sessionLabel(result)}</h2>
          <p className={cn('text-xs', result.errorCount || result.status === 'failed' ? 'text-destructive' : 'text-muted-foreground')}>
            {result.status === 'completed' && result.errorCount ? 'Extraction complete with errors' : statusLabels[result.status]}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Dialog>
            <ControlTip label="Preview the saved course data">
              <DialogTrigger asChild>
                <Button variant="outline" size="sm" disabled={busy}>
                  <Braces data-icon="inline-start" aria-hidden="true" /> View JSON
                </Button>
              </DialogTrigger>
            </ControlTip>
            <DialogContent className="min-w-0 overflow-hidden sm:max-w-[42rem]">
              <DialogHeader>
                <DialogTitle>Extraction JSON</DialogTitle>
                <DialogDescription>All responses collected for this extraction, grouped by course code.</DialogDescription>
              </DialogHeader>
              <ResultJson id={result.id} />
            </DialogContent>
          </Dialog>
          <ControlTip label="Download the saved course data as JSON">
            <Button variant="outline" size="sm" disabled={busy} onClick={() => void exportResult('json')}>
              <Download data-icon="inline-start" aria-hidden="true" /> Save JSON
            </Button>
          </ControlTip>
          <ControlTip label="Download the complete log for this saved run">
            <Button variant="outline" size="sm" disabled={busy} onClick={() => void exportResult('logs')}>
              <Download data-icon="inline-start" aria-hidden="true" /> Save logs
            </Button>
          </ControlTip>
        </div>
      </div>
      {actionError && <p className="text-sm text-destructive" role="alert">{actionError}</p>}

      <dl className="grid shrink-0 grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Finished</dt>
          <dd>{formatDate(result.finishedAt)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Elapsed time</dt>
          <dd>{formatElapsed(result.elapsedMs)}</dd>
        </div>
      </dl>
      <Tabs value={tab} onValueChange={(value) => onTabChange(value as DetailTab)} className="min-h-36 min-w-0 flex-1">
        <TabsList aria-label="Result details" className="grid w-full shrink-0 grid-cols-2">
          <TabsTrigger value="successful">Successful courses ({result.successfulCourses.length})</TabsTrigger>
          <TabsTrigger value="errors">Errors ({result.errorCount})</TabsTrigger>
        </TabsList>
        <TabsContent value="successful" className="min-h-0 min-w-0 overflow-y-auto pr-1 [scrollbar-gutter:stable]">
          <div className="flex min-w-0 flex-col gap-2">
            {result.successfulCourses.length ? (
              <ul className="flex flex-wrap gap-1.5" aria-label="Successful courses">
                {result.successfulCourses.map((code) => (
                  <li key={code} className="max-w-full wrap-anywhere rounded-md border px-2 py-1 font-mono text-xs">{code}</li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted-foreground">No courses completed successfully.</p>}
            {result.coursesWithData.length > result.successfulCourses.length && (
              <p className="text-xs text-muted-foreground">View JSON to see responses from partially extracted courses.</p>
            )}
          </div>
        </TabsContent>
        <TabsContent value="errors" className="min-h-0 min-w-0 overflow-y-auto pr-1 [scrollbar-gutter:stable]">
          <ScrapeErrors id={result.id} expectedErrors={result.errorCount} />
        </TabsContent>
      </Tabs>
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
          delete detailTabs[id];
          return { resultId: current.resultId === id ? null : current.resultId, detailTabs };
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
  const visible = (results ?? []).filter((result) => {
    const statusMatches = view.status === 'all' || view.status === result.status
      || (view.status === 'successful' && result.status === 'completed' && result.errorCount === 0)
      || (view.status === 'with-errors' && (result.errorCount > 0 || result.status === 'failed'));
    const searchText = [sessionLabel(result), result.academicSession, statusLabels[result.status], formatDate(result.finishedAt),
      ...(result.requestedCourses ?? result.coursesWithData)].join(' ').toLowerCase();
    return statusMatches && matchesTime(result.finishedAt ?? result.startedAt, view.time) && (!query || searchText.includes(query));
  });
  const selected = visible.find((result) => result.id === preferences.resultId) ?? visible[0];
  const message = error ? 'Could not load extraction history.'
    : !results ? 'Loading extraction history…'
      : !selected ? (results.length ? 'No results match your search or filters.' : 'Saved extractions will appear here.') : '';

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 p-1">
      <div className="flex shrink-0">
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
      </div>
      {removeError && <p className="shrink-0 text-sm text-destructive" role="alert">{removeError}</p>}
      {message && <p className={cn('text-sm', error ? 'text-destructive' : 'text-muted-foreground')} role={error ? 'alert' : 'status'}>{message}</p>}
      {selected && !error && (
        <div className="grid min-h-0 min-w-0 flex-1 grid-rows-[minmax(0,1fr)_minmax(0,2fr)] gap-3 min-[600px]:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] min-[600px]:grid-rows-[minmax(0,1fr)]">
          <ul className="flex min-h-0 min-w-0 flex-col gap-2 overflow-y-auto overscroll-contain pr-1.5 [scrollbar-gutter:stable]" aria-label="Extraction results" tabIndex={0}>
            {visible.map((result) => {
              const label = sessionLabel(result);
              const date = result.finishedAt === null ? '' : ` from ${formatDate(result.finishedAt)}`;
              return (
                <li
                  key={result.id}
                  className={cn('grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-start rounded-lg border',
                    selected.id === result.id ? 'border-primary bg-accent' : 'hover:bg-muted')}
                >
                  <button
                    type="button"
                    aria-pressed={selected.id === result.id}
                    className="flex min-w-0 flex-col gap-1 rounded-l-lg p-2.5 pr-0 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    onClick={() => onUpdatePreferences({ resultId: result.id })}
                  >
                    <span className="wrap-anywhere text-sm font-medium">{label}</span>
                    <span className="text-xs text-muted-foreground">{formatDate(result.finishedAt)}</span>
                    <span className="text-xs text-muted-foreground">{result.successfulCourses.length} successful · <span className={cn(result.errorCount > 0 && 'text-destructive')}>{result.errorCount} {result.errorCount === 1 ? 'error' : 'errors'}</span></span>
                  </button>
                  <AlertDialog>
                    <ControlTip label="Remove this saved result">
                      <AlertDialogTrigger asChild>
                        <Button type="button" variant="ghost" size="icon-sm" className="m-1"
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
                </li>
              );
            })}
          </ul>
          <ResultDetails key={selected.id} result={selected} tab={preferences.detailTabs[selected.id] ?? 'successful'}
            onTabChange={(tab) => onUpdatePreferences((current) => ({ detailTabs: { ...current.detailTabs, [selected.id]: tab } }))} />
        </div>
      )}
    </div>
  );
}
