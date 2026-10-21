import { View, Text } from 'react-native';
import { AlertTriangle, Stethoscope } from 'lucide-react-native';
import type { IncidentItem, IncidentSeverityKey } from './types';

interface IncidentCardProps {
  item: IncidentItem;
}

const SEVERITY_CONFIG: Record<
  IncidentSeverityKey,
  { label: string; badgeBg: string; badgeText: string; iconBg: string; iconColor: string }
> = {
  LOW: {
    label: 'Leve',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-700',
    iconBg: 'bg-emerald-50',
    iconColor: '#10b981',
  },
  MEDIUM: {
    label: 'Moderada',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-800',
    iconBg: 'bg-amber-50',
    iconColor: '#f59e0b',
  },
  HIGH: {
    label: 'Grave',
    badgeBg: 'bg-orange-100',
    badgeText: 'text-orange-800',
    iconBg: 'bg-orange-50',
    iconColor: '#f97316',
  },
  CRITICAL: {
    label: 'Urgente',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-800',
    iconBg: 'bg-rose-50',
    iconColor: '#ef4444',
  },
};

export default function IncidentCard({ item }: IncidentCardProps) {
  const config = SEVERITY_CONFIG[item.severity] ?? SEVERITY_CONFIG.LOW;
  const severityDisplay = item.severityLabel || config.label;
  const typeDisplay = item.typeLabel || item.type;
  const timeDisplay = item.dateStr || item.time || '';

  return (
    <View className="mb-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm shadow-slate-200">
      <View className="flex-row items-center">
        <View className={`mr-3 h-11 w-11 items-center justify-center rounded-xl ${config.iconBg}`}>
          <AlertTriangle size={20} color={config.iconColor} />
        </View>

        <View className="flex-1 flex-row flex-wrap items-center">
          <Text className="text-base font-bold text-slate-800">{typeDisplay}</Text>
          <View className={`ml-2 rounded-full px-2.5 py-0.5 ${config.badgeBg}`}>
            <Text className={`text-[11px] font-bold ${config.badgeText}`}>{severityDisplay}</Text>
          </View>

          {item.requiresMedicalAttention && (
            <View className="ml-2 flex-row items-center rounded-full bg-red-50 px-2 py-0.5 border border-red-100">
              <Stethoscope size={10} color="#dc2626" />
              <Text className="ml-1 text-[10px] font-semibold text-red-600">Atención médica</Text>
            </View>
          )}
        </View>
      </View>

      <Text className="mt-2 text-xs leading-5 text-slate-600">{item.description}</Text>

      <Text className="mt-2 text-[11px] text-slate-400">
        {item.userName} {timeDisplay ? `· ${timeDisplay}` : ''}
      </Text>
    </View>
  );
}
