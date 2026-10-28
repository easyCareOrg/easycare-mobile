import { Pressable, Text, View } from 'react-native';
import type { Role } from '@/api/types';
import { useAuth } from '@/auth/AuthContext';

const ROLE_LABELS: Record<Role, string> = {
  FAMILY_COORDINATOR: 'Coordinador familiar',
  CAREGIVER: 'Cuidador/a',
};

export default function FamilyCoordinatorHome() {
  const { user, logout } = useAuth();

  return (
    <View className="flex-1 items-center justify-center bg-slate-100 px-6">
      <Text className="text-3xl font-bold text-blue-600">Inicio: Coordinador</Text>
      <Text className="mt-2 text-center text-slate-500">
        Hola {user?.firstName} · {user ? ROLE_LABELS[user.role] : ''}
      </Text>

      <View className="mt-8 w-full max-w-sm rounded-2xl bg-white p-5">
        <Text className="text-sm font-semibold uppercase tracking-wide text-slate-400">Sesión</Text>
        <Text className="mt-2 text-base text-slate-800">{user?.email}</Text>
        <Text className="mt-1 text-xs text-slate-400" numberOfLines={1}>
          JWT activo · Bearer en cada request
        </Text>

        <Pressable
          className="mt-4 items-center rounded-xl border border-slate-200 py-3 active:bg-slate-50"
          onPress={() => {
            void logout();
          }}
        >
          <Text className="font-semibold text-slate-700">Cerrar sesión</Text>
        </Pressable>
      </View>
    </View>
  );
}
