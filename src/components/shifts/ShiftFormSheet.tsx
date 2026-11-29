import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { AlertTriangle, Moon, Trash2, X } from 'lucide-react-native';
import { AppText, Button, Card, Input, NoticeBanner, SelectField } from '@/components/ds';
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
import { getMemberStatusMeta } from '@/domain/careCircle';
import { todayIso } from '@/domain/recurrence';
import { iconSizes, iconStrokes, useRoleTheme } from '@/theme';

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
    <Text className="font-sans-medium text-[13px] text-ink">
      {children}
      {required ? <Text className="text-brand-dark"> *</Text> : null}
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
  const theme = useRoleTheme();
  const { t, i18n } = useTranslation(['shifts', 'common']);
  const language = i18n.language;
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
      ? t('errors.caregiverRequired')
      : hasActiveSelection || keepsHistoricalAssignee
        ? null
        : t('errors.activeCaregiverRequired');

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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- warning messages follow the language
    [draft, duplicateError, existing, focusDate, ruleError, shift?.id, language],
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
      description: t('form.caregiverActive'),
    }));
    if (
      historicalCaregiver &&
      !options.some((option) => option.value === historicalCaregiver.userId)
    ) {
      options.unshift({
        value: historicalCaregiver.userId,
        label: historicalCaregiver.fullName,
        description: t('form.caregiverHistorical', {
          status: getMemberStatusMeta(historicalCaregiver.status).label,
        }),
      });
    } else if (
      keepsHistoricalAssignee &&
      draft.caregiverId &&
      !options.some((option) => option.value === draft.caregiverId)
    ) {
      options.unshift({
        value: draft.caregiverId,
        label: t('form.historicalCaregiver'),
        description: t('form.notInCircle'),
      });
    }
    return options;
  }, [activeCaregivers, draft.caregiverId, historicalCaregiver, keepsHistoricalAssignee, t]);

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
  const saveLabel = awaitingWarningConfirm
    ? t('form.saveAnyway')
    : isEditing
      ? t('form.saveChanges')
      : t('form.saveShift');

  return (
    <BottomSheetModal
      visible
      onClose={onClose}
      dismissDisabled={isSaving}
      backdropColor="rgba(0, 0, 0, 0.48)"
      keyboardAvoiding
      sheetStyle={{ paddingTop: 12, maxHeight: '92%' }}
    >
      <View className="mb-3 h-1.5 w-10 self-center rounded-full bg-brand-border/60" />

      <View className="mb-3 flex-row items-center justify-between gap-3">
        <AppText variant="subtitle" tone="brandDark" accessibilityRole="header" className="flex-1">
          {isEditing ? t('form.editTitle') : t('screen.newShift')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common:actions.close')}
          disabled={isSaving}
          className="h-9 w-9 shrink-0 items-center justify-center rounded-full bg-card-gray active:opacity-75"
          onPress={onClose}
        >
          <X color={theme.neutral.ink} size={18} strokeWidth={iconStrokes.regular} />
        </Pressable>
      </View>

      {isEditing && isWeeklySeries ? (
        <NoticeBanner message={t('form.editingSeries')} className="mb-3" />
      ) : null}

      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        style={{ flexGrow: 0, flexShrink: 1 }}
        contentContainerClassName="gap-4 pb-4"
      >
        <View className="gap-1.5">
          <FieldLabel required>{t('form.assignmentType')}</FieldLabel>
          <View className="flex-row gap-2.5">
            {(
              [
                ['ONCE', t('assignmentType.once')],
                ['WEEKLY', t('assignmentType.weekly')],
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
                  className={`min-h-[46px] flex-1 items-center justify-center rounded-compact border-[1.5px] px-3 py-2 ${
                    selected
                      ? 'border-brand-dark bg-brand-soft'
                      : 'border-brand-border bg-surface active:bg-brand-soft/40'
                  }`}
                >
                  <Text
                    className={`text-center font-sans-semibold text-[14px] ${
                      selected ? 'text-brand-dark' : 'text-ink'
                    }`}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View className="gap-1.5">
          <FieldLabel required>{t('form.caregiver')}</FieldLabel>
          {historicalCaregiver || (keepsHistoricalAssignee && !hasActiveSelection) ? (
            <NoticeBanner
              message={
                historicalCaregiver
                  ? t('form.historicalAssignment', {
                      status: getMemberStatusMeta(historicalCaregiver.status).label,
                    })
                  : t('form.historicalAssignmentNotInCircle')
              }
            />
          ) : null}
          {caregiverOptions.length === 0 ? (
            <NoticeBanner message={t('form.noActiveCaregivers')} />
          ) : (
            <SelectField
              label={t('form.caregiver')}
              options={caregiverOptions}
              value={draft.caregiverId || null}
              placeholder={t('form.caregiverPlaceholder')}
              emptyMessage={t('form.noActiveCaregivers')}
              hasError={showCaregiverError}
              onChange={(caregiverId) => setDraft((current) => ({ ...current, caregiverId }))}
            />
          )}
          {showCaregiverError ? (
            <Text className="font-sans text-[12px] text-red-600">{caregiverError}</Text>
          ) : null}
        </View>

        {draft.assignmentType === 'WEEKLY' ? (
          <View className="gap-1.5">
            <FieldLabel required>{t('form.weekDays')}</FieldLabel>
            <View className="flex-row gap-1.5">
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
                    className={`h-11 min-w-0 flex-1 items-center justify-center rounded-compact border-[1.5px] ${
                      selected
                        ? 'border-brand-dark bg-brand-dark'
                        : 'border-brand-border bg-surface active:bg-brand-soft/40'
                    }`}
                  >
                    <Text
                      className={`font-sans-semibold text-[14px] ${
                        selected ? 'text-white' : 'text-ink'
                      }`}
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
          <View className="gap-1.5">
            <FieldLabel required>{t('form.date')}</FieldLabel>
            <DatePickerField
              value={draft.startDate}
              onChange={(startDate) => setDraft((current) => ({ ...current, startDate }))}
            />
          </View>
        ) : (
          <View className="flex-row gap-3">
            <View className="flex-1 gap-1.5">
              <FieldLabel required>{t('form.startDate')}</FieldLabel>
              <DatePickerField
                value={draft.startDate}
                onChange={(startDate) => setDraft((current) => ({ ...current, startDate }))}
              />
            </View>
            <View className="flex-1 gap-1.5">
              <FieldLabel>{t('form.endDate')}</FieldLabel>
              <DatePickerField
                value={draft.endDate}
                minimumDate={draft.startDate}
                onChange={(endDate) => setDraft((current) => ({ ...current, endDate }))}
                placeholder={t('form.optional')}
              />
              {draft.endDate ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={isSaving}
                  className="self-start pt-0.5 active:opacity-70"
                  onPress={() => setDraft((current) => ({ ...current, endDate: null }))}
                >
                  <Text className="font-sans-medium text-[13px] text-brand-dark">
                    {t('form.clearEndDate')}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        )}

        <View className="flex-row gap-3">
          <View className="flex-1 gap-1.5">
            <FieldLabel required>{t('form.startTime')}</FieldLabel>
            <TimePickerField
              value={draft.startTime}
              onChange={(startTime) => setDraft((current) => ({ ...current, startTime }))}
            />
          </View>
          <View className="flex-1 gap-1.5">
            <FieldLabel required>{t('form.endTime')}</FieldLabel>
            <TimePickerField
              value={draft.endTime}
              onChange={(endTime) => setDraft((current) => ({ ...current, endTime }))}
            />
          </View>
        </View>

        {overnight ? (
          <Card variant="soft" className="flex-row items-center gap-2 rounded-[14px] px-3 py-2.5">
            <Moon size={iconSizes.sm} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
            <Text className="flex-1 font-sans-medium text-[13px] leading-[18px] text-brand-dark">
              {t('form.overnightNotice')}
            </Text>
          </Card>
        ) : null}

        <Input
          label={t('form.notes')}
          multiline
          editable={!isSaving}
          maxLength={NOTES_MAX_LENGTH}
          onChangeText={(notes) => setDraft((current) => ({ ...current, notes }))}
          placeholder={t('form.notesPlaceholder')}
          error={showNotesError ? notesError : null}
          value={draft.notes ?? ''}
        />

        {showRuleError ? (
          <View
            accessibilityRole="alert"
            className="rounded-compact border border-red-200 bg-red-50 px-3.5 py-2.5"
          >
            <AppText variant="body2" tone="danger">
              {ruleError}
            </AppText>
          </View>
        ) : null}

        {duplicateError ? (
          <View
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            className="rounded-compact border border-red-200 bg-red-50 px-3.5 py-2.5"
          >
            <AppText variant="body2" tone="danger">
              {duplicateError}
            </AppText>
          </View>
        ) : warnings.length > 0 ? (
          <View className="gap-2 rounded-card border border-accent-yellow bg-accent-yellow-soft px-3.5 py-3">
            {warnings.map((warning, index) => (
              <View key={`${warning.kind}-${index}`} className="flex-row items-start gap-2">
                <AlertTriangle
                  color={theme.neutral.ink}
                  size={iconSizes.sm}
                  strokeWidth={iconStrokes.regular}
                  style={{ marginTop: 2 }}
                />
                <Text className="flex-1 font-sans text-[13px] leading-[19px] text-ink">
                  {presentShiftWarning(
                    warning,
                    warning.kind === 'overlap'
                      ? (warningNames.get(warning.otherShiftId) ?? null)
                      : null,
                  )}
                </Text>
              </View>
            ))}
            <Text className="font-sans-medium text-[12px] leading-[17px] text-ink-muted">
              {t('form.warningsNonBlocking')}
            </Text>
          </View>
        ) : null}

        {awaitingWarningConfirm ? <NoticeBanner message={t('form.warningsConfirm')} /> : null}

        {errorMessage ? (
          <View
            accessibilityRole="alert"
            className="rounded-compact border border-red-200 bg-red-50 px-3.5 py-2.5"
          >
            <AppText variant="body2" tone="danger">
              {errorMessage}
            </AppText>
          </View>
        ) : null}

        {isEditing && onDelete ? (
          <Button
            label={isWeeklySeries ? t('delete.seriesTitle') : t('delete.title')}
            variant="danger"
            size="md"
            fullWidth
            disabled={isSaving}
            leftIcon={
              <Trash2 size={15} color={theme.status.danger} strokeWidth={iconStrokes.regular} />
            }
            onPress={onDelete}
          />
        ) : null}
      </ScrollView>

      <View className="mt-2 flex-row gap-3 border-t border-brand-border/40 pt-3">
        <Button
          label={t('common:actions.cancel')}
          accessibilityLabel={t('common:actions.cancel')}
          variant="outline"
          size="md"
          disabled={isSaving}
          onPress={onClose}
          className="flex-1"
        />
        <Button
          label={saveLabel}
          accessibilityLabel={saveLabel}
          variant="primary"
          size="md"
          loading={isSaving}
          disabled={isSaving}
          onPress={requestSave}
          className="flex-[1.35]"
        />
      </View>
    </BottomSheetModal>
  );
}
