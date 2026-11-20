import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { CalendarClock, Info, Plus } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import { RoutineFormSheet } from '@/components/tasks/RoutineFormSheet';
import { RoutineTaskCard } from '@/components/tasks/RoutineTaskCard';
import { TaskActionSheet, type TaskSheetOutcome } from '@/components/tasks/TaskActionSheet';
import { TasksProgress } from '@/components/tasks/TasksProgress';
import { ScreenHeading } from '@/components/ui/ScreenHeading';
import { describeRule } from '@/constants/routines';
import { ui } from '@/constants/theme';
import type { DailyTask, Routine } from '@/database/models';
import { resolveTask } from '@/database/repositories/dailyTasks';
import {
  createRoutine,
  deleteRoutine,
  updateRoutine,
  type RoutineInput,
} from '@/database/repositories/routines';
import { useRoutines } from '@/hooks/useRoutines';
import { useTodayTasks } from '@/hooks/useTodayTasks';
import { cancelTaskReminders } from '@/services/reminderScheduler';
import { runSyncSafe } from '@/services/syncService';

type RoutineSheetState = { routine?: Routine } | null;
type TaskSheetState = { task: DailyTask; outcome: TaskSheetOutcome } | null;

type Props = {
  canCoordinate: boolean;
  canCaregive: boolean;
};

