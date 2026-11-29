import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TaskSheetOutcome } from '@/components/tasks/TaskActionSheet';
import type { DailyTask } from '@/database/models';
import { resolveTask } from '@/database/repositories/dailyTasks';
import { cancelTaskReminders } from '@/services/reminderScheduler';
import { runSyncSafe } from '@/services/syncService';

export type TaskSheetState = {
  task: DailyTask;
  outcome: TaskSheetOutcome;
} | null;

type UseTaskResolutionOptions = {
  caregiverId: string | null;
  onResolved?: (outcome: TaskSheetOutcome) => void;
};

/**
 * Reusable daily-task completion/skip state machine shared by AdditiveTasksScreen and Homepage.
 */
export function useTaskResolution({ caregiverId, onResolved }: UseTaskResolutionOptions) {
  const { t } = useTranslation('errors');
  const [taskSheet, setTaskSheet] = useState<TaskSheetState>(null);
  const [isSavingTask, setSavingTask] = useState(false);
  const [taskSheetError, setTaskSheetError] = useState<string | null>(null);

  const openTaskSheet = useCallback((task: DailyTask, outcome: TaskSheetOutcome) => {
    setTaskSheetError(null);
    setTaskSheet({ task, outcome });
  }, []);

  const closeTaskSheet = useCallback(() => {
    if (!isSavingTask) {
      setTaskSheet(null);
    }
  }, [isSavingTask]);

  const submitTaskOutcome = useCallback(
    async (note: string, outcomeOverride?: TaskSheetOutcome) => {
      if (!taskSheet || !caregiverId) {
        return;
      }
      const outcome = outcomeOverride ?? taskSheet.outcome;
      setSavingTask(true);
      setTaskSheetError(null);
      try {
        await resolveTask(taskSheet.task, {
          outcome,
          caregiverId,
          note,
        });
        void cancelTaskReminders(taskSheet.task.id);
        setTaskSheet(null);
        onResolved?.(outcome);
        void runSyncSafe();
      } catch (submitError) {
        setTaskSheetError(
          submitError instanceof Error && submitError.message
            ? submitError.message
            : t('generic.saveFailedShort'),
        );
      } finally {
        setSavingTask(false);
      }
    },
    [caregiverId, onResolved, taskSheet, t],
  );

  return {
    taskSheet,
    isSavingTask,
    taskSheetError,
    openTaskSheet,
    closeTaskSheet,
    submitTaskOutcome,
  };
}
