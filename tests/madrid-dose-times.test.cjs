const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadTypescript } = require('./load-typescript.cjs');

const { CARE_TIME_ZONE, formatMadridTime, madridIsoDateFromEpoch, zonedWallTimeToEpoch } =
  loadTypescript('src/domain/madridTime.ts');
const { scheduledTimesOn, scheduledTimesOnMadrid } = loadTypescript('src/domain/emar.ts');

function withFakeTimezone(timeZone, run) {
  const original = process.env.TZ;
  process.env.TZ = timeZone;
  try {
    return run();
  } finally {
    if (original === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = original;
    }
  }
}

test('zonedWallTimeToEpoch respects Europe/Madrid winter and summer offsets', () => {
  // 2026-01-15 09:00 Europe/Madrid = UTC+1 → 08:00Z
  const winter = zonedWallTimeToEpoch(2026, 1, 15, 9, 0);
  assert.equal(winter, Date.UTC(2026, 0, 15, 8, 0, 0));
  assert.equal(formatMadridTime(winter), '09:00');
  assert.equal(madridIsoDateFromEpoch(winter), '2026-01-15');

  // 2026-07-15 09:00 Europe/Madrid = UTC+2 → 07:00Z
  const summer = zonedWallTimeToEpoch(2026, 7, 15, 9, 0);
  assert.equal(summer, Date.UTC(2026, 6, 15, 7, 0, 0));
  assert.equal(formatMadridTime(summer), '09:00');
  assert.equal(madridIsoDateFromEpoch(summer), '2026-07-15');
});

test('scheduledTimesOnMadrid matches backend Madrid wall clock when device TZ is GMT', () => {
  withFakeTimezone('GMT', () => {
    const schedule = {
      intakeTime: '09:00',
      frequencyHours: 24,
      startDate: '2026-01-10',
      endDate: null,
    };
    const winter = scheduledTimesOnMadrid(schedule, '2026-01-15');
    assert.deepEqual(winter, [zonedWallTimeToEpoch(2026, 1, 15, 9, 0)]);
    assert.equal(formatMadridTime(winter[0]), '09:00');

    const summer = scheduledTimesOnMadrid(schedule, '2026-07-15');
    assert.deepEqual(summer, [zonedWallTimeToEpoch(2026, 7, 15, 9, 0)]);
    assert.equal(formatMadridTime(summer[0]), '09:00');

    // Local device epoch for the same civil label drifts under GMT; Madrid helper must not.
    const localWinter = scheduledTimesOn(schedule, '2026-01-15');
    assert.notEqual(localWinter[0], winter[0]);
  });
});

test('DST spring/autumn match Java LocalDateTime.atZone for gap and overlap', () => {
  withFakeTimezone('GMT', () => {
    // EU DST 2026-03-29: 02:00 → 03:00. 01:30 CET = 00:30Z; 03:30 CEST = 01:30Z (exactly 1h).
    const before = zonedWallTimeToEpoch(2026, 3, 29, 1, 30);
    const after = zonedWallTimeToEpoch(2026, 3, 29, 3, 30);
    assert.equal(before, Date.UTC(2026, 2, 29, 0, 30, 0));
    assert.equal(after, Date.UTC(2026, 2, 29, 1, 30, 0));
    assert.equal(after - before, 60 * 60 * 1000);
    assert.equal(formatMadridTime(before), '01:30');
    assert.equal(formatMadridTime(after), '03:30');

    // Nonexistent 02:30 advances to 03:30 like Java.
    const gap = zonedWallTimeToEpoch(2026, 3, 29, 2, 30);
    assert.equal(gap, after);
    assert.equal(formatMadridTime(gap), '03:30');

    // Autumn overlap 2026-10-25: 03:00 → 02:00. Ambiguous 02:30 picks earlier offset (CEST).
    const overlap = zonedWallTimeToEpoch(2026, 10, 25, 2, 30);
    assert.equal(overlap, Date.UTC(2026, 9, 25, 0, 30, 0));
    assert.equal(formatMadridTime(overlap), '02:30');

    const schedule = {
      intakeTime: '02:30',
      frequencyHours: 1,
      startDate: '2026-03-29',
      endDate: null,
    };
    // 02:30 (gap→03:30) dedupes with the real 03:30; day continues hourly to 23:30.
    const slots = scheduledTimesOnMadrid(schedule, '2026-03-29');
    const slot0430 = zonedWallTimeToEpoch(2026, 3, 29, 4, 30);
    assert.equal(slots[0], after);
    assert.equal(slots.filter((epoch) => epoch === after).length, 1);
    assert.equal(slots.length, 21);
    assert.equal(slots[1], slot0430);
    assert.equal(new Set(slots).size, slots.length);
  });
});

test('CARE_TIME_ZONE is Europe/Madrid', () => {
  assert.equal(CARE_TIME_ZONE, 'Europe/Madrid');
});
