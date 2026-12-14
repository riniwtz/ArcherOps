import axios from 'axios';
import { buildCourseIdRecord, parseAcademicSessions } from './scrape.parser';

const COURSE_FINDER = 'https://archershub.dlsu.edu.ph/CourseFinder';
const MANILA_CAMPUS_NO = '7';

export class PortalRequestError extends Error {
  constructor(message: string, readonly stopExtraction = false) {
    super(message);
  }
}

async function postForm<T>(action: string, payload: Record<string, string> = {}, signal?: AbortSignal): Promise<T> {
  try {
    const { data } = await axios.post<T>(`${COURSE_FINDER}/${action}/`, new URLSearchParams(payload), {
      headers: {
        Accept: '*/*',
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'X-Requested-With': 'XMLHttpRequest',
      },
      signal,
      timeout: 20_000,
      withCredentials: true,
    });

    if (typeof data === 'string' && /^\s*(?:<!doctype\s+html\b|<html[\s>])/i.test(data)) {
      throw new PortalRequestError('ArchersHub returned a web page. Check your sign-in and try again.', true);
    }
    return data;
  } catch (error) {
    if (signal?.aborted || error instanceof PortalRequestError) throw error;
    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      if (status === 401 || status === 403) {
        throw new PortalRequestError('Your ArchersHub session may have expired. Sign in and try again.', true);
      }
      if (status === 429) {
        throw new PortalRequestError('ArchersHub is limiting requests. Wait a moment and try again.', true);
      }
      if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
        throw new PortalRequestError('ArchersHub did not respond in time.');
      }
      if (status) throw new PortalRequestError(`ArchersHub returned HTTP ${status}.`);
    }
    throw new PortalRequestError('Could not reach ArchersHub. Check your connection and try again.');
  }
}

export async function fetchAcademicSessions() {
  const data = await postForm<{ SessionDrp?: unknown }>('GetAllDropDownList');
  const sessions = parseAcademicSessions(data?.SessionDrp);
  if (!sessions.length) throw new PortalRequestError('ArchersHub returned no academic sessions.');
  return sessions;
}

export async function fetchCourseRecords(academicSession: string, signal?: AbortSignal) {
  const data = await postForm<{ CourseDrp?: unknown }>('GetCourseList', {
    Campusno: MANILA_CAMPUS_NO,
    AcademicSession: academicSession,
  }, signal);
  if (!Array.isArray(data?.CourseDrp)) throw new PortalRequestError('ArchersHub returned an invalid course list.');

  const courses = buildCourseIdRecord(data.CourseDrp);
  if (data.CourseDrp.length && !Object.keys(courses).length) {
    throw new PortalRequestError('ArchersHub returned no readable course records.');
  }
  return courses;
}

export function fetchCourseDetails(academicSession: string, id: number, signal: AbortSignal) {
  return postForm<unknown>('GetCFData', {
    Campusno: MANILA_CAMPUS_NO,
    AcademicSession: academicSession,
    Courseid: String(id),
  }, signal);
}
