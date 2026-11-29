const assert = require('node:assert/strict');
const { test } = require('node:test');
const { randomUUID } = require('node:crypto');
const { Database } = require('@nozbe/watermelondb');
const Loki = require('@nozbe/watermelondb/adapters/lokijs').default;
const { LokiMemoryAdapter } = require('lokijs');
require('@nozbe/watermelondb/utils/common/logger').default.silence();
const { loadTypescript, createTypescriptLoader } = require('./load-typescript.cjs');
const { schema } = loadTypescript('src/database/schema.ts');
const migrations = loadTypescript('src/database/migrations.ts').default;
const models = loadTypescript('src/database/models/index.ts');
const { ApiError } = loadTypescript('src/api/errors.ts');
const { countPendingChanges } = loadTypescript('src/database/pendingChanges.ts');

/** Current backend always returns registered tables; omit ≠ empty only for legacy probes. */
const EMPTY_TABLE = { created: [], updated: [], deleted: [] };

function withRegisteredScopedTables(endpoints) {
  return {
    ...endpoints,
    pullSync: async (lastPulledAt, signal) => {
      const response = await endpoints.pullSync(lastPulledAt, signal);
      const changes = { ...response.changes };
      for (const table of ['care_shifts', 'visits', 'pantry_items']) {
        if (!Object.prototype.hasOwnProperty.call(changes, table)) {
          changes[table] = EMPTY_TABLE;
        }
      }
      return { ...response, changes };
    },
  };
}

function fixture(endpoints) {
  const database = new Database({
    adapter: new Loki({
      schema,
      migrations,
      useWebWorker: false,
      useIncrementalIndexedDB: false,
      _testLokiAdapter: new LokiMemoryAdapter(),
      extraLokiOptions: { autosave: false },
    }),
    modelClasses: Object.values(models),
  });
  const load = createTypescriptLoader({
    './index': { database },
    '@/api/endpoints/sync': withRegisteredScopedTables(endpoints),
    '@/api/errors': { ApiError, isApiError: (e) => e instanceof ApiError },
  });
  return { database, sync: load('src/database/sync.ts').syncDatabase };
}
function remote(id) {
  return {
    id,
    elderly_id: randomUUID(),
    caregiver_id: randomUUID(),
    category: 'GENERAL',
    notes: 'Servidor',
    recorded_at: 1000,
    created_at: 1000,
    updated_at: 1000,
  };
}
const changes = (created = [], updated = [], deleted = []) => ({
  log_entries: { created, updated, deleted },
});

test('production sync preserves a pending local delete even if pull returns it as created', async () => {
  const id = randomUUID();
  let deleted = [];
  const f = fixture({
    pullSync: async () => ({ changes: changes([remote(id)]), timestamp: Date.now() }),
    pushSync: async (c) => {
      deleted = c.log_entries?.deleted ?? [];
    },
  });
  await f.sync();
  await f.database.write(async () => {
    await (await f.database.get('log_entries').find(id)).markAsDeleted();
  });
  await f.sync();
  assert.deepEqual(deleted, [id]);
  assert.equal(await f.database.get('log_entries').query().fetchCount(), 0);
  assert.equal(await countPendingChanges(f.database), 0);
});

test('a server echo of an acknowledged local creation is applied without duplicate diagnostics', async (t) => {
  const logger = require('@nozbe/watermelondb/utils/common/logger').default;
  const previousError = logger.error;
  const diagnostics = [];
  logger.error = (error) => diagnostics.push(error.message);
  t.after(() => {
    logger.error = previousError;
  });
  const id = randomUUID();
  const raw = remote(id);
  let echo = null;
  const f = fixture({
    pullSync: async () => ({ changes: echo ? changes([echo]) : {}, timestamp: Date.now() }),
    pushSync: async () => {
      echo = { ...raw, notes: 'Confirmado por el servidor', updated_at: 2000 };
    },
  });
  await f.database.write(() =>
    f.database.get('log_entries').create((record) => {
      record._raw.id = id;
      record.notes = 'Creado offline';
    }),
  );
  await f.sync();
  await f.sync();
  assert.equal(await f.database.get('log_entries').query().fetchCount(), 1);
  assert.equal((await f.database.get('log_entries').find(id)).notes, 'Confirmado por el servidor');
  assert.equal(await countPendingChanges(f.database), 0);
  assert.deepEqual(diagnostics, []);
});

test('409 retries a fresh pull and server deletion wins even if tombstone predates cursor', async () => {
  const id = randomUUID();
  let pulls = 0;
  let pushes = 0;
  const f = fixture({
    pullSync: async () => ({
      changes: ++pulls === 1 ? changes([remote(id)]) : {},
      timestamp: Date.now(),
    }),
    pushSync: async () => {
      pushes++;
      throw new ApiError('Conflicto', {
        status: 409,
        details: { conflicts: [{ table: 'log_entries', id, deleted: true }] },
      });
    },
  });
  await f.sync();
  await f.database.write(async () => {
    await (
      await f.database.get('log_entries').find(id)
    ).update((r) => {
      r.notes = 'Editado offline';
    });
  });
  await f.sync();
  assert.equal(pulls, 3);
  assert.equal(pushes, 1);
  assert.equal(await f.database.get('log_entries').query().fetchCount(), 0);
  assert.equal(await countPendingChanges(f.database), 0);
});

test('409 skips null conflict entries and still applies a valid tombstone', async () => {
  const id = randomUUID();
  let pulls = 0;
  let pushes = 0;
  const f = fixture({
    pullSync: async () => ({
      changes: ++pulls === 1 ? changes([remote(id)]) : {},
      timestamp: Date.now(),
    }),
    pushSync: async () => {
      pushes++;
      throw new ApiError('Conflicto', {
        status: 409,
        details: {
          conflicts: [null, { table: 'log_entries', id, deleted: true }],
        },
      });
    },
  });
  await f.sync();
  await f.database.write(async () => {
    await (
      await f.database.get('log_entries').find(id)
    ).update((r) => {
      r.notes = 'Editado offline';
    });
  });
  await f.sync();
  assert.equal(pulls, 3);
  assert.equal(pushes, 1);
  assert.equal(await f.database.get('log_entries').query().fetchCount(), 0);
  assert.equal(await countPendingChanges(f.database), 0);
});

test('a repeated 409 is surfaced after one retry and the pending write is retained', async () => {
  let pushes = 0;
  const f = fixture({
    pullSync: async () => ({ changes: {}, timestamp: Date.now() }),
    pushSync: async () => {
      pushes++;
      throw new ApiError('Conflicto', { status: 409, details: { conflicts: [] } });
    },
  });
  await f.database.write(() =>
    f.database.get('log_entries').create((r) => {
      r.notes = 'Pendiente';
    }),
  );
  await assert.rejects(f.sync(), /Conflicto/);
  assert.equal(pushes, 2);
  assert.equal(await countPendingChanges(f.database), 1);
});

test('an aborted run never sends an old-account push', async () => {
  let pushes = 0;
  const controller = new AbortController();
  const f = fixture({
    pullSync: async () => {
      controller.abort();
      throw new Error('Cancelado');
    },
    pushSync: async () => pushes++,
  });
  await assert.rejects(f.sync(controller.signal), /Cancelado/);
  assert.equal(pushes, 0);
});
