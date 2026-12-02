const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadTypescript } = require('./load-typescript.cjs');

const {
  MAX_ATTACHMENT_SIZE_BYTES,
  MAX_ATTACHMENTS_PER_ENTRY,
  buildAttachmentEntryKey,
  canonicalDownloadFileName,
  formatFileSize,
  isImageMimeType,
  isPdfMimeType,
  normalizeAttachmentMimeType,
  sanitizeAttachmentFileName,
  validateDraftAttachment,
} = loadTypescript('src/domain/attachments.ts');

const { schema } = loadTypescript('src/database/schema.ts');
const migrationsModule = loadTypescript('src/database/migrations.ts');

test('normalizeAttachmentMimeType accepts JPG, PNG and PDF and rejects unsupported types', () => {
  assert.equal(normalizeAttachmentMimeType('image/jpeg', 'photo.jpg'), 'image/jpeg');
  assert.equal(normalizeAttachmentMimeType('image/jpg', 'photo.jpg'), 'image/jpeg');
  assert.equal(normalizeAttachmentMimeType('image/png', 'scan.png'), 'image/png');
  assert.equal(normalizeAttachmentMimeType('application/pdf', 'informe.pdf'), 'application/pdf');
  assert.equal(normalizeAttachmentMimeType(null, 'RECETA.PDF'), 'application/pdf');
  assert.equal(normalizeAttachmentMimeType('application/octet-stream', 'foto.jpeg'), 'image/jpeg');

  assert.equal(normalizeAttachmentMimeType('image/gif', 'anim.gif'), null);
  assert.equal(normalizeAttachmentMimeType('text/plain', 'nota.txt'), null);
  assert.equal(normalizeAttachmentMimeType('text/plain', 'disfraz.pdf'), null);
  assert.equal(normalizeAttachmentMimeType(null, 'archivo.docx'), null);

  assert.equal(isImageMimeType('image/jpeg'), true);
  assert.equal(isImageMimeType('image/png'), true);
  assert.equal(isImageMimeType('application/pdf'), false);
  assert.equal(isPdfMimeType('application/pdf'), true);
});

test('validateDraftAttachment enforces allowed formats, 5 MB limit and 5 attachments max', () => {
  const validPdf = validateDraftAttachment(
    { fileName: 'Informe_urgencias.pdf', mimeType: 'application/pdf', fileSize: 1_250_000 },
    0,
  );
  assert.equal(validPdf.ok, true);
  assert.equal(validPdf.mimeType, 'application/pdf');
  assert.equal(validPdf.fileName, 'Informe_urgencias.pdf');

  const exactMax = validateDraftAttachment(
    { fileName: 'foto.jpg', mimeType: 'image/jpeg', fileSize: MAX_ATTACHMENT_SIZE_BYTES },
    4,
  );
  assert.equal(exactMax.ok, true);

  const tooLarge = validateDraftAttachment(
    { fileName: 'foto.jpg', mimeType: 'image/jpeg', fileSize: MAX_ATTACHMENT_SIZE_BYTES + 1 },
    0,
  );
  assert.deepEqual(tooLarge, { ok: false, code: 'TOO_LARGE' });

  const tooMany = validateDraftAttachment(
    { fileName: 'foto.jpg', mimeType: 'image/jpeg', fileSize: 1024 },
    MAX_ATTACHMENTS_PER_ENTRY,
  );
  assert.deepEqual(tooMany, { ok: false, code: 'MAX_COUNT' });

  const badFormat = validateDraftAttachment(
    { fileName: 'video.mp4', mimeType: 'video/mp4', fileSize: 1024 },
    0,
  );
  assert.deepEqual(badFormat, { ok: false, code: 'INVALID_FORMAT' });

  const emptyFile = validateDraftAttachment(
    { fileName: 'vacio.pdf', mimeType: 'application/pdf', fileSize: 0 },
    0,
  );
  assert.deepEqual(emptyFile, { ok: false, code: 'EMPTY_FILE' });
});

test('sanitizeAttachmentFileName strips directory traversal and normalizes extension', () => {
  assert.equal(
    sanitizeAttachmentFileName('/storage/emulated/0/Download/Informe.PDF', 'application/pdf'),
    'Informe.PDF',
  );
  assert.equal(sanitizeAttachmentFileName('', 'image/jpeg'), 'foto.jpg');
  assert.equal(sanitizeAttachmentFileName('receta', 'application/pdf'), 'receta.pdf');
  const longName = `${'a'.repeat(250)}.png`;
  const sanitized = sanitizeAttachmentFileName(longName, 'image/png');
  assert.ok(sanitized.length <= 200);
  assert.ok(sanitized.endsWith('.png'));

  assert.equal(canonicalDownloadFileName('Informe.PDF', 'application/pdf'), 'Informe.pdf');
  assert.equal(canonicalDownloadFileName('foto.JPEG', 'image/jpeg'), 'foto.jpg');
  assert.equal(canonicalDownloadFileName('captura.PNG', 'image/png'), 'captura.png');
});

test('formatFileSize formats bytes, KB and locale-aware MB', () => {
  assert.equal(formatFileSize(512, 'es-ES'), '512 B');
  assert.equal(formatFileSize(420 * 1024, 'es-ES'), '420 KB');
  assert.equal(formatFileSize(1.2 * 1024 * 1024, 'es-ES'), '1,2 MB');
  assert.equal(formatFileSize(1.2 * 1024 * 1024, 'ca-ES'), '1,2 MB');
  assert.equal(formatFileSize(1.2 * 1024 * 1024, 'en-GB'), '1.2 MB');
  assert.equal(buildAttachmentEntryKey('INCIDENT', 'inc-1'), 'INCIDENT:inc-1');
});

test('schema defines logbook_attachments with idempotent SQL migration', () => {
  const migrations = migrationsModule.default;
  assert.ok(schema.version >= 16);
  assert.equal(migrations.maxVersion, schema.version);
  assert.ok(schema.tables.logbook_attachments);
  assert.match(
    migrationsModule.LOGBOOK_ATTACHMENTS_V15_IF_NOT_EXISTS_SQL,
    /create table if not exists "logbook_attachments"/,
  );
  assert.match(
    migrationsModule.LOGBOOK_ATTACHMENTS_V15_IF_NOT_EXISTS_SQL,
    /logbook_attachments_entry_id/,
  );

  // Idempotent SQL v15 must keep v11 -> maxVersion migration.tables empty (care_shifts test contract).
  const getSyncChanges = require('@nozbe/watermelondb/Schema/migrations/getSyncChanges').default;
  assert.deepEqual(getSyncChanges(migrations, 11, migrations.maxVersion).tables, []);
});
