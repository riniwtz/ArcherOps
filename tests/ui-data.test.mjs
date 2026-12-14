import assert from 'node:assert/strict';
import { test } from 'node:test';
import { displayValue, buildCourseGroups, filterCourseGroups } from '../src/features/scrape/popup/course-details.ts';
import { jsonPageOffsets, JSON_PAGE_CHARS } from '../src/features/scrape/popup/json-pages.ts';
const schedule = '[ MONDAY - 11:00 AM - 12:30 PM : Room - G204 ] | [ WEDNESDAY - 09:15 AM - 10:45 AM : Room - G407 ] | [ THURSDAY - 11:00 AM - 12:30 PM : Room - G204 ]';
const state = { formatted: true, query: '', expanded: [], filters: { course: '', field: '', value: '', day: '', start: { mode: 'any', first: '', last: '' } } };
test('portal schedule groups matching meetings in weekday order', () => {
  assert.equal(displayValue('SCHEDULE', schedule, true), 'Mon/Thu · 11:00 AM – 12:30 PM · (G204)\nWed · 9:15 – 10:45 AM · (G407)');
  assert.equal(displayValue('SCHEDULE', schedule, false), schedule);
});
test('different rooms stay separate, unknown text survives', () => {
  const different = '[ THURSDAY - 11:00 AM - 12:30 PM : Room - MM601 ] | [ MONDAY - 11:00 AM - 12:30 PM : Room - A904 ]';
  assert.equal(displayValue('SCHEDULE', different, true), 'Mon · 11:00 AM – 12:30 PM · (A904)\nThu · 11:00 AM – 12:30 PM · (MM601)');
  assert.equal(displayValue('SCHEDULE', 'TBA', true), 'TBA');
});
test('structured schedule and same-day time sorting', () => {
  assert.equal(displayValue('SCHEDULE', [{ day: 'Mon', start: '13:00', end: '14:00', room: 'A' }, { day: 'Mon', start: '09:00', end: '10:00', room: 'B' }], true), 'Mon · 9:00 – 10:00 AM · (B)\nMon · 1:00 – 2:00 PM · (A)');
});
test('search, field and meeting filters over 118 successful courses (synthetic)', () => {
  const codes = Array.from({ length: 118 }, (_, i) => `C${String(i).padStart(6, '0')}`);
  const data = Object.fromEntries(codes.map(code => [code, Array.from({ length: 20 }, (_, n) => ({ SECTION: `S${n}`, SCHEDULE: schedule }))]));
  const groups = buildCourseGroups(codes, data);
  assert.equal(groups.reduce((n, g) => n + g.rows.length, 0), 2360);
  assert.equal(filterCourseGroups(groups, state), groups);
  assert.equal(filterCourseGroups(groups, { ...state, query: codes[0] }).length, 1);
  assert.equal(filterCourseGroups(groups, { ...state, filters: { ...state.filters, field: 'SECTION', value: 's19' } }).reduce((n, g) => n + g.rows.length, 0), 118);
  assert.equal(filterCourseGroups(groups, { ...state, filters: { ...state.filters, day: 'Thursday', start: { mode: 'between', first: '10:30', last: '11:30' } } }).length, 118);
  assert.equal(filterCourseGroups(groups, { ...state, filters: { ...state.filters, day: 'Wednesday', start: { mode: 'between', first: '10:30', last: '11:30' } } }).length, 0);
});
test('JSON pagination preserves all characters and bounds each page', () => {
  const json = JSON.stringify({ courses: Array.from({ length: 326 }, () => ({ content: 'A'.repeat(400) })), long: '😀'.repeat(50000) }, null, 2);
  const offsets = jsonPageOffsets(json);
  const chunks = offsets.slice(0, -1).map((offset, i) => json.slice(offset, offsets[i + 1]));
  assert.equal(chunks.join(''), json);
  assert.ok(chunks.every(chunk => chunk.length <= JSON_PAGE_CHARS));
  assert.ok(chunks.every(chunk => !/[\uD800-\uDBFF]$/.test(chunk)));
  assert.deepEqual(jsonPageOffsets(''), [0]);
});
test('stray outer schedule brackets never leak into formatted room names', () => {
  for (const [start, end, room, expected] of [
    ['2:30 PM', '4:00 PM', 'A904', 'Tue/Fri · 2:30 – 4:00 PM · (A904)'],
    ['9:15 AM', '10:45 AM', 'J212', 'Tue/Fri · 9:15 – 10:45 AM · (J212)'],
    ['11:00 AM', '12:30 PM', 'J212', 'Tue/Fri · 11:00 AM – 12:30 PM · (J212)'],
  ]) {
    const tue = `TUESDAY - ${start} - ${end} : Room - ${room}`;
    const fri = `FRIDAY - ${start} - ${end} : Room - ${room}`;
    for (const raw of [`${tue} ] | [ ${fri} ]`, `[ ${tue} ]] | [[ ${fri} ]`, `[ ${tue} ] | [ ${fri}`, [`${tue} ]`, `${fri} ]`], [{day: 'Tue/Fri', start, end, room: `(${room} ])`}], `Tue/Fri - ${start} - ${end} : Room - ${room} ]`]) {
      assert.equal(displayValue('SCHEDULE', raw, true), expected);
      if (typeof raw === 'string') assert.equal(displayValue('SCHEDULE', raw, false), raw);
    }
  }
  assert.equal(displayValue('SCHEDULE', {day: 'Tue', start: '9:15 AM', end: '10:45 AM', room: 'Lab [West] Annex'}, true), 'Tue · 9:15 – 10:45 AM · (Lab [West] Annex)');
});

