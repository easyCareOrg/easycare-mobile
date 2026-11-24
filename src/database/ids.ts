import { setGenerator } from '@nozbe/watermelondb/utils/common/randomId';
import { v4 as uuidv4, v5 as uuidv5 } from 'uuid';

/**
 * Record ids compatible with the backend (`UUID.fromString`).
 *
 * The random source is `Math.random()` because the app has no native
 * `crypto.getRandomValues`. That is fine for unique ids, not for secrets.
 * To switch to a secure source, replace `randomBytes` (e.g. with
 * `expo-crypto`'s `getRandomBytes(16)`); nothing else needs to change.
 */
function randomBytes(): Uint8Array {
  const bytes = new Uint8Array(16);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

export function newUuid(): string {
  return uuidv4({ rng: randomBytes });
}

/** Fixed namespace for deterministic daily task ids. Never change it. */
const DAILY_TASK_NAMESPACE = '6f1f5c1e-3b7a-4d0e-9a8c-2e5b7d4c1a90';

/**
 * Same routine and date always give the same id, so two devices that generate
 * the task produce the same record.
 */
export function dailyTaskId(routineId: string, date: string): string {
  return uuidv5(`${routineId}:${date}`, DAILY_TASK_NAMESPACE);
}

/** Fixed namespace for deterministic medication log ids. Never change it. */
const MEDICATION_LOG_NAMESPACE = 'b3d4a1f2-7c5e-4e8b-9f1a-5d2c8e6b4a17';

/**
 * Same prescription and scheduled time always give the same id, so a dose recorded on two devices
 * (or retried) is a single record and never breaks the backend's unique constraint.
 */
export function medicationLogId(prescriptionId: string, scheduledTime: number): string {
  return uuidv5(`${prescriptionId}:${scheduledTime}`, MEDICATION_LOG_NAMESPACE);
}

/** Fixed namespace for deterministic family message read ids. Never change it. */
const FAMILY_MESSAGE_READ_NAMESPACE = 'a8c2e4f6-1b3d-4e5f-9a7c-6d8e0f1a2b3c';

/**
 * Same message and reader always give the same id, so marking read on two devices
 * (or retries) upserts a single receipt.
 */
export function familyMessageReadId(messageId: string, userId: string): string {
  return uuidv5(`${messageId}:${userId}`, FAMILY_MESSAGE_READ_NAMESPACE);
}

/** Makes WatermelonDB use UUID v4 for every record created locally. Call before creating records. */
export function installIdGenerator(): void {
  setGenerator(newUuid);
}
