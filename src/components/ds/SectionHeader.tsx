import { Pressable, Text, View, type GestureResponderEvent } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ArrowRight } from 'lucide-react-native';
import { iconSizes, iconStrokes, radii, useRoleTheme } from '@/theme';
import { DualRoleGradientSurface } from './DualRoleGradientSurface';

export type SectionHeaderProps = {
  title: string;
  subtitle?: string | null;
  onActionPress?: (event: GestureResponderEvent) => void;
  actionAccessibilityLabel?: string;
  /** Uses the provisional dual-role gradient on the circular arrow badge. */
  dualRole?: boolean;
  className?: string;
};

/**
 * Editorial section heading with optional subtitle and circular right-arrow action
 * from Figma (`Homepage COORDINADOR 6` / `Homepage CUIDADOR 9`).
 */
export function SectionHeader({
  title,
  subtitle,
  onActionPress,
  actionAccessibilityLabel,
  dualRole = false,
  className,
}: SectionHeaderProps) {
  const theme = useRoleTheme();
  const { t } = useTranslation('common');

  const arrowBadgeContent = (
    <ArrowRight
      size={iconSizes.sm - 1}
      color={theme.brand.dark}
      strokeWidth={iconStrokes.regular}
    />
  );

  return (
    <View
      className={['flex-row items-center justify-between gap-3', className]
        .filter(Boolean)
        .join(' ')}
    >
      <View className="min-w-0 flex-1">
        <Text
          accessibilityRole="header"
          className="font-serif-medium text-[18px] leading-[24px] text-brand-dark"
        >
          {title}
        </Text>
        {subtitle ? (
          <Text className="mt-0.5 font-sans-medium text-[12px] leading-[16px] text-ink-muted">
            {subtitle}
          </Text>
        ) : null}
      </View>

      {onActionPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            actionAccessibilityLabel ?? t('sectionHeader.seeMore', { title: title.toLowerCase() })
          }
          hitSlop={10}
          onPress={onActionPress}
          style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.92 : 1 }] }]}
        >
          {dualRole ? (
            // TODO(dual-role-gradient): provisional, revisar estilo final
            <DualRoleGradientSurface
              tone="soft"
              borderRadius={radii.full}
              className="h-7 w-7 items-center justify-center"
            >
              {arrowBadgeContent}
            </DualRoleGradientSurface>
          ) : (
            <View className="h-7 w-7 items-center justify-center rounded-full bg-brand-soft">
              {arrowBadgeContent}
            </View>
          )}
        </Pressable>
      ) : null}
    </View>
  );
}
