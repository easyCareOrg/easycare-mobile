import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { AlertTriangle, ChevronRight, CloudUpload } from 'lucide-react-native';
import { Badge, Card, DualRoleGradientSurface } from '@/components/ds';
import type { Visit } from '@/database/models';
import {
  attendeeReviewMessage,
  displayOrNotIndicated,
  formatModality,
  formatVisitDateBlock,
  formatVisitLocation,
  formatVisitTimeRange,
} from '@/domain/visits';
import { iconStrokes, radii, useRoleTheme } from '@/theme';

type Props = {
  visit: Visit;
  pendingSync: boolean;
  /** Held back from sync: its attendee is no longer an active member. */
  needsReview: boolean;
  /** Applies provisional dual-role gradient to the date tile when user has both roles. */
  dualRole?: boolean;
  onPress: () => void;
};

export function VisitCard({ visit, pendingSync, needsReview, dualRole = false, onPress }: Props) {
  const theme = useRoleTheme();
  const { t } = useTranslation(['shifts', 'common']);
  const block = formatVisitDateBlock(visit.visitDate);
  const time = formatVisitTimeRange(visit.startTime, visit.endTime);
  const modalityLabel = formatModality(visit.modality);
  const locationLabel = formatVisitLocation(visit.modality, visit.location);
  const professionalLabel = displayOrNotIndicated(visit.professional);

  const dateTileContent = (
    <View className="items-center justify-center" style={{ position: 'relative', zIndex: 1 }}>
      <Text className="font-sans-semibold text-[11px] leading-[14px] uppercase text-brand-dark">
        {block.month}
      </Text>
      <Text className="font-serif-semibold text-[22px] leading-[26px] text-brand-dark">
        {block.day}
      </Text>
      <Text className="font-sans-medium text-[11px] leading-[14px] text-ink-muted">
        {block.weekday}
      </Text>
    </View>
  );

  return (
    <Card
      variant="outlined"
      accessibilityLabel={t('visits.card.a11y', {
        title: visit.title,
        modality: modalityLabel,
        weekday: block.weekday,
        day: block.day,
        month: block.month,
        time,
      })}
      onPress={onPress}
      className="rounded-card p-3.5"
    >
      <View className="flex-row items-center gap-3.5">
        {dualRole ? (
          // TODO(dual-role-gradient): provisional, revisar estilo final
          <DualRoleGradientSurface
            tone="soft"
            borderRadius={radii.compact}
            className="min-w-[64px] shrink-0 items-center justify-center px-2 py-2.5"
          >
            {dateTileContent}
          </DualRoleGradientSurface>
        ) : (
          <View className="min-w-[64px] shrink-0 items-center justify-center rounded-compact bg-brand-soft px-2 py-2.5">
            {dateTileContent}
          </View>
        )}

        <View className="min-w-0 flex-1 gap-1">
          <View className="flex-row flex-wrap items-center gap-2">
            <Text
              className="shrink font-sans-semibold text-[15px] leading-[21px] text-ink"
              numberOfLines={2}
            >
              {visit.title}
            </Text>
            <Badge
              label={modalityLabel}
              tone={visit.modality === 'HOME' ? 'brand' : 'neutral'}
              className="px-2.5 py-0.5"
              textClassName="text-[11px] leading-[15px]"
            />
          </View>

          <Text className="font-sans-medium text-[13px] leading-[18px] text-ink" numberOfLines={2}>
            {time} · {locationLabel}
          </Text>

          <Text className="font-sans text-[12px] leading-[17px] text-ink-muted" numberOfLines={1}>
            {professionalLabel}
          </Text>

          {needsReview ? (
            <View className="mt-1 flex-row items-center gap-1.5 self-start rounded-pill bg-red-50 px-2.5 py-1">
              <AlertTriangle
                size={12}
                color={theme.status.danger}
                strokeWidth={iconStrokes.regular}
              />
              <Text className="shrink font-sans-medium text-[11px] leading-[15px] text-red-700">
                {attendeeReviewMessage()}
              </Text>
            </View>
          ) : pendingSync ? (
            <View className="mt-1 flex-row items-center gap-1.5 self-start rounded-pill bg-accent-yellow-soft px-2.5 py-1">
              <CloudUpload size={12} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
              <Text className="font-sans-medium text-[11px] leading-[15px] text-ink">
                {t('common:sync.phase.pending')}
              </Text>
            </View>
          ) : null}
        </View>

        <ChevronRight size={18} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />
      </View>
    </Card>
  );
}
