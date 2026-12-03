import { Database } from '@nozbe/watermelondb';
import SQLiteAdapter from '@nozbe/watermelondb/adapters/sqlite';
import { setGenerator } from '@nozbe/watermelondb/utils/common/randomId';
import * as Crypto from 'expo-crypto';
import migrations from './migrations';
import schema from './schema';
import {
  AlertReadState,
  CareAlert,
  CareMembership,
  CareShift,
  CaregiverAssignment,
  CustomVitalType,
  DailyTask,
  Elderly,
  FamilyMessage,
  FamilyMessageRead,
  HandoverAudio,
  HandoverExtraction,
  Incident,
  LogbookAttachment,
  LogEntry,
  Medication,
  MedicationLog,
  PantryItem,
  Prescription,
  PrescriptionScan,
  PrescriptionScanItem,
  Routine,
  TimeEntry,
  User,
  Visit,
  VitalSign,
} from './models';

setGenerator(() => Crypto.randomUUID());

const adapter = new SQLiteAdapter({
  schema,
  migrations,
  jsi: true,
  onSetUpError: (error) => {
    // Migration/schema failures often kill the app with no Metro stack; keep this loud.
    console.error('[database] Failed to set up WatermelonDB', error);
    if (error instanceof Error) {
      console.error('[database]', error.message, error.stack);
    }
  },
});

export const database = new Database({
  adapter,
  modelClasses: [
    User,
    Elderly,
    CaregiverAssignment,
    CareShift,
    TimeEntry,
    Visit,
    PantryItem,
    CareMembership,
    Routine,
    DailyTask,
    Medication,
    Prescription,
    MedicationLog,
    Incident,
    CustomVitalType,
    VitalSign,
    HandoverAudio,
    HandoverExtraction,
    LogEntry,
    CareAlert,
    AlertReadState,
    FamilyMessage,
    FamilyMessageRead,
    PrescriptionScan,
    PrescriptionScanItem,
    LogbookAttachment,
  ],
});

export type { Database };
