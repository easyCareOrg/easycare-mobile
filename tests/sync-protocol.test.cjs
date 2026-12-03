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
      for (const table of ['care_shifts', 'time_entries', 'visits', 'pantry_items']) {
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

test('logbook_attachments strips local_file_path on push and preserves it across pull updates', async () => {
  const id = randomUUID();
  const elderlyId = randomUUID();
  const caregiverId = randomUUID();
  const entryId = randomUUID();
  const localPath = 'file:///documents/logbook-attachments/attachment-1.pdf';
  const pushedRecords = [];
  let serverUploaded = false;

  const f = fixture({
    pullSync: async () => ({
      changes: serverUploaded
        ? {
            logbook_attachments: {
              created: [],
              updated: [
                {
                  id,
                  elderly_id: elderlyId,
                  caregiver_id: caregiverId,
                  entry_type: 'INCIDENT',
                  entry_id: entryId,
                  file_name: 'Informe_urgencias.pdf',
                  mime_type: 'application/pdf',
                  file_size: 1200,
                  file_url: 'https://res.cloudinary.com/demo/raw/authenticated/s--sig--/a.pdf',
                  url_type: 'REMOTE',
                  upload_status: 'UPLOADED',
                  created_at: 1000,
                  updated_at: 2000,
                },
              ],
              deleted: [],
            },
          }
        : {},
      timestamp: Date.now(),
    }),
    pushSync: async (payload) => {
      const table = payload.logbook_attachments;
      if (table) {
        pushedRecords.push(...(table.created ?? []), ...(table.updated ?? []));
      }
    },
  });

  await f.database.write(() =>
    f.database.get('logbook_attachments').create((record) => {
      record._raw.id = id;
      record.elderlyId = elderlyId;
      record.caregiverId = caregiverId;
      record.entryType = 'INCIDENT';
      record.entryId = entryId;
      record.fileName = 'Informe_urgencias.pdf';
      record.mimeType = 'application/pdf';
      record.fileSize = 1200;
      record.fileUrl = 'pending://local';
      record.localFilePath = localPath;
      record.urlType = 'LOCAL';
      record.uploadStatus = 'PENDING';
    }),
  );

  await f.sync();
  assert.equal(pushedRecords.length, 1);
  assert.equal(pushedRecords[0].local_file_path, undefined);
  assert.equal(pushedRecords[0].file_url, 'pending://local');

  serverUploaded = true;
  await f.sync();
  const stored = await f.database.get('logbook_attachments').find(id);
  assert.equal(stored.urlType, 'REMOTE');
  assert.equal(stored.uploadStatus, 'UPLOADED');
  assert.equal(stored.localFilePath, localPath);
});

test('push omits excluded and empty tables while keeping tables with pending changes', async () => {
  const id = randomUUID();
  let pushedPayload = null;

  const f = fixture({
    pullSync: async () => ({ changes: {}, timestamp: Date.now() }),
    pushSync: async (payload) => {
      pushedPayload = payload;
    },
  });

  await f.database.write(() =>
    f.database.get('log_entries').create((record) => {
      record._raw.id = id;
      record.elderlyId = randomUUID();
      record.caregiverId = randomUUID();
      record.category = 'GENERAL';
      record.notes = 'Solo log';
      record.recordedAt = new Date();
    }),
  );

  await f.sync();

  assert.ok(pushedPayload);
  assert.equal(Object.hasOwn(pushedPayload, 'log_entries'), true);
  assert.equal(Object.hasOwn(pushedPayload, 'pantry_items'), false);
  assert.equal(Object.hasOwn(pushedPayload, 'alert_read_states'), false);
  assert.equal(Object.hasOwn(pushedPayload, 'care_alerts'), false);
  assert.equal(Object.hasOwn(pushedPayload, 'vital_signs'), false);
});

test('updatePreservingSyncStatus caches localMediaPath on a synced message without dirtying it', async () => {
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
  const load = createTypescriptLoader({ './index': { database } });
  const { setLocalWritesEnabled, updatePreservingSyncStatus, writeLocal } = load(
    'src/database/localWrites.ts',
  );
  setLocalWritesEnabled(true);

  const id = randomUUID();
  const originalUpdatedAt = 1_700_000_000_000;
  await writeLocal(() =>
    database.get('family_messages').create((record) => {
      record._raw.id = id;
      record._raw._status = 'synced';
      record._raw._changed = '';
      record._raw.updated_at = originalUpdatedAt;
      record.elderlyId = randomUUID();
      record.senderId = randomUUID();
      record.body = '';
      record.contentType = 'image';
      record.mediaUrl = 'https://cdn.example.com/photo.jpg';
      record.mediaUrlType = 'REMOTE';
      record.localMediaPath = null;
    }),
  );

  const stored = await database.get('family_messages').find(id);
  const cachedPath = 'file:///documents/family-chat-images/chat-image.jpg';
  await writeLocal(() =>
    updatePreservingSyncStatus(stored, (r) => {
      r.localMediaPath = cachedPath;
    }),
  );

  const reloaded = await database.get('family_messages').find(id);
  assert.equal(reloaded.localMediaPath, cachedPath);
  assert.equal(reloaded._raw._status, 'synced');
  assert.equal(reloaded._raw._changed, '');
  assert.equal(reloaded._raw.updated_at, originalUpdatedAt);
  assert.equal(await countPendingChanges(database), 0);
});

test('syncDatabase repairs synced messages dirtied only by local_media_path before pushing', async () => {
  const otherMsgId = randomUUID();
  const myMsgId = randomUUID();
  const elderlyId = randomUUID();
  const otherSenderId = randomUUID();
  const mySenderId = randomUUID();
  const cachedPath = 'file:///documents/family-chat-images/other.jpg';
  const pushedPayloads = [];

  const f = fixture({
    pullSync: async () => ({ changes: {}, timestamp: Date.now() }),
    pushSync: async (payload) => {
      pushedPayloads.push(payload);
    },
  });

  await f.database.write(async () => {
    const dirtyRemote = await f.database.get('family_messages').create((record) => {
      record._raw.id = otherMsgId;
      record._raw._status = 'synced';
      record._raw._changed = '';
      record.elderlyId = elderlyId;
      record.senderId = otherSenderId;
      record.body = '';
      record.contentType = 'image';
      record.mediaUrl = 'https://cdn.example.com/other.jpg';
      record.mediaUrlType = 'REMOTE';
      record.localMediaPath = null;
    });
    await dirtyRemote.update((r) => {
      r.localMediaPath = cachedPath;
    });

    await f.database.get('family_messages').create((record) => {
      record._raw.id = myMsgId;
      record.elderlyId = elderlyId;
      record.senderId = mySenderId;
      record.body = 'Mi mensaje nuevo';
      record.contentType = 'image';
      record.mediaUrl = 'pending://local';
      record.mediaUrlType = 'LOCAL';
      record.localMediaPath = 'file:///documents/family-chat-images/mine.jpg';
    });
  });

  await f.sync();

  assert.equal(pushedPayloads.length, 1);
  const sentMessages = [
    ...(pushedPayloads[0].family_messages?.created ?? []),
    ...(pushedPayloads[0].family_messages?.updated ?? []),
  ];
  assert.deepEqual(
    sentMessages.map((row) => row.id),
    [myMsgId],
  );

  const repairedOther = await f.database.get('family_messages').find(otherMsgId);
  assert.equal(repairedOther._raw._status, 'synced');
  assert.equal(repairedOther._raw._changed, '');
  assert.equal(repairedOther.localMediaPath, cachedPath);
  assert.equal(await countPendingChanges(f.database), 0);
});
