import { storage } from 'wxt/utils/storage';
import { fetchAcademicSessions, fetchCourseRecords } from './scrape.service';
import { academicSessionsStorage, courseCacheVersionStorage } from './scrape.storage';
import type { CourseRecords, FetchedAcademicSessions } from './scrape.types';

const SESSION_TTL = 60 * 60 * 1000;
const COURSE_LIST_TTL = 15 * 60 * 1000;

type CachedCourseList = {
  courses: CourseRecords;
  fetchedAt: number;
  version: string;
};

let sessionCacheWrite = Promise.resolve();

export async function hasFreshAcademicSessions() {
  const cached = await academicSessionsStorage.getValue();
  return !Array.isArray(cached) && Date.now() - cached.fetchedAt < SESSION_TTL;
}

export async function fetchSessionCache(): Promise<FetchedAcademicSessions> {
  const fetchedAt = Date.now();
  const sessions = await fetchAcademicSessions();
  return { sessions, fetchedAt };
}

export function saveSessionCache(cache: FetchedAcademicSessions) {
  // The background serializes writes from portal tabs and the manual refresh.
  const saved = sessionCacheWrite.then(async () => {
    const latest = await academicSessionsStorage.getValue();
    if (!Array.isArray(latest) && latest.fetchedAt > cache.fetchedAt) return latest.sessions;

    await academicSessionsStorage.setValue(cache);
    console.info('[ArcherOps] Refreshed academic sessions.');
    return cache.sessions;
  });
  sessionCacheWrite = saved.then(() => {}, () => {});
  return saved;
}

export async function loadCourseList(academicSession: string, signal?: AbortSignal) {
  const key = `local:courses-records-${academicSession}` as const;
  const [cached, version] = await Promise.all([
    storage.getItem<CachedCourseList>(key),
    courseCacheVersionStorage.getValue(),
  ]);
  signal?.throwIfAborted();

  if (cached?.courses && cached.version === version && Date.now() - cached.fetchedAt < COURSE_LIST_TTL) {
    return { courses: cached.courses, fromCache: true };
  }

  const courses = await fetchCourseRecords(academicSession, signal);
  signal?.throwIfAborted();
  await storage.setItem(key, { courses, version, fetchedAt: Date.now() } satisfies CachedCourseList);
  return { courses, fromCache: false };
}

export async function refreshScrapeCache(academicSession: string) {
  const sessions = await saveSessionCache(await fetchSessionCache());
  // A new version invalidates every term without downloading course lists the user may never open.
  await courseCacheVersionStorage.setValue(crypto.randomUUID());
  console.info('[ArcherOps] Invalidated cached course lists.');

  if (sessions.some((session) => String(session.ACADEMIC_SESSION_ID) === academicSession)) {
    await loadCourseList(academicSession);
    console.info(`[ArcherOps] Refreshed the course list for academic session ${academicSession}.`);
  }
}
