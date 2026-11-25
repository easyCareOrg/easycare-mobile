import { Pressable, Text, TextInput, View } from 'react-native';
import { DatePickerField } from '@/components/tasks/DatePickerField';
import { TimePickerField } from '@/components/tasks/TimePickerField';
import {
  FORMAT_LABELS,
  FORMAT_OPTIONS,
  FREQUENCY_OPTIONS,
  frequencyLabel,
  type MedicationFormat,
} from '@/constants/medication';
import {
  DUPLICATE_BANNER,
  NOT_DETECTED,
  displayDetected,
  type PrescriptionScanPayload,
} from '@/domain/prescriptionScan';
import { SelectField, type SelectOption } from '../SelectField';

type Props = {
  payload: PrescriptionScanPayload;
  selected: boolean;
  isDuplicate: boolean;
  showErrors: boolean;
  fieldErrors: Partial<Record<keyof PrescriptionScanPayload, string>>;
  onToggleSelected: () => void;
  onChange: (next: PrescriptionScanPayload) => void;
};

function ErrorText({ message }: { message?: string }) {
  return message ? <Text className="mt-1 text-sm text-red-700">{message}</Text> : null;
}

function EditableDetectedInput({
  label,
  value,
  onChangeText,
  error,
  showErrors,
  placeholder = NOT_DETECTED,
  keyboardType,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  error?: string;
  showErrors: boolean;
  placeholder?: string;
  keyboardType?: 'default' | 'numeric' | 'decimal-pad';
}) {
  return (
    <View className="mt-3">
      <Text className="mb-1.5 text-sm font-bold text-slate-600">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        className="min-h-12 rounded-xl border border-slate-200 px-3 py-3 text-base text-slate-900"
        keyboardType={keyboardType}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#94a3b8"
        value={value}
      />
      {showErrors ? <ErrorText message={error} /> : null}
    </View>
  );
}

export default function ScanItemReviewCard({
  payload,
  selected,
  isDuplicate,
  showErrors,
  fieldErrors,
  onToggleSelected,
  onChange,
}: Props) {
  const formatOptions: SelectOption[] = FORMAT_OPTIONS.map((format) => ({
    value: format,
    label: FORMAT_LABELS[format],
  }));

  const frequencies = FREQUENCY_OPTIONS.map(String);
  if (payload.frequencyHours != null && !frequencies.includes(String(payload.frequencyHours))) {
    frequencies.push(String(payload.frequencyHours));
  }
  const frequencyOptions: SelectOption[] = frequencies.map((hours) => ({
    value: hours,
    label: frequencyLabel(hours),
  }));

  function patch(partial: Partial<PrescriptionScanPayload>) {
    onChange({ ...payload, ...partial });
  }

  const doseText =
    payload.doseAmount != null && payload.doseUnit
      ? `${String(payload.doseAmount).replace('.', ',')} ${payload.doseUnit}`
      : '';

  return (
    <View
      className={`mb-4 rounded-2xl border p-4 ${
        selected ? 'border-teal-300 bg-white' : 'border-slate-200 bg-slate-50'
      }`}
    >
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: selected }}
        className="flex-row items-center gap-3"
        onPress={onToggleSelected}
      >
        <View
          className={`h-6 w-6 items-center justify-center rounded-md border ${
            selected ? 'border-teal-700 bg-teal-700' : 'border-slate-300 bg-white'
          }`}
        >
          {selected ? <Text className="text-xs font-bold text-white">✓</Text> : null}
        </View>
        <Text className="flex-1 text-base font-bold text-slate-900">
          {displayDetected(payload.name)}
        </Text>
      </Pressable>

      {isDuplicate ? (
        <View className="mt-3 rounded-xl bg-amber-50 px-3 py-2">
          <Text className="text-sm font-semibold text-amber-900">{DUPLICATE_BANNER}</Text>
          <Text className="mt-1 text-xs text-amber-800">
            Si confirmas, se creará una pauta adicional.
          </Text>
        </View>
      ) : null}

      {selected ? (
        <View className="mt-1">
          <EditableDetectedInput
            label="Nombre *"
            value={payload.name ?? ''}
            onChangeText={(name) => patch({ name: name || null })}
            error={fieldErrors.name}
            showErrors={showErrors}
          />
          <EditableDetectedInput
            label="Principio activo"
            value={payload.activeIngredient ?? ''}
            onChangeText={(activeIngredient) =>
              patch({ activeIngredient: activeIngredient || null })
            }
            showErrors={false}
          />

          <Text className="mb-1.5 mt-3 text-sm font-bold text-slate-600">Formato *</Text>
          <SelectField
            label="Formato"
            onChange={(value) => patch({ format: value as MedicationFormat })}
            options={formatOptions}
            placeholder={NOT_DETECTED}
            value={payload.format}
          />
          {showErrors ? <ErrorText message={fieldErrors.format} /> : null}

          <EditableDetectedInput
            label="Dosis *"
            value={doseText}
            onChangeText={(text) => {
              const trimmed = text.trim();
              if (!trimmed) {
                patch({ doseAmount: null, doseUnit: null });
                return;
              }
              const match = /^(\d{1,7}(?:[.,]\d{1,3})?)\s*(\S.*)?$/.exec(trimmed);
              if (!match) {
                patch({ doseAmount: null, doseUnit: trimmed || null });
                return;
              }
              patch({
                doseAmount: Number(match[1].replace(',', '.')),
                doseUnit: match[2]?.trim() || null,
              });
            }}
            error={fieldErrors.doseAmount ?? fieldErrors.doseUnit}
            showErrors={showErrors}
            placeholder="Ej: 10 mg"
          />

          <Text className="mb-1.5 mt-3 text-sm font-bold text-slate-600">Cada (horas) *</Text>
          <SelectField
            label="Cada (horas)"
            onChange={(value) => patch({ frequencyHours: Number(value) })}
            options={frequencyOptions}
            placeholder={NOT_DETECTED}
            value={payload.frequencyHours != null ? String(payload.frequencyHours) : null}
          />
          {showErrors ? <ErrorText message={fieldErrors.frequencyHours} /> : null}

          <Text className="mb-1.5 mt-3 text-sm font-bold text-slate-600">Hora de toma *</Text>
          <TimePickerField
            onChange={(intakeTime) => patch({ intakeTime })}
            value={payload.intakeTime ?? ''}
          />
          {showErrors ? <ErrorText message={fieldErrors.intakeTime} /> : null}

          <View className="mt-3 flex-row gap-3">
            <View className="flex-1">
              <Text className="mb-1.5 text-sm font-bold text-slate-600">Inicio *</Text>
              <DatePickerField
                onChange={(startDate) => patch({ startDate })}
                value={payload.startDate}
              />
              {showErrors ? <ErrorText message={fieldErrors.startDate} /> : null}
            </View>
            <View className="flex-1">
              <Text className="mb-1.5 text-sm font-bold text-slate-600">Fin (opcional)</Text>
              <DatePickerField
                onChange={(endDate) => patch({ endDate })}
                onClear={() => patch({ endDate: null })}
                value={payload.endDate}
              />
              {showErrors ? <ErrorText message={fieldErrors.endDate} /> : null}
            </View>
          </View>

          <EditableDetectedInput
            label="Instrucciones"
            value={payload.instructions ?? ''}
            onChangeText={(instructions) => patch({ instructions: instructions || null })}
            showErrors={false}
          />
        </View>
      ) : null}
    </View>
  );
}
