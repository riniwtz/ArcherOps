export type AcademicSessionType = {
  ACADEMIC_SESSION_ID: number;
  ACADEMIC_SESSION_NAME: string;
  IS_CURRENT_SESSION: boolean;
}

export type FetchedAcademicSessions = {
  sessions: AcademicSessionType[];
  fetchedAt: number;
};

export type AcademicSessionsCache = AcademicSessionType[] | FetchedAcademicSessions;

export type CourseRecords = Record<string, number[]>;

export const DEFAULT_CONCURRENCY = 4;
export const MAX_CONCURRENCY = 12;

export function isValidConcurrency(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= MAX_CONCURRENCY;
}

export type ScrapeLog = { at: number; level: 'info' | 'extracting' | 'success' | 'error'; message: string };

export type ScrapeResultStatus = 'completed' | 'cancelled' | 'failed' | 'interrupted';

export type ScrapeResultSummary = {
  id: string;
  status: ScrapeResultStatus;
  academicSession: string | null;
  sessionName: string | null;
  startedAt: number | null;
  finishedAt: number | null;
  elapsedMs: number | null;
  errorCount: number;
  successfulCourses: string[];
  coursesWithData: string[];
  requestedCourses?: string[];
};

export type ScrapeJob = {
  id: string;
  status: 'preparing' | 'extracting' | 'cancelling' | 'saving' | ScrapeResultStatus;
  totalCourses: number;
  processedCourses: number;
  activeCourses: string[];
  errorCount: number;
  hasResult: boolean;
  academicSession?: string;
  sessionName?: string;
  startedAt?: number;
  logCount?: number;
  logs?: ScrapeLog[];
};

export function isScrapeJobActive(job: ScrapeJob | null | undefined): boolean {
  return job?.status === 'preparing' || job?.status === 'extracting' || job?.status === 'cancelling' || job?.status === 'saving';
}

export type StartScrapeRequest = {
  type: 'START_SCRAPE';
  courses: string;
  selectedAcademicSession: string | number;
  concurrency: number;
  confirmed?: boolean;
};

export type ScrapeMessage =
  | { type: 'CHECK_SESSION' }
  | { type: 'SAVE_ACADEMIC_SESSIONS'; cache: FetchedAcademicSessions }
  | { type: 'GET_SCRAPE_JOB' }
  | StartScrapeRequest
  | { type: 'CANCEL_SCRAPE'; id: string }
  | { type: 'REMOVE_SCRAPE_RESULT'; id: string }
  | { type: 'REFRESH_SCRAPE_CACHE'; selectedAcademicSession: string };

export type ScrapeActionResponse = { ok: true } | { error: string };
export type StartScrapeResponse = ScrapeActionResponse | { previouslyExtracted: number };
