import { CircleAlert, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ControlTip } from '@/components/ui/control-tip';
import { Progress } from '@/components/ui/progress';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
import { isScrapeJobActive, type ScrapeJob } from '../scrape.types';

export const statusLabels: Record<ScrapeJob['status'], string> = {
  preparing: 'Preparing extraction…',
  extracting: 'Extraction in progress',
  cancelling: 'Cancelling extraction…',
  saving: 'Saving result…',
  completed: 'Extraction complete',
  cancelled: 'Extraction cancelled',
  failed: 'Extraction failed',
  interrupted: 'Extraction interrupted',
};

export function ScrapeJobStatus({ job, onCancel, cancelPending }: {
  job: ScrapeJob | null | undefined;
  onCancel: () => void;
  cancelPending: boolean;
}) {
  const running = isScrapeJobActive(job);
  const hasError = job?.status === 'failed' || job?.status === 'interrupted' || (!!job?.errorCount && !running);
  const label = job?.status === 'completed' && job.errorCount
    ? 'Extraction complete with errors'
    : job ? statusLabels[job.status] : job === undefined ? 'Loading extraction status…' : 'Ready to extract';
  const canCancel = job?.status === 'preparing' || job?.status === 'extracting';

  return (
    <section className={cn('flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md border px-3 py-2', hasError && 'border-destructive/40')} aria-label="Extraction status">
        <div className={cn('flex items-center gap-1.5 text-sm font-medium', hasError && 'text-destructive')} role="status">
          {running && <Spinner className="shrink-0" aria-hidden="true" />}
          {hasError && <CircleAlert className="size-4 shrink-0" aria-hidden="true" />}
          <span>{label}</span>
        </div>
        {job && (
          <>
            <Progress className="h-1.5 min-w-12 flex-1" value={job.totalCourses ? 100 * job.processedCourses / job.totalCourses : 0} aria-label="Courses processed" />
            <p className="text-xs tabular-nums text-muted-foreground">
              {job.processedCourses}/{job.totalCourses} processed · <span className={cn(job.errorCount > 0 && 'text-destructive')}>{job.errorCount} {job.errorCount === 1 ? 'error' : 'errors'}</span>
            </p>
          </>
        )}
        {running && (
          <ControlTip label="Stop the current extraction and save the data collected so far">
            <Button variant="outline" size="xs" disabled={!canCancel || cancelPending} onClick={onCancel}>
              <Square data-icon="inline-start" aria-hidden="true" /> Cancel
            </Button>
          </ControlTip>
        )}
        {job?.status === 'extracting' && job.activeCourses.length > 0 && (
          <p className="basis-full truncate font-mono text-xs text-muted-foreground" title={job.activeCourses.join(', ')}>
            Extracting {job.activeCourses.join(', ')}
          </p>
        )}
    </section>
  );
}
