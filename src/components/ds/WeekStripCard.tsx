import { Pressable, Text, View, type GestureResponderEvent } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ArrowRight } from 'lucide-react-native';
import { iconSizes, iconStrokes, radii, useRoleTheme } from '@/theme';
import { Card } from './Card';
import { DualRoleGradientSurface } from './DualRoleGradientSurface';

export type WeekStripDay = {
  id: string;
  weekdayLabel: string;
  dayNumber: string | number;
  /** Strong highlight (e.g., medical visit scheduled that day). */
  highlighted?: boolean;
  /** Soft brand highlight (e.g., active medication that day). Defaults to true when omitted. */
  hasSoftHighlight?: boolean;
  /** Visual selection ring for the currently selected day in the screen. */
  selected?: boolean;
  /** Prevents selecting future/unavailable days. */
  disabled?: boolean;
};

export type WeekStripLegendItem = {
  label: string;
  tone: 'strong' | 'soft';
};

export type WeekStripCardProps = {
  title?: string;
  days: WeekStripDay[];
  legend?: WeekStripLegendItem[];
  onHeaderPress?: (event: GestureResponderEvent) => void;
  headerAccessibilityLabel?: string;
  onSelectDay?: (day: WeekStripDay) => void;
  /** Uses the provisional dual-role gradient on highlighted days/legend for combined-role views. */
  dualRole?: boolean;
  className?: string;
};

/**
 * "Esta semana" calendar strip card from Figma (`Tarjetas 5`, node 664:860 &
 * `Bitácora COORDINADOR 8`, node 496:5251).
 */
export function WeekStripCard({
  title: titleProp,
  days,
  legend: legendProp,
  onHeaderPress,
  headerAccessibilityLabel,
  onSelectDay,
  dualRole = false,
  className,
}: WeekStripCardProps) {
  const theme = useRoleTheme();
  const { t } = useTranslation('common');
  const title = titleProp ?? t('weekStrip.title');
  const legend: WeekStripLegendItem[] = legendProp ?? [
    { label: t('weekStrip.legendMedicalAppointments'), tone: 'strong' },
    { label: t('weekStrip.legendMedication'), tone: 'soft' },
  ];

  return (
    <Card variant="muted" className={['gap-3.5', className].filter(Boolean).join(' ')}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={headerAccessibilityLabel ?? title}
        disabled={!onHeaderPress}
        onPress={onHeaderPress}
        className="flex-row items-center justify-between active:opacity-75"
      >
        <Text className="font-sans-medium text-[16px] text-ink">{title}</Text>
        {onHeaderPress ? (
          <ArrowRight
            size={iconSizes.sm + 2}
            color={theme.neutral.ink}
            strokeWidth={iconStrokes.regular}
          />
        ) : null}
      </Pressable>

      {legend.length > 0 ? (
        <View className="flex-row flex-wrap items-center gap-x-6 gap-y-1.5">
          {legend.map((item) => (
            <View key={item.label} className="flex-row items-center gap-2">
              {dualRole ? (
                // TODO(dual-role-gradient): provisional, revisar estilo final
                <DualRoleGradientSurface
                  tone={item.tone === 'strong' ? 'border' : 'soft'}
                  borderRadius={radii.full}
                  className="h-3.5 w-3.5"
                />
              ) : (
                <View
                  className={[
                    'h-3.5 w-3.5 rounded-full',
                    item.tone === 'strong' ? 'bg-brand-border' : 'bg-brand-soft',
                  ].join(' ')}
                />
              )}
              <Text className="font-sans text-[13px] text-ink">{item.label}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <View className="flex-row items-center justify-between gap-1.5">
        {days.map((day) => {
          const isSoft = day.hasSoftHighlight ?? true;
          const isDayDisabled = !onSelectDay || Boolean(day.disabled);
          const dayLabels = (
            <View
              collapsable={false}
              className="items-center justify-center px-0.5 py-2"
              style={{ position: 'relative', zIndex: 1 }}
            >
              <Text
                numberOfLines={1}
                className="font-sans-medium text-[10px] leading-[13px] text-ink"
              >
                {day.weekdayLabel}
              </Text>
              <Text
                numberOfLines={1}
                className="mt-0.5 font-sans-semibold text-[18px] leading-[22px] text-ink"
              >
                {String(day.dayNumber)}
              </Text>
            </View>
          );

          const selectedBorderStyle = {
            borderWidth: 1.5,
            borderColor: day.selected ? theme.brand.dark : 'transparent',
          };

          return (
            <Pressable
              key={day.id}
              accessibilityRole="button"
              accessibilityLabel={t(
                day.highlighted ? 'weekStrip.dayWithAppointment' : 'weekStrip.day',
                {
                  weekday: day.weekdayLabel,
                  day: day.dayNumber,
                },
              )}
              accessibilityState={{ selected: Boolean(day.selected), disabled: isDayDisabled }}
              disabled={isDayDisabled}
              onPress={() => onSelectDay?.(day)}
              className={['min-w-0 flex-1', day.disabled ? 'opacity-50' : 'active:opacity-80'].join(
                ' ',
              )}
            >
              {dualRole && (day.highlighted || isSoft) ? (
                // TODO(dual-role-gradient): provisional, revisar estilo final
                <DualRoleGradientSurface
                  tone={day.highlighted ? 'border' : 'soft'}
                  borderRadius={radii.sm}
                  style={selectedBorderStyle}
                >
                  {dayLabels}
                </DualRoleGradientSurface>
              ) : (
                <View
                  style={selectedBorderStyle}
                  className={[
                    'rounded-[12px]',
                    day.highlighted ? 'bg-brand-border' : isSoft ? 'bg-brand-soft' : 'bg-surface',
                  ].join(' ')}
                >
                  {dayLabels}
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}
