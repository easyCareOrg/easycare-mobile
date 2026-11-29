import { Pressable, Text, View } from 'react-native';
import { AlertCircle } from 'lucide-react-native';
import { AppText, Card, CheckCircle, Input, SelectField, type SelectOption } from '@/components/ds';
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
import { iconSizes, iconStrokes, useRoleTheme } from '@/theme';

type Props = {
  payload: PrescriptionScanPayload;
  selected: boolean;
  isDuplicate: boolean;
  showErrors: boolean;
  fieldErrors: Partial<Record<keyof PrescriptionScanPayload, string>>;
  onToggleSelected: () => void;
  onChange: (next: PrescriptionScanPayload) => void;
};

function FieldError({ message }: { message?: string }) {
  return message ? (
    <AppText variant="body2" tone="danger">
      {message}
    </AppText>
  ) : null;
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
  const theme = useRoleTheme();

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
    <Card
      variant={selected ? 'outlined' : 'muted'}
      className={selected ? 'gap-3 rounded-card bg-surface' : 'gap-2.5 rounded-card opacity-80'}
    >
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: selected }}
        className="flex-row items-center gap-3"
        onPress={onToggleSelected}
      >
        <CheckCircle checked={selected} />
        <Text className="flex-1 font-sans-semibold text-[16px] leading-[22px] text-ink">
          {displayDetected(payload.name)}
        </Text>
      </Pressable>

      {isDuplicate ? (
        <View className="flex-row items-start gap-2.5 rounded-compact border border-accent-yellow bg-accent-yellow-soft px-3.5 py-2.5">
          <View className="mt-0.5 shrink-0">
            <AlertCircle
              size={iconSizes.sm}
              color={theme.neutral.ink}
              strokeWidth={iconStrokes.regular}
            />
          </View>
          <View className="min-w-0 flex-1">
            <Text className="font-sans-semibold text-[13px] leading-[18px] text-ink">
              {DUPLICATE_BANNER}
            </Text>
            <Text className="mt-0.5 font-sans text-[12px] leading-[17px] text-ink">
              Si confirmas, se creará una pauta adicional.
            </Text>
          </View>
        </View>
      ) : null}

      {selected ? (
        <View className="gap-3.5 pt-1">
          <Input
            label="Nombre *"
            accessibilityLabel="Nombre *"
            placeholder={NOT_DETECTED}
            value={payload.name ?? ''}
            onChangeText={(name) => patch({ name: name || null })}
            error={showErrors ? fieldErrors.name : undefined}
          />

          <Input
            label="Principio activo"
            accessibilityLabel="Principio activo"
            placeholder={NOT_DETECTED}
            value={payload.activeIngredient ?? ''}
            onChangeText={(activeIngredient) =>
              patch({ activeIngredient: activeIngredient || null })
            }
          />

          <View className="gap-1.5">
            <Text className="font-sans-medium text-[13px] text-ink">Formato *</Text>
            <SelectField
              label="Formato"
              hasError={Boolean(showErrors && fieldErrors.format)}
              onChange={(value) => patch({ format: value as MedicationFormat })}
              options={formatOptions}
              placeholder={NOT_DETECTED}
              value={payload.format}
            />
            {showErrors ? <FieldError message={fieldErrors.format} /> : null}
          </View>

          <Input
            label="Dosis *"
            accessibilityLabel="Dosis *"
            placeholder="Ej: 10 mg"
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
            error={showErrors ? (fieldErrors.doseAmount ?? fieldErrors.doseUnit) : undefined}
          />

          <View className="gap-1.5">
            <Text className="font-sans-medium text-[13px] text-ink">Cada (horas) *</Text>
            <SelectField
              label="Cada (horas)"
              hasError={Boolean(showErrors && fieldErrors.frequencyHours)}
              onChange={(value) => patch({ frequencyHours: Number(value) })}
              options={frequencyOptions}
              placeholder={NOT_DETECTED}
              value={payload.frequencyHours != null ? String(payload.frequencyHours) : null}
            />
            {showErrors ? <FieldError message={fieldErrors.frequencyHours} /> : null}
          </View>

          <View className="gap-1.5">
            <Text className="font-sans-medium text-[13px] text-ink">Hora de toma *</Text>
            <TimePickerField
              onChange={(intakeTime) => patch({ intakeTime })}
              value={payload.intakeTime ?? ''}
            />
            {showErrors ? <FieldError message={fieldErrors.intakeTime} /> : null}
          </View>

          <View className="flex-row gap-3">
            <View className="flex-1 gap-1.5">
              <Text className="font-sans-medium text-[13px] text-ink">Inicio *</Text>
              <DatePickerField
                onChange={(startDate) => patch({ startDate })}
                value={payload.startDate}
              />
              {showErrors ? <FieldError message={fieldErrors.startDate} /> : null}
            </View>
            <View className="flex-1 gap-1.5">
              <Text className="font-sans-medium text-[13px] text-ink">Fin (opcional)</Text>
              <DatePickerField
                onChange={(endDate) => patch({ endDate })}
                onClear={() => patch({ endDate: null })}
                value={payload.endDate}
              />
              {showErrors ? <FieldError message={fieldErrors.endDate} /> : null}
            </View>
          </View>

          <Input
            label="Instrucciones"
            accessibilityLabel="Instrucciones"
            placeholder={NOT_DETECTED}
            value={payload.instructions ?? ''}
            onChangeText={(instructions) => patch({ instructions: instructions || null })}
          />
        </View>
      ) : null}
    </Card>
  );
}
