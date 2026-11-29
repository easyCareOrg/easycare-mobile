import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Check, Minus, X } from 'lucide-react-native';
import { AppText, Button, Input } from '@/components/ds';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { validateReason, type DoseOutcome } from '@/domain/emar';
import { formatMadridTime } from '@/domain/madridTime';
import { formatDoseText } from '@/domain/medication';
import type { Dose } from '@/hooks/useTodayDoses';
import { iconStrokes, useRoleTheme } from '@/theme';

type Props = {
  dose: Dose;
  isSaving: boolean;
  errorMessage: string | null;
  onSubmit: (outcome: DoseOutcome, reason: string) => void;
  onClose: () => void;
};

/** Se monta al abrir y se desmonta al cerrar, así cancelar descarta el motivo escrito. */
export function DoseRecordSheet({ dose, isSaving, errorMessage, onSubmit, onClose }: Props) {
  const { t } = useTranslation(['medication', 'common']);
  const theme = useRoleTheme();
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const name = dose.medication?.name ?? t('health.medicationUnavailable');
  const scheduledLabel = formatMadridTime(dose.scheduledTime);

  function submit(outcome: DoseOutcome) {
    if (isSaving) {
      return;
    }
    const error = validateReason(outcome, reason);
    setReasonError(error);
    if (!error) {
      onSubmit(outcome, reason);
    }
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
          {name}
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
        <Text className="mt-2 font-sans text-[14px] leading-[20px] text-ink-muted">
          {t('doseSheet.scheduled', {
            dose: formatDoseText(dose.prescription.doseAmount, dose.prescription.doseUnit),
            time: scheduledLabel,
          })}
        </Text>

        <View className="mt-5 gap-2.5">
          <Button
            label={isSaving ? t('common:status.saving') : t('doseStatus.administered')}
            accessibilityLabel={t('doseStatus.administered')}
            variant="primary"
            size="lg"
            fullWidth
            loading={isSaving}
            leftIcon={<Check color={theme.brand.onPrimary} size={18} strokeWidth={2.5} />}
            onPress={() => submit('ADMINISTERED')}
          />

          <Button
            label={t('doseStatus.omitted')}
            accessibilityLabel={t('doseStatus.omitted')}
            variant="accent"
            size="lg"
            fullWidth
            disabled={isSaving}
            leftIcon={<Minus color={theme.neutral.ink} size={18} strokeWidth={2.5} />}
            onPress={() => submit('OMITTED')}
          />

          <Button
            label={t('doseStatus.refused')}
            accessibilityLabel={t('doseStatus.refused')}
            variant="danger"
            size="lg"
            fullWidth
            disabled={isSaving}
            leftIcon={<X color={theme.status.danger} size={18} strokeWidth={2.5} />}
            onPress={() => submit('REFUSED')}
          />
        </View>

        <Input
          containerClassName="mt-5"
          label={t('doseSheet.reasonLabel')}
          accessibilityLabel={t('doseSheet.reasonA11y')}
          maxLength={500}
          multiline
          error={reasonError}
          onChangeText={(text) => {
            setReason(text);
            setReasonError(null);
          }}
          placeholder={t('doseSheet.reasonPlaceholder')}
          value={reason}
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

        <View className="mt-5 pb-1">
          <Button
            label={t('common:actions.cancel')}
            variant="outline"
            size="md"
            fullWidth
            disabled={isSaving}
            onPress={onClose}
          />
        </View>
      </ScrollView>
    </BottomSheetModal>
  );
}
