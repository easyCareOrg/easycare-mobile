import { View, Text, Pressable } from 'react-native';
import { useAuth } from '@/auth/AuthContext';

export default function PerfilScreen() {
  const { user, logout } = useAuth();

  const handleLogout = () => {
    void logout();
  };

  if (user?.role === 'FAMILY_COORDINATOR') {
    return (
      <View className="flex-1 items-center justify-center bg-slate-100 p-6">
        <Text className="text-xl font-bold">Perfil - Coordinador</Text>
        <Text className="mt-2">{user.email}</Text>
        <Pressable className="mt-6 rounded-xl bg-rose-600 px-6 py-3" onPress={handleLogout}>
          <Text className="font-semibold text-white">Cerrar Sesión</Text>
        </Pressable>
      </View>
    );
  }

  if (user?.role === 'CAREGIVER') {
    return (
      <View className="flex-1 items-center justify-center bg-slate-100 p-6">
        <Text className="text-xl font-bold">Perfil - Cuidador</Text>
        <Text className="mt-2">{user.email}</Text>
        <Pressable className="mt-6 rounded-xl bg-rose-600 px-6 py-3" onPress={handleLogout}>
          <Text className="font-semibold text-white">Cerrar Sesión</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View className="flex-1 items-center justify-center bg-slate-100">
      <Text>Cargando perfil...</Text>
    </View>
  );
}
