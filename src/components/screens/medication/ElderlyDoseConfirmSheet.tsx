import { Pressable, Text, View } from 'react-native';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { ui } from '@/constants/theme';
import { formatMadridTime } from '@/domain/madridTime';
import { formatDoseText } from '@/domain/medication';
import type { Dose } from '@/hooks/useTodayDoses';

type Props = {
  dose: Dose;
  isSaving: boolean;
  errorMessage: string | null;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ElderlyDoseConfirmSheet({
  dose,
  isSaving,
  errorMessage,
  onConfirm,
  onCancel,
}: Props) {
  const name = dose.medication?.name ?? 'Medicamento';
  const doseText = formatDoseText(dose.prescription.doseAmount, dose.prescription.doseUnit);
  const scheduled = formatMadridTime(dose.scheduledTime);

  return (
    <BottomSheetModal
      visible
      onClose={onCancel}
      dismissDisabled={isSaving}
      backdropColor="rgba(0, 0, 0, 0.5)"
      sheetStyle={{ paddingTop: 12 }}
    >
      <View className="mb-4 h-1.5 w-10 self-center rounded-full bg-slate-200" />
      <Text accessibilityRole="header" className="text-xl font-bold text-slate-900">
        Confirmar toma
      </Text>
      <Text className="mt-2 text-base leading-6 text-slate-700">
        Vas a registrar {name}, {doseText}, prevista a las {scheduled}.
      </Text>
      {dose.prescription.instructions ? (
        <Text className="mt-3 rounded-xl bg-sky-50 px-3 py-2 text-sm text-sky-900">
          {dose.prescription.instructions}
        </Text>
      ) : null}

      {errorMessage ? (
        <Text
          accessibilityRole="alert"
          className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {errorMessage}
        </Text>
      ) : null}

      <View className="mt-5 gap-3">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Confirmar toma"
          accessibilityState={{ disabled: isSaving, busy: isSaving }}
          className={`min-h-14 items-center justify-center rounded-xl px-4 ${
            isSaving ? 'bg-slate-300' : 'bg-teal-700 active:bg-teal-800'
          }`}
          disabled={isSaving}
          onPress={onConfirm}
        >
          <Text className={`text-base font-bold ${isSaving ? 'text-slate-600' : 'text-white'}`}>
            {isSaving ? 'Guardando…' : 'Confirmar toma'}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancelar"
          className={`min-h-14 ${ui.secondaryButton}`}
          disabled={isSaving}
          onPress={onCancel}
        >
          <Text className="text-base font-semibold text-slate-900">Cancelar</Text>
        </Pressable>
      </View>
    </BottomSheetModal>
  );
}
