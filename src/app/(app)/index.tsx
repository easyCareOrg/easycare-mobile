import { ActivityIndicator, View } from 'react-native';
import { AppText } from '@/components/ds';
import AdditiveHomeScreen from '@/components/screens/home/AdditiveHomeScreen';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';
import { useRoleTheme } from '@/theme';

export default function HomeScreen() {
  const { canCoordinate, canCaregive, isLoading } = useCurrentElderlyPermissions();
  const theme = useRoleTheme();

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-surface">
        <ActivityIndicator color={theme.brand.primary} />
        <AppText variant="body1" tone="muted">
          Cargando inicio…
        </AppText>
      </View>
    );
  }

  return <AdditiveHomeScreen canCoordinate={canCoordinate} canCaregive={canCaregive} />;
}
