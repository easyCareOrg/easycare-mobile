import { Text, View } from 'react-native';

interface TasksProgressProps {
  completed: number;
  total: number;
}

export function TasksProgress({ completed, total }: TasksProgressProps) {
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <View>
      <View className="flex-row items-center justify-between">
        <Text className="text-sm font-medium text-slate-600">
          {completed} de {total} completadas
        </Text>
        <Text className="text-sm font-extrabold text-teal-700">{percent}%</Text>
      </View>
      <View className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-200">
        <View className="h-full rounded-full bg-teal-700" style={{ width: `${percent}%` }} />
      </View>
    </View>
  );
}
