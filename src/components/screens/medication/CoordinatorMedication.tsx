import type { ReactNode } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { colors, ui } from '@/constants/theme';
import { useAvailableElderlies } from '@/hooks/useAvailableElderlies';
import { useTodayDoses } from '@/hooks/useTodayDoses';
import MedicationPanel from './MedicationPanel';

type Props = {
  headerSlot?: ReactNode;
  showAdherenceSummary?: boolean;
};

export default function CoordinatorMedication({ headerSlot, showAdherenceSummary = true }: Props) {
  const { activeElderly, isLoading } = useAvailableElderlies();
  const { dosesByElderly } = useTodayDoses();

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-slate-50 px-6">
        <ActivityIndicator color={colors.primary} />
        <Text className="text-base text-slate-500">Cargando medicación…</Text>
      </View>
    );
  }

  if (!activeElderly) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-50 px-6">
        <Text className="text-center text-base text-slate-600">
          Todavía no hay adultos mayores en tu círculo. Aparecerán aquí cuando se sincronicen.
        </Text>
      </View>
    );
  }

  const doses = dosesByElderly.get(activeElderly.id) ?? [];
  const administered = doses.filter((dose) => dose.status === 'ADMINISTERED').length;
  const pending = doses.filter((dose) => dose.status === 'PENDING').length;

  return (
    <View className="flex-1 bg-slate-50">
      <ScrollView contentContainerClassName={ui.content} keyboardShouldPersistTaps="handled">
        <MedicationPanel key={activeElderly.id} elderlyId={activeElderly.id}>
          {headerSlot ? <View className="mb-4">{headerSlot}</View> : null}

          {showAdherenceSummary && doses.length > 0 ? (
            <View className="mb-4 rounded-2xl border border-slate-200 bg-white p-4">
              <Text className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Adherencia de hoy
              </Text>
              <View className="mt-2 flex-row items-center gap-3">
                <View className="flex-1 rounded-xl bg-green-50 px-3 py-2">
                  <Text className="text-lg font-extrabold text-green-800">{administered}</Text>
                  <Text className="text-[11px] font-bold uppercase text-green-700">Tomadas</Text>
                </View>
                <View className="flex-1 rounded-xl bg-amber-50 px-3 py-2">
                  <Text className="text-lg font-extrabold text-amber-800">{pending}</Text>
                  <Text className="text-[11px] font-bold uppercase text-amber-700">Pendientes</Text>
                </View>
                <View className="flex-1 rounded-xl bg-slate-100 px-3 py-2">
                  <Text className="text-lg font-extrabold text-slate-700">{doses.length}</Text>
                  <Text className="text-[11px] font-bold uppercase text-slate-600">Total</Text>
                </View>
              </View>
            </View>
          ) : null}
        </MedicationPanel>
      </ScrollView>
    </View>
  );
}
