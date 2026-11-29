import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '@/auth/AuthContext';
import { AppText } from '@/components/ds';
import AdditiveHealthScreen from '@/components/screens/medication/AdditiveHealthScreen';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';
import { useRoleTheme } from '@/theme';

export default function MedicationScreen() {
  const { user } = useAuth();
  const { activeElderlyId, canCoordinate, canCaregive, isLoading } = useCurrentElderlyPermissions();
  const theme = useRoleTheme();

  if (!user || isLoading) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-surface">
        <ActivityIndicator color={theme.brand.primary} />
        <AppText variant="body2" tone="muted">
          Cargando salud…
        </AppText>
      </View>
    );
  }

  return (
    <AdditiveHealthScreen
      key={`${user.userId}:${activeElderlyId ?? 'none'}`}
      canCoordinate={canCoordinate}
      canCaregive={canCaregive}
    />
  );
}
