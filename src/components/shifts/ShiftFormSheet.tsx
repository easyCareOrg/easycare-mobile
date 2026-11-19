import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { X } from 'lucide-react-native';
import { SelectField } from '@/components/screens/medication/SelectField';
import { DatePickerField } from '@/components/tasks/DatePickerField';
import { TimePickerField } from '@/components/tasks/TimePickerField';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import type { CareShift } from '@/database/models';
import type { CareShiftInput } from '@/database/repositories/careShifts';
import type { CareCircleMemberItem } from '@/hooks/useCareMemberships';
import {
  NOTES_MAX_LENGTH,
  detectShiftWarnings,
  findDuplicateStartDate,
  formatDuplicateShiftMessage,
  isOvernight,
  normalizeRule,
  validateNotes,
  validateRule,
  type CareShiftAssignmentType,
  type CareShiftRecordLike,
  type IsoWeekday,
  type ShiftWarning,
} from '@/domain/careShifts';
import {
  WEEKDAY_CHIP_A11Y,
  WEEKDAY_CHIP_ORDER,
  WEEKDAY_CHIP_SHORT,
  buildShiftSaveConfirmKey,
  presentShiftWarning,
} from '@/domain/careShiftsPresentation';
import { todayIso } from '@/domain/recurrence';

type Props = {
  shift?: CareShift | null;
  /** Calendar day selected on the shifts screen; used when creating a new shift. */
  defaultStartDate?: string;
  caregivers: CareCircleMemberItem[];
  existing: CareShiftRecordLike[];
  isSaving: boolean;
  errorMessage: string | null;
  onSubmit: (draft: CareShiftInput, warnings: ShiftWarning[]) => void;
  onDelete?: () => void;
  onClose: () => void;
};

function initialDraft(
  shift: CareShift | null | undefined,
  defaultStartDate: string,
): CareShiftInput {
  if (!shift) {
    return {
      caregiverId: '',
      assignmentType: 'ONCE',
      startDate: defaultStartDate || todayIso(),
      endDate: null,
      weekDays: null,
      startTime: '08:00',
      endTime: '16:00',
      notes: null,
    };
  }
  return {
    caregiverId: shift.caregiverId,
    ...shift.rule,
    notes: shift.notes,
  };
}

function FieldLabel({ children, required = false }: { children: string; required?: boolean }) {
  return (
    <Text className="text-sm font-semibold text-[#355370]">
      {children}
      {required ? <Text className="text-[#0f7f7a]"> *</Text> : null}
    </Text>
  );
}

