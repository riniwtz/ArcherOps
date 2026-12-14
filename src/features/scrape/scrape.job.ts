import { browser } from 'wxt/browser';
import { hasSession } from '@/lib/auth-check';
import { loadCourseList, refreshScrapeCache } from './scrape.cache';
import { parseAcademicSessionId, parseCourseCodes, readAcademicSessions } from './scrape.parser';
import {
  appendScrapeLogs, deleteScrapeResult, listScrapeResults, migrateLegacyScrapeResult, readScrapeLogs, readScrapeSummary, saveScrapeResult,
} from './scrape.results';
import { fetchCourseDetails, PortalRequestError } from './scrape.service';
import { academicSessionsStorage, scrapeJobStorage } from './scrape.storage';
import {
  isScrapeJobActive, isValidConcurrency, MAX_CONCURRENCY,
  type CourseRecords, type ScrapeActionResponse, type ScrapeJob, type ScrapeLog,
  type ScrapeResultStatus, type StartScrapeRequest, type StartScrapeResponse,
} from './scrape.types';

const PROGRESS_INTERVAL = 180;

type Run = {
  job: ScrapeJob;
  controller: AbortController;
  concurrency: number;
  startedAt: number;
  logs: ScrapeLog[];
  savedLogs: number;
  saved: Promise<void>;
  progressTimer?: ReturnType<typeof setTimeout>;
};

let activeRun: Run | undefined;
let startingRun = false;
let refreshingCache = false;
let removingResult = false;

function log(run: Run, message: string, level: ScrapeLog['level'] = 'info') {
  run.logs.push({ at: Date.now(), level, message });
  run.job.logCount = run.logs.length;
  if (level === 'error') run.job.errorCount++;
}

function publish(run: Run) {
  clearTimeout(run.progressTimer);
  run.progressTimer = undefined;
  // Publish the newest snapshot after its activity entries are readable in the popup.
  const saved = run.saved.then(async () => {
    const snapshot = structuredClone(run.job);
    const entries = run.logs.slice(run.savedLogs);
    await appendScrapeLogs(run.job.id, run.savedLogs, entries);
    run.savedLogs += entries.length;
    await scrapeJobStorage.setValue(snapshot);
  });
  run.saved = saved.catch(() => {});
  return saved;
}

function scheduleProgress(run: Run) {
  if (run.progressTimer !== undefined) return;
  run.progressTimer = setTimeout(() => {
    void publish(run).catch((error) => console.error('[ArcherOps] Could not save extraction progress:', error));
  }, PROGRESS_INTERVAL);
}

async function requireSession() {
  if (!(await hasSession())) throw new PortalRequestError('Sign in to ArchersHub and try again.');
}

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof PortalRequestError) return error.message;
  console.error('[ArcherOps] Scrape operation failed:', error);
  return fallback;
}

export async function restoreInterruptedScrape() {
  const job = await scrapeJobStorage.getValue();
  await migrateLegacyScrapeResult(job);
  if (!job || !isScrapeJobActive(job)) return;

  const existing = await readScrapeSummary(job.id);
  job.activeCourses = [];
  if (existing) {
    job.status = existing.status;
    job.hasResult = true;
  } else {
    const saved = await readScrapeLogs(job.id);
    const oldLogs = saved.length ? [] : job.logs ?? [];
    const finishedAt = Date.now();
    const interruption: ScrapeLog = {
      at: finishedAt,
      level: 'error',
      message: 'Extraction stopped when the extension background restarted. Start a new extraction to try again.',
    };
    await appendScrapeLogs(job.id, saved.length, [...oldLogs, interruption]);
    job.status = 'interrupted';
    job.errorCount = [...saved, ...oldLogs].filter((entry) => entry.level === 'error').length + 1;
    job.logCount = saved.length + oldLogs.length + 1;
    await saveScrapeResult({
      id: job.id,
      status: job.status,
      academicSession: job.academicSession ?? null,
      sessionName: job.sessionName ?? null,
      startedAt: job.startedAt ?? null,
      finishedAt,
      elapsedMs: job.startedAt === undefined ? null : Math.max(0, finishedAt - job.startedAt),
      errorCount: job.errorCount,
      successfulCourses: [],
      coursesWithData: [],
    }, {});
    job.hasResult = true;
  }
  delete job.logs;
  await scrapeJobStorage.setValue(job);
}

