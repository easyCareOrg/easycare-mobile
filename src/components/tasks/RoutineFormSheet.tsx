import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { ChevronDown, X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { AppSwitch, AppText, Button, Input } from '@/components/ds';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { RecurrenceFields } from '@/components/tasks/RecurrenceFields';
import { TimePickerField } from '@/components/tasks/TimePickerField';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import {
  DEFAULT_ROUTINE_TIME,
  RECURRENCE_OPTIONS,
  recurrenceErrorMessage,
  recurrenceLabel,
} from '@/constants/routines';
import type { Routine } from '@/database/models';
import type { RoutineInput } from '@/database/repositories/routines';
import {
  defaultRule,
  normalizeRule,
  todayIso,
  validateNotPast,
  validateRule,
  type RoutineRecurrence,
} from '@/domain/recurrence';
import { iconStrokes, useRoleTheme } from '@/theme';
import { formatTime, isValidTime } from '@/utils/time';

interface RoutineFormSheetProps {
  /** Rutina a editar; sin ella el formulario crea una rutina nueva. */
  routine?: Routine | null;
  isSaving: boolean;
  errorMessage: string | null;
  onSubmit: (draft: RoutineInput) => void;
  onClose: () => void;
}

function initialDraft(routine?: Routine | null): RoutineInput {
  return {
    title: routine?.title ?? '',
    description: routine?.description ?? '',
    scheduledTime: routine?.scheduledTime
      ? formatTime(routine.scheduledTime)
      : DEFAULT_ROUTINE_TIME,
    isCritical: routine?.isCritical ?? false,
    rule: routine ? routine.rule : defaultRule(todayIso()),
  };
}

/** Se monta al abrir y se desmonta al cerrar, así el estado siempre parte de los datos de la tarjeta. */
export function RoutineFormSheet({
  routine,
  isSaving,
  errorMessage,
  onSubmit,
  onClose,
}: RoutineFormSheetProps) {
  const theme = useRoleTheme();
  const { t } = useTranslation(['activities', 'common']);
  const isEditing = Boolean(routine);
  const [draft, setDraft] = useState<RoutineInput>(() => initialDraft(routine));
  // Rule as saved, so past dates that already existed are not rejected.
  const [originalRule] = useState(() => routine?.rule ?? null);
  const [today] = useState(todayIso);
  const [isFrequencyOpen, setFrequencyOpen] = useState(false);
  const [isDescriptionTouched, setDescriptionTouched] = useState(false);

  const ruleError =
    validateRule(draft.rule) ?? validateNotPast(normalizeRule(draft.rule), originalRule, today);
  const isDescriptionMissing = draft.description.trim().length === 0;
  const canSubmit =
    !isSaving &&
    draft.title.trim().length > 0 &&
    !isDescriptionMissing &&
    isValidTime(draft.scheduledTime) &&
    ruleError === null;

  function selectRecurrence(recurrence: RoutineRecurrence) {
    // Fields of the previous type are kept while editing and cleared on save.
    setDraft((current) => ({
      ...current,
      rule: { ...current.rule, recurrence, startDate: current.rule.startDate ?? today },
    }));
    setFrequencyOpen(false);
  }

  return (
    <BottomSheetModal
      visible
      onClose={onClose}
      dismissDisabled={isSaving}
      backdropColor="rgba(0, 0, 0, 0.45)"
      sheetStyle={{ paddingTop: 12 }}
    >
      <View className="mb-4 h-1.5 w-10 self-center rounded-full bg-brand-border/60" />

      <View className="flex-row items-center justify-between gap-2">
        <AppText
          variant="subtitle"
          tone="brandDark"
          accessibilityRole="header"
          className="flex-1"
          numberOfLines={2}
        >
          {isEditing ? t('routineForm.editTitle') : t('routineForm.newTitle')}
        </AppText>
        <View className="shrink-0 flex-row items-center gap-1.5">
          <SyncStatusBadge variant="compact" />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common:actions.close')}
            disabled={isSaving}
            className="h-9 w-9 items-center justify-center rounded-full bg-card-gray active:opacity-75"
            onPress={onClose}
          >
            <X color={theme.neutral.ink} size={18} strokeWidth={iconStrokes.regular} />
          </Pressable>
        </View>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Input
          containerClassName="mt-5"
          label={t('routineForm.nameLabel')}
          maxLength={120}
          onChangeText={(title) => setDraft((current) => ({ ...current, title }))}
          placeholder={t('routineForm.namePlaceholder')}
          value={draft.title}
        />

        <Input
          containerClassName="mt-4"
          label={t('routineForm.descriptionLabel')}
          maxLength={1000}
          multiline
          onBlur={() => setDescriptionTouched(true)}
          onChangeText={(description) => setDraft((current) => ({ ...current, description }))}
          placeholder={t('routineForm.descriptionPlaceholder')}
          error={
            isDescriptionTouched && isDescriptionMissing ? t('errors.descriptionRequired') : null
          }
          value={draft.description}
        />

        <View className="mt-4 flex-row gap-3">
          <View className="flex-1">
            <Text className="mb-1.5 font-sans-medium text-[13px] text-ink">
              {t('routineForm.scheduleLabel')}
            </Text>
            <TimePickerField
              onChange={(scheduledTime) => setDraft((current) => ({ ...current, scheduledTime }))}
              value={draft.scheduledTime}
            />
          </View>

          <View className="flex-1">
            <Text className="mb-1.5 font-sans-medium text-[13px] text-ink">
              {t('routineForm.frequencyLabel')}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('routineForm.frequencyA11y', {
                value: recurrenceLabel(draft.rule.recurrence),
              })}
              className="min-h-[48px] flex-row items-center justify-between rounded-compact border-[1.5px] border-brand-border bg-surface px-3.5 py-2.5 active:bg-brand-soft/40"
              onPress={() => setFrequencyOpen((open) => !open)}
            >
              <Text className="font-sans text-[15px] text-ink">
                {recurrenceLabel(draft.rule.recurrence)}
              </Text>
              <ChevronDown color={theme.neutral.ink} size={16} strokeWidth={iconStrokes.regular} />
            </Pressable>
          </View>
        </View>

        {isFrequencyOpen ? (
          <View className="mt-2 overflow-hidden rounded-compact border-[1.5px] border-brand-border bg-surface">
            {RECURRENCE_OPTIONS.map((option) => {
              const selected = option === draft.rule.recurrence;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  className={`px-3.5 py-3 active:bg-brand-soft/60 ${
                    selected ? 'bg-brand-soft' : 'bg-surface'
                  }`}
                  onPress={() => selectRecurrence(option)}
                >
                  <Text
                    className={`font-sans-medium text-[15px] ${
                      selected ? 'text-brand-dark' : 'text-ink'
                    }`}
                  >
                    {recurrenceLabel(option)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <View className="mt-4 flex-row items-center justify-between gap-3 rounded-compact border-[1.5px] border-brand-border bg-surface px-3.5 py-3">
          <View className="min-w-0 flex-1">
            <Text className="font-sans-medium text-[15px] text-ink">
              {t('routineForm.criticalLabel')}
            </Text>
            <Text className="mt-0.5 font-sans text-[12px] leading-[17px] text-ink-muted">
              {t('routineForm.criticalHint')}
            </Text>
          </View>
          <AppSwitch
            accessibilityLabel={t('routineForm.criticalLabel')}
            value={draft.isCritical}
            onValueChange={(isCritical) => setDraft((current) => ({ ...current, isCritical }))}
          />
        </View>

        <RecurrenceFields
          key={draft.rule.recurrence}
          onChange={(rule) => setDraft((current) => ({ ...current, rule }))}
          rule={draft.rule}
          today={today}
        />

        {ruleError ? (
          <Text className="mt-3 font-sans text-[12px] text-red-600">
            {recurrenceErrorMessage(ruleError)}
          </Text>
        ) : null}

        {errorMessage ? (
          <View
            accessibilityRole="alert"
            className="mt-4 rounded-compact border border-red-200 bg-red-50 px-3.5 py-2.5"
          >
            <AppText variant="body2" tone="danger">
              {errorMessage}
            </AppText>
          </View>
        ) : null}

        <View className="mt-5 flex-row gap-3 pb-1">
          <Button
            label={t('common:actions.cancel')}
            variant="outline"
            size="md"
            disabled={isSaving}
            onPress={onClose}
            className="flex-1"
          />
          <Button
            label={
              isSaving
                ? t('common:status.saving')
                : isEditing
                  ? t('routineForm.saveChanges')
                  : t('routineForm.addRoutine')
            }
            variant="primary"
            size="md"
            loading={isSaving}
            disabled={!canSubmit}
            onPress={() => onSubmit({ ...draft, title: draft.title.trim() })}
            className="flex-1"
          />
        </View>
      </ScrollView>
    </BottomSheetModal>
  );
}
