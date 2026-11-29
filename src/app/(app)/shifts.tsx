import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, View } from 'react-native';
import ShiftsScreen from '@/components/screens/shifts/ShiftsScreen';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';
import { useRoleTheme } from '@/theme';

export default function ShiftsRoute() {
  const { canCoordinate, canCaregive, isLoading } = useCurrentElderlyPermissions();
  const theme = useRoleTheme();
  const { t } = useTranslation('shifts');

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center gap-2.5 bg-surface px-5">
        <ActivityIndicator color={theme.brand.primary} />
        <Text className="font-sans text-[13px] text-ink-muted">{t('screen.loading')}</Text>
      </View>
    );
  }

  return <ShiftsScreen canCoordinate={canCoordinate} canCaregive={canCaregive} />;
}
