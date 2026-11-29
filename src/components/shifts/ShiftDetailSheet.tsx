import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Pencil, X } from 'lucide-react-native';
import { AppText, Button, Card } from '@/components/ds';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import type { CareShift } from '@/database/models';
import {
  formatAssignmentTypeLabel,
  formatDetailSchedule,
  formatPatternValidity,
  formatShiftDetailDate,
  resolveCaregiverFullName,
  type CaregiverNameLookup,
} from '@/domain/careShiftsPresentation';
import { iconStrokes, useRoleTheme } from '@/theme';

export type ShiftDetailOccurrence = {
  occurrenceStartDate: string;
  absoluteStartDate: string;
  absoluteStartTime: string;
  absoluteEndDate: string;
  absoluteEndTime: string;
};

type Props = {
  shift: CareShift;
  occurrence: ShiftDetailOccurrence;
  lookup: CaregiverNameLookup;
  canCoordinate: boolean;
  onEdit: () => void;
  onClose: () => void;
};

function DetailRow({
  label,
  value,
  isMissing = false,
}: {
  label: string;
  value: string;
  isMissing?: boolean;
}) {
  return (
    <View className="gap-0.5">
      <Text className="font-sans-medium text-[11px] uppercase tracking-wider text-ink-muted">
        {label}
      </Text>
      <Text
        className={
          isMissing
            ? 'font-sans text-[14px] leading-[20px] text-ink-muted'
            : 'font-sans-medium text-[15px] leading-[21px] text-ink'
        }
      >
        {value}
      </Text>
    </View>
  );
}

export function ShiftDetailSheet({
  shift,
  occurrence,
  lookup,
  canCoordinate,
  onEdit,
  onClose,
}: Props) {
  const theme = useRoleTheme();
  const { t } = useTranslation(['shifts', 'common']);
  const caregiverName = resolveCaregiverFullName(shift.caregiverId, lookup);
  const trimmedNotes = shift.notes?.trim() ?? '';
  const notes = trimmedNotes || t('visits.notIndicated');
  const isWeekly = shift.rule.assignmentType === 'WEEKLY';
  const schedule = formatDetailSchedule({
    startDate: occurrence.absoluteStartDate,
    startTime: occurrence.absoluteStartTime,
    endDate: occurrence.absoluteEndDate,
    endTime: occurrence.absoluteEndTime,
  });

  return (
    <BottomSheetModal
      visible
      onClose={onClose}
      backdropColor="rgba(0, 0, 0, 0.48)"
      keyboardAvoiding={false}
      sheetStyle={{ paddingTop: 12 }}
    >
      <View className="mb-3 h-1.5 w-10 self-center rounded-full bg-brand-border/60" />

      <View className="mb-4 flex-row items-center justify-between gap-3">
        <AppText variant="subtitle" tone="brandDark" accessibilityRole="header" className="flex-1">
          {t('detail.title')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('detail.close')}
          className="h-9 w-9 shrink-0 items-center justify-center rounded-full bg-card-gray active:opacity-75"
          onPress={onClose}
        >
          <X color={theme.neutral.ink} size={18} strokeWidth={iconStrokes.regular} />
        </Pressable>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        style={{ maxHeight: 420 }}
        contentContainerClassName="pb-2"
      >
        <Card variant="muted" className="gap-3">
          <DetailRow label={t('detail.assignedCaregiver')} value={caregiverName} />
          <View className="h-px bg-surface" />
          <DetailRow
            label={t('form.assignmentType')}
            value={formatAssignmentTypeLabel(shift.rule.assignmentType)}
          />
          <View className="h-px bg-surface" />
          <DetailRow
            label={t('form.date')}
            value={formatShiftDetailDate(occurrence.occurrenceStartDate)}
          />
          <View className="h-px bg-surface" />
          <DetailRow label={t('detail.schedule')} value={schedule} />
          {isWeekly ? (
            <>
              <View className="h-px bg-surface" />
              <DetailRow
                label={t('detail.validity')}
                value={formatPatternValidity({
                  startDate: shift.rule.startDate,
                  endDate: shift.rule.endDate,
                  weekDays: shift.rule.weekDays,
                })}
              />
            </>
          ) : null}
          <View className="h-px bg-surface" />
          <DetailRow label={t('form.notes')} value={notes} isMissing={!trimmedNotes} />
        </Card>
      </ScrollView>

      {canCoordinate ? (
        <Button
          label={isWeekly ? t('detail.editPattern') : t('form.editTitle')}
          accessibilityLabel={isWeekly ? t('detail.editPattern') : t('form.editTitle')}
          variant="primary"
          size="md"
          fullWidth
          leftIcon={
            <Pencil size={15} color={theme.brand.onPrimary} strokeWidth={iconStrokes.regular} />
          }
          onPress={onEdit}
          className="mt-4"
        />
      ) : null}
    </BottomSheetModal>
  );
}
