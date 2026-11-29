import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { iconSizes, iconStrokes, radii, useRoleTheme } from '@/theme';
import { DualRoleGradientSurface } from './DualRoleGradientSurface';

export type DatePillSelectorProps = {
  label: string;
  onPrev: () => void;
  onNext: () => void;
  onLabelPress?: () => void;
  prevDisabled?: boolean;
  nextDisabled?: boolean;
  labelAccessibilityLabel?: string;
  labelAccessibilityHint?: string;
  prevAccessibilityLabel?: string;
  nextAccessibilityLabel?: string;
  /** Uses the provisional dual-role gradient for combined-role views. */
  dualRole?: boolean;
  /** Expands the pill to fill the full available width instead of the default 248px width. */
  fullWidth?: boolean;
  className?: string;
};

/**
 * Centered date pill selector (`< Hoy >`) from Figma (`actividades CUIDADOR` 628:4221
 * and `Bitácora COORDINADOR 8` 628:3663).
 */
export function DatePillSelector({
  label,
  onPrev,
  onNext,
  onLabelPress,
  prevDisabled = false,
  nextDisabled = false,
  labelAccessibilityLabel,
  labelAccessibilityHint,
  prevAccessibilityLabel: prevAccessibilityLabelProp,
  nextAccessibilityLabel: nextAccessibilityLabelProp,
  dualRole = false,
  fullWidth = false,
  className,
}: DatePillSelectorProps) {
  const theme = useRoleTheme();
  const { t } = useTranslation('common');
  const prevAccessibilityLabel = prevAccessibilityLabelProp ?? t('datePill.previousDay');
  const nextAccessibilityLabel = nextAccessibilityLabelProp ?? t('datePill.nextDay');
  const pillWidthClassName = fullWidth ? 'w-full' : 'w-[248px] max-w-full';

  const innerContent = (
    <View
      className="min-h-[36px] flex-row items-center justify-between gap-4 px-3 py-1.5"
      style={{ position: 'relative', zIndex: 1 }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={prevAccessibilityLabel}
        accessibilityState={{ disabled: prevDisabled }}
        disabled={prevDisabled}
        hitSlop={10}
        onPress={onPrev}
        className="h-7 w-7 items-center justify-center rounded-full active:opacity-60 disabled:opacity-35"
      >
        <ChevronLeft
          size={iconSizes.sm}
          color={theme.neutral.ink}
          strokeWidth={iconStrokes.regular}
        />
      </Pressable>

      {onLabelPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={labelAccessibilityLabel ?? label}
          accessibilityHint={labelAccessibilityHint}
          hitSlop={8}
          onPress={onLabelPress}
          className="flex-1 items-center justify-center px-1 active:opacity-70"
        >
          <Text
            numberOfLines={1}
            className="text-center font-sans-medium text-[17px] leading-[22px] text-ink"
          >
            {label}
          </Text>
        </Pressable>
      ) : (
        <View className="flex-1 items-center justify-center px-1">
          <Text
            numberOfLines={1}
            className="text-center font-sans-medium text-[17px] leading-[22px] text-ink"
          >
            {label}
          </Text>
        </View>
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={nextAccessibilityLabel}
        accessibilityState={{ disabled: nextDisabled }}
        disabled={nextDisabled}
        hitSlop={10}
        onPress={onNext}
        className="h-7 w-7 items-center justify-center rounded-full active:opacity-60 disabled:opacity-35"
      >
        <ChevronRight
          size={iconSizes.sm}
          color={theme.neutral.ink}
          strokeWidth={iconStrokes.regular}
        />
      </Pressable>
    </View>
  );

  return (
    <View className={[fullWidth ? 'w-full' : 'items-center', className].filter(Boolean).join(' ')}>
      {dualRole ? (
        // TODO(dual-role-gradient): provisional, revisar estilo final
        <DualRoleGradientSurface
          tone="soft"
          borderRadius={radii.card}
          className={pillWidthClassName}
          style={fullWidth ? { width: '100%' } : undefined}
        >
          {innerContent}
        </DualRoleGradientSurface>
      ) : (
        <View className={`${pillWidthClassName} rounded-card bg-brand-soft`}>{innerContent}</View>
      )}
    </View>
  );
}
