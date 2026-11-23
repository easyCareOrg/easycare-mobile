import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { LogOut, UserRound } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import { ScreenHeading } from '@/components/ui/ScreenHeading';
import { colors, ui } from '@/constants/theme';

/** Account + logout for the adult-mayor shell (no operational profile tools). */
export default function ElderlySessionScreen() {
  const { user, logout, isLoggingOut } = useAuth();

  return (
    <View className={ui.screen}>
      <ScrollView contentContainerClassName={ui.content}>
        <ScreenHeading title="Tu cuenta" subtitle="Cierra sesión cuando termines." />
        <View className={ui.card}>
          <View className="flex-row items-center gap-3">
            <View className="h-12 w-12 items-center justify-center rounded-xl bg-teal-50">
              <UserRound size={24} color={colors.primary} />
            </View>
            <View className="flex-1">
              <Text className="text-lg font-bold text-slate-900">
                {user ? `${user.firstName} ${user.lastName}`.trim() : 'Cargando…'}
              </Text>
              <Text className="mt-1 text-sm font-semibold text-teal-700">Adulto mayor</Text>
            </View>
          </View>
          <Text className="mt-4 text-base text-slate-600" selectable>
            {user?.email}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar sesión"
          disabled={isLoggingOut}
          className="min-h-14 flex-row items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3.5 active:bg-slate-100 disabled:opacity-60"
          onPress={() => void logout()}
        >
          {isLoggingOut ? (
            <ActivityIndicator size="small" color="#334155" />
          ) : (
            <LogOut size={18} color="#334155" />
          )}
          <Text className="text-base font-semibold text-slate-700">
            {isLoggingOut ? 'Comprobando cambios…' : 'Cerrar sesión'}
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}
