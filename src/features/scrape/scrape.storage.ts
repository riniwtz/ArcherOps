import { storage } from 'wxt/utils/storage';
import { DEFAULT_CONCURRENCY, type AcademicSessionsCache, type ScrapeJob } from './scrape.types';

export const academicSessionsStorage = storage.defineItem<AcademicSessionsCache>(
  'local:academic-session-list',
  { fallback: [] },
);

export const selectedSessionStorage = storage.defineItem('local:academic-session-selected-key', {
  fallback: '',
});

export const coursesInputStorage = storage.defineItem('local:courses-input', { fallback: '' });

export const scrapeConcurrencyStorage = storage.defineItem('local:scrape-concurrency', { fallback: DEFAULT_CONCURRENCY });

export const courseCacheVersionStorage = storage.defineItem('local:course-list-cache-version', { fallback: '' });

export const scrapeJobStorage = storage.defineItem<ScrapeJob>('local:scrape-job');

export const clearedScrapeLogsStorage = storage.defineItem<{ id: string; through: number; errors: number }>('local:scrape-log-clear');
