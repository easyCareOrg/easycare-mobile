import { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { Info, Plus } from 'lucide-react-native';
import type { DailyTask, RoutineDraft } from '@/api';
import { RoutineFormSheet } from '@/components/tasks/RoutineFormSheet';
import { RoutineTaskCard } from '@/components/tasks/RoutineTaskCard';
import { TasksProgress } from '@/components/tasks/TasksProgress';
import { useDailyTasks } from '@/hooks/useDailyTasks';

/** Hoja abierta: crear (`task` ausente) o editar la rutina de una tarjeta. */
type SheetState = { task?: DailyTask } | null;

function confirmDelete(title: string, onConfirm: () => void) {
  const message = `¿Quieres eliminar «${title}»?`;
  if (Platform.OS === 'web') {
    if (window.confirm(message)) {
      onConfirm();
    }
    return;
  }
  Alert.alert('Eliminar actividad', message, [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Eliminar', style: 'destructive', onPress: onConfirm },
  ]);
}

export default function TasksPage() {
  const { tasks, completedCount, isLoading, error, addRoutine, editRoutine, removeTask } =
    useDailyTasks();
  const [sheet, setSheet] = useState<SheetState>(null);
  const [isSaving, setSaving] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);

  const today = new Date().toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  function openSheet(task?: DailyTask) {
    setSheetError(null);
    setSheet({ task });
  }

  async function submitRoutine(draft: RoutineDraft) {
    if (!sheet) {
      return;
    }
    setSaving(true);
    setSheetError(null);
    try {
      if (sheet.task) {
        await editRoutine(sheet.task, draft);
      } else {
        await addRoutine(draft);
      }
      setSheet(null);
    } catch (submitError) {
      setSheetError(submitError instanceof Error ? submitError.message : 'No se pudo guardar');
    } finally {
      setSaving(false);
    }
  }

  function deleteTask(task: DailyTask) {
    confirmDelete(task.routineTitle ?? 'Actividad', () => {
      // The hook already exposes the failure through `error`.
      removeTask(task).catch(() => undefined);
    });
  }

  return (
    <View className="flex-1 bg-slate-50">
      <ScrollView contentContainerClassName="gap-4 px-4 py-6">
        <View className="flex-row items-start justify-between">
          <View className="flex-1">
            <Text className="text-2xl font-extrabold text-slate-900">Actividades del día</Text>
            <Text className="mt-1 text-base text-slate-500">{today}</Text>
          </View>
          <Pressable
            className="flex-row items-center gap-2 rounded-xl bg-teal-700 px-4 py-3 active:bg-teal-800"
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

        <TasksProgress completed={completedCount} total={tasks.length} />

        {isLoading ? (
          <Text className="py-10 text-center text-slate-500">Cargando actividades…</Text>
        ) : tasks.length === 0 ? (
          <Text className="py-10 text-center text-slate-500">Hoy no hay actividades.</Text>
        ) : (
          tasks.map((task) => (
            <RoutineTaskCard key={task.id} task={task} onEdit={openSheet} onDelete={deleteTask} />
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
          task={sheet.task}
        />
      ) : null}
    </View>
  );
}
