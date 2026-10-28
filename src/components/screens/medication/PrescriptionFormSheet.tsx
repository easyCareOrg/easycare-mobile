import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { X } from 'lucide-react-native';
import { DatePickerField } from '@/components/tasks/DatePickerField';
import { TimePickerField } from '@/components/tasks/TimePickerField';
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
import { formatTime } from '@/utils/time';
import { SelectField, type SelectOption } from './SelectField';

interface PrescriptionFormSheetProps {
  medications: Medication[];
  /** Pauta a editar; sin ella el formulario crea una pauta nueva. */
  prescription?: Prescription | null;
  /** Medicamento preseleccionado al venir de «Añadir y crear pauta». */
  initialMedicationId?: string | null;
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
      instructions: prescription.instructions ?? '',
    };
  }
  return {
    medicationId: initialMedicationId,
    dose: '',
    frequencyHours: '',
    intakeTime: DEFAULT_INTAKE_TIME,
    startDate: todayIso(),
    instructions: '',
  };
}

function ErrorText({ message }: { message?: string }) {
  return message ? <Text className="mt-1.5 text-sm text-red-700">{message}</Text> : null;
}

/** Se monta al abrir y se desmonta al cerrar, así cancelar descarta lo escrito. */
export function PrescriptionFormSheet({
  medications,
  prescription = null,
  initialMedicationId = null,
  isSaving,
  errorMessage,
  onSubmit,
  onClose,
}: PrescriptionFormSheetProps) {
  const isEditing = prescription !== null;
  const insets = useSafeAreaInsets();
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

  const inputClass =
    'min-h-12 rounded-xl border border-slate-200 px-3 py-3 text-base text-slate-900';

  return (
    <Modal animationType="slide" transparent visible onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 justify-end bg-black/50"
        style={{ paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }}
      >
        <Pressable className="flex-1" onPress={onClose} />

        <View
          className="max-h-[92%] rounded-t-3xl bg-white px-5 pb-8 pt-3"
          style={{ paddingBottom: Math.max(32, insets.bottom) }}
        >
          <View className="mb-4 h-1.5 w-10 self-center rounded-full bg-slate-200" />

          <View className="flex-row items-center justify-between">
            <Text className="mr-2 flex-1 text-lg font-bold text-slate-900" numberOfLines={2}>
              {isEditing ? 'Editar pauta médica' : 'Nueva pauta médica'}
            </Text>
            <View className="shrink-0 flex-row items-center gap-1">
              <SyncStatusBadge variant="compact" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cerrar"
                className="h-12 w-12 items-center justify-center rounded-xl bg-slate-100 active:bg-slate-200"
                onPress={onClose}
              >
                <X color="#334155" size={20} />
              </Pressable>
            </View>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled">
            <Text className="mb-1.5 mt-5 text-sm font-bold text-slate-600">Medicamento *</Text>
            <SelectField
              emptyMessage="Aún no hay medicamentos. Crea uno con «+ Med»."
              label="Medicamento"
              onChange={(value) => update('medicationId', value)}
              options={medicationOptions}
              placeholder="Selecciona un medicamento"
              value={draft.medicationId}
            />
            {showErrors ? <ErrorText message={errors.medicationId} /> : null}

            <Text className="mb-1.5 mt-4 text-sm font-bold text-slate-600">Dosis *</Text>
            <TextInput
              accessibilityLabel="Dosis"
              className={inputClass}
              maxLength={42}
              onChangeText={(value) => update('dose', value)}
              placeholder="Ej: 10 mg"
              placeholderTextColor="#94a3b8"
              value={draft.dose}
            />
            {showErrors ? <ErrorText message={errors.dose} /> : null}

            <Text className="mb-1.5 mt-4 text-sm font-bold text-slate-600">Cada (horas) *</Text>
            <SelectField
              label="Cada (horas)"
              onChange={(value) => update('frequencyHours', value)}
              options={frequencyOptions}
              placeholder="Selecciona la frecuencia"
              value={draft.frequencyHours || null}
            />
            {showErrors ? <ErrorText message={errors.frequencyHours} /> : null}

            <View className="mt-4 flex-row gap-3">
              <View className="flex-1">
                <Text className="mb-1.5 text-sm font-bold text-slate-600">Hora de toma *</Text>
                <TimePickerField
                  onChange={(value) => update('intakeTime', value)}
                  value={draft.intakeTime}
                />
              </View>
              <View className="flex-1">
                <Text className="mb-1.5 text-sm font-bold text-slate-600">Fecha inicio *</Text>
                <DatePickerField
                  onChange={(value) => update('startDate', value)}
                  value={draft.startDate}
                />
              </View>
            </View>
            {showErrors ? <ErrorText message={errors.intakeTime} /> : null}
            {showErrors ? <ErrorText message={errors.startDate} /> : null}

            <Text className="mb-1.5 mt-4 text-sm font-bold text-slate-600">
              Instrucciones especiales (opcional)
            </Text>
            <TextInput
              accessibilityLabel="Instrucciones especiales"
              className="h-24 rounded-xl border border-slate-200 px-3 py-3 text-base text-slate-900"
              maxLength={500}
              multiline
              onChangeText={(value) => update('instructions', value)}
              placeholder="Ej: Tomar con el desayuno"
              placeholderTextColor="#94a3b8"
              textAlignVertical="top"
              value={draft.instructions}
            />
            {showErrors ? <ErrorText message={errors.instructions} /> : null}

            {errorMessage ? (
              <Text className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {errorMessage}
              </Text>
            ) : null}

            <View className="mt-5 flex-row gap-3">
              <Pressable
                accessibilityRole="button"
                className="min-h-12 flex-1 items-center justify-center rounded-xl bg-slate-100 py-3 active:bg-slate-200"
                onPress={onClose}
              >
                <Text className="text-base font-bold text-slate-900">Cancelar</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                className={`min-h-12 flex-1 items-center justify-center rounded-xl py-3 ${
                  isSaving ? 'bg-slate-200' : 'bg-teal-700 active:bg-teal-800'
                }`}
                disabled={isSaving}
                onPress={submit}
              >
                <Text
                  className={`text-base font-bold ${isSaving ? 'text-slate-500' : 'text-white'}`}
                >
                  {isSaving ? 'Guardando…' : isEditing ? 'Guardar cambios' : 'Añadir pauta'}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