async function extractDetails(
  run: Run,
  academicSession: string,
  codes: string[],
  records: CourseRecords,
  results: Map<string, unknown[]>,
  successfulCourses: Set<string>,
) {
  const { job, controller } = run;
  const tasks: { code: string; id: number; index: number }[] = [];
  const remaining = new Map<string, number>();
  const failedCourses = new Set<string>();
  for (const code of codes) {
    const ids = Object.hasOwn(records, code) ? records[code] : undefined;
    if (!ids?.length) {
      log(run, `No course found for ${code} in this academic session.`, 'error');
      job.processedCourses++;
      continue;
    }

    remaining.set(code, ids.length);
    results.set(code, []);
    ids.forEach((id, index) => tasks.push({ code, id, index }));
  }

  job.status = 'extracting';
  let nextTask = 0;
  let fatal = false;
  const worker = async () => {
    while (!controller.signal.aborted && nextTask < tasks.length) {
      const { code, id, index } = tasks[nextTask++]!;
      if (!job.activeCourses.includes(code)) {
        job.activeCourses.push(code);
        log(run, `Course ${code}.`, 'extracting');
        scheduleProgress(run);
      }

      try {
        results.get(code)![index] = await fetchCourseDetails(academicSession, id, controller.signal);
      } catch (error) {
        if (controller.signal.aborted) return;
        failedCourses.add(code);
        log(run, `${code} (course ID ${id}): ${errorMessage(error, 'Request failed.')}`, 'error');
        if (error instanceof PortalRequestError && error.stopExtraction) {
          fatal = true;
          controller.abort();
          return;
        }
      }

      const pending = remaining.get(code)! - 1;
      remaining.set(code, pending);
      if (pending === 0) {
        job.activeCourses = job.activeCourses.filter((active) => active !== code);
        job.processedCourses++;
        const succeeded = !failedCourses.has(code);
        if (succeeded) successfulCourses.add(code);
        log(run, `Finished ${code}.`, succeeded ? 'success' : 'info');
      }
      scheduleProgress(run);
    }
  };

  await Promise.all(Array.from({ length: Math.min(run.concurrency, tasks.length) }, worker));
  return fatal;
}

async function runScrape(run: Run, academicSession: string, codes: string[]) {
  const { job, controller } = run;
  const results = new Map<string, unknown[]>();
  const successfulCourses = new Set<string>();
  const heartbeat = setInterval(() => void browser.runtime.getPlatformInfo().catch(() => {}), 20_000);

  try {
    let fatal = false;
    try {
      await requireSession();
      controller.signal.throwIfAborted();
      const { courses, fromCache } = await loadCourseList(academicSession, controller.signal);
      controller.signal.throwIfAborted();
      log(run, fromCache ? 'Loaded the cached course list.' : 'Refreshed the course list from ArchersHub.');
      fatal = await extractDetails(run, academicSession, codes, courses, results, successfulCourses);
    } catch (error) {
      if (job.status !== 'cancelling') {
        fatal = true;
        log(run, errorMessage(error, 'Extraction failed. Try again.'), 'error');
      }
    }

    const extracted: Record<string, unknown[]> = {};
    for (const [code, responses] of results) {
      // Compact unfinished request slots while keeping the course ID order.
      if (responses.length > 0) extracted[code] = responses.flat(0);
    }
    const coursesWithData = Object.keys(extracted);
    const finishedAt = Date.now();
    const elapsedMs = Math.round(performance.now() - run.startedAt);
    let status: ScrapeResultStatus = 'completed';
    if (job.status === 'cancelling') status = 'cancelled';
    else if (fatal || !coursesWithData.length) status = 'failed';

    job.activeCourses = [];
    job.status = 'saving';
    if (status !== 'completed') log(run, `Extraction ${status}.`);
    try {
      await publish(run);
      await saveScrapeResult({
        id: job.id,
        academicSession,
        sessionName: job.sessionName ?? null,
        status,
        startedAt: job.startedAt ?? null,
        finishedAt,
        elapsedMs,
        errorCount: job.errorCount,
        successfulCourses: codes.filter((code) => successfulCourses.has(code)),
        coursesWithData,
        requestedCourses: codes,
      }, extracted);
      job.hasResult = true;
      if (status === 'completed') log(run, 'Extraction finished.', job.errorCount ? 'info' : 'success');
    } catch (error) {
      status = 'failed';
      log(run, errorMessage(error, 'Could not save the extraction result.'), 'error');
    }
    job.status = status;
    await publish(run);
  } finally {
    clearInterval(heartbeat);
    clearTimeout(run.progressTimer);
    activeRun = undefined;
  }
}

