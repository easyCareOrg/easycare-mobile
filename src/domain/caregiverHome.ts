import type { Dose } from '@/hooks/useTodayDoses';
import type { TodayTask } from '@/hooks/useTodayTasks';

export type HandoverAudioSummaryItem = {
  id: string;
  elderlyId: string;
  audioUrl: string;
  localAudioPath?: string | null;
  urlType?: 'LOCAL' | 'REMOTE' | null;
  processingStatus?:
    | 'PENDING'
    | 'UPLOADING'
    | 'UPLOADED'
    | 'PROCESSING'
    | 'EXTRACTING'
    | 'COMPLETED'
    | 'ERROR'
    | null;
  transcriptionText?: string | null;
  summaryText?: string | null;
  recordedAt?: Date | number | string | null;
};

export type VitalSignSummaryInput = {
  id: string;
  elderlyId: string;
  type: string;
  customVitalTypeId?: string | null;
  customName?: string | null;
  measuredAt?: Date | number | string | null;
};

function toTimestamp(value: Date | number | string | null | undefined): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (value instanceof Date) {
    const time = value.getTime();
    return Number.isFinite(time) ? time : 0;
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = new Date(value).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function compareTasksByTime(a: TodayTask, b: TodayTask): number {
  return (
    (a.scheduledTime ?? '99:99').localeCompare(b.scheduledTime ?? '99:99') ||
    a.title.localeCompare(b.title)
  );
}

/**
 * Picks the most recent vital sign reading per type for the selected elderly person,
 * ordered newest first (matches the Homepage Coordinator vitals carousel).
 */
export function selectLatestVitalSignsByType<TVital extends VitalSignSummaryInput>(
  elderlyId: string,
  vitals: TVital[],
): TVital[] {
  const sorted = vitals
    .filter((item) => item.elderlyId === elderlyId)
    .sort((a, b) => toTimestamp(b.measuredAt) - toTimestamp(a.measuredAt));

  const seenTypes = new Set<string>();
  const latest: TVital[] = [];
  for (const item of sorted) {
    const key =
      item.type === 'CUSTOM'
        ? `CUSTOM:${item.customVitalTypeId || item.customName || item.id}`
        : item.type;
    if (seenTypes.has(key)) {
      continue;
    }
    seenTypes.add(key);
    latest.push(item);
  }
  return latest;
}

/** A person's daily overview; resolved records and other people never become pending items. */
export function caregiverHomeSummary<
  TAudio extends HandoverAudioSummaryItem = HandoverAudioSummaryItem,
>(elderlyId: string, tasks: TodayTask[], doses: Dose[], handoverAudios: TAudio[] = []) {
  const ownTasks = tasks.filter(({ task }) => task.elderlyId === elderlyId);
  const completed = ownTasks.filter(({ task }) => task.status === 'COMPLETED').length;
  const pendingTasks = ownTasks.filter(({ task }) => task.status === 'PENDING');
  const resolvedTasks = ownTasks.filter(({ task }) => task.status !== 'PENDING');

  const sortedPendingTasks = [...pendingTasks].sort(compareTasksByTime);
  const sortedResolvedTasks = [...resolvedTasks].sort(compareTasksByTime);

  const upcomingTasks = sortedPendingTasks.slice(0, 3);
  // Homepage displays up to 5 tasks of today: pending first, then completed/skipped.
  const homeTasks = [...sortedPendingTasks, ...sortedResolvedTasks].slice(0, 5);

  const ownDoses = doses.filter((dose) => dose.prescription.elderlyId === elderlyId);
  const pendingDoses = ownDoses
    .filter((dose) => dose.status === 'PENDING')
    .sort((a, b) => a.scheduledTime - b.scheduledTime);
  const resolvedDoses = ownDoses
    .filter((dose) => dose.status !== 'PENDING')
    .sort((a, b) => b.scheduledTime - a.scheduledTime);
  // Homepage displays up to 3 doses of today: earliest pending first, then latest resolved.
  const featuredDoses = [...pendingDoses, ...resolvedDoses].slice(0, 3);

  const ownAudios = handoverAudios
    .filter((audio) => audio.elderlyId === elderlyId)
    .sort((a, b) => toTimestamp(b.recordedAt) - toTimestamp(a.recordedAt));

  return {
    completed,
    total: ownTasks.length,
    percent: ownTasks.length > 0 ? Math.round((completed / ownTasks.length) * 100) : 0,
    upcomingTasks,
    homeTasks,
    remainingPendingTaskCount: Math.max(0, pendingTasks.length - upcomingTasks.length),
    nextTask: upcomingTasks[0] ?? null,
    pendingDose: pendingDoses[0] ?? null,
    pendingDoseCount: pendingDoses.length,
    featuredDoses,
    latestHandoverAudio: ownAudios[0] ?? null,
  };
}
