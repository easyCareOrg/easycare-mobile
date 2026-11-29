import { Pressable, Text, View } from 'react-native';
import {
  CircleCheck,
  CircleMinus,
  ClipboardList,
  Clock,
  ClockFading,
  X,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Badge, CheckCircle, NoticeBanner } from '@/components/ds';
import { taskStatusLabel } from '@/constants/routines';
import type { TaskStatus } from '@/domain/recurrence';
import { iconSizes, iconStrokes, useRoleTheme } from '@/theme';
import { dateToTime, formatTime } from '@/utils/time';

export type ActivityRowProps = {
  title: string;
  description?: string | null;
  scheduledTime?: string | null;
  isCritical?: boolean;
  recurrenceLabel?: string | null;
  isStandalone?: boolean;
  showCoordinatorContext?: boolean;
  status: TaskStatus;
  completedAt?: Date | null;
  notes?: string | null;
  /** True when the user can resolve this task today (Caregiver / Dual Role on today). */
  interactive?: boolean;
  onPressRow?: () => void;
  onComplete?: () => void;
  onSkip?: () => void;
};

/**
 * Borderless daily objective row aligned with Figma (`actividades CUIDADOR` 628:4198
 * and `Homepage COORDINADOR 6` 628:3380).
 */
export function ActivityRow({
  title,
  description,
  scheduledTime,
  isCritical = false,
  recurrenceLabel,
  isStandalone = false,
  showCoordinatorContext = false,
  status,
  completedAt,
  notes,
  interactive = false,
  onPressRow,
  onComplete,
  onSkip,
}: ActivityRowProps) {
  const theme = useRoleTheme();
  const { t } = useTranslation('activities');
  const isPending = status === 'PENDING';
  const isCompleted = status === 'COMPLETED';
  const isSkipped = status === 'SKIPPED';
  const canActOnRow = interactive && isPending;

  const hasTime = Boolean(scheduledTime);
  const hasResolutionTime = Boolean((isCompleted || isSkipped) && completedAt);
  const hasMetadata =
    hasTime ||
    isCritical ||
    Boolean(recurrenceLabel) ||
    (showCoordinatorContext && isStandalone) ||
    hasResolutionTime ||
    isSkipped;

  const rowAccessibilityLabel = [
    title,
    scheduledTime ? t('row.atTime', { time: formatTime(scheduledTime) }) : null,
    isCritical ? t('row.criticalA11y') : null,
    taskStatusLabel(status),
  ]
    .filter(Boolean)
    .join(', ');

  const content = (
    <View className="flex-row items-start gap-3.5 py-0.5">
      <View className="mt-0.5 shrink-0">
        {/* TODO(task-category-icon): fleco pendiente — elegir icono por categoría para las tareas cuando el esquema incluya categoría/icono */}
        <ClipboardList
          size={iconSizes.md}
          color={isSkipped ? theme.neutral.muted : theme.brand.dark}
          strokeWidth={iconStrokes.regular}
        />
      </View>

      <View className="min-w-0 flex-1 gap-1">
        <Text
          className={[
            'font-sans-medium text-[16px] leading-[22px]',
            isSkipped ? 'text-ink-muted line-through' : 'text-ink',
          ].join(' ')}
        >
          {title}
        </Text>

        {description ? (
          <Text
            className={[
              'font-sans text-[14px] leading-[20px]',
              isSkipped ? 'text-ink-muted' : 'text-ink',
            ].join(' ')}
          >
            {description}
          </Text>
        ) : null}

        {hasMetadata ? (
          <View className="mt-0.5 flex-row flex-wrap items-center gap-x-2.5 gap-y-1">
            {hasTime ? (
              <View className="flex-row items-center gap-1">
                <Clock size={12} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />
                <Text className="font-sans text-[12px] leading-[16px] text-ink-muted">
                  {formatTime(scheduledTime)}
                </Text>
              </View>
            ) : null}

            {isCritical ? (
              <Badge
                label={t('row.critical')}
                tone="warning"
                className="px-2 py-0.5"
                textClassName="text-[11px]"
              />
            ) : null}

            {recurrenceLabel ? (
              <Text className="font-sans text-[12px] leading-[16px] text-ink-muted">
                {recurrenceLabel}
              </Text>
            ) : null}

            {showCoordinatorContext && isStandalone ? (
              <Text className="font-sans text-[12px] leading-[16px] text-ink-muted">
                {t('row.standalone')}
              </Text>
            ) : null}

            {isCompleted && completedAt ? (
              <Text className="font-sans-medium text-[12px] leading-[16px] text-brand-dark">
                ✓ {dateToTime(completedAt)}
              </Text>
            ) : null}

            {isSkipped ? (
              <Text className="font-sans-medium text-[12px] leading-[16px] text-ink-muted">
                {completedAt
                  ? t('row.skippedAt', { time: dateToTime(completedAt) })
                  : taskStatusLabel('SKIPPED')}
              </Text>
            ) : null}
          </View>
        ) : null}

        {notes ? (
          isSkipped ? (
            <NoticeBanner message={notes} className="mt-1.5" />
          ) : (
            <View className="mt-1 rounded-[12px] bg-card-gray px-3 py-1.5">
              <Text className="font-sans text-[12px] leading-[17px] text-ink">{notes}</Text>
            </View>
          )
        ) : null}
      </View>

      <View className="mt-0.5 shrink-0 flex-row items-center gap-2.5">
        {interactive ? (
          isPending ? (
            <>
              {onSkip ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('row.skipA11y', { title })}
                  hitSlop={8}
                  onPress={(event) => {
                    event.stopPropagation?.();
                    onSkip();
                  }}
                  style={({ pressed }) => [
                    {
                      width: iconSizes.md,
                      height: iconSizes.md,
                      borderRadius: iconSizes.md / 2,
                      borderWidth: 1.5,
                      borderColor: theme.neutral.checkBorder,
                      transform: [{ scale: pressed ? 0.92 : 1 }],
                    },
                  ]}
                  className="items-center justify-center bg-surface active:bg-red-50"
                >
                  <X size={13} color={theme.neutral.muted} strokeWidth={2.2} />
                </Pressable>
              ) : null}

              <CheckCircle
                checked={false}
                size={iconSizes.md}
                accessibilityLabel={t('row.completeA11y', { title })}
                onToggle={
                  onComplete
                    ? (event) => {
                        event.stopPropagation?.();
                        onComplete();
                      }
                    : undefined
                }
              />
            </>
          ) : isCompleted ? (
            <CheckCircle
              checked
              disabled
              size={iconSizes.md}
              accessibilityLabel={t('row.completedA11y', { title })}
            />
          ) : (
            <CircleMinus
              size={iconSizes.md}
              color={theme.neutral.muted}
              strokeWidth={iconStrokes.regular}
            />
          )
        ) : isCompleted ? (
          <CircleCheck
            size={iconSizes.md}
            color={theme.brand.dark}
            strokeWidth={iconStrokes.regular}
          />
        ) : isSkipped ? (
          <CircleMinus
            size={iconSizes.md}
            color={theme.neutral.muted}
            strokeWidth={iconStrokes.regular}
          />
        ) : (
          <ClockFading
            size={iconSizes.md}
            color={theme.brand.dark}
            strokeWidth={iconStrokes.regular}
          />
        )}
      </View>
    </View>
  );

  if (canActOnRow && onPressRow) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={rowAccessibilityLabel}
        accessibilityHint={t('row.resolveHint')}
        onPress={onPressRow}
        className="active:opacity-75"
      >
        {content}
      </Pressable>
    );
  }

  return (
    <View accessible accessibilityLabel={rowAccessibilityLabel}>
      {content}
    </View>
  );
}
