import { View, Text } from 'react-native';
import { Activity } from 'lucide-react-native';
import type { VitalSignItem } from './types';

interface VitalSignCardProps {
  item: VitalSignItem;
}

export default function VitalSignCard({ item }: VitalSignCardProps) {
  return (
    <View className="mb-3 flex-row items-center justify-between rounded-2xl border border-slate-100 bg-white p-4 shadow-sm shadow-slate-200">
      <View className="flex-row items-center">
        {/* ECG pulse icon container */}
        <View className="mr-3.5 h-12 w-12 items-center justify-center rounded-xl bg-teal-50">
          <Activity size={22} color="#0d9488" strokeWidth={2.3} />
        </View>

        {/* Title and metadata */}
        <View>
          <Text className="text-base font-bold text-slate-800">{item.label}</Text>
          <Text className="mt-0.5 text-xs text-slate-400">
            {item.userName} · {item.time}
          </Text>
        </View>
      </View>

      {/* Metric value and unit */}
      <View className="flex-row items-baseline">
        <Text className="text-2xl font-black text-teal-800">{item.valueDisplay}</Text>
        <Text className="ml-1 text-sm font-semibold text-slate-500">{item.unit}</Text>
      </View>
    </View>
  );
}
