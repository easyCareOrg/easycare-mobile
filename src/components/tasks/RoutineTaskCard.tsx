import { ui } from '@/constants/theme';
import { Pressable, Text, View } from 'react-native';
import { Check, Clock, Pencil, Trash2, X } from 'lucide-react-native';
import { TASK_STATUS_LABELS } from '@/constants/routines';
import type { TaskStatus } from '@/domain/recurrence';
import { dateToTime, formatTime } from '@/utils/time';

const STATUS_STYLES: Record<
  TaskStatus,
  { card: string; icon: string; badge: string; badgeText: string; time: string; note: string }
> = {
  PENDING: {
    card: 'border-slate-200 bg-white',
    icon: 'bg-slate-200',
    badge: 'bg-amber-100',
    badgeText: 'text-amber-600',
    time: 'text-slate-400',
    note: 'bg-slate-100',
  },
  COMPLETED: {
    card: 'border-green-500 bg-green-100',
    icon: 'bg-green-600',
    badge: '',
    badgeText: 'text-green-600',
    time: 'text-green-600',
    note: 'bg-green-200/60',
  },
  SKIPPED: {
    card: 'border-red-500 bg-red-100',
    icon: 'bg-red-600',
    badge: '',
    badgeText: 'text-red-600',
    time: 'text-red-600',
    note: 'bg-red-200/60',
  },
};

interface RoutineTaskCardProps {
  title: string;
  description?: string | null;
  scheduledTime?: string | null;
  isCritical?: boolean;
  /** E.g. "Semanal · L, X, V". */
  recurrenceLabel?: string | null;
  /** Only for daily tasks; routine cards have no status. */
  status?: TaskStatus;
  completedAt?: Date | null;
  notes?: string | null;
  /** Solo con la tarea pendiente: sin handlers la tarjeta no muestra los botones de registro. */
  onComplete?: () => void;
  onSkip?: () => void;
  /** Without handlers the card is read-only. */
  onEdit?: () => void;
  onDelete?: () => void;
}

export function RoutineTaskCard({
  title,
  description,
  scheduledTime,
  isCritical,
  recurrenceLabel,
  status,
  completedAt,
  notes,
  onComplete,
  onSkip,
  onEdit,
  onDelete,
}: RoutineTaskCardProps) {
  const styles = STATUS_STYLES[status ?? 'PENDING'];
  const completed = status === 'COMPLETED';
  const skipped = status === 'SKIPPED';

  return (
    <View className={`flex-row gap-3 rounded-2xl border p-4 ${styles.card}`}>
      <View className={`h-9 w-9 items-center justify-center rounded-full ${styles.icon}`}>
        {completed ? <Check color="#ffffff" size={18} strokeWidth={3} /> : null}
        {skipped ? <X color="#ffffff" size={18} strokeWidth={3} /> : null}
      </View>

      <View className="flex-1">
        <View className="flex-row flex-wrap items-center gap-2">
          <Text className="text-base font-bold text-slate-900">{title}</Text>
          {isCritical ? (
            <View className="rounded-full bg-rose-100 px-2.5 py-0.5">
              <Text className="text-xs font-bold uppercase text-rose-800">Crítica</Text>
            </View>
          ) : null}
          {status ? (
            <View className={`rounded-full px-2.5 py-0.5 ${styles.badge}`}>
              <Text className={`text-xs font-bold uppercase ${styles.badgeText}`}>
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
          {(completed || skipped) && completedAt ? (
            <Text className={`font-mono text-sm ${styles.time}`}>
              {completed ? '✓' : '✕'} {dateToTime(completedAt)}
            </Text>
          ) : null}
        </View>

        {notes ? (
          <View className={`mt-3 rounded-lg px-3 py-2 ${styles.note}`}>
            <Text className="text-sm text-slate-700">📝 {notes}</Text>
          </View>
        ) : null}

        {onComplete && onSkip ? (
          <View className="mt-3 flex-row gap-2">
            <Pressable
              className="flex-1 items-center rounded-lg bg-teal-700 px-3 py-2.5 active:bg-teal-800"
              onPress={onComplete}
            >
              <Text className="text-sm font-bold text-white">✓ Completada</Text>
            </Pressable>
            <Pressable
              className="items-center rounded-lg border border-slate-200 bg-slate-100 px-4 py-2.5 active:bg-slate-200"
              onPress={onSkip}
            >
              <Text className="text-sm font-bold text-slate-600">Omitir</Text>
            </Pressable>
          </View>
        ) : null}

        {onEdit || onDelete ? (
          <View className="mt-3 flex-row flex-wrap gap-2">
            {onEdit ? (
              <Pressable className={ui.secondaryButton} onPress={onEdit}>
                <Pencil color="#475569" size={15} />
                <Text className="text-sm font-bold text-slate-600">Editar</Text>
              </Pressable>
            ) : null}
            {onDelete ? (
              <Pressable className={ui.dangerButton} onPress={onDelete}>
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
