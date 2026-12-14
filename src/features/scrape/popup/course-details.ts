import type { CourseExplorerState, CourseFilters, TimeFilter } from './scrape.preferences';

export type CourseDetails = Record<string, unknown>;
type Meeting = { days: string[]; start: number | null };
export type CourseRow = { number: number; fields: Map<string, unknown>; meetings: Meeting[]; search: string };
export type CourseGroup = { code: string; rows: CourseRow[] };

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const DAY_CODES: Record<string, string> = {
  m: 'Monday', mon: 'Monday', t: 'Tuesday', tu: 'Tuesday', tue: 'Tuesday', w: 'Wednesday', wed: 'Wednesday',
  th: 'Thursday', thu: 'Thursday', thur: 'Thursday', f: 'Friday', fri: 'Friday', sa: 'Saturday', sat: 'Saturday', su: 'Sunday', sun: 'Sunday',
};
const DAY_KEYS = ['day', 'days', 'dayname', 'daycode', 'dayofweek', 'weekday', 'scheduleday', 'scheduledays', 'schedday', 'meetingday', 'classday'];
const START_KEYS = ['start', 'starttime', 'schedulestart', 'schedulestarttime', 'schedstarttime', 'timestart', 'from', 'timefrom', 'timein', 'begintime'];
const END_KEYS = ['end', 'endtime', 'scheduleend', 'scheduleendtime', 'schedendtime', 'timeend', 'to', 'timeto', 'timeout', 'finishtime'];
const RANGE_KEYS = ['time', 'timerange', 'scheduletime', 'schedtime', 'meetingtime', 'classtime'];
const ROOM_KEYS = ['room', 'roomname', 'roomcode', 'roomdesc', 'roomdescription', 'location', 'venue', 'classroom'];
const TIME_TEXT = String.raw`\d{1,2}(?:[:.]?\d{2})?(?::\d{2}(?:\.\d+)?)?(?:\s*[ap]\.?m\.?)?`;
const MEETING_TEXT = new RegExp(String.raw`^(.+?)[\s,;]+(${TIME_TEXT})\s*(?:[-–—]|\bto\b)\s*(${TIME_TEXT})(?:[\s,;]+(.+))?$`, 'i');

export function isRecord(value: unknown): value is CourseDetails {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function fieldLabel(field: string) {
  return field.replace(/([a-z\d])([A-Z])/g, '$1 $2').replaceAll('_', ' ');
}

function keyOf(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function isSchedule(field: string) {
  return /sched|timetable|meeting|classtime/i.test(field);
}

function dayNames(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(dayNames);
  if (typeof value !== 'string') return [];
  return value.toLowerCase().replaceAll('.', '').split(/[\s,;/&+]+/).flatMap((part) => {
    const day = DAYS.find((name) => name.toLowerCase() === part) ?? (Object.hasOwn(DAY_CODES, part) ? DAY_CODES[part] : undefined);
    if (day) return [day];
    // The portal may combine short day codes, for example MW or TTh.
    if (!/^(?:th|sa|su|[mtwf]){2,}$/.test(part)) return [];
    return (part.match(/th|sa|su|[mtwf]/g) ?? []).flatMap((code) => DAY_CODES[code] ?? []);
  });
}

function minutes(value: unknown) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const match = String(value).trim().match(/^(\d{1,2})(?:[:.]?(\d{2}))?(?::\d{2}(?:\.\d+)?)?\s*([ap]\.?m\.?)?$/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] ?? 0);
  const period = match[3]?.toLowerCase().replaceAll('.', '');
  if (minute > 59 || hour > 23 || (period && (hour < 1 || hour > 12))) return null;
  if (period) hour = (hour % 12) + (period === 'pm' ? 12 : 0);
  return hour * 60 + minute;
}

function timeRange(value: unknown) {
  if (typeof value !== 'string') return null;
  const [start, end, extra] = value.split(/\s*(?:[-–—]|\bto\b)\s*/i);
  return extra === undefined && start !== undefined && end !== undefined && minutes(start) !== null && minutes(end) !== null
    ? [start, end] as const : null;
}

function scheduleData(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(scheduleData);
  if (typeof value !== 'string') return value;
  const text = value.trim();
  if (text.startsWith('[') || text.startsWith('{')) {
    try {
      return scheduleData(JSON.parse(text));
    } catch {
      // A text schedule can also begin with a bracket.
    }
  }
  const lines = text.split(/<br\s*\/?>|\r?\n/i).filter((line) => line.trim());
  if (lines.length > 1) return lines.map(scheduleData);
  const line = lines[0]?.trim() ?? '';
  const cells = line.split(/\s*[|·]\s*|\t+/).map((cell) => cell.trim());
  const plainMeeting = line.match(MEETING_TEXT);
  return tupleMeeting(cells) ?? (plainMeeting ? tupleMeeting(plainMeeting.slice(1)) : null) ?? line;
}

