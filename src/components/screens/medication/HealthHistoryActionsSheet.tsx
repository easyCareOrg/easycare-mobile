import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ArrowRight, FileText, ScanLine, ShieldAlert, Stethoscope, X } from 'lucide-react-native';
import { AppText, Card, IconBadge } from '@/components/ds';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { iconSizes, iconStrokes, palette, useRoleTheme } from '@/theme';

type ActionRowProps = {
  title: string;
  description: string;
  icon: ReactNode;
  tone?: 'brand' | 'warning' | 'neutral';
  disabled?: boolean;
  onPress: () => void;
};

function ActionRow({
  title,
  description,
  icon,
  tone = 'brand',
  disabled = false,
  onPress,
}: ActionRowProps) {
  const theme = useRoleTheme();

  return (
    <Card
      variant="muted"
      disabled={disabled}
      accessibilityLabel={title}
      onPress={onPress}
      className="px-4 py-3.5"
    >
      <View className="flex-row items-center gap-3">
        <IconBadge tone={tone} size={36} icon={icon} />
        <View className="min-w-0 flex-1">
          <Text className="font-sans-medium text-[15px] leading-[20px] text-ink">{title}</Text>
          <Text className="mt-0.5 font-sans text-[12px] leading-[17px] text-ink-muted">
            {description}
          </Text>
        </View>
        <View className="h-7 w-7 items-center justify-center rounded-full bg-surface/85">
          <ArrowRight
            size={iconSizes.sm - 1}
            color={theme.brand.dark}
            strokeWidth={iconStrokes.regular}
          />
        </View>
      </View>
    </Card>
  );
}

type Props = {
  visible: boolean;
  isScanning: boolean;
  onScanPrescription: () => void;
  onGenerateWeeklyReport: () => void;
  onEditElderlyMedical: () => void;
  onOpenEmergencyCard: () => void;
  onClose: () => void;
};

/**
 * Menú inferior de acciones reales sobre el historial médico y documentación del mayor.
 */
export function HealthHistoryActionsSheet({
  visible,
  isScanning,
  onScanPrescription,
  onGenerateWeeklyReport,
  onEditElderlyMedical,
  onOpenEmergencyCard,
  onClose,
}: Props) {
  const { t } = useTranslation(['medication', 'common']);
  const theme = useRoleTheme();

  if (!visible) {
    return null;
  }

  function runAndClose(action: () => void) {
    onClose();
    action();
  }

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      backdropColor="rgba(0, 0, 0, 0.45)"
      sheetStyle={{ paddingTop: 12 }}
    >
      <View className="mb-4 h-1.5 w-10 self-center rounded-full bg-brand-border/60" />

      <View className="flex-row items-start justify-between gap-3">
        <View className="min-w-0 flex-1">
          <AppText variant="subtitle" tone="brandDark" accessibilityRole="header">
            {t('historyActions.title')}
          </AppText>
          <Text className="mt-1 font-sans text-[13px] leading-[18px] text-ink-muted">
            {t('historyActions.subtitle')}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common:actions.close')}
          className="h-9 w-9 items-center justify-center rounded-full bg-card-gray active:opacity-75"
          onPress={onClose}
        >
          <X color={theme.neutral.ink} size={18} strokeWidth={iconStrokes.regular} />
        </Pressable>
      </View>

      <View className="mt-5 gap-3 pb-2">
        <ActionRow
          title={isScanning ? t('historyActions.scanning') : t('historyActions.scan')}
          description={t('historyActions.scanDescription')}
          disabled={isScanning}
          icon={<ScanLine size={18} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />}
          onPress={() => runAndClose(onScanPrescription)}
        />

        <ActionRow
          title={t('historyActions.weeklyReport')}
          description={t('historyActions.weeklyReportDescription')}
          icon={<FileText size={18} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />}
          onPress={() => runAndClose(onGenerateWeeklyReport)}
        />

        <ActionRow
          title={t('historyActions.editMedical')}
          description={t('historyActions.editMedicalDescription')}
          icon={
            <Stethoscope size={18} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
          }
          onPress={() => runAndClose(onEditElderlyMedical)}
        />

        <ActionRow
          title={t('historyActions.emergencyCard')}
          description={t('historyActions.emergencyCardDescription')}
          tone="warning"
          icon={
            <ShieldAlert
              size={18}
              color={palette.status.danger}
              strokeWidth={iconStrokes.regular}
            />
          }
          onPress={() => runAndClose(onOpenEmergencyCard)}
        />
      </View>
    </BottomSheetModal>
  );
}
