import { View, Text } from 'react-native';
import { AlertTriangle } from 'lucide-react-native';
import type { IncidentItem } from './types';

interface IncidentCardProps {
  item: IncidentItem;
}

export default function IncidentCard({ item }: IncidentCardProps) {
  return (
    <View className="mb-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm shadow-slate-200">
      <View className="flex-row items-center">
        <View className="mr-3 h-11 w-11 items-center justify-center rounded-xl bg-emerald-50">
          <AlertTriangle size={20} color="#10b981" />
        </View>

        <View className="flex-1 flex-row items-center">
          <Text className="text-base font-bold text-slate-800">{item.type}</Text>
          <View className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5">
            <Text className="text-[11px] font-bold text-emerald-700">{item.severity}</Text>
          </View>
        </View>
      </View>

      <Text className="mt-2 text-xs leading-5 text-slate-600">{item.description}</Text>

      <Text className="mt-2 text-[11px] text-slate-400">
        {item.userName} · {item.dateStr}
      </Text>
    </View>
  );
}
