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

/** A person's daily overview; resolved records and other people never become pending items. */
export function caregiverHomeSummary<
  TAudio extends HandoverAudioSummaryItem = HandoverAudioSummaryItem,
>(elderlyId: string, tasks: TodayTask[], doses: Dose[], handoverAudios: TAudio[] = []) {
  const ownTasks = tasks.filter(({ task }) => task.elderlyId === elderlyId);
  const completed = ownTasks.filter(({ task }) => task.status === 'COMPLETED').length;
  const pendingTasks = ownTasks.filter(({ task }) => task.status === 'PENDING');
  const upcomingTasks = [...pendingTasks]
    .sort(
      (a, b) =>
        (a.scheduledTime ?? '99:99').localeCompare(b.scheduledTime ?? '99:99') ||
        a.title.localeCompare(b.title),
    )
    .slice(0, 3);
  const pendingDoses = doses
    .filter((dose) => dose.prescription.elderlyId === elderlyId && dose.status === 'PENDING')
    .sort((a, b) => a.scheduledTime - b.scheduledTime);
  const ownAudios = handoverAudios
    .filter((audio) => audio.elderlyId === elderlyId)
    .sort((a, b) => toTimestamp(b.recordedAt) - toTimestamp(a.recordedAt));

  return {
    completed,
    total: ownTasks.length,
    percent: ownTasks.length > 0 ? Math.round((completed / ownTasks.length) * 100) : 0,
    upcomingTasks,
    remainingPendingTaskCount: Math.max(0, pendingTasks.length - upcomingTasks.length),
    nextTask: upcomingTasks[0] ?? null,
    pendingDose: pendingDoses[0] ?? null,
    pendingDoseCount: pendingDoses.length,
    latestHandoverAudio: ownAudios[0] ?? null,
  };
}
