import { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { Info, Plus } from 'lucide-react-native';
import { RoutineFormSheet } from '@/components/tasks/RoutineFormSheet';
import { RoutineTaskCard } from '@/components/tasks/RoutineTaskCard';
import { TasksProgress } from '@/components/tasks/TasksProgress';
import { describeRule } from '@/constants/routines';
import type { Routine } from '@/database/models';
import {
  createRoutine,
  deleteRoutine,
  updateRoutine,
  type RoutineInput,
} from '@/database/repositories/routines';
import { useRoutines } from '@/hooks/useRoutines';
import { useTodayTasks } from '@/hooks/useTodayTasks';

/** Hoja abierta: crear (`routine` ausente) o editar una rutina. */
type SheetState = { routine?: Routine } | null;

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

export default function FamilyTasksScreen() {
  // The coordinator's device deletes routines whose last day has passed.
  const todayTasks = useTodayTasks({ deleteExpiredRoutines: true });
  const { routines, elderlyId, isLoading: isLoadingRoutines } = useRoutines();
  const [sheet, setSheet] = useState<SheetState>(null);
  const [isSaving, setSaving] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { today } = todayTasks;
  const todayLabel = new Date().toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  function openSheet(routine?: Routine) {
    setSheetError(null);
    setSheet({ routine });
  }

  async function submitRoutine(draft: RoutineInput) {
    if (!sheet) {
      return;
    }
    setSaving(true);
    setSheetError(null);
    try {
      if (sheet.routine) {
        await updateRoutine(sheet.routine, draft, today);
      } else {
        if (!elderlyId) {
          throw new Error('No se ha podido identificar a la persona mayor.');
        }
        await createRoutine(elderlyId, draft, today);
      }
      setSheet(null);
    } catch (submitError) {
      setSheetError(errorMessage(submitError, 'No se pudo guardar'));
    } finally {
      setSaving(false);
    }
  }

  /** Soft delete; pending tasks after today are retired, the history is kept. */
  function removeRoutine(routine: Routine) {
    confirmDelete(routine.title, () => {
      setActionError(null);
      deleteRoutine(routine, today).catch((deleteError: unknown) =>
        setActionError(errorMessage(deleteError, 'No se pudo eliminar la rutina')),
      );
    });
  }

  const error = actionError ?? todayTasks.error;
  const canCreate = !todayTasks.isLoading && elderlyId !== null;

  return (
    <View className="flex-1 bg-slate-50">
      <ScrollView contentContainerClassName="gap-4 px-4 py-6">
        <View className="flex-row items-start justify-between">
          <View className="flex-1">
            <Text className="text-2xl font-extrabold text-slate-900">Actividades del día</Text>
            <Text className="mt-1 text-base text-slate-500">{todayLabel}</Text>
          </View>
          <Pressable
            className={`flex-row items-center gap-2 rounded-xl px-4 py-3 ${
              canCreate ? 'bg-teal-700 active:bg-teal-800' : 'bg-slate-300'
            }`}
            disabled={!canCreate}
            onPress={() => openSheet()}
          >
            <Plus color="#ffffff" size={18} strokeWidth={2.5} />
            <Text className="font-bold text-white">Nueva rutina</Text>
          </Pressable>
        </View>

        <View className="flex-row items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3">
          <Info color="#1d4ed8" size={16} />
          <Text className="flex-1 text-sm text-blue-700">
            Como coordinador puedes añadir, editar y eliminar rutinas.
          </Text>
        </View>

        {error ? (
          <Text className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</Text>
        ) : null}

        {!todayTasks.isLoading && !todayTasks.hasElderly ? (
          <Text className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700">
            No hay ninguna persona mayor asociada a tu cuenta en este dispositivo.
          </Text>
        ) : null}

        <Text className="mt-2 text-xl font-extrabold text-slate-900">Tareas de hoy</Text>

        <TasksProgress completed={todayTasks.completedCount} total={todayTasks.tasks.length} />

        {todayTasks.isLoading ? (
          <Text className="py-10 text-center text-slate-500">Cargando actividades…</Text>
        ) : todayTasks.tasks.length === 0 ? (
          <Text className="py-10 text-center text-slate-500">Hoy no hay actividades.</Text>
        ) : (
          // Read-only: routines are managed in the "Rutinas" section below.
          todayTasks.tasks.map(({ task, routine, title, description, scheduledTime }) => (
            <RoutineTaskCard
              key={task.id}
              completedAt={task.completedAt}
              description={description}
              notes={task.notes}
              recurrenceLabel={routine ? describeRule(routine.rule, today) : null}
              scheduledTime={scheduledTime}
              status={task.status}
              title={title}
            />
          ))
        )}

        <Text className="mt-4 text-xl font-extrabold text-slate-900">Rutinas</Text>

        {isLoadingRoutines ? (
          <Text className="py-6 text-center text-slate-500">Cargando rutinas…</Text>
        ) : routines.length === 0 ? (
          <Text className="py-6 text-center text-slate-500">Todavía no hay rutinas.</Text>
        ) : (
          routines.map((routine) => (
            <RoutineTaskCard
              key={routine.id}
              description={routine.description}
              onDelete={() => removeRoutine(routine)}
              onEdit={() => openSheet(routine)}
              recurrenceLabel={describeRule(routine.rule, today)}
              scheduledTime={routine.scheduledTime}
              title={routine.title}
            />
          ))
        )}
      </ScrollView>

      {sheet ? (
        <RoutineFormSheet
          errorMessage={sheetError}
          isSaving={isSaving}
          onClose={() => setSheet(null)}
          onSubmit={(draft) => {
            void submitRoutine(draft);
          }}
          routine={sheet.routine}
        />
      ) : null}
    </View>
  );
}
