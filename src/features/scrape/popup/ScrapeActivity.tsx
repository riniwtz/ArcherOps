import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { readScrapeLogs } from '../scrape.results';
import { clearedScrapeLogsStorage } from '../scrape.storage';
import type { ScrapeJob, ScrapeLog } from '../scrape.types';

const logTimestamp = new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'medium' });
const logStatuses = {
  error: { label: 'Error', color: 'text-destructive' },
  extracting: { label: 'Extracting', color: 'text-warning' },
  success: { label: 'Success', color: 'text-success' },
};

function useScrapeActivity(id: string, from: number, revision?: number) {
  const loaded = useRef(from);
  const [entries, setEntries] = useState<ScrapeLog[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    void readScrapeLogs(id, loaded.current).then((next) => {
      if (!active) return;
      loaded.current += next.length;
      setEntries((entries) => [...(entries ?? []), ...next]);
      setError(false);
    }, () => {
      if (active) setError(true);
    });
    return () => { active = false; };
  }, [id, revision]);
  return { entries, error };
}

export function ScrapeActivity({ id, revision, errorsOnly, legacyLogs, expectedErrors, from = 0, compact = false }: {
  id: string;
  revision?: number;
  errorsOnly: boolean;
  legacyLogs?: ScrapeLog[];
  expectedErrors?: number;
  from?: number;
  compact?: boolean;
}) {
  const activity = useScrapeActivity(id, from, revision);
  if (activity.error) return <p className="text-sm text-destructive" role="alert">Could not load extraction activity.</p>;
  if (!activity.entries) return <p className="text-sm text-muted-foreground" role="status">Loading activity…</p>;

  const entries = activity.entries.length ? activity.entries : legacyLogs?.slice(from) ?? [];
  const visible = errorsOnly ? entries.filter((entry) => entry.level === 'error') : entries;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {errorsOnly && expectedErrors !== undefined && visible.length < expectedErrors && (
        <p className="text-xs text-muted-foreground">Some errors from this older extraction are unavailable.</p>
      )}
      {visible.length ? (
        <ol className="divide-y rounded-md border text-sm" aria-label={errorsOnly ? 'Extraction errors' : 'Extraction activity'}>
          {visible.map(({ at, level, message }, index) => {
            const timestamp = new Date(at);
            const status = level === 'info' ? null : logStatuses[level];
            return (
              <li key={`${at}-${index}`} className={cn('grid items-start gap-x-1.5 px-2 py-1',
                compact ? 'grid-cols-[minmax(0,4.5rem)_minmax(0,1fr)]' : 'grid-cols-[minmax(0,min(32%,10rem))_minmax(0,1fr)]')}>
                <time className="min-w-0 wrap-anywhere text-xs leading-tight tabular-nums text-muted-foreground" dateTime={timestamp.toISOString()}>
                  {logTimestamp.format(timestamp)}
                </time>
                <span className="min-w-0 wrap-anywhere leading-snug">
                  {status && <span className={cn('font-medium', status.color)}>{status.label} · </span>}
                  {message}
                </span>
              </li>
            );
          })}
        </ol>
      ) : <p className="text-sm text-muted-foreground">{errorsOnly ? 'No errors recorded.' : 'No activity recorded yet.'}</p>}
    </div>
  );
}

export function ScrapeLogsTab({ job }: { job: ScrapeJob | null | undefined }) {
  const [errorsOnly, setErrorsOnly] = useState(false);
  const [cleared, setCleared] = useState<Awaited<ReturnType<typeof clearedScrapeLogsStorage.getValue>> | undefined>(undefined);
  const [clearError, setClearError] = useState('');

  useEffect(() => {
    let active = true;
    let updated = false;
    const unwatch = clearedScrapeLogsStorage.watch((value) => {
      updated = true;
      setCleared(value);
    });
    void clearedScrapeLogsStorage.getValue().catch(() => null).then((value) => {
      if (active && !updated) setCleared(value);
    });
    return () => {
      active = false;
      unwatch();
    };
  }, []);

  const cutoff = cleared?.id === job?.id ? cleared : null;
  const through = cutoff?.through ?? 0;
  const logCount = job?.logCount ?? job?.logs?.length ?? 0;
  const errorCount = Math.max(0, (job?.errorCount ?? 0) - (cutoff?.errors ?? 0));

  async function clearLogs() {
    if (!job || logCount <= through || cleared === undefined) return;
    setClearError('');
    try {
      await clearedScrapeLogsStorage.setValue({ id: job.id, through: logCount, errors: job.errorCount });
    } catch {
      setClearError('Could not clear the activity view. Try again.');
    }
  }

  return (
    <section className="flex min-w-0 flex-col gap-3 p-1" aria-label="Scrape logs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">Extraction activity</h2>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={errorsOnly ? 'secondary' : 'outline'} aria-pressed={errorsOnly} onClick={() => setErrorsOnly(!errorsOnly)}>
            Errors only{job ? ` (${errorCount})` : ''}
          </Button>
          <Button size="sm" variant="outline" disabled={cleared === undefined || logCount <= through} onClick={() => void clearLogs()}>
            Clear logs
          </Button>
        </div>
      </div>
      {clearError && <p className="text-sm text-destructive" role="alert">{clearError}</p>}
      {through > 0 && <p className="text-xs text-muted-foreground">Activity cleared from this view. Full logs are available in Results.</p>}
      {job && cleared !== undefined ? (
        <ScrapeActivity key={`${job.id}:${through}`} id={job.id} from={through} revision={job.logCount} errorsOnly={errorsOnly} legacyLogs={job.logs} />
      ) : <p className="text-sm text-muted-foreground">{job === undefined || cleared === undefined ? 'Loading extraction status…' : 'Run an extraction to see its activity here.'}</p>}
    </section>
  );
}
