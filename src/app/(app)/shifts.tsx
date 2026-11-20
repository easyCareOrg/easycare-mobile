import { ActivityIndicator, Text, View } from 'react-native';
import ShiftsScreen from '@/components/screens/shifts/ShiftsScreen';
import { colors } from '@/constants/theme';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';

export default function ShiftsRoute() {
  const { canCoordinate, isLoading } = useCurrentElderlyPermissions();

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-slate-50">
        <ActivityIndicator color={colors.primary} />
        <Text className="text-base text-slate-500">Cargando calendarios...</Text>
      </View>
    );
  }

  return <ShiftsScreen canCoordinate={canCoordinate} />;
}
