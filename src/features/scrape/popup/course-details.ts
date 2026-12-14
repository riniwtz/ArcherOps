import type { CourseExplorerState, CourseFilters, TimeFilter } from './scrape.preferences';

export type CourseDetails = Record<string, unknown>;
type Meeting = { days: string[]; start: number | null };
export type CourseRow = { number: number; fields: Map<string, unknown>; meetings: Meeting[]; search: string; valueSearch: Map<string, string> };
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

// A portal meeting must never consume another meeting's separator or day.
const PORTAL_MEETING = new RegExp(String.raw`^\s*([^\[\]|:\r\n]+?)\s*[-–—]\s*(${TIME_TEXT})\s*[-–—]\s*(${TIME_TEXT})\s*(?::\s*([^|\r\n]*))?\s*$`, 'i');

function cleanLocation(value: string) {
  return value.trim()
    .replace(/^\((.*)\)$/, '$1')
    .replace(/^[\s\[]+|[\s\]]+$/g, '')
    .replace(/^\s*:\s*/, '')
    .replace(/^\s*room\s*[-:]\s*/i, '')
    .trim();
}

function parsePortalMeeting(text: string) {
  const match = text.replace(/^[\s\[]+|[\s\]]+$/g, '').match(PORTAL_MEETING);
  if (!match || !dayNames(match[1]).length || minutes(match[2]) === null || minutes(match[3]) === null) return null;
  const room = cleanLocation(match[4] ?? '');
  return { day: match[1], start: match[2], end: match[3], ...(room && { room }) };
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
  // Split BEFORE trying to parse any individual meeting. A malformed or
  // unknown segment must not be absorbed into a neighbouring room or day.
  const lines = text.split(/<br\s*\/?>|\r?\n/i).filter((line) => line.trim());
  if (lines.length > 1) return lines.map(scheduleData);
  const line = lines[0]?.trim() ?? '';
  const segments = line.split(/\s*\\?\|\s*/).map((segment) => segment.trim()).filter(Boolean);
  if (segments.length > 1) {
    const parsed = segments.map(parsePortalMeeting);
    if (parsed.some((meeting) => meeting !== null)) {
      return parsed.map((meeting, index) => meeting ?? segments[index]);
    }
    // Retain support for pipe-separated tuples, such as Mon | 9:00 | 10:00.
    return tupleMeeting(segments) ?? line;
  }
  const single = segments[0] ?? line;
  const portalMeeting = parsePortalMeeting(single);
  if (portalMeeting) return portalMeeting;
  const cells = single.split(/\s*·\s*|\t+/).map((cell) => cell.trim());
  const plainMeeting = single.match(MEETING_TEXT);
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
  const entries: { days: string[]; start: number; end: number; room: string }[] = [];
  const fallback: string[] = [];
  function visit(item: unknown) {
    if (Array.isArray(item)) {
      const tuple = tupleMeeting(item);
      if (tuple) visit(tuple); else item.forEach(visit);
      return;
    }
    if (!isRecord(item)) { fallback.push(readable(item)); return; }
    const { entries: fields, day, start, end, room, rangeField, range } = meetingFields(item);
    const days = dayNames(day?.[1]);
    const from = minutes(start?.[1] ?? range?.[0]);
    const to = minutes(end?.[1] ?? range?.[1]);
    if (!days.length || from === null || to === null) { fallback.push(readable(item)); return; }
    const location = room ? cleanLocation(readable(room[1])) : '';
    entries.push({ days, start: from, end: to, room: location });
    const used = new Set([day?.[0], start?.[0], end?.[0], room?.[0], range ? rangeField?.[0] : undefined]);
    fallback.push(...fields.filter(([name]) => !used.has(name)).map(formatEntry));
  }
  visit(value);
  const grouped = new Map<string, typeof entries[number]>();
  for (const entry of entries) {
    const key = JSON.stringify([entry.start, entry.end, entry.room]);
    const previous = grouped.get(key);
    if (previous) previous.days.push(...entry.days); else grouped.set(key, entry);
  }
  const sorted = [...grouped.values()].map((entry) => ({ ...entry, days: DAYS.filter((day) => entry.days.includes(day)) }))
    .sort((a, b) =>
      DAYS.indexOf(a.days[0] ?? '') - DAYS.indexOf(b.days[0] ?? '') ||
      a.start - b.start ||
      a.end - b.end ||
      a.room.localeCompare(b.room)
    );
  const lines = sorted.map(({ days, start, end, room }) => {
    const from = clock(`${Math.floor(start / 60)}:${String(start % 60).padStart(2, '0')}`);
    const to = clock(`${Math.floor(end / 60)}:${String(end % 60).padStart(2, '0')}`);
    const shortFrom = from.slice(-2) === to.slice(-2) ? from.slice(0, -3) : from;
    return `${days.map((day) => day.slice(0, 3)).join('/')} · ${shortFrom} – ${to}${room && room !== '—' ? ` · (${room})` : ''}`;
  });
  return [...lines, ...fallback].join('\n') || '—';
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
        const valueSearch = new Map([...fields].map(([field, entry]) => [field, `${displayValue(field, entry, true)} ${displayValue(field, entry, false)}`.toLowerCase()]));
        return { number: index + 1, fields, meetings: collectMeetings(record), valueSearch,
          search: [code, JSON.stringify(record), ...[...valueSearch].map(([field, value]) => `${fieldLabel(field)}: ${value}`)].join(' ').toLowerCase() };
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
  if (!term && !recordFilters && !filters.course) return groups;
  return groups.flatMap((group) => {
    if (filters.course && group.code !== filters.course) return [];
    const rows = group.rows.filter((row) => {
      if (term && !row.search.includes(term)) return false;
      if (filters.field && !row.fields.has(filters.field)) return false;
      if (value && ![...row.valueSearch].some(([field, text]) => (!filters.field || filters.field === field)
        && text.includes(value))) return false;
      if (!filters.day && !timeFilter) return true;
      return row.meetings.some((meeting) => (!filters.day || meeting.days.includes(filters.day))
        && (!timeFilter || matchesStart(meeting.start, filters.start)));
    });
    if (!rows.length && (group.rows.length || recordFilters || !group.code.toLowerCase().includes(term))) return [];
    return [{ ...group, rows }];
  });
}
