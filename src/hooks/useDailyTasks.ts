import { useCallback, useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import {
  createDailyTask,
  createRoutine,
  deleteDailyTask,
  getDailyTasks,
  getFamilyCoordinator,
  updateRoutine,
  type DailyTask,
  type RoutineDraft,
} from '@/api';

export type DailyTasksState = {
  tasks: DailyTask[];
  completedCount: number;
  isLoading: boolean;
  error: string | null;
  addRoutine: (draft: RoutineDraft) => Promise<void>;
  editRoutine: (task: DailyTask, draft: RoutineDraft) => Promise<void>;
  removeTask: (task: DailyTask) => Promise<void>;
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Ha ocurrido un error inesperado';
}

/** Tareas del día del coordinador familiar + acciones sobre rutinas. */
export function useDailyTasks(): DailyTasksState {
  const [elderlyId, setElderlyId] = useState<string | null>(null);
  const [tasks, setTasks] = useState<DailyTask[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const today = format(new Date(), 'yyyy-MM-dd');

  const load = useCallback(async () => {
    try {
      const coordinator = await getFamilyCoordinator();
      setElderlyId(coordinator.elderlyId);
      setTasks(await getDailyTasks(coordinator.elderlyId, today));
      setError(null);
    } catch (loadError) {
      setError(errorMessage(loadError));
    } finally {
      setIsLoading(false);
    }
  }, [today]);

  useEffect(() => {
    // Defer so setState inside `load` is not synchronous with the effect body.
    const timeoutId = setTimeout(() => {
      void load();
    }, 0);

    return () => clearTimeout(timeoutId);
  }, [load]);

  const run = useCallback(
    async (action: () => Promise<void>) => {
      try {
        await action();
        await load();
      } catch (actionError) {
        setError(errorMessage(actionError));
        throw actionError;
      }
    },
    [load],
  );

  const addRoutine = useCallback(
    (draft: RoutineDraft) =>
      run(async () => {
        if (!elderlyId) {
          throw new Error('No se ha podido identificar a la persona mayor.');
        }
        const routine = await createRoutine({ elderlyId, ...draft });
        await createDailyTask({ elderlyId, routineId: routine.id, scheduledDate: today });
      }),
    [elderlyId, run, today],
  );

  const editRoutine = useCallback(
    (task: DailyTask, draft: RoutineDraft) =>
      run(async () => {
        if (!elderlyId || !task.routineId) {
          throw new Error('Esta actividad no tiene una rutina asociada.');
        }
        await updateRoutine(task.routineId, { elderlyId, ...draft });
      }),
    [elderlyId, run],
  );

  const removeTask = useCallback((task: DailyTask) => run(() => deleteDailyTask(task.id)), [run]);

  const completedCount = useMemo(
    () => tasks.filter((task) => task.status === 'COMPLETED').length,
    [tasks],
  );

  return { tasks, completedCount, isLoading, error, addRoutine, editRoutine, removeTask };
}
