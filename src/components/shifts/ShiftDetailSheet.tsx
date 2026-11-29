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

const NOT_INDICATED = 'No indicado';

function DetailRow({ label, value }: { label: string; value: string }) {
  const isMissing = value === NOT_INDICATED;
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
  const caregiverName = resolveCaregiverFullName(shift.caregiverId, lookup);
  const notes = shift.notes?.trim() ? shift.notes.trim() : NOT_INDICATED;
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
          Detalle del turno
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar detalle"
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
          <DetailRow label="Cuidador asignado" value={caregiverName} />
          <View className="h-px bg-surface" />
          <DetailRow
            label="Tipo de asignación"
            value={formatAssignmentTypeLabel(shift.rule.assignmentType)}
          />
          <View className="h-px bg-surface" />
          <DetailRow label="Fecha" value={formatShiftDetailDate(occurrence.occurrenceStartDate)} />
          <View className="h-px bg-surface" />
          <DetailRow label="Horario" value={schedule} />
          {isWeekly ? (
            <>
              <View className="h-px bg-surface" />
              <DetailRow
                label="Vigencia"
                value={formatPatternValidity({
                  startDate: shift.rule.startDate,
                  endDate: shift.rule.endDate,
                  weekDays: shift.rule.weekDays,
                })}
              />
            </>
          ) : null}
          <View className="h-px bg-surface" />
          <DetailRow label="Notas de cobertura" value={notes} />
        </Card>
      </ScrollView>

      {canCoordinate ? (
        <Button
          label={isWeekly ? 'Editar patrón' : 'Editar turno'}
          accessibilityLabel={isWeekly ? 'Editar patrón' : 'Editar turno'}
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
