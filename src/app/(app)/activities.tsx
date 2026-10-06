import { View, Text } from 'react-native';
import { useAuth } from '@/auth/AuthContext';

export default function ActividadesScreen() {
  const { user } = useAuth();

  if (user?.role === 'FAMILY_COORDINATOR') {
    return (
      <View className="flex-1 items-center justify-center bg-slate-100">
        <Text className="text-xl font-bold">Actividades - Coordinador</Text>
      </View>
    );
  }

  if (user?.role === 'CAREGIVER') {
    return (
      <View className="flex-1 items-center justify-center bg-slate-100">
        <Text className="text-xl font-bold">Actividades - Cuidador</Text>
      </View>
    );
  }

  return (
    <View className="flex-1 items-center justify-center bg-slate-100">
      <Text>Cargando actividades...</Text>
    </View>
  );
}
