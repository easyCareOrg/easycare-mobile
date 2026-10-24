import { ScrollView, Text, View } from 'react-native';
import { RoutineTaskCard } from '@/components/tasks/RoutineTaskCard';
import { TasksProgress } from '@/components/tasks/TasksProgress';
import { useTodayTasks } from '@/hooks/useTodayTasks';

/** Today's tasks for the caregiver, read-only and sorted by time. */
export default function CaregiverTasksPage() {
  const { tasks, completedCount, hasElderly, isLoading, error } = useTodayTasks();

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
              scheduledTime={scheduledTime}
              status={task.status}
              title={title}
            />
          ))
        )}
      </ScrollView>
    </View>
  );
}
