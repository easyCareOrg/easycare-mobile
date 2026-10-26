import { View, Text, Pressable } from 'react-native';
import { LogOut } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';

export default function LogbookHeader() {
  const { user, logout } = useAuth();

  const displayName = user?.firstName
    ? `${user.firstName} ${user.lastName ?? ''}`.trim()
    : 'Rosa Muñoz';

  const roleLabel =
    user?.role === 'FAMILY_COORDINATOR'
      ? 'COORDINADOR'
      : user?.role === 'CAREGIVER'
        ? 'CUIDADOR'
        : 'CUIDADOR';

  return (
    <View className="flex-row items-center justify-between border-b border-slate-100 bg-white px-5 py-3">
      {/* Brand logo */}
      <View className="flex-row items-center">
        <View className="h-9 w-9 items-center justify-center rounded-xl bg-purple-600 shadow-sm shadow-purple-300">
          <View className="h-4 w-4 items-center justify-center rounded-full bg-purple-400">
            <View className="h-2 w-2 rounded-full bg-white" />
          </View>
        </View>
        <Text className="ml-2.5 text-lg font-bold text-purple-700">Kedeia</Text>
      </View>

      {/* User profile & logout */}
      <View className="flex-row items-center">
        <View className="mr-3 items-end">
          <Text className="text-sm font-bold text-slate-800">{displayName}</Text>
          <Text className="text-[10px] font-bold tracking-wider text-purple-600">{roleLabel}</Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar sesión"
          className="rounded-xl p-2 active:bg-slate-100"
          onPress={() => {
            void logout();
          }}
        >
          <LogOut size={20} color="#64748b" />
        </Pressable>
      </View>
    </View>
  );
}
