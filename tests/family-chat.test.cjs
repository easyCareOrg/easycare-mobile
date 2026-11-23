const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadTypescript } = require('./load-typescript.cjs');

const { resolveDeliveryStatus, FAMILY_CHAT_HISTORY_LIMIT } = loadTypescript(
  'src/domain/familyChatStatus.ts',
);
const { familyMessageReadId } = loadTypescript('src/database/ids.ts');

test('family chat history limit is 500', () => {
  assert.equal(FAMILY_CHAT_HISTORY_LIMIT, 500);
});

test('familyMessageReadId is deterministic for the same pair', () => {
  const a = familyMessageReadId(
    '11111111-1111-4111-8111-111111111111',
    '22222222-2222-4222-8222-222222222222',
  );
  const b = familyMessageReadId(
    '11111111-1111-4111-8111-111111111111',
    '22222222-2222-4222-8222-222222222222',
  );
  assert.equal(a, b);
  assert.match(a, /^[0-9a-f-]{36}$/i);
});

test('image messages allow empty caption when media is present', () => {
  // Mirrors SyncPushGuard + sendFamilyImageMessage rules used by the mobile repo.
  function validateFamilyMessagePayload(payload) {
    const contentType = String(payload.content_type ?? 'text').trim().toLowerCase();
    const body = String(payload.body ?? '').trim();
    const mediaUrl = String(payload.media_url ?? '').trim();
    if (contentType !== 'text' && contentType !== 'image') {
      throw new Error('invalid content_type');
    }
    if (contentType === 'image') {
      if (!mediaUrl && !body) {
        throw new Error('image needs media or caption');
      }
      return;
    }
    if (!body) {
      throw new Error('empty body');
    }
  }

  assert.doesNotThrow(() =>
    validateFamilyMessagePayload({
      content_type: 'image',
      body: '',
      media_url: 'pending://local',
    }),
  );
  assert.doesNotThrow(() =>
    validateFamilyMessagePayload({
      content_type: 'image',
      body: 'mira esto',
      media_url: 'pending://local',
    }),
  );
  assert.throws(() =>
    validateFamilyMessagePayload({
      content_type: 'text',
      body: '',
      media_url: null,
    }),
  );
  assert.throws(() =>
    validateFamilyMessagePayload({
      content_type: 'image',
      body: '',
      media_url: null,
    }),
  );
});

test('local_media_path is device-only and stripped from push payloads', () => {
  const LOCAL_ONLY_FAMILY_CHAT_FIELD = 'local_media_path';
  function stripLocalMediaPath(changes) {
    const tableChanges = changes.family_messages;
    if (!tableChanges) return changes;
    const strip = (records = []) =>
      records.map((record) => {
        const next = { ...record };
        delete next[LOCAL_ONLY_FAMILY_CHAT_FIELD];
        return next;
      });
    return {
      ...changes,
      family_messages: {
        ...tableChanges,
        created: strip(tableChanges.created),
        updated: strip(tableChanges.updated),
        deleted: tableChanges.deleted,
      },
    };
  }

  const stripped = stripLocalMediaPath({
    family_messages: {
      created: [
        {
          id: 'm1',
          content_type: 'image',
          media_url: 'pending://local',
          local_media_path: 'file:///tmp/photo.jpg',
        },
      ],
      updated: [],
      deleted: [],
    },
  });

  assert.equal(stripped.family_messages.created[0].local_media_path, undefined);
  assert.equal(stripped.family_messages.created[0].media_url, 'pending://local');
});

test('resolveDeliveryStatus covers pending, sent and read-by-all', () => {
  const activeMembers = [
    { userId: 'sender', createdAt: 1 },
    { userId: 'a', createdAt: 1 },
    { userId: 'b', createdAt: 1 },
  ];
  const base = {
    messageId: 'm1',
    senderId: 'sender',
    createdAtMs: 10,
    activeMembers,
  };

  assert.equal(
    resolveDeliveryStatus({ ...base, isSynced: false, readsByMessageId: new Map() }),
    'pending',
  );
  assert.equal(
    resolveDeliveryStatus({
      ...base,
      isSynced: true,
      readsByMessageId: new Map([['m1', new Set(['a'])]]),
    }),
    'sent',
  );
  assert.equal(
    resolveDeliveryStatus({
      ...base,
      isSynced: true,
      readsByMessageId: new Map([['m1', new Set(['a', 'b'])]]),
    }),
    'read',
  );
  assert.equal(
    resolveDeliveryStatus({
      ...base,
      isSynced: true,
      readsByMessageId: new Map([['m1', new Set(['a', 'b'])]]),
      activeMembers: [...activeMembers, { userId: 'late', createdAt: 100 }],
    }),
    'read',
  );
});
