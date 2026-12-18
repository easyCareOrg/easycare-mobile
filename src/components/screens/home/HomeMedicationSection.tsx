import { Fragment } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AlertCircle } from 'lucide-react-native';
import { AccordionCard, Badge, Card, CheckCircle, SectionHeader } from '@/components/ds';
import { FORMAT_LABELS, type MedicationFormat } from '@/constants/medication';
import { DOSE_STATUS_LABELS, displayReason, type DoseStatus } from '@/domain/emar';
import { formatDoseText } from '@/domain/medication';
import type { Dose } from '@/hooks/useTodayDoses';
import { iconSizes, iconStrokes, palette, useRoleTheme } from '@/theme';
import { t as translate } from '@/i18n/core';
import { dateToTime } from '@/utils/time';

type Props = {
  doses: Dose[];
  canCoordinate: boolean;
  canCaregive: boolean;
  onOpenMedication: () => void;
  onRecordDose: (dose: Dose) => void;
  onAlreadyRecordedPress: (dose: Dose) => void;
};

function badgeToneForStatus(status: DoseStatus): 'warning' | 'danger' {
  if (status === 'OMITTED' || status === 'REFUSED') {
    return 'danger';
  }
  return 'warning';
}

function formatLabelForMedication(format: string | null | undefined): string | null {
  if (!format) {
    return null;
  }
  if (format in FORMAT_LABELS) {
    return FORMAT_LABELS[format as MedicationFormat];
  }
  return format;
}

function buildDoseMetadata(dose: Dose): string[] {
  const parts: string[] = [];
  const formatLabel = formatLabelForMedication(dose.medication?.format);
  if (formatLabel) {
    parts.push(formatLabel);
  }
  parts.push(formatDoseText(dose.prescription.doseAmount, dose.prescription.doseUnit));
  if (dose.prescription.frequencyHours > 0) {
    parts.push(
      translate('home:medication.everyHours', { hours: dose.prescription.frequencyHours }),
    );
  }
  return parts;
}

function resolveDoseNote(dose: Dose): string | null {
  const exceptionNote = displayReason(dose.log?.exceptionReason ?? null)?.trim();
  if (exceptionNote) {
    return exceptionNote;
  }
  const instructions = dose.prescription.instructions?.trim();
  return instructions || null;
}

