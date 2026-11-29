import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Plus, X } from 'lucide-react-native';
import { AppText, Button, Input, SelectField, type SelectOption } from '@/components/ds';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { DatePickerField } from '@/components/tasks/DatePickerField';
import { TimePickerField } from '@/components/tasks/TimePickerField';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import {
  DEFAULT_INTAKE_TIME,
  FORMAT_LABELS,
  FREQUENCY_OPTIONS,
  frequencyLabel,
  type MedicationFormat,
} from '@/constants/medication';
import type { Medication, Prescription } from '@/database/models';
import {
  formatDoseText,
  hasErrors,
  validatePrescription,
  type PrescriptionDraft,
} from '@/domain/medication';
import { todayIso } from '@/domain/recurrence';
import { iconStrokes, useRoleTheme } from '@/theme';
import { formatTime } from '@/utils/time';

interface PrescriptionFormSheetProps {
  medications: Medication[];
  /** Pauta a editar; sin ella el formulario crea una pauta nueva. */
  prescription?: Prescription | null;
  /** Medicamento preseleccionado al venir de «Añadir y crear pauta». */
  initialMedicationId?: string | null;
  /** Acceso directo opcional para crear un medicamento nuevo desde el formulario. */
  onCreateMedication?: () => void;
  isSaving: boolean;
  errorMessage: string | null;
  onSubmit: (draft: PrescriptionDraft) => void;
  onClose: () => void;
}

function initialDraft(
  prescription: Prescription | null,
  initialMedicationId: string | null,
): PrescriptionDraft {
  if (prescription) {
    return {
      medicationId: prescription.medicationId,
      dose: formatDoseText(prescription.doseAmount, prescription.doseUnit),
      frequencyHours: String(prescription.frequencyHours),
      intakeTime: formatTime(prescription.intakeTime),
      startDate: prescription.startDate,
      endDate: prescription.endDate,
      instructions: prescription.instructions ?? '',
    };
  }
  return {
    medicationId: initialMedicationId,
    dose: '',
    frequencyHours: '',
    intakeTime: DEFAULT_INTAKE_TIME,
    startDate: todayIso(),
    endDate: null,
    instructions: '',
  };
}

function ErrorText({ message }: { message?: string }) {
  return message ? (
    <Text className="mt-1.5 font-sans text-[12px] text-red-600">{message}</Text>
  ) : null;
}

