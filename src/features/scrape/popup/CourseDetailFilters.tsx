import { useId, useMemo } from 'react';
import { ListFilter, Search } from 'lucide-react';
import { Popover } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { fieldLabel, hasCourseFilters, type CourseGroup } from './course-details';
import { DEFAULT_COURSE_FILTERS, type CourseExplorerState, type CourseFilters, type TimeFilter } from './scrape.preferences';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function CourseDetailFilters({ groups, state, onChange }: {
  groups: CourseGroup[];
  state: CourseExplorerState;
  onChange: (patch: Partial<CourseExplorerState>) => void;
}) {
  const id = useId();
  const { filters } = state;
  const { fields, days } = useMemo(() => {
    const fields = new Set<string>();
    const days = new Set<string>();
    for (const group of groups) for (const row of group.rows) {
      for (const field of row.fields.keys()) fields.add(field);
      for (const meeting of row.meetings) for (const day of meeting.days) days.add(day);
    }
    return { fields: [...fields].sort((a, b) => a.localeCompare(b)), days };
  }, [groups]);
  const filtering = hasCourseFilters(filters);
  const reversed = filters.start.mode === 'between' && !!filters.start.first && !!filters.start.last && filters.start.first > filters.start.last;

  function changeFilter(patch: Partial<CourseFilters>) {
    onChange({ filters: { ...filters, ...patch } });
  }

  function changeStart(patch: Partial<TimeFilter>) {
    changeFilter({ start: { ...filters.start, ...patch } });
  }

  return (
    <div className="flex min-w-0 shrink-0 items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input type="search" aria-label="Search course details" placeholder="Search courses, sections, or schedules" className="h-7 pl-7 text-xs"
          value={state.query} onChange={(event) => onChange({ query: event.target.value })} />
      </div>
      <Popover.Root>
        <Popover.Trigger asChild>
          <Button size="sm" variant={filtering ? 'secondary' : 'outline'} className="h-7 text-xs" aria-label="Filter course details">
            <ListFilter data-icon="inline-start" aria-hidden="true" /> Filter
            {filtering && <span className="size-1.5 rounded-full bg-primary" aria-label="Filters active" />}
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content align="end" sideOffset={6} collisionPadding={8} aria-label="Filter course details"
            className="z-[65] grid max-h-[var(--radix-popover-content-available-height)] w-[min(19rem,calc(100vw-1rem))] gap-2.5 overflow-y-auto rounded-lg border bg-popover p-3 text-xs text-popover-foreground shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Filter course details</h3>
              <Button size="xs" variant="ghost" onClick={() => onChange({ filters: DEFAULT_COURSE_FILTERS })} disabled={!filtering}>Clear filters</Button>
            </div>
            <div className="grid gap-1 [&_[data-slot=native-select-wrapper]]:w-full">
              <label htmlFor={`${id}-course`}>Course</label>
              <NativeSelect id={`${id}-course`} size="sm" value={filters.course} onChange={(event) => changeFilter({ course: event.target.value })}>
                <NativeSelectOption value="">All courses</NativeSelectOption>
                {groups.map(({ code }) => <NativeSelectOption key={code} value={code}>{code}</NativeSelectOption>)}
              </NativeSelect>
            </div>
            <div className="grid gap-1 [&_[data-slot=native-select-wrapper]]:w-full">
              <label htmlFor={`${id}-field`}>Field</label>
              <NativeSelect id={`${id}-field`} size="sm" value={filters.field} onChange={(event) => changeFilter({ field: event.target.value })}>
                <NativeSelectOption value="">Any field</NativeSelectOption>
                {fields.map((field) => <NativeSelectOption key={field} value={field}>{fieldLabel(field)}</NativeSelectOption>)}
              </NativeSelect>
              <label htmlFor={`${id}-value`} className="mt-1">Field value contains</label>
              <Input id={`${id}-value`} className="h-8" value={filters.value} placeholder="Enter a section, room, or other value"
                onChange={(event) => changeFilter({ value: event.target.value })} />
            </div>
            <div className="grid gap-1 [&_[data-slot=native-select-wrapper]]:w-full">
              <label htmlFor={`${id}-day`}>Meeting day</label>
              <NativeSelect id={`${id}-day`} size="sm" value={filters.day} onChange={(event) => changeFilter({ day: event.target.value })}>
                <NativeSelectOption value="">Any day</NativeSelectOption>
                {WEEKDAYS.filter((day) => days.has(day)).map((day) => <NativeSelectOption key={day} value={day}>{day}</NativeSelectOption>)}
              </NativeSelect>
            </div>
            <div className="grid gap-1 [&_[data-slot=native-select-wrapper]]:w-full">
              <label htmlFor={`${id}-start`}>Meeting start time</label>
              <NativeSelect id={`${id}-start`} size="sm" value={filters.start.mode} onChange={(event) => changeStart({ mode: event.target.value as TimeFilter['mode'] })}>
                <NativeSelectOption value="any">Any time</NativeSelectOption>
                <NativeSelectOption value="between">Between</NativeSelectOption>
                <NativeSelectOption value="after">After</NativeSelectOption>
                <NativeSelectOption value="before">Before</NativeSelectOption>
              </NativeSelect>
              {filters.start.mode !== 'any' && (
                <>
                  <label htmlFor={`${id}-first`}>{filters.start.mode === 'between' ? 'From' : 'Time'}</label>
                  <Input id={`${id}-first`} type="time" className="h-8" value={filters.start.first} onChange={(event) => changeStart({ first: event.target.value })} />
                </>
              )}
              {filters.start.mode === 'between' && (
                <>
                  <label htmlFor={`${id}-last`}>Through</label>
                  <Input id={`${id}-last`} type="time" className="h-8" min={filters.start.first || undefined} value={filters.start.last}
                    aria-invalid={reversed} onChange={(event) => changeStart({ last: event.target.value })} />
                  {reversed && <p className="text-destructive" role="alert">The end must be at or after the start.</p>}
                </>
              )}
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