function confirmDelete(title: string, onConfirm: () => void) {
  const message = `¿Quieres eliminar «${title}»? El historial se conserva.`;
  if (Platform.OS === 'web') {
    if (window.confirm(message)) {
      onConfirm();
    }
    return;
  }
  Alert.alert('Eliminar rutina', message, [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Eliminar', style: 'destructive', onPress: onConfirm },
  ]);
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export default function AdditiveTasksScreen({ canCoordinate, canCaregive }: Props) {
  const { user } = useAuth();
  const router = useRouter();
  const { taskId } = useLocalSearchParams<{ taskId?: string }>();
  const todayTasks = useTodayTasks({ deleteExpiredRoutines: canCoordinate });
  const { routines, elderlyId, isLoading: isLoadingRoutines } = useRoutines();

  const [routineSheet, setRoutineSheet] = useState<RoutineSheetState>(null);
  const [isSavingRoutine, setSavingRoutine] = useState(false);
  const [routineSheetError, setRoutineSheetError] = useState<string | null>(null);

  const [taskSheet, setTaskSheet] = useState<TaskSheetState>(null);
  const [isSavingTask, setSavingTask] = useState(false);
  const [taskSheetError, setTaskSheetError] = useState<string | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);

  const { today } = todayTasks;
  const todayLabel = new Date().toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  function openRoutineSheet(routine?: Routine) {
    setRoutineSheetError(null);
    setRoutineSheet({ routine });
  }

  async function submitRoutine(draft: RoutineInput) {
    if (!routineSheet) {
      return;
    }
    setSavingRoutine(true);
    setRoutineSheetError(null);
    try {
      if (routineSheet.routine) {
        await updateRoutine(routineSheet.routine, draft, today);
      } else {
        if (!elderlyId) {
          throw new Error('No se ha podido identificar a la persona mayor.');
        }
        await createRoutine(elderlyId, draft, today);
      }
      setRoutineSheet(null);
      void runSyncSafe();
    } catch (submitError) {
      setRoutineSheetError(errorMessage(submitError, 'No se pudo guardar'));
    } finally {
      setSavingRoutine(false);
    }
  }

  function removeRoutine(routine: Routine) {
    confirmDelete(routine.title, () => {
      setActionError(null);
      deleteRoutine(routine, today)
        .then(() => {
          void runSyncSafe();
        })
        .catch((deleteError: unknown) =>
          setActionError(errorMessage(deleteError, 'No se pudo eliminar la rutina')),
        );
    });
  }

  function openTaskSheet(task: DailyTask, outcome: TaskSheetOutcome) {
    setTaskSheetError(null);
    setTaskSheet({ task, outcome });
  }

  useEffect(() => {
    if (!canCaregive || !taskId || typeof taskId !== 'string') {
      return;
    }
    const match = todayTasks.tasks.find(({ task }) => task.id === taskId);
    if (!match || match.task.status !== 'PENDING') {
      return;
    }
    // Defer setState so it is not synchronous with the effect body
    // (react-hooks/set-state-in-effect + React Compiler).
    const timeoutId = setTimeout(() => {
      openTaskSheet(match.task, 'COMPLETED');
    }, 0);
    return () => clearTimeout(timeoutId);
  }, [canCaregive, taskId, todayTasks.tasks]);

  async function submitTaskOutcome(note: string) {
    if (!taskSheet || !user) {
      return;
    }
    setSavingTask(true);
    setTaskSheetError(null);
    try {
      await resolveTask(taskSheet.task, {
        outcome: taskSheet.outcome,
        caregiverId: user.userId,
        note,
      });
      void cancelTaskReminders(taskSheet.task.id);
      setTaskSheet(null);
      void runSyncSafe();
    } catch (submitError) {
      setTaskSheetError(errorMessage(submitError, 'No se pudo guardar'));
    } finally {
      setSavingTask(false);
    }
  }

  const error = actionError ?? todayTasks.error;
  const canCreateRoutine = canCoordinate && !todayTasks.isLoading && elderlyId !== null;

  return (
    <View className="flex-1 bg-slate-50">
      <ScrollView contentContainerClassName={ui.content}>
        <ScreenHeading
          title="Actividades del día"
          subtitle={todayLabel}
          action={
            canCoordinate ? (
              <Pressable
                accessibilityRole="button"
                className={ui.primaryButton}
                disabled={!canCreateRoutine}
                onPress={() => openRoutineSheet()}
              >
                <Plus color="#ffffff" size={18} strokeWidth={2.5} />
                <Text className={ui.buttonText}>Nueva rutina</Text>
              </Pressable>
            ) : undefined
          }
        />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Abrir calendarios de visitas y turnos"
          onPress={() =>
            router.push({
              pathname: '/shifts',
              params: { from: 'activities', tab: 'visits' },
            } as Href)
          }
          className="flex-row items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 active:bg-slate-50"
        >
          <CalendarClock color="#0f766e" size={18} />
          <View className="flex-1">
            <Text className="text-base font-semibold text-slate-900">Visitas y turnos</Text>
            <Text className="text-sm text-slate-500">
              {canCoordinate
                ? 'Organiza citas médicas y turnos del equipo'
                : 'Consulta las próximas visitas y los turnos del círculo'}
            </Text>
          </View>
        </Pressable>

        {canCoordinate ? (
          <View className="flex-row items-center gap-3 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3">
            <Info color="#0f766e" size={16} />
            <Text className="flex-1 text-sm text-teal-800">
              {canCaregive
                ? 'Tienes permisos de coordinación y cuidado: puedes completar tareas de hoy y también configurar las rutinas.'
                : 'Como coordinador puedes supervisar el día y añadir, editar o eliminar rutinas.'}
            </Text>
          </View>
        ) : null}

        {error ? (
          <Text className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</Text>
        ) : null}

        {!todayTasks.isLoading && !todayTasks.hasElderly ? (
          <Text className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700">
            No tienes ninguna persona mayor asignada en este dispositivo.
          </Text>
        ) : null}

        {canCoordinate ? <Text className={`mt-2 ${ui.sectionTitle}`}>Tareas de hoy</Text> : null}

        <TasksProgress completed={todayTasks.completedCount} total={todayTasks.tasks.length} />

        {todayTasks.isLoading ? (
          <Text className="py-10 text-center text-slate-500">Cargando actividades…</Text>
        ) : todayTasks.tasks.length === 0 ? (
          <Text className="py-10 text-center text-slate-500">Hoy no hay actividades.</Text>
        ) : (
          todayTasks.tasks.map(({ task, routine, title, description, scheduledTime }) => (
            <RoutineTaskCard
              key={task.id}
              completedAt={task.completedAt}
              description={description}
              isCritical={Boolean(routine?.isCritical)}
              notes={task.notes}
              onComplete={
                canCaregive && task.status === 'PENDING'
                  ? () => openTaskSheet(task, 'COMPLETED')
                  : undefined
              }
              onSkip={
                canCaregive && task.status === 'PENDING'
                  ? () => openTaskSheet(task, 'SKIPPED')
                  : undefined
              }
              recurrenceLabel={canCoordinate && routine ? describeRule(routine.rule, today) : null}
              scheduledTime={scheduledTime}
              status={task.status}
              title={title}
            />
          ))
        )}

        {canCoordinate ? (
          <>
            <Text className={`mt-4 ${ui.sectionTitle}`}>Rutinas</Text>

            {isLoadingRoutines ? (
              <Text className="py-6 text-center text-slate-500">Cargando rutinas…</Text>
            ) : routines.length === 0 ? (
              <Text className="py-6 text-center text-slate-500">Todavía no hay rutinas.</Text>
            ) : (
              routines.map((routine) => (
                <RoutineTaskCard
                  key={routine.id}
                  description={routine.description}
                  isCritical={Boolean(routine.isCritical)}
                  onDelete={() => removeRoutine(routine)}
                  onEdit={() => openRoutineSheet(routine)}
                  recurrenceLabel={describeRule(routine.rule, today)}
                  scheduledTime={routine.scheduledTime}
                  title={routine.title}
                />
              ))
            )}
          </>
        ) : null}
      </ScrollView>

      {canCoordinate && routineSheet ? (
        <RoutineFormSheet
          errorMessage={routineSheetError}
          isSaving={isSavingRoutine}
          onClose={() => setRoutineSheet(null)}
          onSubmit={(draft) => {
            void submitRoutine(draft);
          }}
          routine={routineSheet.routine}
        />
      ) : null}

      {canCaregive && taskSheet ? (
        <TaskActionSheet
          errorMessage={taskSheetError}
          isSaving={isSavingTask}
          onClose={() => setTaskSheet(null)}
          onSubmit={(note) => {
            void submitTaskOutcome(note);
          }}
          outcome={taskSheet.outcome}
        />
      ) : null}
    </View>
  );
}
