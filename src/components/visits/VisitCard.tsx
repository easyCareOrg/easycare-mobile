import { Pressable, Text, View } from 'react-native';
import { AlertTriangle, ChevronRight, CloudUpload } from 'lucide-react-native';
import type { Visit } from '@/database/models';
import {
  ATTENDEE_REVIEW_MESSAGE,
  displayOrNotIndicated,
  formatModality,
  formatVisitDateBlock,
  formatVisitTimeRange,
} from '@/domain/visits';

type Props = {
  visit: Visit;
  pendingSync: boolean;
  /** Held back from sync: its attendee is no longer an active member. */
  needsReview: boolean;
  onPress: () => void;
};

const MODALITY_BADGE = {
  HOME: { text: 'text-emerald-800', bg: 'bg-emerald-100' },
  EXTERNAL: { text: 'text-indigo-700', bg: 'bg-indigo-50' },
} as const;

export function VisitCard({ visit, pendingSync, needsReview, onPress }: Props) {
  const block = formatVisitDateBlock(visit.visitDate);
  const badge = MODALITY_BADGE[visit.modality] ?? MODALITY_BADGE.EXTERNAL;
  const time = formatVisitTimeRange(visit.startTime, visit.endTime);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${visit.title}, ${formatModality(visit.modality)}, ${block.weekday} ${block.day} ${block.month}, ${time}. Ver detalle.`}
      onPress={onPress}
      className="flex-row overflow-hidden rounded-2xl border border-[#dce5ef] bg-white active:bg-slate-50"
    >
      <View className="w-[74px] items-center justify-center gap-0.5 border-r border-[#dce5ef] bg-slate-50 py-4">
        <Text className="text-xs font-bold text-[#0f7f7a]">{block.month}</Text>
        <Text className="text-2xl font-bold text-[#0f7f7a]">{block.day}</Text>
        <Text className="text-xs font-semibold text-slate-500">{block.weekday}</Text>
      </View>

      <View className="min-w-0 flex-1 gap-1 px-4 py-3">
        <View className="flex-row flex-wrap items-center gap-2">
          <Text className="text-base font-bold text-[#08233f]" numberOfLines={2}>
            {visit.title}
          </Text>
          <Text
            className={`rounded-md px-2 py-0.5 text-xs font-semibold ${badge.bg} ${badge.text}`}
          >
            {formatModality(visit.modality)}
          </Text>
        </View>
        <Text className="text-sm text-[#355370]">
          {time} · {visit.location}
        </Text>
        <Text className="text-sm text-slate-400" numberOfLines={1}>
          {displayOrNotIndicated(visit.professional)}
        </Text>
        {needsReview ? (
          <View className="mt-1 flex-row items-center gap-1 self-start rounded-md bg-amber-100 px-2 py-0.5">
            <AlertTriangle color="#b45309" size={12} />
            <Text className="text-xs font-semibold text-amber-900">{ATTENDEE_REVIEW_MESSAGE}</Text>
          </View>
        ) : pendingSync ? (
          <View className="mt-1 flex-row items-center gap-1 self-start rounded-md bg-amber-50 px-2 py-0.5">
            <CloudUpload color="#b45309" size={12} />
            <Text className="text-xs font-semibold text-amber-800">Pendiente de sincronizar</Text>
          </View>
        ) : null}
      </View>

      <View className="justify-center pr-3">
        <ChevronRight color="#94a3b8" size={18} />
      </View>
    </Pressable>
  );
}
