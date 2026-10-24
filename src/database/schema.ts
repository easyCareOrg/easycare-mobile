import { appSchema, tableSchema } from '@nozbe/watermelondb';

export const schema = appSchema({
  version: 2,
  tables: [
    tableSchema({
      name: 'users',
      columns: [
        { name: 'first_name', type: 'string' },
        { name: 'last_name', type: 'string' },
        { name: 'email', type: 'string', isIndexed: true },
        { name: 'role', type: 'string' },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
    tableSchema({
      name: 'elderlies',
      columns: [
        { name: 'family_coordinator_id', type: 'string', isIndexed: true },
        { name: 'first_name', type: 'string' },
        { name: 'last_name', type: 'string' },
        { name: 'birth_date', type: 'string', isOptional: true },
        { name: 'blood_type', type: 'string', isOptional: true },
        { name: 'allergies', type: 'string', isOptional: true },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
    tableSchema({
      name: 'caregiver_assignments',
      columns: [
        { name: 'elderly_id', type: 'string', isIndexed: true },
        { name: 'caregiver_id', type: 'string', isIndexed: true },
        { name: 'status', type: 'string' },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
    tableSchema({
      name: 'routines',
      columns: [
        { name: 'elderly_id', type: 'string', isIndexed: true },
        { name: 'title', type: 'string' },
        { name: 'description', type: 'string', isOptional: true },
        { name: 'recurrence', type: 'string' },
        { name: 'scheduled_time', type: 'string', isOptional: true },
        // Recurrence data; see src/domain/recurrence.ts. Fields that do not apply stay null.
        { name: 'specific_dates', type: 'string', isOptional: true },
        { name: 'week_days', type: 'string', isOptional: true },
        { name: 'month_day', type: 'number', isOptional: true },
        { name: 'is_end_of_month', type: 'boolean', isOptional: true },
        { name: 'start_date', type: 'string', isOptional: true },
        { name: 'end_date', type: 'string', isOptional: true },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
    tableSchema({
      name: 'daily_tasks',
      columns: [
        { name: 'elderly_id', type: 'string', isIndexed: true },
        { name: 'routine_id', type: 'string', isOptional: true, isIndexed: true },
        { name: 'caregiver_id', type: 'string', isOptional: true, isIndexed: true },
        // Copy of the routine title, so the history survives if the routine is deleted.
        { name: 'title', type: 'string', isOptional: true },
        { name: 'scheduled_date', type: 'string' },
        { name: 'status', type: 'string' },
        { name: 'completed_at', type: 'number', isOptional: true },
        { name: 'notes', type: 'string', isOptional: true },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
    tableSchema({
      name: 'medications',
      columns: [
        { name: 'name', type: 'string' },
        { name: 'active_ingredient', type: 'string', isOptional: true },
        { name: 'format', type: 'string' },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
    tableSchema({
      name: 'prescriptions',
      columns: [
        { name: 'elderly_id', type: 'string', isIndexed: true },
        { name: 'medication_id', type: 'string', isIndexed: true },
        { name: 'dosage', type: 'string' },
        { name: 'frequency_hours', type: 'number', isOptional: true },
        { name: 'start_date', type: 'string' },
        { name: 'end_date', type: 'string', isOptional: true },
        { name: 'instructions', type: 'string', isOptional: true },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
    tableSchema({
      name: 'medication_logs',
      columns: [
        { name: 'prescription_id', type: 'string', isIndexed: true },
        { name: 'caregiver_id', type: 'string', isIndexed: true },
        { name: 'scheduled_time', type: 'number' },
        { name: 'administered_at', type: 'number', isOptional: true },
        { name: 'status', type: 'string' },
        { name: 'exception_reason', type: 'string', isOptional: true },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
    tableSchema({
      name: 'incidents',
      columns: [
        { name: 'elderly_id', type: 'string', isIndexed: true },
        { name: 'caregiver_id', type: 'string', isIndexed: true },
        { name: 'severity', type: 'string' },
        { name: 'type', type: 'string' },
        { name: 'description', type: 'string' },
        { name: 'occurred_at', type: 'number' },
        { name: 'requires_medical_attention', type: 'boolean' },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
    tableSchema({
      name: 'vital_signs',
      columns: [
        { name: 'elderly_id', type: 'string', isIndexed: true },
        { name: 'caregiver_id', type: 'string', isIndexed: true },
        { name: 'type', type: 'string' },
        { name: 'value_primary', type: 'number' },
        { name: 'value_secondary', type: 'number', isOptional: true },
        { name: 'unit', type: 'string' },
        { name: 'measured_at', type: 'number' },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
    tableSchema({
      name: 'handover_audios',
      columns: [
        { name: 'elderly_id', type: 'string', isIndexed: true },
        { name: 'caregiver_id', type: 'string', isIndexed: true },
        { name: 'audio_url', type: 'string' },
        { name: 'transcription_text', type: 'string', isOptional: true },
        { name: 'extracted_tags', type: 'string', isOptional: true },
        { name: 'recorded_at', type: 'number' },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
    tableSchema({
      name: 'log_entries',
      columns: [
        { name: 'elderly_id', type: 'string', isIndexed: true },
        { name: 'caregiver_id', type: 'string', isIndexed: true },
        { name: 'category', type: 'string' },
        { name: 'notes', type: 'string', isOptional: true },
        { name: 'raw_audio_transcript', type: 'string', isOptional: true },
        { name: 'recorded_at', type: 'number' },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
  ],
});

export default schema;
