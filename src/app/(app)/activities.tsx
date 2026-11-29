import { ActivityIndicator, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ds';
import AdditiveTasksScreen from '@/components/screens/Tasks/AdditiveTasksScreen';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';
import { useRoleTheme } from '@/theme';

export default function ActividadesScreen() {
  const { canCoordinate, canCaregive, isLoading } = useCurrentElderlyPermissions();
  const theme = useRoleTheme();
  const { t } = useTranslation('activities');

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-surface">
        <ActivityIndicator color={theme.brand.primary} />
        <AppText variant="body2" tone="muted">
          {t('screen.loadingObjectives')}
        </AppText>
      </View>
    );
  }

  return <AdditiveTasksScreen canCoordinate={canCoordinate} canCaregive={canCaregive} />;
}
