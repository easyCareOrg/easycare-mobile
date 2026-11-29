import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CircleCheck, CircleMinus, ClipboardList, ClockFading } from 'lucide-react-native';
import { Card, CheckCircle, ProgressBar, SectionHeader } from '@/components/ds';
import type { DailyTask } from '@/database/models';
import type { TodayTask } from '@/hooks/useTodayTasks';
import { iconSizes, iconStrokes, useRoleTheme } from '@/theme';
import { formatTime } from '@/utils/time';

type Props = {
  tasks: TodayTask[];
  completed: number;
  total: number;
  percent: number;
  canCoordinate: boolean;
  canCaregive: boolean;
  onOpenActivities: () => void;
  onCompleteTask: (task: DailyTask) => void;
};

export function HomeTasksSection({
  tasks,
  completed,
  total,
  percent,
  canCoordinate,
  canCaregive,
  onOpenActivities,
  onCompleteTask,
}: Props) {
  const theme = useRoleTheme();
  const { t } = useTranslation('home');
  const isDualRole = canCoordinate && canCaregive;

  return (
    <View className="gap-3.5">
      <SectionHeader
        title={t('tasks.title')}
        dualRole={isDualRole}
        onActionPress={onOpenActivities}
        actionAccessibilityLabel={t('tasks.seeAll')}
      />

      <ProgressBar completed={completed} total={total} percent={percent} dualRole={isDualRole} />

      {tasks.length === 0 ? (
        <Card variant="muted" onPress={onOpenActivities} className="px-4 py-3.5">
          <Text className="font-sans text-[13px] text-ink-muted">{t('tasks.empty')}</Text>
        </Card>
      ) : (
        <View className="gap-3.5 pt-0.5">
          {tasks.map(({ task, title, scheduledTime }) => {
            const isPending = task.status === 'PENDING';
            const isCompleted = task.status === 'COMPLETED';
            const isSkipped = task.status === 'SKIPPED';
            const timeSuffix = scheduledTime ? `, ${formatTime(scheduledTime)}` : '';
            const statusText = isCompleted
              ? t('tasks.status.completed')
              : isSkipped
                ? t('tasks.status.skipped')
                : t('tasks.status.pending');

            const handleRowPress = () => {
              if (canCaregive && isPending) {
                onCompleteTask(task);
              } else {
                onOpenActivities();
              }
            };

            return (
              <Pressable
                key={task.id}
                accessibilityRole="button"
                accessibilityLabel={`${title}${timeSuffix}, ${statusText}`}
                onPress={handleRowPress}
                className="min-h-[34px] flex-row items-center justify-between gap-3 active:opacity-75"
              >
                <View className="min-w-0 flex-1 flex-row items-center gap-3.5">
                  {/* TODO(task-category-icon): fleco pendiente — elegir icono por categoría para las tareas cuando el esquema incluya categoría/icono */}
                  <ClipboardList
                    size={iconSizes.md - 2}
                    color={theme.brand.dark}
                    strokeWidth={iconStrokes.regular}
                  />
                  <Text
                    numberOfLines={1}
                    className="flex-1 font-sans-medium text-[16px] leading-[22px] text-ink"
                  >
                    {title}
                  </Text>
                </View>

                <View className="shrink-0 items-center justify-center">
                  {canCaregive ? (
                    isSkipped ? (
                      <CircleMinus
                        size={iconSizes.md}
                        color={theme.neutral.muted}
                        strokeWidth={iconStrokes.regular}
                      />
                    ) : (
                      <CheckCircle
                        checked={isCompleted}
                        size={iconSizes.md}
                        disabled={!isPending}
                        accessibilityLabel={
                          isPending
                            ? t('tasks.markCompletedA11y', { title })
                            : t('tasks.alreadyCompletedA11y', { title })
                        }
                        onToggle={
                          isPending
                            ? (event) => {
                                event.stopPropagation?.();
                                onCompleteTask(task);
                              }
                            : undefined
                        }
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
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
