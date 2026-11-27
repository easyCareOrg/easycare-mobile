const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadTypescript } = require('./load-typescript.cjs');

const {
  buildNotificationFilterOptions,
  buildNotificationsSubtitle,
  formatElderlyDisplayName,
  formatNotificationDateTime,
  getNotificationPriorityMeta,
  getNotificationTypeMeta,
} = loadTypescript('src/domain/notifications.ts');

test('getNotificationPriorityMeta maps CRITICAL and WARNING to DS tones', () => {
  assert.deepEqual(getNotificationPriorityMeta('CRITICAL'), {
    label: 'Crítica',
    badgeTone: 'danger',
    iconTone: 'danger',
  });
  assert.deepEqual(getNotificationPriorityMeta('WARNING'), {
    label: 'Advertencia',
    badgeTone: 'warning',
    iconTone: 'warning',
  });
  assert.deepEqual(getNotificationPriorityMeta('UNKNOWN'), {
    label: 'Advertencia',
    badgeTone: 'warning',
    iconTone: 'warning',
  });
});

test('getNotificationTypeMeta groups every CareAlertType into thematic categories', () => {
  assert.deepEqual(getNotificationTypeMeta('INCIDENT'), {
    category: 'incident',
    label: 'Incidencia',
  });
  assert.equal(getNotificationTypeMeta('DOSE_OMITTED').category, 'medication');
  assert.equal(getNotificationTypeMeta('DOSE_REFUSED').category, 'medication');
  assert.equal(getNotificationTypeMeta('DOSE_OVERDUE').category, 'medication');
  assert.equal(getNotificationTypeMeta('TASK_CRITICAL_SKIPPED').category, 'task');
  assert.equal(getNotificationTypeMeta('TASK_CRITICAL_INCOMPLETE').category, 'task');
  assert.equal(getNotificationTypeMeta('OTHER').category, 'general');
});

test('buildNotificationsSubtitle handles empty, singular, plural, read, and unread counts', () => {
  assert.equal(buildNotificationsSubtitle(0, 0), 'Supervisión por excepción');
  assert.equal(buildNotificationsSubtitle(1, 0), '1 notificación · Leída');
  assert.equal(buildNotificationsSubtitle(1, 1), '1 notificación · 1 sin leer');
  assert.equal(buildNotificationsSubtitle(4, 0), '4 notificaciones · Todas leídas');
  assert.equal(buildNotificationsSubtitle(4, 2), '4 notificaciones · 2 sin leer');
});

test('buildNotificationFilterOptions returns segmented labels and accessibility labels', () => {
  assert.deepEqual(buildNotificationFilterOptions(5, 2), [
    {
      key: 'all',
      label: 'Todas (5)',
      accessibilityLabel: 'Todas las notificaciones (5)',
    },
    {
      key: 'unread',
      label: 'No leídas (2)',
      accessibilityLabel: 'Notificaciones sin leer (2)',
    },
  ]);
});

test('formatElderlyDisplayName trims names and returns null when empty', () => {
  assert.equal(formatElderlyDisplayName('María', 'López'), 'María López');
  assert.equal(formatElderlyDisplayName('  María  ', null), 'María');
  assert.equal(formatElderlyDisplayName('', '  '), null);
});

test('formatNotificationDateTime produces non-empty Spanish timestamp', () => {
  const formatted = formatNotificationDateTime(new Date('2026-11-26T17:40:00Z'));
  assert.ok(formatted.length > 0);
  assert.match(formatted, /\d{2}:\d{2}/);
});