function clock(value: unknown) {
  const time = minutes(value);
  if (time === null) return readable(value);
  const hour = Math.floor(time / 60);
  return `${hour % 12 || 12}:${String(time % 60).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

function meetingFields(record: CourseDetails) {
  const entries = Object.entries(record);
  const pick = (keys: string[]) => entries.find(([name]) => keys.includes(keyOf(name)));
  const rangeField = pick(RANGE_KEYS);
  return { entries, day: pick(DAY_KEYS), start: pick(START_KEYS), end: pick(END_KEYS), room: pick(ROOM_KEYS),
    rangeField, range: timeRange(rangeField?.[1]) };
}

function tupleMeeting(value: unknown[]) {
  const [day, start, end, room] = value;
  if (!dayNames(day).length) return null;
  const range = value.length <= 3 ? timeRange(start) : null;
  if (range) return { day, start: range[0], end: range[1], ...(end !== undefined && { room: end }) };
  return value.length >= 3 && value.length <= 4 && minutes(start) !== null && minutes(end) !== null
    ? { day, start, end, ...(room !== undefined && { room }) } : null;
}

function collectMeetings(value: unknown): Meeting[] {
  if (Array.isArray(value)) {
    const meeting = tupleMeeting(value);
    return meeting ? collectMeetings(meeting) : value.flatMap(collectMeetings);
  }
  if (!isRecord(value)) return [];
  const { day, start, end, range } = meetingFields(value);
  const days = dayNames(day?.[1]);
  const startTime = minutes(start?.[1] ?? range?.[0]);
  const meeting = days.length || (startTime !== null && (end || range)) ? [{ days, start: startTime }] : [];
  return [...meeting, ...Object.entries(value).flatMap(([field, entry]) => collectMeetings(isSchedule(field) ? scheduleData(entry) : entry))];
}

function scheduleText(value: unknown): string {
  if (Array.isArray(value)) {
    const meeting = tupleMeeting(value);
    return meeting ? scheduleText(meeting) : value.map(scheduleText).join('\n') || '—';
  }
  if (!isRecord(value)) return readable(value);
  const { entries, day, start, end, room, rangeField, range } = meetingFields(value);
  if (!day && !start && !end && !room && !range) return readable(value);
  const time = [start?.[1] ?? range?.[0], end?.[1] ?? range?.[1]].filter((part) => part !== undefined).map(clock).join('–');
  const days = dayNames(day?.[1]);
  const main = [day ? days.join(', ') || readable(day[1]) : '', time, room ? readable(room[1]) : ''].filter(Boolean).join(' · ');
  const used = new Set([day?.[0], start?.[0], end?.[0], room?.[0], range ? rangeField?.[0] : undefined]);
  return [main, ...entries.filter(([name]) => !used.has(name)).map(formatEntry)].filter(Boolean).join('\n');
}

function formatEntry([name, value]: [string, unknown]) {
  return `${fieldLabel(name)}: ${displayValue(name, value, true)}`;
}

function readable(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (Array.isArray(value)) return value.map(readable).join('\n') || '—';
  if (isRecord(value)) return Object.entries(value).map(formatEntry).join('\n') || '—';
  return String(value);
}

export function displayValue(field: string, value: unknown, formatted: boolean) {
  if (formatted) return isSchedule(field) ? scheduleText(scheduleData(value)) : readable(value);
  if (value === undefined || value === '') return '—';
  return typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value);
}

function fieldsFor(response: unknown) {
  if (isRecord(response) && Object.keys(response).length) return new Map(Object.entries(response));
  return new Map([['Response data', response]]);
}

export function buildCourseGroups(codes: string[], details: CourseDetails): CourseGroup[] {
  return codes.map((code) => {
    const saved = Object.hasOwn(details, code) ? details[code] : undefined;
    const responses = Array.isArray(saved) ? saved : saved === undefined ? [] : [saved];
    const records = responses.flatMap((response) => Array.isArray(response) && response.length > 0 && response.every(isRecord) ? response : [response]);
    return {
      code,
      rows: records.map((record, index) => {
        const fields = fieldsFor(record);
        return { number: index + 1, fields, meetings: collectMeetings(record),
          search: [code, JSON.stringify(record), ...[...fields].map(formatEntry)].join(' ').toLowerCase() };
      }),
    };
  });
}

export function hasCourseFilters(filters: CourseFilters) {
  return !!(filters.course || filters.field || filters.value || filters.day || filters.start.mode !== 'any');
}

function matchesStart(start: number | null, { mode, first, last }: TimeFilter) {
  if (mode === 'any') return true;
  if (start === null) return false;
  const from = minutes(first);
  const through = minutes(last);
  if (mode === 'after') return from === null || start > from;
  if (mode === 'before') return from === null || start < from;
  return (from === null || start >= from) && (through === null || start <= through);
}

export function filterCourseGroups(groups: CourseGroup[], { query, filters }: CourseExplorerState): CourseGroup[] {
  const term = query.trim().toLowerCase();
  const value = filters.value.trim().toLowerCase();
  const timeFilter = filters.start.mode !== 'any' && !!(filters.start.first || (filters.start.mode === 'between' && filters.start.last));
  const recordFilters = filters.field || value || filters.day || timeFilter;
  return groups.flatMap((group) => {
    if (filters.course && group.code !== filters.course) return [];
    const rows = group.rows.filter((row) => {
      if (term && !row.search.includes(term)) return false;
      if (filters.field && !row.fields.has(filters.field)) return false;
      if (value && ![...row.fields].some(([field, entry]) => (!filters.field || filters.field === field)
        && `${displayValue(field, entry, true)} ${displayValue(field, entry, false)}`.toLowerCase().includes(value))) return false;
      if (!filters.day && !timeFilter) return true;
      return row.meetings.some((meeting) => (!filters.day || meeting.days.includes(filters.day))
        && (!timeFilter || matchesStart(meeting.start, filters.start)));
    });
    if (!rows.length && (group.rows.length || recordFilters || !group.code.toLowerCase().includes(term))) return [];
    return [{ ...group, rows }];
  });
}
