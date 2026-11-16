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

setGenerator(() => Crypto.randomUUID());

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
    CareMembership,
    Routine,
    DailyTask,
    Medication,
    Prescription,
    MedicationLog,
    Incident,
    VitalSign,
    HandoverAudio,
    LogEntry,
    CareAlert,
    AlertReadState,
  ],
});

export type { Database };
