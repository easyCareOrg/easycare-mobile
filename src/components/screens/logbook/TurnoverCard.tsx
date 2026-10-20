import { View, Text, Pressable } from 'react-native';
import { Mic, Play } from 'lucide-react-native';
import type { TurnoverItem } from './types';

interface TurnoverCardProps {
  item: TurnoverItem;
}

export default function TurnoverCard({ item }: TurnoverCardProps) {
  return (
    <View className="mb-3 rounded-2xl border border-purple-200/80 bg-purple-50/50 p-4 shadow-sm shadow-purple-100">
      {/* Top row */}
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center">
          <View className="mr-3 h-11 w-11 items-center justify-center rounded-xl bg-purple-100/90">
            <Mic size={20} color="#7c3aed" />
          </View>
          <View>
            <Text className="text-sm font-bold text-slate-800">Traspaso de turno</Text>
            <Text className="mt-0.5 text-xs text-slate-400">
              {item.userName} · {item.dateStr} {item.time}
            </Text>
          </View>
        </View>

        {/* Audio play button */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reproducir audio de traspaso"
          className="h-9 w-9 items-center justify-center rounded-full bg-purple-200/80 active:bg-purple-300"
        >
          <Play size={15} color="#6b21a8" fill="#6b21a8" className="ml-0.5" />
        </Pressable>
      </View>

      {/* Pill tags */}
      <View className="my-2.5 flex-row flex-wrap gap-1.5">
        {item.tags.map((tag) => (
          <View key={tag} className="rounded-full bg-purple-100/80 px-2.5 py-0.5">
            <Text className="text-[11px] font-medium text-purple-800">{tag}</Text>
          </View>
        ))}
      </View>

      {/* Excerpt text */}
      <Text className="text-xs leading-5 text-purple-950">{item.excerpt}</Text>
      <Pressable className="mt-1 self-start">
        <Text className="text-xs font-semibold text-purple-700">Leer más →</Text>
      </Pressable>
    </View>
  );
}