export async function startScrape(request: StartScrapeRequest): Promise<StartScrapeResponse> {
  const { courses, selectedAcademicSession, concurrency } = request;
  const { codes, invalid } = parseCourseCodes(typeof courses === 'string' ? courses : '');
  if (!codes.length) return { error: 'Enter at least one course code.' };
  if (invalid.length) return { error: 'Enter one seven-character course code per line. Use letters and digits with optional internal dashes.' };
  const sessionId = parseAcademicSessionId(selectedAcademicSession);
  if (sessionId === null) return { error: 'Select a valid academic session.' };
  const academicSession = String(sessionId);
  if (!isValidConcurrency(concurrency)) return { error: `Enter 1–${MAX_CONCURRENCY} concurrent requests.` };
  if (activeRun || startingRun) return { error: 'An extraction is already starting or running.' };
  if (refreshingCache) return { error: 'Wait for the lists to finish refreshing.' };
  if (removingResult) return { error: 'Wait for the result to finish removing.' };

  startingRun = true;
  try {
    if (!request.confirmed) {
      const history = await listScrapeResults();
      const extracted = new Set(history.filter((result) => result.academicSession === academicSession)
        .flatMap((result) => result.coursesWithData));
      const previouslyExtracted = codes.filter((code) => extracted.has(code)).length;
      if (previouslyExtracted) return { previouslyExtracted };
    }

    const sessions = readAcademicSessions(await academicSessionsStorage.getValue());
    const sessionName = sessions.find((session) => String(session.ACADEMIC_SESSION_ID) === academicSession)?.ACADEMIC_SESSION_NAME;
    const run: Run = {
      job: {
        id: crypto.randomUUID(),
        academicSession,
        sessionName,
        startedAt: Date.now(),
        status: 'preparing',
        totalCourses: codes.length,
        processedCourses: 0,
        activeCourses: [],
        errorCount: 0,
        logCount: 0,
        hasResult: false,
      },
      controller: new AbortController(),
      concurrency,
      startedAt: performance.now(),
      logs: [],
      savedLogs: 0,
      saved: Promise.resolve(),
    };
    activeRun = run;
    log(run, `Started extraction for academic session ${academicSession} with up to ${concurrency} concurrent requests.`);
    await publish(run);
    void runScrape(run, academicSession, codes).catch((error) => {
      console.error('[ArcherOps] Could not save the final extraction status:', error);
    });
    return { ok: true };
  } catch (error) {
    activeRun = undefined;
    return { error: errorMessage(error, 'Could not start the extraction. Try again.') };
  } finally {
    startingRun = false;
  }
}

export async function cancelScrape(id: string): Promise<ScrapeActionResponse> {
  const run = activeRun;
  if (!run || run.job.id !== id || (run.job.status !== 'preparing' && run.job.status !== 'extracting')) return { ok: true };

  run.job.status = 'cancelling';
  log(run, 'Cancellation requested.');
  run.controller.abort();
  await publish(run);
  return { ok: true };
}

export async function removeScrapeResult(id: string): Promise<ScrapeActionResponse> {
  if (removingResult || startingRun || activeRun?.job.id === id) {
    return { error: 'Wait for the current operation to finish.' };
  }

  removingResult = true;
  try {
    await deleteScrapeResult(id);
    const latest = await scrapeJobStorage.getValue();
    if (latest?.id === id && !isScrapeJobActive(latest)) await scrapeJobStorage.setValue(null);
    return { ok: true };
  } catch (error) {
    return { error: errorMessage(error, 'Could not remove the extraction result. Try again.') };
  } finally {
    removingResult = false;
  }
}

export async function refreshScrapeLists(academicSession: string): Promise<ScrapeActionResponse> {
  if (activeRun || startingRun || refreshingCache) return { error: 'Wait for the current scrape operation to finish.' };

  refreshingCache = true;
  try {
    await requireSession();
    await refreshScrapeCache(academicSession);
    return { ok: true };
  } catch (error) {
    return { error: errorMessage(error, 'Could not refresh the lists. Try again.') };
  } finally {
    refreshingCache = false;
  }
}
