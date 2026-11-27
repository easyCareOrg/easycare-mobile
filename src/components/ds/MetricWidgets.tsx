import type { ReactNode } from 'react';
import { Pressable, Text, View, type GestureResponderEvent } from 'react-native';
import { radii } from '@/theme';
import { Card } from './Card';
import { DualRoleGradientSurface } from './DualRoleGradientSurface';

export type MetricCardProps = {
  icon: ReactNode;
  value: string;
  label?: string;
  meta?: string;
  onPress?: (event: GestureResponderEvent) => void;
  accessibilityLabel?: string;
  className?: string;
};

/**
 * Vertical gray metric tile from Figma (`Tarjetas 2`, e.g. Thermometer + "37.5°C" + "10:00").
 */
export function MetricCard({
  icon,
  value,
  label,
  meta,
  onPress,
  accessibilityLabel,
  className,
}: MetricCardProps) {
  return (
    <Card
      variant="muted"
      onPress={onPress}
      accessibilityLabel={onPress ? accessibilityLabel : undefined}
      className={['items-center justify-center gap-2 py-5', className].filter(Boolean).join(' ')}
    >
      <View
        accessible={!onPress && Boolean(accessibilityLabel)}
        accessibilityLabel={!onPress ? accessibilityLabel : undefined}
        className="w-full items-center justify-center gap-1.5"
      >
        <View>{icon}</View>
        {label ? (
          <Text
            numberOfLines={2}
            className="text-center font-sans-medium text-[12px] leading-[16px] text-ink-muted"
          >
            {label}
          </Text>
        ) : null}
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{ fontVariant: ['tabular-nums'] }}
          className="font-sans-semibold text-[20px] leading-[26px] text-ink"
        >
          {value}
        </Text>
        {meta ? (
          <Text
            numberOfLines={1}
            className="text-center font-sans text-[12px] leading-[16px] text-ink-muted"
          >
            {meta}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

export type StatTileProps = {
  value: string | number;
  label: string;
  onPress?: (event: GestureResponderEvent) => void;
  /** Uses provisional dual-role gradient on the soft tile surface. */
  dualRole?: boolean;
  accessibilityLabel?: string;
  className?: string;
};

/**
 * Compact brand-soft stat counter from Figma (`Tarjetas 2`, e.g. "0" + "Tomadas").
 */
export function StatTile({
  value,
  label,
  onPress,
  dualRole = false,
  accessibilityLabel,
  className,
}: StatTileProps) {
  const a11yLabel = accessibilityLabel ?? `${label}: ${value}`;
  const content = (
    <View
      accessible={!onPress}
      accessibilityLabel={!onPress ? a11yLabel : undefined}
      style={{ position: 'relative', zIndex: 1 }}
      className="items-center justify-center gap-1"
    >
      <Text className="font-sans-medium text-[26px] leading-[32px] text-ink">{String(value)}</Text>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        className="font-serif-medium text-[15px] leading-[20px] text-ink"
      >
        {label}
      </Text>
    </View>
  );

  if (dualRole) {
    if (onPress) {
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={a11yLabel}
          onPress={onPress}
          style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.985 : 1 }] }]}
          className={className}
        >
          {/* TODO(dual-role-gradient): provisional, revisar estilo final */}
          <DualRoleGradientSurface
            tone="soft"
            borderRadius={radii.card}
            className="items-center justify-center px-3 py-3.5"
          >
            {content}
          </DualRoleGradientSurface>
        </Pressable>
      );
    }

    return (
      // TODO(dual-role-gradient): provisional, revisar estilo final
      <DualRoleGradientSurface
        tone="soft"
        borderRadius={radii.card}
        className={['items-center justify-center px-3 py-3.5', className].filter(Boolean).join(' ')}
      >
        {content}
      </DualRoleGradientSurface>
    );
  }

  return (
    <Card
      variant="soft"
      onPress={onPress}
      accessibilityLabel={onPress ? a11yLabel : undefined}
      className={['items-center justify-center px-3 py-3.5', className].filter(Boolean).join(' ')}
    >
      {content}
    </Card>
  );
}

export type QuickActionPillProps = {
  label: string;
  icon: ReactNode;
  onPress?: (event: GestureResponderEvent) => void;
  className?: string;
};

/**
 * 30px rounded gray pill button from Figma (`Tarjetas 2`, e.g. "Constantes" + pulse icon).
 */
export function QuickActionPill({ label, icon, onPress, className }: QuickActionPillProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.98 : 1 }] }]}
      className={[
        'min-h-[56px] flex-row items-center justify-between gap-2.5 rounded-chip bg-card-gray px-4 py-3.5',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <Text
        numberOfLines={1}
        className="flex-1 font-sans-medium text-[14px] leading-[19px] text-ink"
      >
        {label}
      </Text>
      <View className="shrink-0">{icon}</View>
    </Pressable>
  );
}
