const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Database } = require('@nozbe/watermelondb');
const Loki = require('@nozbe/watermelondb/adapters/lokijs').default;
const { LokiMemoryAdapter } = require('lokijs');
require('@nozbe/watermelondb/utils/common/logger').default.silence();
const { loadTypescript, createTypescriptLoader } = require('./load-typescript.cjs');
const { schema } = loadTypescript('src/database/schema.ts');
const models = loadTypescript('src/database/models/index.ts');

test('queued UI writes cannot run after logout or after another account starts', async () => {
  const database = new Database({
    adapter: new Loki({
      schema,
      useWebWorker: false,
      useIncrementalIndexedDB: false,
      _testLokiAdapter: new LokiMemoryAdapter(),
      extraLokiOptions: { autosave: false },
    }),
    modelClasses: Object.values(models),
  });
  const load = createTypescriptLoader({ './index': { database }, '../index': { database } });
  const { writeLocal, setLocalWritesEnabled } = load('src/database/localWrites.ts');
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  const blocker = database.write(async () => gate);
  setLocalWritesEnabled(true);
  const stale = assert.rejects(
    writeLocal(() =>
      database.get('incidents').create((r) => {
        r.description = 'Cuenta anterior';
      }),
    ),
    /sesión ha cambiado/,
  );
  setLocalWritesEnabled(false);
  setLocalWritesEnabled(true);
  release();
  await blocker;
  await stale;
  assert.equal(await database.get('incidents').query().fetchCount(), 0);
  await writeLocal(() =>
    database.get('incidents').create((r) => {
      r.description = 'Cuenta actual';
    }),
  );
  assert.equal(await database.get('incidents').query().fetchCount(), 1);
  setLocalWritesEnabled(false);
  await assert.rejects(
    writeLocal(async () => {}),
    /Inicia sesión/,
  );
  const { recordDose } = load('src/database/repositories/medicationLogs.ts');
  await assert.rejects(
    recordDose({
      prescription: { id: '00000000-0000-4000-8000-000000000001' },
      scheduledTime: Date.now(),
      caregiverId: '00000000-0000-4000-8000-000000000002',
      outcome: 'ADMINISTERED',
      reason: '',
    }),
    /Inicia sesión/,
  );
});
