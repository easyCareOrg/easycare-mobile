import { Text, View } from 'react-native';
import { Trans, useTranslation } from 'react-i18next';
import { Info } from 'lucide-react-native';
import { AppText, Button } from '@/components/ds';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { formatMadridTime } from '@/domain/madridTime';
import { formatDoseText } from '@/domain/medication';
import type { Dose } from '@/hooks/useTodayDoses';
import { iconStrokes, useRoleTheme } from '@/theme';

type Props = {
  dose: Dose;
  isSaving: boolean;
  errorMessage: string | null;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ElderlyDoseConfirmSheet({
  dose,
  isSaving,
  errorMessage,
  onConfirm,
  onCancel,
}: Props) {
  const { t } = useTranslation(['medication', 'common']);
  const theme = useRoleTheme();
  const name = dose.medication?.name ?? t('elderly.medicationFallback');
  const doseText = formatDoseText(dose.prescription.doseAmount, dose.prescription.doseUnit);
  const scheduled = formatMadridTime(dose.scheduledTime);

  return (
    <BottomSheetModal
      visible
      onClose={onCancel}
      dismissDisabled={isSaving}
      backdropColor="rgba(0, 0, 0, 0.5)"
      sheetStyle={{ paddingTop: 12 }}
    >
      <View className="mb-4 h-1.5 w-10 self-center rounded-full bg-brand-border/60" />
      <AppText variant="sectionTitle" tone="brandDark" accessibilityRole="header">
        {t('elderly.confirmSheet.title')}
      </AppText>
      <Text className="mt-2 font-sans text-[17px] leading-[25px] text-ink">
        <Trans
          t={t}
          i18nKey="elderly.confirmSheet.body"
          values={{ name, dose: doseText, time: scheduled }}
          components={{ bold: <Text className="font-sans-semibold text-ink" /> }}
        />
      </Text>
      {dose.prescription.instructions ? (
        <View className="mt-3 flex-row items-start gap-2.5 rounded-compact border border-accent-yellow bg-accent-yellow-soft px-3.5 py-2.5">
          <Info
            color={theme.neutral.ink}
            size={18}
            strokeWidth={iconStrokes.regular}
            style={{ marginTop: 2 }}
          />
          <Text className="flex-1 font-sans text-[15px] leading-[21px] text-ink">
            {dose.prescription.instructions}
          </Text>
        </View>
      ) : null}

      {errorMessage ? (
        <View
          accessibilityRole="alert"
          className="mt-4 rounded-compact border border-red-200 bg-red-50 px-3.5 py-2.5"
        >
          <Text className="font-sans-medium text-[15px] leading-[21px] text-red-700">
            {errorMessage}
          </Text>
        </View>
      ) : null}

      <View className="mt-6 gap-3">
        <Button
          variant="primary"
          size="lg"
          fullWidth
          className="min-h-14"
          label={isSaving ? t('common:status.saving') : t('elderly.confirmSheet.title')}
          accessibilityLabel={t('elderly.confirmSheet.title')}
          loading={isSaving}
          onPress={onConfirm}
        />
        <Button
          variant="outline"
          size="lg"
          fullWidth
          className="min-h-14"
          label={t('common:actions.cancel')}
          accessibilityLabel={t('common:actions.cancel')}
          disabled={isSaving}
          onPress={onCancel}
        />
      </View>
    </BottomSheetModal>
  );
}
