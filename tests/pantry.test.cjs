const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadTypescript } = require('./load-typescript.cjs');
const {
  normalizePantryName,
  cleanPantryName,
  cleanPantryNote,
  findPendingDuplicate,
  findBoughtMatch,
  cleanPantryQuantity,
  cleanPantryUnit,
  cleanPantryBrand,
  PANTRY_DEFAULT_UNITS,
  sameUnit,
  addQuantities,
  increaseDecision,
  PANTRY_QUANTITY_MAX,
} = loadTypescript('src/domain/pantry.ts');

test('normalizePantryName ignores case and surrounding spaces', () => {
  assert.equal(normalizePantryName('  Pañales '), 'pañales');
  assert.equal(normalizePantryName('  Pañales '), normalizePantryName('pañales'));
});

test('cleanPantryName rejects empty names', () => {
  assert.deepEqual(cleanPantryName('   '), { ok: false, reason: 'empty' });
});

test('cleanPantryName rejects names over 120 characters and accepts 120', () => {
  assert.deepEqual(cleanPantryName('a'.repeat(121)), { ok: false, reason: 'tooLong' });
  assert.deepEqual(cleanPantryName('a'.repeat(120)), { ok: true, value: 'a'.repeat(120) });
});

test('cleanPantryName trims the value', () => {
  assert.deepEqual(cleanPantryName('  Leche '), { ok: true, value: 'Leche' });
});

test('cleanPantryNote returns null for blank text and trims otherwise', () => {
  assert.equal(cleanPantryNote('   '), null);
  assert.equal(cleanPantryNote(''), null);
  assert.equal(cleanPantryNote(' 2 paquetes '), '2 paquetes');
});

const items = [
  { id: '1', name: 'Pañales', status: 'BOUGHT' },
  { id: '2', name: 'Leche', status: 'PENDING' },
  { id: '3', name: 'Pan', status: 'BOUGHT' },
];

test('findPendingDuplicate ignores BOUGHT and matches PENDING case-insensitively', () => {
  assert.equal(findPendingDuplicate(items, '  pañales '), undefined);
  assert.equal(findPendingDuplicate(items, ' LECHE ').id, '2');
});

test('findBoughtMatch finds the BOUGHT item with the same name', () => {
  assert.equal(findBoughtMatch(items, '  pañales ').id, '1');
  assert.equal(findBoughtMatch(items, 'leche'), undefined);
});

test('with a BOUGHT and a PENDING item sharing a name, each lookup returns its own status', () => {
  const mixed = [
    { id: '2', name: 'Leche', status: 'PENDING' },
    { id: '4', name: 'leche', status: 'BOUGHT' },
  ];
  assert.equal(findPendingDuplicate(mixed, 'LECHE').id, '2');
  assert.equal(findBoughtMatch(mixed, 'LECHE').id, '4');
});

test('cleanPantryQuantity accepts comma and dot decimals', () => {
  assert.deepEqual(cleanPantryQuantity('1,5'), { ok: true, value: 1.5 });
  assert.deepEqual(cleanPantryQuantity('1.5'), { ok: true, value: 1.5 });
  assert.deepEqual(cleanPantryQuantity(' 3 '), { ok: true, value: 3 });
  assert.deepEqual(cleanPantryQuantity('9999.99'), { ok: true, value: 9999.99 });
});

test('cleanPantryQuantity rejects empty as required', () => {
  assert.deepEqual(cleanPantryQuantity(''), { ok: false, reason: 'required' });
  assert.deepEqual(cleanPantryQuantity('   '), { ok: false, reason: 'required' });
});

test('cleanPantryQuantity rejects zero, negatives, text, 3 decimals and over the maximum', () => {
  for (const raw of ['0', '-1', 'abc', '1.234', '10000', '1,2,3', '0,00']) {
    assert.deepEqual(cleanPantryQuantity(raw), { ok: false, reason: 'invalid' }, raw);
  }
});

test('cleanPantryUnit trims, returns null for blank and enforces 30 characters', () => {
  assert.deepEqual(cleanPantryUnit('  '), { ok: true, value: null });
  assert.deepEqual(cleanPantryUnit(' kg '), { ok: true, value: 'kg' });
  assert.deepEqual(cleanPantryUnit('a'.repeat(30)), { ok: true, value: 'a'.repeat(30) });
  assert.deepEqual(cleanPantryUnit('a'.repeat(31)), { ok: false, reason: 'tooLong' });
});

test('cleanPantryBrand trims, returns null for blank and enforces 80 characters', () => {
  assert.deepEqual(cleanPantryBrand(''), { ok: true, value: null });
  assert.deepEqual(cleanPantryBrand(' Hacendado '), { ok: true, value: 'Hacendado' });
  assert.deepEqual(cleanPantryBrand('a'.repeat(80)), { ok: true, value: 'a'.repeat(80) });
  assert.deepEqual(cleanPantryBrand('a'.repeat(81)), { ok: false, reason: 'tooLong' });
});

test('PANTRY_DEFAULT_UNITS lists the default unit keys', () => {
  assert.deepEqual(
    [...PANTRY_DEFAULT_UNITS],
    ['unit', 'package', 'jar', 'box', 'bottle', 'kg', 'liter'],
  );
});

test('sameUnit ignores case, spaces and treats null as empty', () => {
  assert.equal(sameUnit(null, ''), true);
  assert.equal(sameUnit('Paquete', ' paquete '), true);
  assert.equal(sameUnit('package', 'jar'), false);
  assert.equal(sameUnit(null, 'kg'), false);
});

test('addQuantities rounds to 2 decimals', () => {
  assert.equal(addQuantities(0.1, 0.2), 0.3);
  assert.equal(addQuantities(1.25, 2.5), 3.75);
});

test('increaseDecision covers increase, setQuantity and edit', () => {
  assert.deepEqual(increaseDecision({ quantity: 1, unit: 'kg' }, { quantity: 2, unit: ' KG ' }), {
    kind: 'increase',
    quantity: 3,
  });
  assert.deepEqual(increaseDecision({ quantity: 0.1, unit: null }, { quantity: 0.2, unit: '' }), {
    kind: 'increase',
    quantity: 0.3,
  });
  assert.deepEqual(increaseDecision({ quantity: null, unit: null }, { quantity: 2, unit: 'kg' }), {
    kind: 'setQuantity',
    quantity: 2,
  });
  assert.deepEqual(increaseDecision({ quantity: 1, unit: 'kg' }, { quantity: 2, unit: 'liter' }), {
    kind: 'edit',
    reason: 'otherUnit',
  });
});

test('increaseDecision refuses a sum above the maximum so the row never exceeds what sync accepts', () => {
  assert.equal(PANTRY_QUANTITY_MAX, 9999.99);
  assert.deepEqual(
    increaseDecision({ quantity: 9000, unit: 'kg' }, { quantity: 2000, unit: 'kg' }),
    {
      kind: 'edit',
      reason: 'overMax',
    },
  );
  assert.deepEqual(
    increaseDecision({ quantity: 9999.98, unit: 'kg' }, { quantity: 0.01, unit: 'kg' }),
    {
      kind: 'increase',
      quantity: 9999.99,
    },
  );
});
