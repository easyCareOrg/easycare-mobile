import { Database } from '@nozbe/watermelondb';
import SQLiteAdapter from '@nozbe/watermelondb/adapters/sqlite';
import { installIdGenerator } from './ids';
import migrations from './migrations';
import schema from './schema';
import {
  CaregiverAssignment,
  DailyTask,
  Elderly,
  HandoverAudio,
  Incident,
  LogEntry,
  Medication,
  MedicationLog,
  Prescription,
  Routine,
  User,
  VitalSign,
} from './models';

// Before any record is created: local ids must be UUIDs, as the backend expects.
installIdGenerator();

const adapter = new SQLiteAdapter({
  schema,
  migrations,
  jsi: true,
  onSetUpError: (error) => {
    console.error('[database] Failed to set up WatermelonDB', error);
  },
});

export const database = new Database({
  adapter,
  modelClasses: [
    User,
    Elderly,
    CaregiverAssignment,
    Routine,
    DailyTask,
    Medication,
    Prescription,
    MedicationLog,
    Incident,
    VitalSign,
    HandoverAudio,
    LogEntry,
  ],
});

export type { Database };
