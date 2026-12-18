const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadTypescript } = require('./load-typescript.cjs');

const {
  DELETE_ACCOUNT_COUNTDOWN_SECONDS,
  PROFILE_PLACEHOLDERS,
  formatProfileRolesLabel,
  getDeleteAccountConfirmLabel,
  getProfileCircleActions,
  getUserFullName,
  getUserInitials,
} = loadTypescript('src/domain/profile.ts');

test('getUserInitials derives two-letter initials with clean fallbacks', () => {
  assert.equal(getUserInitials({ firstName: 'Lucia', lastName: 'Gomez' }), 'LG');
  assert.equal(getUserInitials({ firstName: '  ana  ', lastName: '  perez ' }), 'AP');
  assert.equal(getUserInitials({ firstName: 'Ana María', lastName: '' }), 'AM');
  assert.equal(getUserInitials({ firstName: 'Ana', lastName: '' }), 'AN');
  assert.equal(
    getUserInitials({ firstName: '', lastName: '', email: 'lucia.gomez@example.com' }),
    'L',
  );
  assert.equal(getUserInitials(null), '?');
});

test('getUserFullName trims names and handles loading/fallback states', () => {
  assert.equal(getUserFullName({ firstName: 'Lucia', lastName: 'Gomez' }), 'Lucia Gomez');
  assert.equal(getUserFullName({ firstName: '  Lucia  ', lastName: '' }), 'Lucia');
  assert.equal(
    getUserFullName({ firstName: '', lastName: '', email: 'lucia.gomez@example.com' }),
    'lucia.gomez@example.com',
  );
  assert.equal(getUserFullName(null), 'Cargando perfil…');
});

test('formatProfileRolesLabel resolves contextual roles and additive dual role', () => {
  assert.equal(formatProfileRolesLabel(['FAMILY_COORDINATOR'], null), 'Coordinador familiar');
  assert.equal(formatProfileRolesLabel(['CAREGIVER'], null), 'Cuidador/a');
  assert.equal(
    formatProfileRolesLabel(['FAMILY_COORDINATOR', 'CAREGIVER'], null),
    'Coordinador y Cuidador',
  );
  assert.equal(formatProfileRolesLabel(['ELDERLY'], null), 'Adulto mayor');
  assert.equal(formatProfileRolesLabel([], 'FAMILY_COORDINATOR'), 'Coordinador familiar');
  assert.equal(formatProfileRolesLabel([], 'CAREGIVER'), 'Cuidador/a');
  assert.equal(formatProfileRolesLabel([], null), 'Cuenta en easyCare');
});

test('getProfileCircleActions exposes additive actions per role without duplicates', () => {
  assert.deepEqual(
    getProfileCircleActions({ canCoordinate: true, canCaregive: false }),
    ['care-circle'],
  );
  assert.deepEqual(
    getProfileCircleActions({ canCoordinate: false, canCaregive: true }),
    ['join-circle'],
  );
  assert.deepEqual(
    getProfileCircleActions({ canCoordinate: true, canCaregive: true }),
    ['care-circle', 'join-circle'],
  );
  assert.deepEqual(
    getProfileCircleActions({ canCoordinate: false, canCaregive: false }),
    ['join-circle'],
  );
});

test('PROFILE_PLACEHOLDERS defines Notificaciones, Accesibilidad, and FAQ metadata', () => {
  for (const key of ['notifications', 'accessibility', 'faq']) {
    const item = PROFILE_PLACEHOLDERS[key];
    assert.ok(item, `missing placeholder metadata for ${key}`);
    assert.equal(item.badge, 'Próximamente');
    assert.ok(item.title.length > 0);
    assert.ok(item.description.length > 10);
  }
});

test('delete account confirmation countdown formats disabled, ready, and deleting states', () => {
  assert.equal(DELETE_ACCOUNT_COUNTDOWN_SECONDS, 3);
  assert.equal(getDeleteAccountConfirmLabel(3, false), 'Borrar cuenta (3s)');
  assert.equal(getDeleteAccountConfirmLabel(1, false), 'Borrar cuenta (1s)');
  assert.equal(getDeleteAccountConfirmLabel(0, false), 'Borrar cuenta definitivamente');
  assert.equal(getDeleteAccountConfirmLabel(0, true), 'Borrando cuenta…');
  assert.equal(getDeleteAccountConfirmLabel(2, true), 'Borrando cuenta…');
});
