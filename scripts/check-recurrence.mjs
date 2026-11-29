// One-off check for src/domain/recurrence.ts. Run with: node scripts/check-recurrence.mjs
// (Node >= 22.18 / 23.6 runs the .ts file directly with type stripping.)
import assert from 'node:assert/strict';
import {
  addDays,
  isoWeekday,
  normalizeRule,
  occursOn,
  ruleFromColumns,
  ruleToColumns,
  isExpired,
  lastDay,
  validateNotPast,
  validateRule,
} from '../src/domain/recurrence.ts';

const base = {
  specificDates: [],
  weekDays: [],
  monthDay: null,
  isEndOfMonth: false,
  startDate: '2024-01-01',
  endDate: null,
};
const rule = (overrides) => ({ ...base, ...overrides });

let passed = 0;
function check(name, fn) {
  try {
    fn();
    passed += 1;
  } catch (error) {
    console.error(`✗ ${name}`);
    throw error;
  }
}

check('weekday helper', () => {
  assert.equal(isoWeekday('2026-10-19'), 1); // Monday
  assert.equal(isoWeekday('2026-10-25'), 7); // Sunday
  assert.equal(addDays('2024-02-28', 1), '2024-02-29');
  assert.equal(addDays('2023-12-31', 1), '2024-01-01');
});

check('daily: every day inside the period', () => {
  const daily = rule({ recurrence: 'DAILY' });
  assert.equal(occursOn(daily, '2024-01-01'), true);
  assert.equal(occursOn(daily, '2030-07-15'), true, 'open period never ends');
  assert.equal(occursOn(daily, '2023-12-31'), false, 'before start');
});

check('period: start and end are inclusive', () => {
  const bounded = rule({ recurrence: 'DAILY', startDate: '2024-03-10', endDate: '2024-03-12' });
  assert.equal(occursOn(bounded, '2024-03-09'), false);
  assert.equal(occursOn(bounded, '2024-03-10'), true);
  assert.equal(occursOn(bounded, '2024-03-12'), true);
  assert.equal(occursOn(bounded, '2024-03-13'), false);
});

check('weekly: only selected weekdays, inside the period', () => {
  const weekly = rule({ recurrence: 'WEEKLY', weekDays: [1, 3, 5], startDate: '2026-10-20' });
  assert.equal(occursOn(weekly, '2026-10-19'), false, 'Monday before start');
  assert.equal(occursOn(weekly, '2026-10-21'), true, 'Wednesday');
  assert.equal(occursOn(weekly, '2026-10-22'), false, 'Thursday');
  assert.equal(occursOn(weekly, '2026-10-26'), true, 'next Monday');
  assert.equal(
    occursOn(rule({ recurrence: 'WEEKLY', weekDays: [7] }), '2026-10-25'),
    true,
    'Sunday',
  );
});

check('monthly: exact day, months without it are skipped', () => {
  const day31 = rule({ recurrence: 'MONTHLY', monthDay: 31 });
  assert.equal(occursOn(day31, '2024-01-31'), true);
  assert.equal(occursOn(day31, '2024-04-30'), false, 'April has no 31');
  assert.equal(occursOn(day31, '2024-02-29'), false);

  const day29 = rule({ recurrence: 'MONTHLY', monthDay: 29, startDate: '2020-01-01' });
  assert.equal(occursOn(day29, '2024-02-29'), true, 'leap year has Feb 29');
  assert.equal(occursOn(day29, '2023-02-28'), false, 'non-leap February is skipped');
  assert.equal(occursOn(day29, '2023-03-29'), true);

  const day15 = rule({ recurrence: 'MONTHLY', monthDay: 15 });
  assert.equal(occursOn(day15, '2024-06-15'), true);
  assert.equal(occursOn(day15, '2024-06-16'), false);
});

check('monthly: end of month, including leap years', () => {
  const eom = rule({ recurrence: 'MONTHLY', isEndOfMonth: true, startDate: '1990-01-01' });
  assert.equal(occursOn(eom, '2024-02-29'), true, 'leap February');
  assert.equal(occursOn(eom, '2024-02-28'), false);
  assert.equal(occursOn(eom, '2023-02-28'), true, 'non-leap February');
  assert.equal(occursOn(eom, '2100-02-28'), true, '2100 is not a leap year');
  assert.equal(occursOn(eom, '2000-02-29'), true, '2000 is a leap year');
  assert.equal(occursOn(eom, '2024-04-30'), true);
  assert.equal(occursOn(eom, '2024-12-31'), true);
  assert.equal(occursOn(eom, '2024-12-30'), false);
});

check('monthly respects the period', () => {
  const eom = rule({
    recurrence: 'MONTHLY',
    isEndOfMonth: true,
    startDate: '2024-03-01',
    endDate: '2024-04-30',
  });
  assert.equal(occursOn(eom, '2024-02-29'), false, 'before start');
  assert.equal(occursOn(eom, '2024-03-31'), true);
  assert.equal(occursOn(eom, '2024-04-30'), true, 'end is inclusive');
  assert.equal(occursOn(eom, '2024-05-31'), false, 'after end');
});

check('custom: exact dates, period ignored', () => {
  const custom = rule({
    recurrence: 'CUSTOM',
    specificDates: ['2024-02-29', '2026-12-24'],
    startDate: '2030-01-01',
    endDate: '2030-01-02',
  });
  assert.equal(occursOn(custom, '2024-02-29'), true);
  assert.equal(occursOn(custom, '2026-12-24'), true);
  assert.equal(occursOn(custom, '2026-12-25'), false);
});

