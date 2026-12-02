import { ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  Activity,
  Droplet,
  Gauge,
  HeartPulse,
  Mic,
  Pill,
  Thermometer,
  TriangleAlert,
  Wind,
} from 'lucide-react-native';
import { Card, MetricCard, QuickActionPill, SectionHeader } from '@/components/ds';
import type { VitalSignTypeKey } from '@/components/screens/logbook/types';
import type { HandoverAudioSummaryItem } from '@/domain/caregiverHome';
import type { LatestVitalSignCardItem } from '@/hooks/useLatestVitalSigns';
import { iconSizes, iconStrokes, useRoleTheme } from '@/theme';
import { EmptyHandoverAudioCard, LatestHandoverAudioCard } from './LatestHandoverAudioCard';

type Props = {
  elderlyFirstName: string;
  canCoordinate: boolean;
  canCaregive: boolean;
  vitalSigns: LatestVitalSignCardItem[];
  latestHandoverAudio: HandoverAudioSummaryItem | null;
  onOpenLogbook: () => void;
  onOpenMedication: () => void;
  onOpenVitalSignModal: () => void;
  onOpenIncidentModal: () => void;
  onOpenTurnoverModal: () => void;
  onOpenHandoverDetail: (audioId: string) => void;
  onOfflineAudioError: (message: string) => void;
};

function VitalSignIcon({ type, color }: { type: VitalSignTypeKey; color: string }) {
  const size = iconSizes.md;
  const strokeWidth = iconStrokes.regular;
  switch (type) {
    case 'TEMPERATURE':
      return <Thermometer size={size} color={color} strokeWidth={strokeWidth} />;
    case 'HEART_RATE':
      return <HeartPulse size={size} color={color} strokeWidth={strokeWidth} />;
    case 'BLOOD_PRESSURE':
      return <Activity size={size} color={color} strokeWidth={strokeWidth} />;
    case 'OXYGEN_SATURATION':
      return <Wind size={size} color={color} strokeWidth={strokeWidth} />;
    case 'GLUCOSE':
      return <Droplet size={size} color={color} strokeWidth={strokeWidth} />;
    default:
      return <Gauge size={size} color={color} strokeWidth={strokeWidth} />;
  }
}

export function HomeLogbookSection({
  elderlyFirstName,
  canCoordinate,
  canCaregive,
  vitalSigns,
  latestHandoverAudio,
  onOpenLogbook,
  onOpenMedication,
  onOpenVitalSignModal,
  onOpenIncidentModal,
  onOpenTurnoverModal,
  onOpenHandoverDetail,
  onOfflineAudioError,
}: Props) {
  const theme = useRoleTheme();
  const { t } = useTranslation('home');
  const isDualRole = canCoordinate && canCaregive;

  const subtitle = isDualRole
    ? t('logbook.subtitleDualRole', { name: elderlyFirstName })
    : canCaregive
      ? t('logbook.subtitleCaregiver', { name: elderlyFirstName })
      : t('logbook.subtitleCoordinator', { name: elderlyFirstName });

  return (
    <View className="gap-3.5">
      <SectionHeader
        title={t('logbook.title')}
        subtitle={subtitle}
        dualRole={isDualRole}
        onActionPress={onOpenLogbook}
        actionAccessibilityLabel={t('logbook.goTo')}
      />

      {canCaregive ? (
        <View className="gap-3">
          <View className="flex-row gap-3">
            <QuickActionPill
              label={t('logbook.quickActions.vitals')}
              icon={
                <Activity size={22} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
              }
              onPress={onOpenVitalSignModal}
              className="flex-1"
            />
            <QuickActionPill
              label={t('logbook.quickActions.recordAudio')}
              icon={<Mic size={22} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />}
              onPress={onOpenTurnoverModal}
              className="flex-1"
            />
          </View>

          <View className="flex-row gap-3">
            <QuickActionPill
              label={t('logbook.quickActions.incident')}
              icon={
                <TriangleAlert
                  size={22}
                  color={theme.brand.dark}
                  strokeWidth={iconStrokes.regular}
                />
              }
              onPress={onOpenIncidentModal}
              className="flex-1"
            />
            <QuickActionPill
              label={t('logbook.quickActions.medication')}
              icon={<Pill size={22} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />}
              onPress={onOpenMedication}
              className="flex-1"
            />
          </View>
        </View>
      ) : null}

      {canCoordinate ? (
        vitalSigns.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-3 pr-2"
          >
            {vitalSigns.map((item) => (
              <MetricCard
                key={item.id}
                icon={<VitalSignIcon type={item.type} color={theme.brand.dark} />}
                label={item.isCustom ? item.label : undefined}
                value={item.formattedValue}
                meta={item.time}
                onPress={onOpenLogbook}
                className="min-h-[136px] w-[138px] px-3"
              />
            ))}
          </ScrollView>
        ) : (
          <Card variant="muted" onPress={onOpenLogbook} className="px-4 py-3.5">
            <Text className="font-sans text-[13px] text-ink-muted">
              {t('logbook.noVitals', { name: elderlyFirstName })}
            </Text>
          </Card>
        )
      ) : null}

      {latestHandoverAudio ? (
        <LatestHandoverAudioCard
          audio={latestHandoverAudio}
          dualRole={isDualRole}
          onOpenDetail={() => onOpenHandoverDetail(latestHandoverAudio.id)}
          onOfflineError={onOfflineAudioError}
        />
      ) : canCaregive ? (
        <EmptyHandoverAudioCard onRecordPress={onOpenTurnoverModal} />
      ) : null}
    </View>
  );
}
