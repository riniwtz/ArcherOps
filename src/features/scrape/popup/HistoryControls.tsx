import { useId } from 'react';
import { ListFilter, Search } from 'lucide-react';
import { Popover } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { ControlTip } from '@/components/ui/control-tip';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { defaultHistoryView, type HistoryView, type TimeFilter } from './scrape.preferences';

export function HistoryControls<Status extends string>({
  name, placeholder, timeLabel, statusOptions, view, onChange,
}: {
  name: string;
  placeholder: string;
  timeLabel: string;
  statusOptions: { value: Status | 'all'; label: string; disabled?: boolean }[];
  view: HistoryView<Status>;
  onChange: (view: HistoryView<Status>) => void;
}) {
  const id = useId();
  const filtering = view.status !== 'all' || view.time.mode !== 'any';
  const reversed = view.time.mode === 'between' && view.time.last && view.time.first > view.time.last;

  function changeTime(patch: Partial<TimeFilter>) {
    onChange({ ...view, time: { ...view.time, ...patch } });
  }

  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input type="search" className="h-8 pl-8" aria-label={`Search ${name}`} placeholder={placeholder}
          value={view.query} onChange={(event) => onChange({ ...view, query: event.target.value })} />
      </div>
      <Popover.Root>
        <ControlTip label={`Filter ${name} by status or date and time`}>
          <Popover.Trigger asChild>
            <Button type="button" size="sm" variant={filtering ? 'secondary' : 'outline'} aria-label={`Filter ${name}`}>
              <ListFilter data-icon="inline-start" aria-hidden="true" />
              Filter{filtering && <span className="size-1.5 rounded-full bg-primary" aria-label="Filters active" />}
            </Button>
          </Popover.Trigger>
        </ControlTip>
        <Popover.Portal>
          <Popover.Content aria-label={`Filter ${name}`} align="end" sideOffset={6} collisionPadding={10}
            className="z-[60] grid max-h-[var(--radix-popover-content-available-height)] w-[min(19rem,calc(100vw-1.25rem))] gap-3 overflow-y-auto rounded-lg border bg-popover p-3 text-sm text-popover-foreground shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">Filter {name}</h2>
              <Button size="xs" variant="ghost" disabled={!filtering} onClick={() => onChange({ ...defaultHistoryView<Status>(), query: view.query })}>
                Clear filters
              </Button>
            </div>
            <div className="grid gap-1.5">
              <label htmlFor={`${id}-status`}>Status</label>
              <NativeSelect id={`${id}-status`} value={view.status} onChange={(event) => onChange({ ...view, status: event.target.value as Status | 'all' })}>
                {statusOptions.map(({ value, label, disabled }) => <NativeSelectOption key={value} value={value} disabled={disabled}>{label}</NativeSelectOption>)}
              </NativeSelect>
            </div>
            <div className="grid gap-1.5">
              <label htmlFor={`${id}-time`}>{timeLabel}</label>
              <NativeSelect id={`${id}-time`} value={view.time.mode} onChange={(event) => changeTime({ mode: event.target.value as TimeFilter['mode'] })}>
                <NativeSelectOption value="any">Any date and time</NativeSelectOption>
                <NativeSelectOption value="between">Between</NativeSelectOption>
                <NativeSelectOption value="after">After</NativeSelectOption>
                <NativeSelectOption value="before">Before</NativeSelectOption>
              </NativeSelect>
            </div>
            {view.time.mode !== 'any' && (
              <div className="grid gap-1.5">
                <label htmlFor={`${id}-first`}>{view.time.mode === 'between' ? 'Start date and time' : 'Date and time'}</label>
                <Input id={`${id}-first`} type="datetime-local" value={view.time.first} onChange={(event) => changeTime({ first: event.target.value })} />
              </div>
            )}
            {view.time.mode === 'between' && (
              <div className="grid gap-1.5">
                <label htmlFor={`${id}-last`}>End date and time</label>
                <Input id={`${id}-last`} type="datetime-local" min={view.time.first || undefined} value={view.time.last} aria-invalid={!!reversed}
                  onChange={(event) => changeTime({ last: event.target.value })} />
                {reversed && <p className="text-xs text-destructive" role="alert">The end must be at or after the start.</p>}
              </div>
            )}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