check('normalize clears fields that do not apply', () => {
  const messy = rule({
    recurrence: 'CUSTOM',
    specificDates: ['2024-05-02', '2024-05-01', '2024-05-02'],
    weekDays: [1],
    monthDay: 3,
    isEndOfMonth: true,
    endDate: '2024-09-01',
  });
  assert.deepEqual(normalizeRule(messy), {
    recurrence: 'CUSTOM',
    specificDates: ['2024-05-01', '2024-05-02'],
    weekDays: [],
    monthDay: null,
    isEndOfMonth: false,
    startDate: null,
    endDate: null,
  });
  const eom = normalizeRule(rule({ recurrence: 'MONTHLY', monthDay: 30, isEndOfMonth: true }));
  assert.equal(eom.monthDay, null, 'end of month stores no concrete day');
});

check('validation', () => {
  assert.equal(validateRule(rule({ recurrence: 'DAILY' })), null);
  assert.equal(
    validateRule(rule({ recurrence: 'DAILY', endDate: '2023-12-31' })),
    'endBeforeStart',
  );
  assert.equal(
    validateRule(rule({ recurrence: 'DAILY', endDate: '2024-01-01' })),
    null,
    'end == start',
  );
  assert.notEqual(validateRule(rule({ recurrence: 'WEEKLY' })), null);
  assert.notEqual(validateRule(rule({ recurrence: 'MONTHLY' })), null);
  assert.equal(validateRule(rule({ recurrence: 'MONTHLY', isEndOfMonth: true })), null);
  assert.notEqual(validateRule(rule({ recurrence: 'CUSTOM' })), null);
  assert.notEqual(
    validateRule(rule({ recurrence: 'CUSTOM', specificDates: ['2023-02-29'] })),
    null,
  );
});

check('columns round trip and legacy fallbacks', () => {
  const weekly = rule({ recurrence: 'WEEKLY', weekDays: [5, 1], startDate: '2026-10-01' });
  const columns = ruleToColumns(weekly);
  assert.equal(columns.weekDays, '1,5');
  assert.equal(columns.specificDates, null);
  assert.equal(columns.isEndOfMonth, null);
  assert.deepEqual(ruleFromColumns(columns, '2020-01-01'), normalizeRule(weekly));

  const legacy = {
    specificDates: null,
    weekDays: null,
    monthDay: null,
    isEndOfMonth: null,
    startDate: null,
    endDate: null,
  };
  const oldWeekly = ruleFromColumns({ ...legacy, recurrence: 'WEEKLY' }, '2026-10-21');
  assert.deepEqual(oldWeekly.weekDays, [3], 'weekday of creation');
  assert.equal(oldWeekly.startDate, '2026-10-21', 'starts on creation day');
  const oldCustom = ruleFromColumns({ ...legacy, recurrence: 'CUSTOM' }, '2026-10-21');
  assert.deepEqual(oldCustom.specificDates, ['2026-10-21'], 'date of creation');
  const oldDaily = ruleFromColumns({ ...legacy, recurrence: 'DAILY' }, '2026-10-21');
  assert.equal(occursOn(oldDaily, '2026-10-20'), false);
  assert.equal(occursOn(oldDaily, '2099-01-01'), true, 'no end');
});

check('no new dates before today', () => {
  const today = '2026-10-24';
  const daily = (startDate) => rule({ recurrence: 'DAILY', startDate });
  assert.equal(validateNotPast(daily('2026-10-24'), null, today), null, 'today is allowed');
  assert.notEqual(
    validateNotPast(daily('2026-10-23'), null, today),
    null,
    'new routine in the past',
  );
  assert.equal(
    validateNotPast(daily('2026-01-01'), daily('2026-01-01'), today),
    null,
    'editing keeps an existing past start',
  );
  assert.notEqual(
    validateNotPast(daily('2026-02-01'), daily('2026-01-01'), today),
    null,
    'changing the start to another past date',
  );

  const custom = (specificDates) => rule({ recurrence: 'CUSTOM', specificDates });
  assert.equal(validateNotPast(custom(['2026-10-24', '2026-12-01']), null, today), null);
  assert.notEqual(validateNotPast(custom(['2026-10-20']), null, today), null, 'new past date');
  assert.equal(
    validateNotPast(custom(['2026-10-01', '2026-11-01']), custom(['2026-10-01']), today),
    null,
    'saved past date may stay',
  );
  assert.notEqual(
    validateNotPast(custom(['2026-10-01', '2026-10-02']), custom(['2026-10-01']), today),
    null,
    'adding another past date',
  );
});

check('expiry: deleted only once the last day has fully passed', () => {
  const bounded = rule({ recurrence: 'WEEKLY', weekDays: [1], endDate: '2026-10-24' });
  assert.equal(lastDay(bounded), '2026-10-24');
  assert.equal(isExpired(bounded, '2026-10-24'), false, 'last day still applies');
  assert.equal(isExpired(bounded, '2026-10-25'), true, 'day after the last day');

  const open = rule({ recurrence: 'DAILY' });
  assert.equal(lastDay(open), null);
  assert.equal(isExpired(open, '2099-01-01'), false, 'no end date never expires');

  const custom = rule({ recurrence: 'CUSTOM', specificDates: ['2026-11-02', '2026-10-24'] });
  assert.equal(lastDay(custom), '2026-11-02', 'latest selected date');
  assert.equal(isExpired(custom, '2026-11-02'), false);
  assert.equal(isExpired(custom, '2026-11-03'), true);
  assert.equal(isExpired(rule({ recurrence: 'CUSTOM' }), '2099-01-01'), false, 'no dates');
});

console.log(`✓ ${passed} grupos de comprobaciones de occursOn superados`);
