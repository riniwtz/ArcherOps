import type { AcademicSessionsCache, AcademicSessionType, CourseRecords } from './scrape.types';

export function isCourseCode(code: string) {
  const trimmed = code.trim();
  return trimmed.length === 7 && /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/i.test(trimmed);
}

export function parseCourseCodes(input: string) {
  const lines = input.split(/\r\n?|\n/).map((code) => code.trim()).filter(Boolean);
  const codes = [...new Set(lines.map((code) => code.toUpperCase()))];
  return { codes, invalid: lines.filter((code) => !isCourseCode(code)) };
}

export function parseAcademicSessionId(value: unknown): number | null {
  const id = typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value.trim()) : value;
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function readAcademicSessions(cache: AcademicSessionsCache): AcademicSessionType[] {
  return parseAcademicSessions(Array.isArray(cache) ? cache : cache?.sessions);
}

export function parseAcademicSessions(value: unknown): AcademicSessionType[] {
  if (!Array.isArray(value)) return [];

  const sessions = new Map<number, AcademicSessionType>();
  for (const row of value as unknown[]) {
    if (typeof row !== 'object' || row === null) continue;

    const session = row as Record<string, unknown>;
    const id = parseAcademicSessionId(session.ACADEMIC_SESSION_ID);
    const name = session.ACADEMIC_SESSION_NAME;
    if (id === null) continue;
    if (typeof name !== 'string' || !name.trim()) continue;

    sessions.set(id, {
      ACADEMIC_SESSION_ID: id,
      ACADEMIC_SESSION_NAME: name.trim(),
      IS_CURRENT_SESSION: session.IS_CURRENT_SESSION === true || session.IS_CURRENT_SESSION === 1,
    });
  }

  return [...sessions.values()];
}

export function buildCourseIdRecord(courses: unknown[]): CourseRecords {
  const records = new Map<string, Set<number>>();
  for (const row of courses) {
    if (typeof row !== 'object' || row === null) continue;

    const { COURSE_NAME: name, COURSE_CREATION_ID: rawId } = row as Record<string, unknown>;
    if (typeof name !== 'string') continue;

    const code = name.split(' - ')[0]?.trim().toUpperCase();
    const id = typeof rawId === 'string' && /^\d+$/.test(rawId) ? Number(rawId) : rawId;
    if (!code || typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0) continue;

    const ids = records.get(code) ?? new Set<number>();
    ids.add(id);
    records.set(code, ids);
  }

  return Object.fromEntries([...records].map(([code, ids]) => [code, [...ids]]));
}
