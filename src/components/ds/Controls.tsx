import type { ReactNode } from 'react';
import { Pressable, Switch, View, type GestureResponderEvent } from 'react-native';
import { Check } from 'lucide-react-native';
import { iconSizes, palette, useRoleTheme } from '@/theme';

export type CheckCircleProps = {
  checked: boolean;
  onToggle?: (event: GestureResponderEvent) => void;
  size?: number;
  disabled?: boolean;
  accessibilityLabel?: string;
};

/** Circular task/dose completion check from Figma (`Iconos y botones`, 24px). */
export function CheckCircle({
  checked,
  onToggle,
  size = iconSizes.md,
  disabled = false,
  accessibilityLabel,
}: CheckCircleProps) {
  const theme = useRoleTheme();

  const circle = (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: checked ? theme.brand.dark : 'transparent',
        borderWidth: checked ? 0 : 1.5,
        borderColor: theme.neutral.checkBorder,
      }}
      className="items-center justify-center"
    >
      {checked ? (
        <Check size={Math.round(size * 0.58)} color={theme.brand.onPrimary} strokeWidth={2.5} />
      ) : null}
    </View>
  );

  if (!onToggle) {
    return circle;
  }

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onToggle}
      hitSlop={8}
      className="items-center justify-center"
    >
      {circle}
    </Pressable>
  );
}

export type AppSwitchProps = {
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  /** Optional explicit active track color (e.g. Caregiver purple for additive-role toggles). */
  activeTrackColor?: string;
};

/** Role-themed native Switch matching Figma Toggle (`Iconos y botones`). */
export function AppSwitch({
  value,
  onValueChange,
  disabled = false,
  accessibilityLabel,
  activeTrackColor,
}: AppSwitchProps) {
  const theme = useRoleTheme();

  return (
    <Switch
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel}
      trackColor={{
        false: palette.neutral.switchTrackInactive,
        true: activeTrackColor ?? theme.brand.dark,
      }}
      thumbColor={palette.neutral.surface}
      ios_backgroundColor={palette.neutral.switchTrackInactive}
    />
  );
}

export type IconBadgeTone = 'warning' | 'brand' | 'neutral' | 'danger';

export type IconBadgeProps = {
  icon: ReactNode;
  tone?: IconBadgeTone;
  size?: number;
  className?: string;
};

/** 32px circular status icon badge from Figma (`Warning`, `WifiHigh`, `Sign Out`). */
export function IconBadge({
  icon,
  tone = 'brand',
  size = iconSizes.lg,
  className,
}: IconBadgeProps) {
  const bgClass =
    tone === 'danger'
      ? 'bg-red-50'
      : tone === 'warning'
        ? 'bg-accent-yellow-soft'
        : tone === 'neutral'
          ? 'bg-card-gray'
          : 'bg-brand-soft';

  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2 }}
      className={['items-center justify-center', bgClass, className].filter(Boolean).join(' ')}
    >
      {icon}
    </View>
  );
}
