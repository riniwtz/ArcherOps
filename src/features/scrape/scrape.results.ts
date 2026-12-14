import { isScrapeJobActive, type ScrapeJob, type ScrapeLog, type ScrapeResultSummary } from './scrape.types';

type SavedResult = { id: string; json: string };

function sameResultData(left: string, right: string) {
  if (left === right) return true;
  const first = JSON.parse(left) as Record<string, unknown[]>;
  const second = JSON.parse(right) as Record<string, unknown[]>;
  const codes = Object.keys(first);
  return codes.length === Object.keys(second).length && codes.every((code) => Object.hasOwn(second, code)
    && JSON.stringify(first[code]) === JSON.stringify(second[code]));
}

async function transact<T>(
  stores: string[],
  mode: IDBTransactionMode,
  operation: (transaction: IDBTransaction) => IDBRequest<T> | void,
): Promise<T | undefined> {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('archer-scrape', 2);
    request.onupgradeneeded = () => {
      for (const name of ['results', 'summaries', 'activity']) {
        if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const transaction = database.transaction(stores, mode);
      try {
        const request = operation(transaction);
        transaction.oncomplete = () => resolve(request?.result);
        transaction.onabort = () => reject(transaction.error ?? request?.error);
      } catch (error) {
        transaction.abort();
        reject(error);
      }
    });
  } finally {
    database.close();
  }
}

async function writeResult(summary: ScrapeResultSummary, json: string, migrateLegacy = false) {
  const courses = summary.requestedCourses;
  const deduplicate = courses && (summary.status === 'failed' || (summary.status === 'completed' && summary.errorCount > 0));
  await transact(deduplicate ? ['results', 'summaries', 'activity'] : ['results', 'summaries'], 'readwrite', (transaction) => {
    const results = transaction.objectStore('results');
    const summaries = transaction.objectStore('summaries');
    if (deduplicate) {
      const requestedCourses = new Set(courses);
      const request = summaries.getAll();
      request.onsuccess = () => {
        for (const prior of request.result as ScrapeResultSummary[]) {
          if (prior.id === summary.id || prior.status !== summary.status || prior.academicSession !== summary.academicSession
            || (prior.status === 'completed' && prior.errorCount === 0)
            || prior.requestedCourses?.length !== courses.length
            || !prior.requestedCourses.every((code) => requestedCourses.has(code))) continue;

          const previous = results.get(prior.id);
          previous.onsuccess = () => {
            const saved = previous.result as SavedResult | undefined;
            if (!saved || !sameResultData(saved.json, json)) return;
            results.delete(prior.id);
            summaries.delete(prior.id);
            transaction.objectStore('activity').delete(scrapeLogRange(prior.id));
          };
        }
      };
    }
    results.put({ id: summary.id, json } satisfies SavedResult, summary.id);
    summaries.put(summary, summary.id);
    if (migrateLegacy) results.delete('latest');
  });
}

export function saveScrapeResult(summary: ScrapeResultSummary, results: Record<string, unknown[]>) {
  return writeResult(summary, JSON.stringify(results, null, 2));
}

export async function readScrapeResult(id: string): Promise<string | null> {
  const result = await transact<SavedResult>(['results'], 'readonly', (transaction) => transaction.objectStore('results').get(id));
  return result?.json ?? null;
}

export async function listScrapeResults(): Promise<ScrapeResultSummary[]> {
  const summaries = await transact<ScrapeResultSummary[]>(['summaries'], 'readonly', (transaction) => transaction.objectStore('summaries').getAll());
  return summaries?.sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0)) ?? [];
}

export function readScrapeSummary(id: string) {
  return transact<ScrapeResultSummary>(['summaries'], 'readonly', (transaction) => transaction.objectStore('summaries').get(id));
}

export async function deleteScrapeResult(id: string) {
  await transact(['results', 'summaries', 'activity'], 'readwrite', (transaction) => {
    transaction.objectStore('results').delete(id);
    transaction.objectStore('summaries').delete(id);
    transaction.objectStore('activity').delete(scrapeLogRange(id));
  });
}

export async function appendScrapeLogs(id: string, from: number, entries: ScrapeLog[]) {
  if (!entries.length) return;
  await transact(['activity'], 'readwrite', (transaction) => {
    const activity = transaction.objectStore('activity');
    entries.forEach((entry, index) => activity.put(entry, [id, from + index]));
  });
}

function scrapeLogRange(id: string, from = 0) {
  return IDBKeyRange.bound([id, from], [id, Number.MAX_SAFE_INTEGER]);
}

export async function readScrapeLogs(id: string, from = 0): Promise<ScrapeLog[]> {
  const logs = await transact<ScrapeLog[]>(['activity'], 'readonly', (transaction) => transaction.objectStore('activity').getAll(scrapeLogRange(id, from)));
  return logs ?? [];
}

export async function migrateLegacyScrapeResult(job: ScrapeJob | null) {
  const prior = await transact<SavedResult>(['results'], 'readonly', (transaction) => transaction.objectStore('results').get('latest'));
  if (!prior) return;

  const previousJob = job?.id === prior.id ? job : null;
  const logs = previousJob?.logs ?? [];
  const start = logs.find((entry) => /^Started extraction for academic session \d+\.$/.test(entry.message));
  const startedAt = start?.at ?? null;
  const finishedAt = logs.at(-1)?.at ?? null;
  const status = previousJob && !isScrapeJobActive(previousJob) ? previousJob.status : 'completed';
  const coursesWithData = Object.keys(JSON.parse(prior.json) as Record<string, unknown[]>);

  await appendScrapeLogs(prior.id, 0, logs);
  await writeResult({
    id: prior.id,
    status: status as ScrapeResultSummary['status'],
    academicSession: start?.message.match(/\d+/)?.[0] ?? null,
    sessionName: null,
    startedAt,
    finishedAt,
    elapsedMs: startedAt !== null && finishedAt !== null ? Math.max(0, finishedAt - startedAt) : null,
    errorCount: previousJob?.errorCount ?? logs.filter((entry) => entry.level === 'error').length,
    successfulCourses: coursesWithData,
    coursesWithData,
  }, prior.json, true);
}
