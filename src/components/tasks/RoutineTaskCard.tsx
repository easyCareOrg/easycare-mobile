import { Pressable, Text, View } from 'react-native';
import { Check, Clock, Pencil, Trash2 } from 'lucide-react-native';
import type { DailyTask } from '@/api';
import { RECURRENCE_LABELS, TASK_STATUS_LABELS } from '@/constants/routines';
import { formatTime, formatTimeFromDateTime } from '@/utils/time';

interface RoutineTaskCardProps {
  task: DailyTask;
  onEdit: (task: DailyTask) => void;
  onDelete: (task: DailyTask) => void;
}

export function RoutineTaskCard({ task, onEdit, onDelete }: RoutineTaskCardProps) {
  const completed = task.status === 'COMPLETED';

  return (
    <View
      className={`flex-row gap-3 rounded-2xl border p-4 ${
        completed ? 'border-green-500 bg-green-100' : 'border-slate-200 bg-white'
      }`}
    >
      <View
        className={`h-9 w-9 items-center justify-center rounded-full ${
          completed ? 'bg-green-600' : 'bg-slate-200'
        }`}
      >
        {completed ? <Check color="#ffffff" size={18} strokeWidth={3} /> : null}
      </View>

      <View className="flex-1">
        <View className="flex-row flex-wrap items-center gap-2">
          <Text className="text-base font-bold text-slate-900">
            {task.routineTitle ?? 'Actividad'}
          </Text>
          <View className={`rounded-full px-2.5 py-0.5 ${completed ? '' : 'bg-amber-100'}`}>
            <Text
              className={`text-xs font-bold uppercase ${
                completed ? 'text-green-600' : 'text-amber-600'
              }`}
            >
              {TASK_STATUS_LABELS[task.status]}
            </Text>
          </View>
        </View>

        {task.routineDescription ? (
          <Text className="mt-1 text-sm text-slate-600">{task.routineDescription}</Text>
        ) : null}

        <View className="mt-2 flex-row items-center gap-2">
          <Clock color="#94a3b8" size={14} />
          <Text className="font-mono text-sm text-slate-400">{formatTime(task.scheduledTime)}</Text>
          {task.recurrence ? (
            <Text className="text-sm text-slate-400">{RECURRENCE_LABELS[task.recurrence]}</Text>
          ) : null}
          {completed && task.completedAt ? (
            <Text className="font-mono text-sm text-green-600">
              ✓ {formatTimeFromDateTime(task.completedAt)}
            </Text>
          ) : null}
        </View>

        {task.notes ? (
          <View className="mt-3 rounded-lg bg-green-200/60 px-3 py-2">
            <Text className="text-sm text-slate-700">📝 {task.notes}</Text>
          </View>
        ) : null}

        <View className="mt-3 flex-row gap-2">
          <Pressable
            className="flex-row items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 active:bg-slate-200"
            onPress={() => onEdit(task)}
          >
            <Pencil color="#475569" size={15} />
            <Text className="text-sm font-bold text-slate-600">Editar</Text>
          </Pressable>
          <Pressable
            className="flex-row items-center gap-1.5 rounded-lg border border-red-600 bg-red-100 px-3 py-2 active:bg-red-200"
            onPress={() => onDelete(task)}
          >
            <Trash2 color="#dc2626" size={15} />
            <Text className="text-sm font-bold text-red-600">Eliminar</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
