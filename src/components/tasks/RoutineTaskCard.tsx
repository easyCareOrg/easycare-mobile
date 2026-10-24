import { Pressable, Text, View } from 'react-native';
import { Check, Clock, Pencil, Trash2 } from 'lucide-react-native';
import { TASK_STATUS_LABELS } from '@/constants/routines';
import type { TaskStatus } from '@/domain/recurrence';
import { dateToTime, formatTime } from '@/utils/time';

interface RoutineTaskCardProps {
  title: string;
  description?: string | null;
  scheduledTime?: string | null;
  /** E.g. "Semanal · L, X, V". */
  recurrenceLabel?: string | null;
  /** Only for daily tasks; routine cards have no status. */
  status?: TaskStatus;
  completedAt?: Date | null;
  notes?: string | null;
  /** Without handlers the card is read-only. */
  onEdit?: () => void;
  onDelete?: () => void;
}

export function RoutineTaskCard({
  title,
  description,
  scheduledTime,
  recurrenceLabel,
  status,
  completedAt,
  notes,
  onEdit,
  onDelete,
}: RoutineTaskCardProps) {
  const completed = status === 'COMPLETED';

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
          <Text className="text-base font-bold text-slate-900">{title}</Text>
          {status ? (
            <View className={`rounded-full px-2.5 py-0.5 ${completed ? '' : 'bg-amber-100'}`}>
              <Text
                className={`text-xs font-bold uppercase ${
                  completed ? 'text-green-600' : 'text-amber-600'
                }`}
              >
                {TASK_STATUS_LABELS[status]}
              </Text>
            </View>
          ) : null}
        </View>

        {description ? <Text className="mt-1 text-sm text-slate-600">{description}</Text> : null}

        <View className="mt-2 flex-row flex-wrap items-center gap-2">
          <Clock color="#94a3b8" size={14} />
          <Text className="font-mono text-sm text-slate-400">{formatTime(scheduledTime)}</Text>
          {recurrenceLabel ? (
            <Text className="text-sm text-slate-400">{recurrenceLabel}</Text>
          ) : null}
          {completed && completedAt ? (
            <Text className="font-mono text-sm text-green-600">✓ {dateToTime(completedAt)}</Text>
          ) : null}
        </View>

        {notes ? (
          <View className="mt-3 rounded-lg bg-green-200/60 px-3 py-2">
            <Text className="text-sm text-slate-700">📝 {notes}</Text>
          </View>
        ) : null}

        {onEdit || onDelete ? (
          <View className="mt-3 flex-row gap-2">
            {onEdit ? (
              <Pressable
                className="flex-row items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 active:bg-slate-200"
                onPress={onEdit}
              >
                <Pencil color="#475569" size={15} />
                <Text className="text-sm font-bold text-slate-600">Editar</Text>
              </Pressable>
            ) : null}
            {onDelete ? (
              <Pressable
                className="flex-row items-center gap-1.5 rounded-lg border border-red-600 bg-red-100 px-3 py-2 active:bg-red-200"
                onPress={onDelete}
              >
                <Trash2 color="#dc2626" size={15} />
                <Text className="text-sm font-bold text-red-600">Eliminar</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}