/** Se monta al abrir y se desmonta al cerrar, así cancelar descarta lo escrito. */
export function PrescriptionFormSheet({
  medications,
  prescription = null,
  initialMedicationId = null,
  onCreateMedication,
  isSaving,
  errorMessage,
  onSubmit,
  onClose,
}: PrescriptionFormSheetProps) {
  const { t } = useTranslation(['medication', 'common']);
  const theme = useRoleTheme();
  const isEditing = prescription !== null;
  const [draft, setDraft] = useState<PrescriptionDraft>(() =>
    initialDraft(prescription, initialMedicationId),
  );
  const [showErrors, setShowErrors] = useState(false);
  const errors = validatePrescription(draft);

  function update<K extends keyof PrescriptionDraft>(key: K, value: PrescriptionDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function submit() {
    if (isSaving) {
      return;
    }
    if (hasErrors(errors)) {
      setShowErrors(true);
      return;
    }
    onSubmit(draft);
  }

  const medicationOptions: SelectOption[] = medications.map((medication) => ({
    value: medication.id,
    label: medication.name,
    description: [
      FORMAT_LABELS[medication.format as MedicationFormat] ?? medication.format,
      medication.activeIngredient,
    ]
      .filter(Boolean)
      .join(' · '),
  }));

  // Si la pauta guardada usa una frecuencia fuera de la lista, se mantiene como opción.
  const frequencies = FREQUENCY_OPTIONS.map(String);
  if (draft.frequencyHours && !frequencies.includes(draft.frequencyHours)) {
    frequencies.push(draft.frequencyHours);
  }
  const frequencyOptions: SelectOption[] = frequencies.map((hours) => ({
    value: hours,
    label: frequencyLabel(hours),
  }));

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
          {isEditing ? t('prescriptionForm.editTitle') : t('prescriptionForm.newTitle')}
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
        <View className="mb-1.5 mt-5 flex-row items-center justify-between gap-2">
          <Text className="font-sans-medium text-[13px] text-ink">
            {t('prescriptionForm.medicationLabel')}
          </Text>
          {onCreateMedication ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('health.newMedicationA11y')}
              disabled={isSaving}
              onPress={onCreateMedication}
              className="flex-row items-center gap-1 rounded-pill bg-brand-soft px-2.5 py-1 active:opacity-75"
            >
              <Plus size={12} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
              <Text className="font-sans-medium text-[12px] text-brand-dark">
                {t('health.newMedicationA11y')}
              </Text>
            </Pressable>
          ) : null}
        </View>
        <SelectField
          emptyMessage={t('prescriptionForm.noMedications')}
          label={t('prescriptionForm.medicationA11y')}
          hasError={showErrors && Boolean(errors.medicationId)}
          onChange={(value) => update('medicationId', value)}
          options={medicationOptions}
          placeholder={t('prescriptionForm.medicationPlaceholder')}
          value={draft.medicationId}
        />
        {showErrors ? <ErrorText message={errors.medicationId} /> : null}

        <Input
          containerClassName="mt-4"
          label={t('prescriptionForm.doseLabel')}
          accessibilityLabel={t('prescriptionForm.doseA11y')}
          maxLength={42}
          error={showErrors ? errors.dose : null}
          onChangeText={(value) => update('dose', value)}
          placeholder={t('prescriptionForm.dosePlaceholder')}
          value={draft.dose}
        />

        <Text className="mb-1.5 mt-4 font-sans-medium text-[13px] text-ink">
          {t('prescriptionForm.frequencyLabel')}
        </Text>
        <SelectField
          label={t('prescriptionForm.frequencyA11y')}
          hasError={showErrors && Boolean(errors.frequencyHours)}
          onChange={(value) => update('frequencyHours', value)}
          options={frequencyOptions}
          placeholder={t('prescriptionForm.frequencyPlaceholder')}
          value={draft.frequencyHours || null}
        />
        {showErrors ? <ErrorText message={errors.frequencyHours} /> : null}

        <View className="mt-4 flex-row gap-3">
          <View className="flex-1">
            <Text className="mb-1.5 font-sans-medium text-[13px] text-ink">
              {t('prescriptionForm.intakeTimeLabel')}
            </Text>
            <TimePickerField
              onChange={(value) => update('intakeTime', value)}
              value={draft.intakeTime}
            />
          </View>
          <View className="flex-1">
            <Text className="mb-1.5 font-sans-medium text-[13px] text-ink">
              {t('prescriptionForm.startDateLabel')}
            </Text>
            <DatePickerField
              onChange={(value) => update('startDate', value)}
              value={draft.startDate}
            />
          </View>
        </View>
        {showErrors ? <ErrorText message={errors.intakeTime} /> : null}
        {showErrors ? <ErrorText message={errors.startDate} /> : null}

        <Text className="mb-1.5 mt-4 font-sans-medium text-[13px] text-ink">
          {t('prescriptionForm.endDateLabel')}
        </Text>
        <DatePickerField
          onChange={(value) => update('endDate', value)}
          onClear={() => update('endDate', null)}
          value={draft.endDate}
        />
        {showErrors ? <ErrorText message={errors.endDate} /> : null}

        <Input
          containerClassName="mt-4"
          label={t('prescriptionForm.instructionsLabel')}
          accessibilityLabel={t('prescriptionForm.instructionsA11y')}
          maxLength={500}
          multiline
          error={showErrors ? errors.instructions : null}
          onChangeText={(value) => update('instructions', value)}
          placeholder={t('prescriptionForm.instructionsPlaceholder')}
          value={draft.instructions}
        />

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
                  ? t('prescriptionForm.saveChanges')
                  : t('prescriptionForm.add')
            }
            variant="primary"
            size="md"
            loading={isSaving}
            onPress={submit}
            className="flex-1"
          />
        </View>
      </ScrollView>
    </BottomSheetModal>
  );
}
