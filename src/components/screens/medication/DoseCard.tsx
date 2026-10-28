import { Pressable, Text, View } from 'react-native';
import { Check, Clock, Info, Minus, Pill, X } from 'lucide-react-native';
import { FORMAT_LABELS, frequencyLabel, type MedicationFormat } from '@/constants/medication';
import { formatDoseText } from '@/domain/medication';
import { DOSE_STATUS_LABELS, displayReason, type DoseStatus } from '@/domain/emar';
import type { Dose } from '@/hooks/useTodayDoses';
import { dateToTime } from '@/utils/time';

type Props = {
  dose: Dose;
  onRegister: (dose: Dose) => void;
  /** Al tocar una toma ya registrada: el registro no se puede repetir. */
  onRecordedPress: (dose: Dose) => void;
};

const STYLES: Record<
  DoseStatus,
  { card: string; icon: string; iconColor: string; badge: string; badgeText: string }
> = {
  PENDING: {
    card: 'border-amber-500 bg-white',
    icon: 'bg-sky-100',
    iconColor: '#0369a1',
    badge: 'bg-amber-100',
    badgeText: 'text-amber-800',
  },
  ADMINISTERED: {
    card: 'border-green-600 bg-green-50',
    icon: 'bg-green-700',
    iconColor: '#ffffff',
    badge: 'bg-green-100',
    badgeText: 'text-green-800',
  },
  OMITTED: {
    card: 'border-orange-500 bg-orange-50',
    icon: 'bg-orange-600',
    iconColor: '#ffffff',
    badge: 'bg-orange-100',
    badgeText: 'text-orange-800',
  },
  REFUSED: {
    card: 'border-red-600 bg-red-50',
    icon: 'bg-red-700',
    iconColor: '#ffffff',
    badge: 'bg-red-100',
    badgeText: 'text-red-800',
  },
};

export function DoseCard({ dose, onRegister, onRecordedPress }: Props) {
  const { prescription, medication, status, log } = dose;
  const style = STYLES[status];
  const name = medication?.name ?? 'Medicamento no disponible';
  const scheduled = dateToTime(new Date(dose.scheduledTime));
  const administeredAt = log?.administeredAt ? dateToTime(log.administeredAt) : null;
  const reason = displayReason(log?.exceptionReason ?? null);
  const doseText = formatDoseText(prescription.doseAmount, prescription.doseUnit);
  const isPending = status === 'PENDING';

  return (
    <Pressable
      accessibilityHint={isPending ? undefined : 'La toma ya está registrada'}
      accessibilityLabel={`${name}, ${doseText}, prevista a las ${scheduled}, ${DOSE_STATUS_LABELS[status]}`}
      className={`rounded-2xl border p-4 ${style.card}`}
      disabled={isPending}
      onPress={() => onRecordedPress(dose)}
    >
      <View className="flex-row gap-3">
        <View className={`h-12 w-12 items-center justify-center rounded-xl ${style.icon}`}>
          <Pill color={style.iconColor} size={22} />
        </View>

        <View className="flex-1">
          <View className="flex-row flex-wrap items-center gap-2">
            <Text className="text-base font-bold text-slate-900">{name}</Text>
            <View className={`rounded-md px-2 py-0.5 ${style.badge}`}>
              <Text className={`text-xs font-bold uppercase ${style.badgeText}`}>
                {DOSE_STATUS_LABELS[status]}
              </Text>
            </View>
            {medication ? (
              <View className="rounded-md bg-slate-100 px-2 py-0.5">
                <Text className="text-xs text-slate-600">
                  {FORMAT_LABELS[medication.format as MedicationFormat] ?? medication.format}
                </Text>
              </View>
            ) : null}
          </View>

          <Text className="mt-1 text-sm text-slate-700">
            {doseText}
            {medication?.activeIngredient ? ` · ${medication.activeIngredient}` : ''}
          </Text>

          <View className="mt-2 flex-row flex-wrap items-center gap-x-3 gap-y-1">
            <View className="flex-row items-center gap-1">
              <Clock color="#64748b" size={14} />
              <Text className="font-mono text-sm text-slate-600">{scheduled}</Text>
            </View>
            <Text className="font-mono text-sm text-slate-600">
              {frequencyLabel(prescription.frequencyHours)}
            </Text>
            {status === 'ADMINISTERED' && administeredAt ? (
              <View
                accessibilityLabel={`Administrado a las ${administeredAt}`}
                className="flex-row items-center gap-1"
              >
                <Check color="#15803d" size={14} strokeWidth={3} />
                <Text className="font-mono text-sm font-bold text-green-700">{administeredAt}</Text>
              </View>
            ) : null}
            {status === 'OMITTED' || status === 'REFUSED' ? (
              <View className="flex-row items-center gap-1">
                {status === 'OMITTED' ? (
                  <Minus color="#c2410c" size={14} strokeWidth={3} />
                ) : (
                  <X color="#b91c1c" size={14} strokeWidth={3} />
                )}
                <Text className="text-sm font-bold text-slate-700">No administrado</Text>
              </View>
            ) : null}
          </View>

          {prescription.instructions ? (
            <View className="mt-3 flex-row gap-1.5 rounded-lg bg-sky-50 px-3 py-2">
              <Info color="#0369a1" size={14} style={{ marginTop: 2 }} />
              <Text className="flex-1 text-sm text-sky-900">{prescription.instructions}</Text>
            </View>
          ) : null}

          {reason ? (
            <View className="mt-3 rounded-lg bg-white/70 px-3 py-2">
              <Text className="text-sm text-slate-700">
                <Text className="font-bold">Motivo: </Text>
                {reason}
              </Text>
            </View>
          ) : null}

          {isPending ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Registrar administración de ${name}`}
              className="mt-3 min-h-12 items-center justify-center self-start rounded-xl bg-teal-700 px-5 py-3 active:bg-teal-800"
              onPress={() => onRegister(dose)}
            >
              <Text className="text-base font-bold text-white">Registrar administración</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}
