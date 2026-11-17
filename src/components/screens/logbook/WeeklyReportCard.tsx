import { Pressable, Text, View } from 'react-native';
import { ClipboardList } from 'lucide-react-native';
import { formatRangeLabel, weekRange } from '@/domain/weeklyReport';

export default function WeeklyReportCard({
  today,
  onGenerate,
}: {
  today: string;
  onGenerate: () => void;
}) {
  return (
    <View className="mb-4 flex-row items-center rounded-2xl border-2 border-teal-600/30 bg-teal-50/40 p-4">
      <View className="mr-3 h-11 w-11 items-center justify-center rounded-xl border border-teal-100 bg-white">
        <ClipboardList size={20} color="#0f766e" />
      </View>
      <View className="flex-1">
        <Text className="text-base font-bold text-slate-800">Informe semanal</Text>
        <Text className="mt-0.5 text-xs text-slate-500">
          Resumen del {formatRangeLabel(weekRange(today))}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Generar informe semanal"
        onPress={onGenerate}
        className="min-h-11 items-center justify-center rounded-xl bg-teal-700 px-4 active:bg-teal-800"
        style={{ minHeight: 44 }}
      >
        <Text className="text-sm font-semibold text-white">Generar</Text>
      </Pressable>
    </View>
  );
}
