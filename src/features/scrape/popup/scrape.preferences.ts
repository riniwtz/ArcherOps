import { storage } from 'wxt/utils/storage';
import type { ScrapeLog, ScrapeResultStatus } from '../scrape.types';

export type TimeFilter = {
  mode: 'any' | 'between' | 'after' | 'before';
  first: string;
  last: string;
};

export type HistoryView<Status extends string> = {
  query: string;
  status: Status | 'all';
  time: TimeFilter;
};

export type LogView = HistoryView<ScrapeLog['level']>;
export type ResultView = HistoryView<ScrapeResultStatus | 'successful' | 'with-errors'>;
export type DetailTab = 'successful' | 'errors';
export type CourseView = 'grid' | 'list' | 'table';

export type CourseFilters = {
  course: string;
  field: string;
  value: string;
  day: string;
  start: TimeFilter;
};

export type CourseExplorerState = {
  formatted: boolean;
  query: string;
  filters: CourseFilters;
  expanded: string[];
};

export const DEFAULT_COURSE_FILTERS: CourseFilters = {
  course: '', field: '', value: '', day: '', start: { mode: 'any', first: '', last: '' },
};

export const DEFAULT_COURSE_EXPLORER: CourseExplorerState = {
  formatted: true, query: '', filters: DEFAULT_COURSE_FILTERS, expanded: [],
};

export function defaultHistoryView<Status extends string>(): HistoryView<Status> {
  return { query: '', status: 'all', time: { mode: 'any', first: '', last: '' } };
}

export type PopupPreferences = {
  tab: 'extraction' | 'logs' | 'results';
  logs: LogView;
  results: ResultView;
  resultId: string | null;
  detailTabs: Record<string, DetailTab>;
  courseViews?: Record<string, CourseView>;
  courseExplorer?: Record<string, CourseExplorerState>;
  resultListWidth?: number;
  expandedResultListWidth?: number;
  expandedResults?: string[];
  dismissedJobId: string | null;
};

export type UpdatePopupPreferences = (patch: Partial<PopupPreferences> | ((current: PopupPreferences) => Partial<PopupPreferences>)) => void;

export const popupPreferencesStorage = storage.defineItem<PopupPreferences>('local:scrape-popup-preferences', {
  fallback: {
    tab: 'extraction', logs: defaultHistoryView(), results: defaultHistoryView(),
    resultId: null, detailTabs: {}, dismissedJobId: null,
  },
});

export function matchesTime(at: number | null, { mode, first, last }: TimeFilter) {
  if (mode === 'any' || !first) return true;
  if (at === null) return false;
  const start = Date.parse(first);
  if (mode === 'after') return at > start;
  if (mode === 'before') return at < start;
  return at >= start && (!last || at <= Date.parse(last));
}
