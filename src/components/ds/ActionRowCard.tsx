import type { ReactNode } from 'react';
import {
  Pressable,
  Text,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { ArrowRight } from 'lucide-react-native';
import { iconSizes, iconStrokes, useRoleTheme } from '@/theme';

export type ActionRowCardTone = 'brand' | 'danger';

export type ActionRowCardProps = {
  label: string;
  tone?: ActionRowCardTone;
  leadingIcon?: ReactNode;
  trailing?: ReactNode;
  onPress?: (event: GestureResponderEvent) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  className?: string;
  textClassName?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Compact 45px outlined navigation/action row from Figma
 * (`Perfil 4`, `Tarjetas 3`, `Tarjetas 5`: 16px radius, 1.5px border).
 */
export function ActionRowCard({
  label,
  tone = 'brand',
  leadingIcon,
  trailing,
  onPress,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  className,
  textClassName,
  style,
}: ActionRowCardProps) {
  const theme = useRoleTheme();
  const isDanger = tone === 'danger';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [{ transform: [{ scale: pressed && !disabled ? 0.985 : 1 }] }, style]}
      className={[
        'min-h-[46px] w-full flex-row items-center justify-between gap-3 rounded-compact border-[1.5px] px-4 py-2.5 disabled:opacity-50',
        isDanger
          ? 'border-red-200 bg-red-50/70 active:bg-red-100/70'
          : 'border-brand-border bg-surface active:bg-brand-soft/40',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
        {leadingIcon ? (
          <View className="h-5 w-5 shrink-0 items-center justify-center">{leadingIcon}</View>
        ) : null}
        <Text
          numberOfLines={1}
          className={[
            'flex-1 font-sans-medium text-[15px] leading-[20px]',
            isDanger ? 'text-red-700' : 'text-ink',
            textClassName,
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {label}
        </Text>
      </View>

      <View className="shrink-0 flex-row items-center gap-2">
        {trailing ?? (
          <ArrowRight
            size={iconSizes.sm}
            color={isDanger ? theme.status.danger : theme.neutral.ink}
            strokeWidth={iconStrokes.regular}
          />
        )}
      </View>
    </Pressable>
  );
}
