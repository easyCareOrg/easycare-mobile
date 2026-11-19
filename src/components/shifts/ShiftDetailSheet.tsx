import { Pressable, ScrollView, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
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
  last = false,
}: {
  label: string;
  value: string;
  last?: boolean;
}) {
  return (
    <View
      className={`flex-row items-start gap-3 px-3 py-3 ${last ? '' : 'border-b border-slate-100'}`}
    >
      <Text className="w-[42%] text-sm text-slate-500">{label}</Text>
      <Text className="flex-1 text-sm font-semibold text-[#08233f]">{value}</Text>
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
  const caregiverName = resolveCaregiverFullName(shift.caregiverId, lookup);
  const notes = shift.notes?.trim() ? shift.notes.trim() : 'No indicado';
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
      backdropColor="rgba(0, 0, 0, 0.5)"
      keyboardAvoiding={false}
      sheetStyle={{ paddingTop: 12, backgroundColor: '#ffffff' }}
    >
      <View className="mb-3 h-1.5 w-10 self-center rounded-full bg-slate-300" />

      <View className="mb-4 flex-row items-center justify-between gap-3">
        <Text className="flex-1 text-lg font-bold text-[#08233f]" accessibilityRole="header">
          Detalle del turno
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar detalle"
          className="h-10 w-10 items-center justify-center rounded-lg bg-slate-100"
          onPress={onClose}
        >
          <X color="#475569" size={18} />
        </Pressable>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={{ maxHeight: 420 }}
        contentContainerClassName="pb-2"
      >
        <View className="overflow-hidden rounded-xl border border-[#dce5ef] bg-white">
          <DetailRow label="Cuidador asignado" value={caregiverName} />
          <DetailRow
            label="Tipo de asignación"
            value={formatAssignmentTypeLabel(shift.rule.assignmentType)}
          />
          <DetailRow label="Fecha" value={formatShiftDetailDate(occurrence.occurrenceStartDate)} />
          <DetailRow label="Horario" value={schedule} />
          {isWeekly ? (
            <DetailRow
              label="Vigencia"
              value={formatPatternValidity({
                startDate: shift.rule.startDate,
                endDate: shift.rule.endDate,
                weekDays: shift.rule.weekDays,
              })}
            />
          ) : null}
          <DetailRow label="Notas de cobertura" value={notes} last />
        </View>
      </ScrollView>

      {canCoordinate ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isWeekly ? 'Editar patrón' : 'Editar turno'}
          className="mt-4 min-h-12 items-center justify-center rounded-xl bg-[#0f7f7a] px-4 py-3"
          onPress={onEdit}
        >
          <Text className="text-base font-semibold text-white">
            {isWeekly ? 'Editar patrón' : 'Editar turno'}
          </Text>
        </Pressable>
      ) : null}
    </BottomSheetModal>
  );
}
