import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { iconSizes, iconStrokes, radii, useRoleTheme } from '@/theme';
import { DualRoleGradientSurface } from './DualRoleGradientSurface';

export type AccordionCardProps = {
  title: string;
  /** Optional leading icon or CheckCircle. */
  leading?: ReactNode;
  /** Optional right-side text shown next to chevron (e.g. "7:00"). */
  trailingText?: string;
  /** Optional action button before the chevron (e.g. edit pencil). */
  trailingAction?: ReactNode;
  /** Controlled expanded state. */
  expanded?: boolean;
  /** Uncontrolled initial state. */
  defaultExpanded?: boolean;
  onToggle?: (nextExpanded: boolean) => void;
  /** Uses provisional dual-role gradient on the collapsed surface. */
  dualRole?: boolean;
  accessibilityLabel?: string;
  children?: ReactNode;
  className?: string;
};

/**
 * Collapsible card from Figma (`Tarjetas 3` & `Tarjetas 4`, nodes 664:642 & 664:784):
 * - Collapsed: soft brand-tinted 16px pill bar (or subtle dual-role gradient when `dualRole`).
 * - Expanded: white 25px card with 1.5px brand border.
 */
export function AccordionCard({
  title,
  leading,
  trailingText,
  trailingAction,
  expanded: controlledExpanded,
  defaultExpanded = false,
  onToggle,
  dualRole = false,
  accessibilityLabel,
  children,
  className,
}: AccordionCardProps) {
  const theme = useRoleTheme();
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
  const isExpanded = controlledExpanded ?? internalExpanded;

  function handleToggle() {
    const next = !isExpanded;
    if (controlledExpanded === undefined) {
      setInternalExpanded(next);
    }
    onToggle?.(next);
  }

  const headerRow = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ expanded: isExpanded }}
      onPress={handleToggle}
      style={{ position: 'relative', zIndex: 1 }}
      className="flex-row items-center justify-between gap-2.5"
    >
      <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
        {leading ? <View className="shrink-0">{leading}</View> : null}
        <Text
          numberOfLines={1}
          ellipsizeMode="tail"
          className="flex-1 font-sans-medium text-[16px] leading-[22px] text-ink"
        >
          {title}
        </Text>
      </View>

      <View className="shrink-0 flex-row items-center gap-2">
        {trailingText ? (
          <Text
            numberOfLines={1}
            textBreakStrategy="simple"
            className="min-w-[56px] shrink-0 text-right font-sans-medium text-[16px] leading-[22px] text-ink"
          >
            {trailingText}
          </Text>
        ) : null}
        {trailingAction}
        {isExpanded ? (
          <ChevronUp
            size={iconSizes.sm + 4}
            color={theme.neutral.ink}
            strokeWidth={iconStrokes.regular}
          />
        ) : (
          <ChevronDown
            size={iconSizes.sm + 4}
            color={theme.neutral.ink}
            strokeWidth={iconStrokes.regular}
          />
        )}
      </View>
    </Pressable>
  );

  if (!isExpanded && dualRole) {
    return (
      // TODO(dual-role-gradient): provisional, revisar estilo final
      <DualRoleGradientSurface
        tone="soft"
        borderRadius={radii.compact}
        className={['px-4 py-3', className].filter(Boolean).join(' ')}
      >
        {headerRow}
      </DualRoleGradientSurface>
    );
  }

  return (
    <View
      className={[
        isExpanded
          ? 'rounded-outlined border-[1.5px] border-brand-border bg-surface p-4'
          : 'rounded-compact bg-brand-soft px-4 py-3',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {headerRow}

      {isExpanded && children ? <View className="mt-3 gap-2.5">{children}</View> : null}
    </View>
  );
}
