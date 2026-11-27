const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadTypescript } = require('./load-typescript.cjs');

const {
  buildCareCircleFilterOptions,
  buildRoleChangeCopy,
  canCoordinateCircle,
  formatInviteExpiryShort,
  getCareCircleTopActions,
  getEmptyCareCircleFilterMessage,
  getMemberStatusMeta,
  hasDualCareRole,
} = loadTypescript('src/domain/careCircle.ts');

test('getCareCircleTopActions keeps join-circle available across all role combinations', () => {
  assert.deepEqual(getCareCircleTopActions({ canCoordinate: true, canCaregive: false }), [
    'add-elderly',
    'join-circle',
  ]);
  assert.deepEqual(getCareCircleTopActions({ canCoordinate: false, canCaregive: true }), [
    'join-circle',
  ]);
  assert.deepEqual(getCareCircleTopActions({ canCoordinate: true, canCaregive: true }), [
    'add-elderly',
    'join-circle',
  ]);
  assert.deepEqual(getCareCircleTopActions({ canCoordinate: false, canCaregive: false }), [
    'add-elderly',
    'join-circle',
  ]);
});

test('hasDualCareRole and canCoordinateCircle detect coordinator and combined roles accurately', () => {
  assert.equal(hasDualCareRole(['FAMILY_COORDINATOR', 'CAREGIVER']), true);
  assert.equal(hasDualCareRole(['FAMILY_COORDINATOR']), false);
  assert.equal(hasDualCareRole(['CAREGIVER']), false);
  assert.equal(hasDualCareRole(['ELDERLY']), false);

  assert.equal(canCoordinateCircle(['FAMILY_COORDINATOR']), true);
  assert.equal(canCoordinateCircle(['FAMILY_COORDINATOR', 'CAREGIVER']), true);
  assert.equal(canCoordinateCircle(['CAREGIVER']), false);
  assert.equal(canCoordinateCircle(undefined), false);
});

test('buildCareCircleFilterOptions formats minimalist labels and full accessibility labels', () => {
  const zeroOptions = buildCareCircleFilterOptions({
    activeCount: 0,
    pendingCount: 0,
    inactiveCount: 0,
    revokedCount: 0,
  });
  assert.deepEqual(
    zeroOptions.map((item) => item.label),
    ['Activos', 'Pendientes', 'Pausa', 'Bajas'],
  );
  assert.deepEqual(
    zeroOptions.map((item) => item.accessibilityLabel),
    ['Activos (0)', 'Invitaciones pendientes (0)', 'Suspendidos (0)', 'Desvinculados (0)'],
  );

  const nonZeroOptions = buildCareCircleFilterOptions({
    activeCount: 3,
    pendingCount: 2,
    inactiveCount: 1,
    revokedCount: 4,
  });
  assert.deepEqual(
    nonZeroOptions.map((item) => item.label),
    ['Activos (3)', 'Pend. (2)', 'Pausa (1)', 'Bajas (4)'],
  );
});

test('getMemberStatusMeta and empty filter messages map all statuses cleanly', () => {
  assert.equal(getMemberStatusMeta('ACTIVE').tone, 'brand');
  assert.equal(getMemberStatusMeta('INACTIVE').tone, 'warning');
  assert.equal(getMemberStatusMeta('REVOKED').tone, 'danger');

  assert.match(getEmptyCareCircleFilterMessage('ACTIVE'), /miembros activos/i);
  assert.match(getEmptyCareCircleFilterMessage('PENDING'), /invitaciones pendientes/i);
  assert.match(getEmptyCareCircleFilterMessage('INACTIVE'), /suspendidos/i);
  assert.match(getEmptyCareCircleFilterMessage('REVOKED'), /desvinculados/i);
});

test('buildRoleChangeCopy produces accurate copy for self and other members', () => {
  const enableSelfCaregiver = buildRoleChangeCopy(
    { fullName: 'Maria Leles', isCurrentUser: true },
    'CAREGIVER',
    true,
  );
  assert.equal(enableSelfCaregiver.title, 'Añadir rol de Cuidador/a');
  assert.match(enableSelfCaregiver.description, /añadirte/i);

  const disableOtherCoord = buildRoleChangeCopy(
    { fullName: 'Joan Gomes', isCurrentUser: false },
    'FAMILY_COORDINATOR',
    false,
  );
  assert.equal(disableOtherCoord.title, 'Quitar rol de Coordinador');
  assert.match(disableOtherCoord.description, /Joan Gomes/);
});

test('formatInviteExpiryShort handles valid ISO dates and invalid fallback', () => {
  assert.equal(formatInviteExpiryShort('not-a-date'), 'Válida 7 días');
  assert.match(formatInviteExpiryShort('2026-12-03T12:00:00Z'), /^Caduca /);
});