export function HomeMedicationSection({
  doses,
  canCoordinate,
  canCaregive,
  onOpenMedication,
  onRecordDose,
  onAlreadyRecordedPress,
}: Props) {
  const theme = useRoleTheme();
  const { t } = useTranslation('home');
  const isDualRole = canCoordinate && canCaregive;

  return (
    <View className="gap-3">
      <SectionHeader
        title={t('medication.title')}
        dualRole={isDualRole}
        onActionPress={onOpenMedication}
        actionAccessibilityLabel={t('medication.goTo')}
      />

      {doses.length === 0 ? (
        <Card variant="muted" onPress={onOpenMedication} className="px-4 py-3.5">
          <Text className="font-sans text-[13px] text-ink-muted">{t('medication.empty')}</Text>
        </Card>
      ) : !canCaregive ? (
        <View className="gap-3">
          {doses.map((dose) => {
            const name = dose.medication?.name ?? t('medication.unavailable');
            const time = dateToTime(new Date(dose.scheduledTime));
            const statusLabel = DOSE_STATUS_LABELS[dose.status];
            const showAlertIcon =
              dose.status === 'PENDING' || dose.status === 'OMITTED' || dose.status === 'REFUSED';

            return (
              <Card
                key={dose.key}
                variant="outlined"
                onPress={onOpenMedication}
                accessibilityLabel={`${name}, ${time}, ${statusLabel}`}
                className="rounded-card px-4 py-3.5"
              >
                <View className="flex-row items-center justify-between gap-3">
                  <View className="min-w-0 flex-1">
                    <Text
                      numberOfLines={1}
                      className="font-sans-medium text-[16px] leading-[22px] text-ink"
                    >
                      {name}
                    </Text>
                    <Text className="mt-0.5 font-sans-medium text-[11px] leading-[15px] text-ink-muted">
                      {time}
                    </Text>
                  </View>

                  <View className="shrink-0 flex-row items-center gap-2">
                    {showAlertIcon ? (
                      <AlertCircle
                        size={iconSizes.sm}
                        color={
                          dose.status === 'PENDING' ? theme.neutral.ink : palette.status.danger
                        }
                        strokeWidth={iconStrokes.regular}
                      />
                    ) : null}
                    <Badge label={statusLabel} tone={badgeToneForStatus(dose.status)} />
                  </View>
                </View>
              </Card>
            );
          })}
        </View>
      ) : (
        <View className="gap-3">
          {doses.map((dose, index) => {
            const name = dose.medication?.name ?? t('medication.unavailable');
            const time = dateToTime(new Date(dose.scheduledTime));
            const statusLabel = DOSE_STATUS_LABELS[dose.status];
            const metadata = buildDoseMetadata(dose);
            const note = resolveDoseNote(dose);
            const isAdministered = dose.status === 'ADMINISTERED';
            const isPending = dose.status === 'PENDING';
            const isException = dose.status === 'OMITTED' || dose.status === 'REFUSED';

            const leadingControl = isException ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('medication.exceptionA11y', { name, status: statusLabel })}
                hitSlop={8}
                onPress={(event) => {
                  event.stopPropagation?.();
                  onAlreadyRecordedPress(dose);
                }}
                className="items-center justify-center"
              >
                <AlertCircle
                  size={18}
                  color={palette.status.danger}
                  strokeWidth={iconStrokes.regular}
                />
              </Pressable>
            ) : (
              <CheckCircle
                checked={isAdministered}
                size={18}
                accessibilityLabel={
                  isPending
                    ? t('medication.recordA11y', { name, time })
                    : t('medication.alreadyRecordedA11y', { name, status: statusLabel })
                }
                onToggle={(event) => {
                  event.stopPropagation?.();
                  if (isPending) {
                    onRecordDose(dose);
                  } else {
                    onAlreadyRecordedPress(dose);
                  }
                }}
              />
            );

            // In combined Coordinator+Caregiver mode, add the Coordinator status badge alongside
            // the Caregiver interactive accordion without duplicating the section.
            const combinedBadge = isDualRole ? (
              <View className="flex-row items-center gap-1.5">
                {isPending ? (
                  <AlertCircle
                    size={14}
                    color={theme.neutral.ink}
                    strokeWidth={iconStrokes.regular}
                  />
                ) : null}
                <Badge
                  label={statusLabel}
                  tone={badgeToneForStatus(dose.status)}
                  className="px-2.5 py-0.5"
                  textClassName="text-[11px] leading-[15px]"
                />
              </View>
            ) : undefined;

            return (
              <AccordionCard
                key={dose.key}
                title={name}
                leading={leadingControl}
                trailingText={time}
                trailingAction={combinedBadge}
                defaultExpanded={isPending || index < 2}
                dualRole={isDualRole}
              >
                <Text
                  textBreakStrategy="simple"
                  className="w-full font-sans text-[11px] leading-[16px] text-ink"
                >
                  {metadata.map((part, partIndex) => (
                    <Fragment key={`${part}-${partIndex}`}>
                      {partIndex > 0 ? <Text className="text-brand-border">{'  |  '}</Text> : null}
                      {part}
                    </Fragment>
                  ))}
                </Text>

                {note ? (
                  <Text className="font-sans text-[12px] leading-[18px] text-ink">
                    <Text className="font-sans-medium">{t('medication.noteLabel')}</Text>
                    {note}
                  </Text>
                ) : null}
              </AccordionCard>
            );
          })}
        </View>
      )}
    </View>
  );
}
