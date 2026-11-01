import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useAuth } from '@/auth/AuthContext';
import { TaskActionSheet, type TaskSheetOutcome } from '@/components/tasks/TaskActionSheet';
import { RoutineTaskCard } from '@/components/tasks/RoutineTaskCard';
import { TasksProgress } from '@/components/tasks/TasksProgress';
import type { DailyTask } from '@/database/models';
import { resolveTask } from '@/database/repositories/dailyTasks';
import { useTodayTasks } from '@/hooks/useTodayTasks';

type SheetState = { task: DailyTask; outcome: TaskSheetOutcome } | null;

/** Today's tasks for the caregiver, sorted by time; pending ones can be completed or skipped. */
export default function CaregiverTasksScreen() {
  const { user } = useAuth();
  const { tasks, completedCount, hasElderly, isLoading, error } = useTodayTasks();
  const [sheet, setSheet] = useState<SheetState>(null);
  const [isSaving, setSaving] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);

  function openSheet(task: DailyTask, outcome: TaskSheetOutcome) {
    setSheetError(null);
    setSheet({ task, outcome });
  }

  async function submitSheet(note: string) {
    if (!sheet || !user) {
      return;
    }
    setSaving(true);
    setSheetError(null);
    try {
      await resolveTask(sheet.task, { outcome: sheet.outcome, caregiverId: user.userId, note });
      setSheet(null);
    } catch (submitError) {
      setSheetError(submitError instanceof Error ? submitError.message : 'No se pudo guardar');
    } finally {
      setSaving(false);
    }
  }

  const todayLabel = new Date().toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <View className="flex-1 bg-slate-50">
      <ScrollView contentContainerClassName="gap-4 px-4 py-6">
        <View>
          <Text className="text-2xl font-extrabold text-slate-900">Actividades del día</Text>
          <Text className="mt-1 text-base text-slate-500">{todayLabel}</Text>
        </View>

        {error ? (
          <Text className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</Text>
        ) : null}

        {!isLoading && !hasElderly ? (
          <Text className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700">
            No tienes ninguna persona mayor asignada en este dispositivo.
          </Text>
        ) : null}

        <TasksProgress completed={completedCount} total={tasks.length} />

        {isLoading ? (
          <Text className="py-10 text-center text-slate-500">Cargando actividades…</Text>
        ) : tasks.length === 0 ? (
          <Text className="py-10 text-center text-slate-500">Hoy no hay actividades.</Text>
        ) : (
          tasks.map(({ task, title, description, scheduledTime }) => (
            <RoutineTaskCard
              key={task.id}
              completedAt={task.completedAt}
              description={description}
              notes={task.notes}
              onComplete={
                task.status === 'PENDING' ? () => openSheet(task, 'COMPLETED') : undefined
              }
              onSkip={task.status === 'PENDING' ? () => openSheet(task, 'SKIPPED') : undefined}
              scheduledTime={scheduledTime}
              status={task.status}
              title={title}
            />
          ))
        )}
      </ScrollView>

      {sheet ? (
        <TaskActionSheet
          errorMessage={sheetError}
          isSaving={isSaving}
          onClose={() => setSheet(null)}
          onSubmit={(note) => {
            void submitSheet(note);
          }}
          outcome={sheet.outcome}
        />
      ) : null}
    </View>
  );
}
