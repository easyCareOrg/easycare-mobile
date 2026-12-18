import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { radii } from '@/theme';
import { DualRoleGradientSurface } from './DualRoleGradientSurface';

export type ProgressBarProps = {
  completed: number;
  total: number;
  percent: number;
  accessibilityLabel?: string;
  /** Uses the provisional dual-role gradient on track and fill. */
  dualRole?: boolean;
  className?: string;
};

/**
 * Rounded completion progress bar from Figma (`barra completadas`, nodes 628:3467 & 628:3301).
 */
export function ProgressBar({
  completed,
  total,
  percent,
  accessibilityLabel: accessibilityLabelProp,
  dualRole = false,
  className,
}: ProgressBarProps) {
  const { t } = useTranslation('common');
  const accessibilityLabel = accessibilityLabelProp ?? t('progress.activitiesCompletedToday');
  const clampedPercent = Math.max(0, Math.min(100, Math.round(percent)));

  return (
    <View className={['gap-1.5', className].filter(Boolean).join(' ')}>
      <View className="flex-row items-center justify-between gap-2">
        <Text
          accessibilityLabel={t('progress.completedOfTotal', { completed, total })}
          className="font-sans text-[12px] leading-[16px] text-ink"
        >
          {t('progress.completedShort', { completed, total })}
        </Text>
        <Text
          textBreakStrategy="simple"
          className="min-w-[36px] shrink-0 text-right font-sans-medium text-[12px] leading-[16px] text-ink"
        >
          {clampedPercent}%
        </Text>
      </View>

      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: clampedPercent }}
        accessibilityLabel={accessibilityLabel}
      >
        {dualRole ? (
          // TODO(dual-role-gradient): provisional, revisar estilo final
          <DualRoleGradientSurface
            tone="soft"
            borderRadius={radii.chip}
            className="h-[11px] w-full"
          >
            {clampedPercent > 0 ? (
              <DualRoleGradientSurface
                tone="strong"
                borderRadius={radii.chip}
                style={{ width: `${clampedPercent}%`, height: '100%' }}
              />
            ) : null}
          </DualRoleGradientSurface>
        ) : (
          <View className="h-[11px] w-full overflow-hidden rounded-chip bg-brand-soft">
            {clampedPercent > 0 ? (
              <View
                className="h-full rounded-chip bg-brand-border"
                style={{ width: `${clampedPercent}%` }}
              />
            ) : null}
          </View>
        )}
      </View>
    </View>
  );
}