export function ShiftFormSheet({
  shift,
  defaultStartDate = todayIso(),
  caregivers,
  existing,
  isSaving,
  errorMessage,
  onSubmit,
  onDelete,
  onClose,
}: Props) {
  const isEditing = Boolean(shift);
  const isWeeklySeries = shift?.rule.assignmentType === 'WEEKLY';
  const [draft, setDraft] = useState<CareShiftInput>(() => initialDraft(shift, defaultStartDate));
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);

  const activeCaregivers = useMemo(
    () =>
      caregivers.filter(
        (member) => member.status === 'ACTIVE' && member.roles.includes('CAREGIVER'),
      ),
    [caregivers],
  );

  const historicalCaregiver = useMemo(() => {
    if (!draft.caregiverId) {
      return null;
    }
    if (activeCaregivers.some((member) => member.userId === draft.caregiverId)) {
      return null;
    }
    return caregivers.find((member) => member.userId === draft.caregiverId) ?? null;
  }, [activeCaregivers, caregivers, draft.caregiverId]);

  const keepsHistoricalAssignee =
    isEditing && Boolean(shift) && draft.caregiverId === shift?.caregiverId;
  const hasActiveSelection = activeCaregivers.some((member) => member.userId === draft.caregiverId);

  const caregiverError =
    draft.caregiverId.trim().length === 0
      ? 'Selecciona un cuidador.'
      : hasActiveSelection || keepsHistoricalAssignee
        ? null
        : 'Selecciona un cuidador activo.';

  const ruleError = validateRule(normalizeRule(draft));
  const notesError = validateNotes(draft.notes);

  const overnight = isOvernight(draft.startTime, draft.endTime);
  const focusDate = draft.startDate || todayIso();
  const draftValidForDuplicate =
    ruleError == null && caregiverError == null && draft.caregiverId.trim().length > 0;
  const duplicateDate = useMemo(
    () =>
      draftValidForDuplicate
        ? findDuplicateStartDate(
            {
              id: shift?.id,
              caregiverId: draft.caregiverId,
              ...normalizeRule(draft),
            },
            existing,
          )
        : null,
    [draft, draftValidForDuplicate, existing, shift?.id],
  );
  const duplicateError =
    duplicateDate != null
      ? formatDuplicateShiftMessage(duplicateDate, draft.startTime, draft.endTime)
      : null;

  const warnings = useMemo(
    () =>
      ruleError || duplicateError
        ? []
        : detectShiftWarnings({
            draft: {
              id: shift?.id,
              caregiverId: draft.caregiverId,
              ...normalizeRule(draft),
            },
            existing,
            excludeId: shift?.id ?? null,
            focusDate,
          }),
    [draft, duplicateError, existing, focusDate, ruleError, shift?.id],
  );

  const currentConfirmKey = buildShiftSaveConfirmKey(
    { ...normalizeRule(draft), caregiverId: draft.caregiverId, notes: draft.notes },
    warnings,
  );
  const awaitingWarningConfirm =
    duplicateError == null &&
    confirmKey != null &&
    confirmKey === currentConfirmKey &&
    warnings.length > 0;

  const caregiverOptions = useMemo(() => {
    const options = activeCaregivers.map((member) => ({
      value: member.userId,
      label: member.fullName,
      description: 'Activo',
    }));
    if (
      historicalCaregiver &&
      !options.some((option) => option.value === historicalCaregiver.userId)
    ) {
      options.unshift({
        value: historicalCaregiver.userId,
        label: historicalCaregiver.fullName,
        description: `Histórico (${historicalCaregiver.status})`,
      });
    } else if (
      keepsHistoricalAssignee &&
      draft.caregiverId &&
      !options.some((option) => option.value === draft.caregiverId)
    ) {
      options.unshift({
        value: draft.caregiverId,
        label: 'Cuidador histórico',
        description: 'Ya no figura en el círculo',
      });
    }
    return options;
  }, [activeCaregivers, draft.caregiverId, historicalCaregiver, keepsHistoricalAssignee]);

  const warningNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const warning of warnings) {
      if (warning.kind !== 'overlap') {
        continue;
      }
      const other = existing.find((item) => item.id === warning.otherShiftId);
      if (!other) {
        continue;
      }
      const member =
        caregivers.find((item) => item.userId === other.caregiverId) ??
        activeCaregivers.find((item) => item.userId === other.caregiverId);
      if (member) {
        map.set(warning.otherShiftId, member.fullName);
      }
    }
    return map;
  }, [activeCaregivers, caregivers, existing, warnings]);

  const canSubmit =
    !isSaving &&
    ruleError == null &&
    notesError == null &&
    caregiverError == null &&
    duplicateError == null;

  function toggleWeekDay(day: IsoWeekday) {
    setDraft((current) => {
      const currentDays = current.weekDays ?? [];
      const next = currentDays.includes(day)
        ? currentDays.filter((value) => value !== day)
        : [...currentDays, day].sort((a, b) => a - b);
      return { ...current, weekDays: next };
    });
  }

  function setAssignmentType(assignmentType: CareShiftAssignmentType) {
    setDraft((current) => {
      if (assignmentType === 'ONCE') {
        return {
          ...current,
          assignmentType,
          endDate: null,
          weekDays: null,
        };
      }
      return {
        ...current,
        assignmentType,
        weekDays:
          current.weekDays && current.weekDays.length > 0 ? current.weekDays : [1, 2, 3, 4, 5],
      };
    });
  }

  function requestSave() {
    setAttemptedSubmit(true);
    if (!canSubmit || duplicateError) {
      return;
    }
    if (warnings.length > 0 && confirmKey !== currentConfirmKey) {
      setConfirmKey(currentConfirmKey);
      return;
    }
    onSubmit(
      {
        ...normalizeRule(draft),
        caregiverId: draft.caregiverId,
        notes: draft.notes?.trim() ? draft.notes.trim() : null,
      },
      warnings,
    );
    setConfirmKey(null);
  }

  const showCaregiverError = attemptedSubmit && caregiverError != null;
  const showRuleError = attemptedSubmit && ruleError != null;
  const showNotesError = attemptedSubmit && notesError != null;

  return (
    <BottomSheetModal
      visible
      onClose={onClose}
      dismissDisabled={isSaving}
      backdropColor="rgba(0, 0, 0, 0.5)"
      keyboardAvoiding
      sheetStyle={{ paddingTop: 12, backgroundColor: '#ffffff', maxHeight: '92%' }}
    >
      <View className="mb-3 h-1.5 w-10 self-center rounded-full bg-slate-300" />

      <View className="mb-3 flex-row items-center justify-between gap-3">
        <Text className="flex-1 text-lg font-bold text-[#08233f]" accessibilityRole="header">
          {isEditing ? 'Editar turno' : 'Nuevo turno'}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          disabled={isSaving}
          className="h-10 w-10 items-center justify-center rounded-lg bg-slate-100"
          onPress={onClose}
        >
          <X color="#475569" size={18} />
        </Pressable>
      </View>

      {isEditing && isWeeklySeries ? (
        <Text className="mb-3 text-sm text-amber-800">
          Estás modificando el patrón completo. Los cambios se aplican a toda la serie.
        </Text>
      ) : null}

      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={{ flexGrow: 0, flexShrink: 1 }}
        contentContainerClassName="gap-4 pb-4"
      >
        <View className="gap-2">
          <FieldLabel required>Tipo de asignación</FieldLabel>
          <View className="flex-row gap-2">
            {(
              [
                ['ONCE', 'Turno puntual'],
                ['WEEKLY', 'Patrón recurrente'],
              ] as const
            ).map(([value, label]) => {
              const selected = draft.assignmentType === value;
              return (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  disabled={isSaving}
                  onPress={() => setAssignmentType(value)}
                  className={`min-h-12 flex-1 items-center justify-center rounded-xl border px-3 py-2 ${
                    selected ? 'border-[#0f7f7a] bg-[#dcfce7]' : 'border-[#dce5ef] bg-white'
                  }`}
                >
                  <Text
                    className={`text-center text-sm font-semibold ${
                      selected ? 'text-[#0f7f7a]' : 'text-[#08233f]'
                    }`}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View className="gap-2">
          <FieldLabel required>Cuidador</FieldLabel>
          {historicalCaregiver || (keepsHistoricalAssignee && !hasActiveSelection) ? (
            <Text className="text-xs text-amber-800">
              {historicalCaregiver
                ? `Asignación histórica (${historicalCaregiver.status}). Puedes conservarla o reasignar a un cuidador activo.`
                : 'Asignación histórica (ya no figura en el círculo). Puedes conservarla o reasignar.'}
            </Text>
          ) : null}
          {caregiverOptions.length === 0 ? (
            <Text className="text-sm text-amber-700">No hay cuidadores activos en el círculo.</Text>
          ) : (
            <SelectField
              label="Cuidador"
              options={caregiverOptions}
              value={draft.caregiverId || null}
              placeholder="Selecciona un cuidador"
              emptyMessage="No hay cuidadores activos en el círculo."
              onChange={(caregiverId) => setDraft((current) => ({ ...current, caregiverId }))}
            />
          )}
          {showCaregiverError ? (
            <Text className="text-sm text-red-700">{caregiverError}</Text>
          ) : null}
        </View>

        {draft.assignmentType === 'WEEKLY' ? (
          <View className="gap-2">
            <FieldLabel required>Días de la semana</FieldLabel>
            <View className="flex-row flex-wrap justify-between gap-y-2">
              {WEEKDAY_CHIP_ORDER.map((day) => {
                const selected = (draft.weekDays ?? []).includes(day);
                return (
                  <Pressable
                    key={day}
                    accessibilityRole="button"
                    accessibilityLabel={WEEKDAY_CHIP_A11Y[day]}
                    accessibilityState={{ selected }}
                    disabled={isSaving}
                    onPress={() => toggleWeekDay(day)}
                    className={`h-11 w-[12.5%] min-w-10 items-center justify-center rounded-xl border ${
                      selected ? 'border-[#0f7f7a] bg-[#0f7f7a]' : 'border-[#dce5ef] bg-white'
                    }`}
                  >
                    <Text
                      className={`text-sm font-bold ${selected ? 'text-white' : 'text-[#08233f]'}`}
                    >
                      {WEEKDAY_CHIP_SHORT[day]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {draft.assignmentType === 'ONCE' ? (
          <View className="gap-2">
            <FieldLabel required>Fecha</FieldLabel>
            <DatePickerField
              value={draft.startDate}
              onChange={(startDate) => setDraft((current) => ({ ...current, startDate }))}
            />
          </View>
        ) : (
          <View className="flex-row gap-3">
            <View className="flex-1 gap-2">
              <FieldLabel required>Fecha de inicio</FieldLabel>
              <DatePickerField
                value={draft.startDate}
                onChange={(startDate) => setDraft((current) => ({ ...current, startDate }))}
              />
            </View>
            <View className="flex-1 gap-2">
              <FieldLabel>Fecha de fin</FieldLabel>
              <DatePickerField
                value={draft.endDate}
                minimumDate={draft.startDate}
                onChange={(endDate) => setDraft((current) => ({ ...current, endDate }))}
                placeholder="Opcional"
              />
              {draft.endDate ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={isSaving}
                  onPress={() => setDraft((current) => ({ ...current, endDate: null }))}
                >
                  <Text className="text-sm font-semibold text-[#0f7f7a]">Quitar fecha de fin</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        )}

        <View className="flex-row gap-3">
          <View className="flex-1 gap-2">
            <FieldLabel required>Hora de inicio</FieldLabel>
            <TimePickerField
              value={draft.startTime}
              onChange={(startTime) => setDraft((current) => ({ ...current, startTime }))}
            />
          </View>
          <View className="flex-1 gap-2">
            <FieldLabel required>Hora de fin</FieldLabel>
            <TimePickerField
              value={draft.endTime}
              onChange={(endTime) => setDraft((current) => ({ ...current, endTime }))}
            />
          </View>
        </View>

        {overnight ? (
          <Text className="rounded-xl bg-sky-50 px-3 py-2 text-sm text-sky-900">
            Turno nocturno: termina al día siguiente (+1 día).
          </Text>
        ) : null}

        <View className="gap-2">
          <FieldLabel>Notas de cobertura</FieldLabel>
          <TextInput
            className="rounded-[10px] border border-[#dce5ef] bg-white px-3 py-3 text-base text-[#08233f]"
            style={{ minHeight: 100, textAlignVertical: 'top' }}
            multiline
            editable={!isSaving}
            maxLength={NOTES_MAX_LENGTH}
            onChangeText={(notes) => setDraft((current) => ({ ...current, notes }))}
            placeholder="Ej: Sustitución por festivo"
            placeholderTextColor="#94a3b8"
            value={draft.notes ?? ''}
          />
          {showNotesError ? <Text className="text-sm text-red-700">{notesError}</Text> : null}
        </View>

        {showRuleError ? (
          <Text className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{ruleError}</Text>
        ) : null}

        {duplicateError ? (
          <Text
            accessibilityLiveRegion="polite"
            className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {duplicateError}
          </Text>
        ) : warnings.length > 0 ? (
          <View className="gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-3">
            {warnings.map((warning, index) => (
              <Text key={`${warning.kind}-${index}`} className="text-sm text-amber-900">
                {presentShiftWarning(
                  warning,
                  warning.kind === 'overlap'
                    ? (warningNames.get(warning.otherShiftId) ?? null)
                    : null,
                )}
              </Text>
            ))}
            <Text className="text-xs text-amber-800">
              No bloquean el guardado. Puedes continuar con «Guardar igualmente».
            </Text>
          </View>
        ) : null}

        {awaitingWarningConfirm ? (
          <Text className="text-sm font-semibold text-amber-900">
            Hay advertencias. Pulsa «Guardar igualmente» para confirmar.
          </Text>
        ) : null}

        {errorMessage ? (
          <Text className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {errorMessage}
          </Text>
        ) : null}

        {isEditing && onDelete ? (
          <Pressable
            accessibilityRole="button"
            className="min-h-11 items-center justify-center rounded-xl border border-red-200 bg-red-50 px-3 py-2"
            disabled={isSaving}
            onPress={onDelete}
          >
            <Text className="text-base font-semibold text-red-700">
              {isWeeklySeries ? 'Eliminar serie' : 'Eliminar turno'}
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>

      <View className="mt-2 flex-row gap-3 border-t border-slate-200 pt-3">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancelar"
          disabled={isSaving}
          className="min-h-12 flex-1 items-center justify-center rounded-xl bg-slate-100 px-3"
          onPress={onClose}
        >
          <Text className="text-base font-semibold text-slate-700">Cancelar</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            awaitingWarningConfirm
              ? 'Guardar igualmente'
              : isEditing
                ? 'Guardar cambios'
                : 'Guardar turno'
          }
          disabled={isSaving}
          className="min-h-12 flex-[1.4] items-center justify-center rounded-xl bg-[#0f7f7a] px-3"
          onPress={requestSave}
        >
          <Text className="text-base font-semibold text-white">
            {awaitingWarningConfirm
              ? 'Guardar igualmente'
              : isEditing
                ? 'Guardar cambios'
                : 'Guardar turno'}
          </Text>
        </Pressable>
      </View>
    </BottomSheetModal>
  );
}
