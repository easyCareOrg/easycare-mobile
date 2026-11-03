import type { Dose } from '@/hooks/useTodayDoses';
import type { TodayTask } from '@/hooks/useTodayTasks';

/** A person's daily overview; resolved records and other people never become pending items. */
export function caregiverHomeSummary(elderlyId: string, tasks: TodayTask[], doses: Dose[]) {
  const ownTasks = tasks.filter(({ task }) => task.elderlyId === elderlyId);
  const completed = ownTasks.filter(({ task }) => task.status === 'COMPLETED').length;
  const upcomingTasks = ownTasks
    .filter(({ task }) => task.status === 'PENDING')
    .sort(
      (a, b) =>
        (a.scheduledTime ?? '99:99').localeCompare(b.scheduledTime ?? '99:99') ||
        a.title.localeCompare(b.title),
    )
    .slice(0, 3);
  const pendingDoses = doses
    .filter((dose) => dose.prescription.elderlyId === elderlyId && dose.status === 'PENDING')
    .sort((a, b) => a.scheduledTime - b.scheduledTime);

  return {
    completed,
    total: ownTasks.length,
    percent: ownTasks.length > 0 ? Math.round((completed / ownTasks.length) * 100) : 0,
    upcomingTasks,
    pendingDose: pendingDoses[0] ?? null,
    pendingDoseCount: pendingDoses.length,
  };
}
