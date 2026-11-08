import { ActivityIndicator, Text, View } from 'react-native';
import AdditiveTasksScreen from '@/components/screens/Tasks/AdditiveTasksScreen';
import { colors } from '@/constants/theme';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';

export default function ActividadesScreen() {
  const { canCoordinate, canCaregive, isLoading } = useCurrentElderlyPermissions();

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-slate-50">
        <ActivityIndicator color={colors.primary} />
        <Text className="text-base text-slate-500">Cargando actividades...</Text>
      </View>
    );
  }

  return <AdditiveTasksScreen canCoordinate={canCoordinate} canCaregive={canCaregive} />;
}
