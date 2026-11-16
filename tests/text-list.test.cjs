const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadTypescript } = require('./load-typescript.cjs');
const { parseList, joinList, listIncludes, toggleListItem } = loadTypescript(
  'src/domain/textList.ts',
);

test('parseList splits comma-separated text, trims and drops empty items', () => {
  assert.deepEqual(parseList('Penicilina, Ibuprofeno'), ['Penicilina', 'Ibuprofeno']);
  assert.deepEqual(parseList('  Penicilina ,, ,Ibuprofeno ,'), ['Penicilina', 'Ibuprofeno']);
  assert.deepEqual(parseList(''), []);
  assert.deepEqual(parseList('   '), []);
  assert.deepEqual(parseList(null), []);
  assert.deepEqual(parseList(undefined), []);
});

test('parseList removes duplicates case-insensitively, keeping the first spelling', () => {
  assert.deepEqual(parseList('Penicilina, penicilina, PENICILINA, Polen'), ['Penicilina', 'Polen']);
});

test('parseList tolerates legacy free text separated by semicolons or line breaks', () => {
  assert.deepEqual(parseList('Penicilina; Polen\nLactosa'), ['Penicilina', 'Polen', 'Lactosa']);
});

test('parseList never interprets the value as JSON', () => {
  assert.deepEqual(parseList('Diabetes tipo 2'), ['Diabetes tipo 2']);
});

test('joinList produces canonical comma-separated text or null', () => {
  assert.equal(joinList(['Penicilina', ' Ibuprofeno ']), 'Penicilina, Ibuprofeno');
  assert.equal(joinList([]), null);
  assert.equal(joinList(['', '  ']), null);
  assert.equal(joinList(['Polen', 'polen']), 'Polen');
  assert.equal(joinList(['Penicilina, Polen']), 'Penicilina, Polen');
});

test('parseList and joinList round-trip', () => {
  const raw = 'Hipertensión arterial, Diabetes tipo 2';
  assert.equal(joinList(parseList(raw)), raw);
});

test('toggleListItem adds a missing item and removes an existing one case-insensitively', () => {
  assert.deepEqual(toggleListItem(['Penicilina'], 'Polen'), ['Penicilina', 'Polen']);
  assert.deepEqual(toggleListItem(['Penicilina', 'Polen'], 'penicilina'), ['Polen']);
  assert.deepEqual(toggleListItem(['Penicilina'], '  '), ['Penicilina']);
  assert.equal(listIncludes(['Gluten'], ' gluten '), true);
  assert.equal(listIncludes(['Gluten'], 'Lactosa'), false);
});