const onlineCases = [
  ['[ FRIDAY - 11:00 AM - 01:00 PM   : Online ]', 'Fri · 11:00 AM – 1:00 PM · (Online)'],
  ['[ TUESDAY - 02:30 PM - 04:00 PM   : Online ] | [ FRIDAY - 12:45 PM - 02:15 PM   : Room - G405 ] | [ FRIDAY - 02:30 PM - 04:00 PM   : Room - G206 ]', 'Tue · 2:30 – 4:00 PM · (Online)\nFri · 12:45 – 2:15 PM · (G405)\nFri · 2:30 – 4:00 PM · (G206)'],
  ['[ TUESDAY - 07:30 AM - 09:00 AM   : Online ] | [ THURSDAY - 12:45 PM - 02:15 PM   : Room - G405 ] | [ FRIDAY - 07:30 AM - 09:00 AM   : Room - G203 ]', 'Tue · 7:30 – 9:00 AM · (Online)\nThu · 12:45 – 2:15 PM · (G405)\nFri · 7:30 – 9:00 AM · (G203)'],
  ['[ TUESDAY - 07:30 AM - 09:00 AM   : Online ] | [ WEDNESDAY - 12:45 PM - 02:15 PM   : Room - G405 ] | [ FRIDAY - 09:15 AM - 10:45 AM   : Room - G206 ]', 'Tue · 7:30 – 9:00 AM · (Online)\nWed · 12:45 – 2:15 PM · (G405)\nFri · 9:15 – 10:45 AM · (G206)'],
  ['[ TUESDAY - 09:15 AM - 10:45 AM   : Online ] | [ WEDNESDAY - 11:00 AM - 12:30 PM   : Room - G405 ] | [ FRIDAY - 09:15 AM - 10:45 AM   : Room - G203 ]', 'Tue · 9:15 – 10:45 AM · (Online)\nWed · 11:00 AM – 12:30 PM · (G405)\nFri · 9:15 – 10:45 AM · (G203)'],
];
for (const [index, [raw, expected]] of onlineCases.entries()) {
  test(`reported online/mixed schedule edge case ${index + 1}`, () => {
    assert.equal(displayValue('SCHEDULE', raw, true), expected);
    assert.equal(displayValue('SCHEDULE', raw, false), raw);
    assert.equal(displayValue('SCHEDULE', `| ${raw.replaceAll('|', '\\|')} |`, true), expected);
  });
}
test('unknown meeting segments cannot corrupt neighbouring meetings', () => {
  const raw = '[ TUESDAY - 07:30 AM - 09:00 AM : Online ] | TBA | [ FRIDAY - 09:15 AM - 10:45 AM : Room - G203 ]';
  assert.equal(displayValue('SCHEDULE', raw, true), 'Tue · 7:30 – 9:00 AM · (Online)\nFri · 9:15 – 10:45 AM · (G203)\nTBA');
  assert.equal(displayValue('SCHEDULE', 'Mon | 9:00 AM | 10:00 AM | : Online', true), 'Mon · 9:00 – 10:00 AM · (Online)');
  assert.equal(displayValue('SCHEDULE', '[ TUESDAY - 07:30 AM - 09:00 AM : Online ] | [ FRIDAY - 07:30 AM - 09:00 AM : Online ]', true), 'Tue/Fri · 7:30 – 9:00 AM · (Online)');
});
test('mixed online and in-person meetings are indexed with their actual day and time', () => {
  const groups = buildCourseGroups(['EXAMPLE'], { EXAMPLE: { SCHEDULE: onlineCases[1][0] } });
  assert.deepEqual(groups[0].rows[0].meetings, [{ days: ['Tuesday'], start: 870 }, { days: ['Friday'], start: 765 }, { days: ['Friday'], start: 870 }]);
  const at = (day, first, last) => filterCourseGroups(groups, { ...state, filters: { ...state.filters, day, start: { mode: 'between', first, last } } });
  assert.equal(at('Tuesday', '14:00', '15:00').length, 1);
  assert.equal(at('Tuesday', '12:00', '13:00').length, 0);
  assert.equal(at('Friday', '12:00', '13:00').length, 1);
  assert.equal(at('Friday', '14:00', '15:00').length, 1);
});
