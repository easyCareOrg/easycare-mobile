import {
  addColumns,
  createTable,
  schemaMigrations,
  unsafeExecuteSql,
} from '@nozbe/watermelondb/Schema/migrations';

/**
 * Official visits DDL matching WatermelonDB encodeCreateTable + encodeTableIndicies for the
 * v11 createTable step, with IF NOT EXISTS so v12 is safe on installs that already have visits.
 * Using sql (not createTable) avoids migration.tables force-snapshot for official v11 devices.
 */
export const VISITS_TABLE_IF_NOT_EXISTS_SQL =
  'create table if not exists "visits" ("id" primary key, "_changed", "_status", "elderly_id", "title", "professional", "modality", "visit_date", "start_time", "end_time", "location", "attendee_id", "notes", "created_at", "updated_at");' +
  'create index if not exists "visits_elderly_id" on "visits" ("elderly_id");' +
  'create index if not exists "visits_visit_date" on "visits" ("visit_date");' +
  'create index if not exists "visits__status" on "visits" ("_status");';

/**
 * Idempotent DDL for family_messages, family_message_reads, and care_shifts so both official v12
 * installs and pre-merge feat/family-chat v11 dev builds migrate to v13 without colliding on
 * existing family_messages tables or missing care_shifts.
 */
export const FAMILY_CHAT_V13_IF_NOT_EXISTS_SQL =
  'create table if not exists "family_messages" ("id" primary key, "_changed", "_status", "elderly_id", "sender_id", "body", "content_type", "media_url", "media_url_type", "local_media_path", "created_at", "updated_at");' +
  'create index if not exists "family_messages_elderly_id" on "family_messages" ("elderly_id");' +
  'create index if not exists "family_messages_sender_id" on "family_messages" ("sender_id");' +
  'create index if not exists "family_messages__status" on "family_messages" ("_status");' +
  'create table if not exists "family_message_reads" ("id" primary key, "_changed", "_status", "message_id", "user_id", "elderly_id", "read_at", "created_at", "updated_at");' +
  'create index if not exists "family_message_reads_message_id" on "family_message_reads" ("message_id");' +
  'create index if not exists "family_message_reads_user_id" on "family_message_reads" ("user_id");' +
  'create index if not exists "family_message_reads_elderly_id" on "family_message_reads" ("elderly_id");' +
  'create index if not exists "family_message_reads__status" on "family_message_reads" ("_status");' +
  'create table if not exists "care_shifts" ("id" primary key, "_changed", "_status", "elderly_id", "caregiver_id", "assignment_type", "start_date", "end_date", "week_days", "start_time", "end_time", "notes", "created_at", "updated_at");' +
  'create index if not exists "care_shifts_elderly_id" on "care_shifts" ("elderly_id");' +
  'create index if not exists "care_shifts_caregiver_id" on "care_shifts" ("caregiver_id");' +
  'create index if not exists "care_shifts__status" on "care_shifts" ("_status");';

/**
 * Prescription scan offline queue + AI extraction drafts (coordinator-only).
 * Idempotent so re-runs on already-migrated installs are safe.
 */
export const PRESCRIPTION_SCAN_V14_IF_NOT_EXISTS_SQL =
  'create table if not exists "prescription_scans" ("id" primary key, "_changed", "_status", "elderly_id", "coordinator_id", "image_url", "local_image_path", "url_type", "processing_status", "failure_code", "failure_message", "scanned_at", "created_at", "updated_at");' +
  'create index if not exists "prescription_scans_elderly_id" on "prescription_scans" ("elderly_id");' +
  'create index if not exists "prescription_scans_coordinator_id" on "prescription_scans" ("coordinator_id");' +
  'create index if not exists "prescription_scans__status" on "prescription_scans" ("_status");' +
  'create table if not exists "prescription_scan_items" ("id" primary key, "_changed", "_status", "prescription_scan_id", "elderly_id", "status", "payload_json", "matched_medication_id", "matched_prescription_id", "duplicate_of_id", "confidence", "created_at", "updated_at");' +
  'create index if not exists "prescription_scan_items_prescription_scan_id" on "prescription_scan_items" ("prescription_scan_id");' +
  'create index if not exists "prescription_scan_items_elderly_id" on "prescription_scan_items" ("elderly_id");' +
  'create index if not exists "prescription_scan_items_status" on "prescription_scan_items" ("status");' +
  'create index if not exists "prescription_scan_items__status" on "prescription_scan_items" ("_status");';

