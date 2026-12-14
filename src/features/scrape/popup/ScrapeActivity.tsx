import { useEffect, useRef, useState } from 'react';
import { Download, Eraser } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ControlTip } from '@/components/ui/control-tip';
import { cn } from '@/lib/utils';
import { openScrapeExport } from '../scrape.export';
import { readScrapeLogs } from '../scrape.results';
import { clearedScrapeLogsStorage } from '../scrape.storage';
import type { ScrapeJob, ScrapeLog } from '../scrape.types';
import { ConfirmAction, type Confirmation } from './ConfirmAction';
import { HistoryControls } from './HistoryControls';
import { matchesTime, type LogView } from './scrape.preferences';

const logTimestamp = new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'medium' });
const logStatuses = {
  error: { label: 'Error', color: 'text-destructive' },
  extracting: { label: 'Extracting', color: 'text-warning' },
  success: { label: 'Success', color: 'text-success' },
};

function useScrapeActivity(id: string | undefined, from: number, revision?: number) {
  const loaded = useRef(from);
  const [entries, setEntries] = useState<ScrapeLog[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!id) return;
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

function ActivityList({ entries, label, compact = false }: { entries: ScrapeLog[]; label: string; compact?: boolean }) {
  return (
    <ol className="divide-y rounded-md border text-sm" aria-label={label}>
      {entries.map(({ at, level, message }, index) => {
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
  );
}

export function ScrapeErrors({ id, expectedErrors }: { id: string; expectedErrors: number }) {
  const activity = useScrapeActivity(id, 0);
  if (activity.error) return <p className="text-sm text-destructive" role="alert">Could not load extraction errors.</p>;
  if (!activity.entries) return <p className="text-sm text-muted-foreground" role="status">Loading errors…</p>;
  const errors = activity.entries.filter((entry) => entry.level === 'error');
  return (
    <div className="grid gap-2">
      {errors.length < expectedErrors && <p className="text-xs text-muted-foreground">Some errors from this older extraction are unavailable.</p>}
      {errors.length ? <ActivityList entries={errors} label="Extraction errors" compact />
        : <p className="text-sm text-muted-foreground">No errors recorded.</p>}
    </div>
  );
}

type LogsProps = {
  job: ScrapeJob | null | undefined;
  view: LogView;
  onViewChange: (view: LogView) => void;
};

export function ScrapeLogsTab({ job, view, onViewChange }: LogsProps) {
  const [cleared, setCleared] = useState<Awaited<ReturnType<typeof clearedScrapeLogsStorage.getValue>> | undefined>(undefined);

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
  return <CurrentLogs key={`${job?.id ?? 'none'}:${cutoff?.through ?? 0}`} through={cutoff?.through ?? 0}
    ready={cleared !== undefined} job={job} view={view} onViewChange={onViewChange} />;
}

function CurrentLogs({ job, view, onViewChange, through, ready }: LogsProps & { through: number; ready: boolean }) {
  const activity = useScrapeActivity(ready ? job?.id : undefined, through, job?.logCount);
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const logCount = job?.logCount ?? job?.logs?.length ?? 0;
  const entries = activity.entries?.length ? activity.entries : job?.logs?.slice(through) ?? [];
  const errorCount = entries.filter((entry) => entry.level === 'error').length;
  const query = view.query.trim().toLowerCase();
  const visible = entries.filter((entry) =>
    (view.status === 'all' || entry.level === view.status) && matchesTime(entry.at, view.time)
    && (!query || `${entry.level} ${entry.message} ${logTimestamp.format(entry.at)}`.toLowerCase().includes(query)));

  async function clearLogs() {
    if (!job || logCount <= through || !ready) return;
    setFeedback('');
    try {
      await clearedScrapeLogsStorage.setValue({ id: job.id, through: logCount, errors: job.errorCount });
    } catch {
      setFeedback('Could not clear the activity view. Try again.');
    }
  }

  async function saveLogs() {
    if (!job || !logCount) return;
    setSaving(true);
    setFeedback('');
    try {
      await openScrapeExport(job.id, 'activity');
    } catch {
      setFeedback('Could not open the log download. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 p-1" aria-label="Scrape logs">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <HistoryControls name="logs" placeholder="Search for a course or message" timeLabel="Logged date and time" view={view} onChange={onViewChange}
          statusOptions={[
            { value: 'all', label: 'All statuses' },
            { value: 'success', label: 'Success only' },
            { value: 'extracting', label: 'Extracting only' },
            { value: 'error', label: `Errors only (${errorCount})`, disabled: errorCount === 0 },
            { value: 'info', label: 'Information only' },
          ]} />
        <ControlTip label="Download every log line for this extraction">
          <Button size="sm" variant="outline" disabled={!logCount || saving} onClick={() => setConfirmation({
            title: 'Save all logs?', description: 'Download every log entry for this extraction, including entries hidden by filters or cleared from this view.',
            label: 'Save all logs', onConfirm: () => void saveLogs(),
          })}>
            <Download data-icon="inline-start" aria-hidden="true" /> Save all logs
          </Button>
        </ControlTip>
        <ControlTip label="Clear messages from this view">
          <Button size="sm" variant="outline" disabled={!ready || logCount <= through} onClick={() => setConfirmation({
            title: 'Clear logs from this view?',
            description: 'The current messages will be hidden. You can still download the full log or review it from the saved result.',
            label: 'Clear logs', destructive: true, onConfirm: () => void clearLogs(),
          })}>
            <Eraser data-icon="inline-start" aria-hidden="true" /> Clear logs
          </Button>
        </ControlTip>
      </div>
      {feedback && <p className="text-sm text-destructive" role="alert">{feedback}</p>}
      <div className="min-h-0 overflow-y-auto overscroll-contain [scrollbar-gutter:stable]" tabIndex={0}>
        {activity.error ? <p className="text-sm text-destructive" role="alert">Could not load extraction activity.</p>
          : !ready || job === undefined || (job && !activity.entries) ? <p className="text-sm text-muted-foreground" role="status">Loading activity…</p>
            : visible.length ? <ActivityList entries={visible} label="Extraction activity" />
              : <p className="text-sm text-muted-foreground">{entries.length ? 'No logs match your search or filters.'
                : through ? 'Activity cleared from this view.' : 'Run an extraction to see its activity here.'}</p>}
      </div>
      <ConfirmAction confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </section>
  );
}
