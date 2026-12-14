import { Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
  const label = job?.status === 'completed' && job.errorCount
    ? 'Extraction complete with errors'
    : job ? statusLabels[job.status] : job === undefined ? 'Loading extraction status…' : 'Ready to extract';
  const canCancel = job?.status === 'preparing' || job?.status === 'extracting';

  return (
    <section className="grid min-w-0 gap-1 rounded-md border p-3" aria-label="Extraction status">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 text-sm font-medium" role="status">
          {running && <Spinner className="shrink-0" aria-hidden="true" />}
          <span className="truncate">{label}</span>
        </div>
        <Button
          variant="outline"
          size="sm"
          className={cn('shrink-0', !running && 'invisible')}
          disabled={!canCancel || cancelPending}
          onClick={onCancel}
        >
          <Square data-icon="inline-start" aria-hidden="true" />
          Cancel
        </Button>
      </div>
      <div className="flex h-7 min-w-0 items-start gap-2 overflow-x-auto overflow-y-hidden whitespace-nowrap text-xs text-muted-foreground" aria-label="Courses being extracted">
        {job?.status === 'extracting' && job.activeCourses.map((code) => (
          <span key={code} className="shrink-0 rounded border px-2 py-0.5">Extracting {code}</span>
        ))}
      </div>
      <Progress value={job?.totalCourses ? 100 * job.processedCourses / job.totalCourses : 0} aria-label="Courses processed" />
      <p className="min-h-4 truncate text-xs text-muted-foreground">
        {job && `${job.processedCourses} of ${job.totalCourses} courses processed · ${job.errorCount} ${job.errorCount === 1 ? 'error' : 'errors'}`}
      </p>
    </section>
  );
}