/** Shared pantry list. Idempotent so re-runs on already-migrated installs are safe. */
export const PANTRY_V15_IF_NOT_EXISTS_SQL =
  'create table if not exists "pantry_items" ("id" primary key, "_changed", "_status", "elderly_id", "name", "quantity", "unit", "brand", "note", "status", "added_by", "bought_by", "bought_at", "created_at", "updated_at");' +
  'create index if not exists "pantry_items_elderly_id" on "pantry_items" ("elderly_id");' +
  'create index if not exists "pantry_items_status" on "pantry_items" ("status");' +
  'create index if not exists "pantry_items__status" on "pantry_items" ("_status");';

/**
 * Logbook photo/PDF attachments linked to incidents and vital signs.
 * Idempotent DDL so re-runs on already-migrated installs are safe.
 */
export const LOGBOOK_ATTACHMENTS_V15_IF_NOT_EXISTS_SQL =
  'create table if not exists "logbook_attachments" ("id" primary key, "_changed", "_status", "elderly_id", "caregiver_id", "entry_type", "entry_id", "file_name", "mime_type", "file_size", "file_url", "local_file_path", "url_type", "upload_status", "created_at", "updated_at");' +
  'create index if not exists "logbook_attachments_elderly_id" on "logbook_attachments" ("elderly_id");' +
  'create index if not exists "logbook_attachments_caregiver_id" on "logbook_attachments" ("caregiver_id");' +
  'create index if not exists "logbook_attachments_entry_type" on "logbook_attachments" ("entry_type");' +
  'create index if not exists "logbook_attachments_entry_id" on "logbook_attachments" ("entry_id");' +
  'create index if not exists "logbook_attachments__status" on "logbook_attachments" ("_status");';

/**
 * Custom vital sign definitions per elderly person.
 * Idempotent DDL so re-runs on already-migrated installs stay safe and keep getSyncChanges empty.
 */
export const CUSTOM_VITAL_TYPES_V17_IF_NOT_EXISTS_SQL =
  'create table if not exists "custom_vital_types" ("id" primary key, "_changed", "_status", "elderly_id", "caregiver_id", "name", "unit", "created_at", "updated_at");' +
  'create index if not exists "custom_vital_types_elderly_id" on "custom_vital_types" ("elderly_id");' +
  'create index if not exists "custom_vital_types_caregiver_id" on "custom_vital_types" ("caregiver_id");' +
  'create index if not exists "custom_vital_types__status" on "custom_vital_types" ("_status");';

/**
 * Caregiver clock-in / clock-out entries per elderly care circle.
 * Idempotent DDL so re-runs on already-migrated installs stay safe.
 */
export const TIME_ENTRIES_V18_IF_NOT_EXISTS_SQL =
  'create table if not exists "time_entries" ("id" primary key, "_changed", "_status", "elderly_id", "caregiver_id", "clock_in_at", "clock_out_at", "status", "correction_reason", "corrected_at", "created_at", "updated_at");' +
  'create index if not exists "time_entries_elderly_id" on "time_entries" ("elderly_id");' +
  'create index if not exists "time_entries_caregiver_id" on "time_entries" ("caregiver_id");' +
  'create index if not exists "time_entries_clock_in_at" on "time_entries" ("clock_in_at");' +
  'create index if not exists "time_entries_status" on "time_entries" ("status");' +
  'create index if not exists "time_entries__status" on "time_entries" ("_status");';

/**
 * Schema migrations. Every `schema.ts` version bump needs a step here.
 * Never change a version that has already been released: add a new one.
 *
 * Note: the SQL backfills below write directly to SQLite, so they do not mark
 * records as changed for sync. The backend has to apply its own equivalent
 * migration (see docs/sync-pendientes-backend.md).
 */
