import { useEffect, useMemo } from 'react';
import { useTodayDoses } from '@/hooks/useTodayDoses';
import { useTodayTasks } from '@/hooks/useTodayTasks';
import { useI18n } from '@/i18n';
import { rescheduleCaregiverReminders } from '@/services/reminderScheduler';
import { useSyncStatus } from '@/sync/SyncProvider';

/** Keeps local caregiver reminders aligned with today's pending doses and timed tasks. */
export function useCaregiverReminderSync(enabled: boolean) {
  const { dosesByElderly } = useTodayDoses();
  const { tasks } = useTodayTasks({ deleteExpiredRoutines: false });
  const sync = useSyncStatus();
  const { language } = useI18n();

  const doses = useMemo(() => Array.from(dosesByElderly.values()).flat(), [dosesByElderly]);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    void rescheduleCaregiverReminders({ doses, tasks });
  }, [enabled, doses, tasks, sync.lastSyncedAt, language]);
}