export default schemaMigrations({
  migrations: [
    {
      // Caregiver clock-in / clock-out records (UT 849).
      toVersion: 18,
      steps: [unsafeExecuteSql(TIME_ENTRIES_V18_IF_NOT_EXISTS_SQL)],
    },
    {
      // Custom vital sign definitions per elderly + nullable link/name snapshot on vital_signs.
      toVersion: 17,
      steps: [
        addColumns({
          table: 'vital_signs',
          columns: [
            { name: 'custom_vital_type_id', type: 'string', isOptional: true, isIndexed: true },
            { name: 'custom_name', type: 'string', isOptional: true },
          ],
        }),
        unsafeExecuteSql(CUSTOM_VITAL_TYPES_V17_IF_NOT_EXISTS_SQL),
      ],
    },
    {
      // Logbook attachments (images + PDFs) for incidents and vital signs.
      // Includes idempotent pantry DDL so pre-merge v15 dev builds also gain pantry_items.
      toVersion: 16,
      steps: [
        unsafeExecuteSql(PANTRY_V15_IF_NOT_EXISTS_SQL),
        unsafeExecuteSql(LOGBOOK_ATTACHMENTS_V15_IF_NOT_EXISTS_SQL),
      ],
    },
    {
      // Shared pantry list (any active circle member writes).
      toVersion: 15,
      steps: [unsafeExecuteSql(PANTRY_V15_IF_NOT_EXISTS_SQL)],
    },
    {
      // Prescription scan capture queue + review drafts.
      toVersion: 14,
      steps: [unsafeExecuteSql(PRESCRIPTION_SCAN_V14_IF_NOT_EXISTS_SQL)],
    },
    {
      // Family circle chat (text + images with local cache path) with idempotent DDL.
      toVersion: 13,
      steps: [unsafeExecuteSql(FAMILY_CHAT_V13_IF_NOT_EXISTS_SQL)],
    },
    {
      // Feature builds that shipped care_visits as v11 lack the official visits table.
      // Idempotent DDL only — do not drop care_visits, reset DB, or invent attendee_id.
      toVersion: 12,
      steps: [unsafeExecuteSql(VISITS_TABLE_IF_NOT_EXISTS_SQL)],
    },
    {
      // Visit calendar: external appointments and home visits (coordinators write).
      toVersion: 11,
      steps: [
        createTable({
          name: 'visits',
          columns: [
            { name: 'elderly_id', type: 'string', isIndexed: true },
            { name: 'title', type: 'string' },
            { name: 'professional', type: 'string', isOptional: true },
            { name: 'modality', type: 'string' },
            { name: 'visit_date', type: 'string', isIndexed: true },
            { name: 'start_time', type: 'string' },
            { name: 'end_time', type: 'string' },
            { name: 'location', type: 'string' },
            { name: 'attendee_id', type: 'string' },
            { name: 'notes', type: 'string', isOptional: true },
            { name: 'created_at', type: 'number' },
            { name: 'updated_at', type: 'number' },
          ],
        }),
      ],
    },
    {
      // Shared care shift calendar (coordinators write; caregivers read).
      toVersion: 10,
      steps: [
        createTable({
          name: 'care_shifts',
          columns: [
            { name: 'elderly_id', type: 'string', isIndexed: true },
            { name: 'caregiver_id', type: 'string', isIndexed: true },
            { name: 'assignment_type', type: 'string' },
            { name: 'start_date', type: 'string' },
            { name: 'end_date', type: 'string', isOptional: true },
            { name: 'week_days', type: 'string', isOptional: true },
            { name: 'start_time', type: 'string' },
            { name: 'end_time', type: 'string' },
            { name: 'notes', type: 'string', isOptional: true },
            { name: 'created_at', type: 'number' },
            { name: 'updated_at', type: 'number' },
          ],
        }),
      ],
    },
    {
      // Handover summary + structured extraction drafts for review/confirm.
      toVersion: 9,
      steps: [
        addColumns({
          table: 'handover_audios',
          columns: [{ name: 'summary_text', type: 'string', isOptional: true }],
        }),
        createTable({
          name: 'handover_extractions',
          columns: [
            { name: 'handover_audio_id', type: 'string', isIndexed: true },
            { name: 'elderly_id', type: 'string', isIndexed: true },
            { name: 'type', type: 'string', isIndexed: true },
            { name: 'status', type: 'string', isIndexed: true },
            { name: 'payload_json', type: 'string' },
            { name: 'matched_entity_id', type: 'string', isOptional: true },
            { name: 'duplicate_of_id', type: 'string', isOptional: true },
            { name: 'source_excerpt', type: 'string', isOptional: true },
            { name: 'confidence', type: 'number', isOptional: true },
            { name: 'created_at', type: 'number' },
            { name: 'updated_at', type: 'number' },
          ],
        }),
      ],
    },
    {
      // Critical routines + family care alerts inbox (read state is device-only).
      toVersion: 8,
      steps: [
        addColumns({
          table: 'routines',
          columns: [{ name: 'is_critical', type: 'boolean' }],
        }),
        unsafeExecuteSql('UPDATE routines SET is_critical = 0 WHERE is_critical IS NULL;'),
        createTable({
          name: 'care_alerts',
          columns: [
            { name: 'elderly_id', type: 'string', isIndexed: true },
            { name: 'type', type: 'string', isIndexed: true },
            { name: 'priority', type: 'string', isIndexed: true },
            { name: 'title', type: 'string' },
            { name: 'body', type: 'string' },
            { name: 'reason', type: 'string', isOptional: true },
            { name: 'caregiver_id', type: 'string', isOptional: true, isIndexed: true },
            { name: 'caregiver_display_name', type: 'string', isOptional: true },
            { name: 'event_at', type: 'number' },
            { name: 'received_at', type: 'number' },
            { name: 'connectivity_uncertain', type: 'boolean' },
            { name: 'source_table', type: 'string', isOptional: true },
            { name: 'source_id', type: 'string', isOptional: true },
            { name: 'dedupe_key', type: 'string', isIndexed: true },
            { name: 'created_at', type: 'number' },
            { name: 'updated_at', type: 'number' },
          ],
        }),
        createTable({
          name: 'alert_read_states',
          columns: [
            { name: 'alert_id', type: 'string', isIndexed: true },
            { name: 'is_read', type: 'boolean' },
            { name: 'updated_at', type: 'number' },
          ],
        }),
      ],
    },
    {
      // Emergency card: SIP number, known pathologies, family doctor and member phone.
      toVersion: 7,
      steps: [
        addColumns({
          table: 'elderlies',
          columns: [
            { name: 'sip_number', type: 'string', isOptional: true },
            { name: 'pathologies', type: 'string', isOptional: true },
            { name: 'doctor_name', type: 'string', isOptional: true },
            { name: 'doctor_phone', type: 'string', isOptional: true },
          ],
        }),
        addColumns({
          table: 'users',
          columns: [{ name: 'phone', type: 'string', isOptional: true }],
        }),
      ],
    },
    {
      // Care circle memberships (multi-role per elderly person).
      // Populated by server pull; pre-pull offline mode falls back to legacy tables in scope.ts.
      toVersion: 6,
      steps: [
        createTable({
          name: 'care_memberships',
          columns: [
            { name: 'elderly_id', type: 'string', isIndexed: true },
            { name: 'user_id', type: 'string', isIndexed: true },
            { name: 'roles', type: 'string' },
            { name: 'status', type: 'string' },
            { name: 'created_at', type: 'number' },
            { name: 'updated_at', type: 'number' },
          ],
        }),
      ],
    },
    {
      // Offline playback cache for handover audios recorded on this device.
      toVersion: 5,
      steps: [
        addColumns({
          table: 'handover_audios',
          columns: [{ name: 'local_audio_path', type: 'string', isOptional: true }],
        }),
        // Existing still-local rows already point at the device file via audio_url.
        unsafeExecuteSql(
          'UPDATE handover_audios SET local_audio_path = audio_url ' +
            "WHERE (local_audio_path IS NULL OR local_audio_path = '') " +
            "AND audio_url LIKE 'file://%';",
        ),
      ],
    },
    {
      // Handover audio lifecycle status and URL type (local vs remote).
      toVersion: 4,
      steps: [
        addColumns({
          table: 'handover_audios',
          columns: [
            { name: 'url_type', type: 'string' },
            { name: 'processing_status', type: 'string' },
          ],
        }),
        unsafeExecuteSql(
          "UPDATE handover_audios SET processing_status = 'COMPLETED' WHERE processing_status IS NULL OR processing_status = '';",
        ),
        unsafeExecuteSql(
          "UPDATE handover_audios SET url_type = CASE WHEN audio_url LIKE 'file://%' THEN 'LOCAL' ELSE 'REMOTE' END WHERE url_type IS NULL OR url_type = '';",
        ),
      ],
    },
    {
      // Routine recurrence and the task title copy.
      toVersion: 3,
      steps: [
        addColumns({
          table: 'routines',
          columns: [
            { name: 'specific_dates', type: 'string', isOptional: true },
            { name: 'week_days', type: 'string', isOptional: true },
            { name: 'month_day', type: 'number', isOptional: true },
            { name: 'is_end_of_month', type: 'boolean', isOptional: true },
            { name: 'start_date', type: 'string', isOptional: true },
            { name: 'end_date', type: 'string', isOptional: true },
          ],
        }),
        addColumns({
          table: 'daily_tasks',
          columns: [{ name: 'title', type: 'string', isOptional: true }],
        }),
        // Existing routines start on the day they were created and have no end.
        unsafeExecuteSql(
          "UPDATE routines SET start_date = date(created_at / 1000, 'unixepoch', 'localtime') " +
            "WHERE start_date IS NULL AND recurrence != 'CUSTOM';",
        ),
        // Existing tasks keep a copy of their routine title.
        unsafeExecuteSql(
          'UPDATE daily_tasks SET title = ' +
            '(SELECT routines.title FROM routines WHERE routines.id = daily_tasks.routine_id) ' +
            'WHERE title IS NULL;',
        ),
      ],
    },
    {
      // From main: medications per elderly person and structured dose.
      toVersion: 2,
      steps: [
        addColumns({
          table: 'medications',
          columns: [{ name: 'elderly_id', type: 'string', isIndexed: true }],
        }),
        addColumns({
          table: 'prescriptions',
          columns: [
            { name: 'dose_amount', type: 'number' },
            { name: 'dose_unit', type: 'string' },
            { name: 'intake_time', type: 'string' },
          ],
        }),
      ],
    },
  ],
});
