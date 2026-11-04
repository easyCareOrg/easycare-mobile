import { ActivityIndicator, ScrollView, Text, View, Pressable } from 'react-native';
import { LogOut, UserRound } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import { ScreenHeading } from '@/components/ui/ScreenHeading';
import { colors, ui } from '@/constants/theme';

/** Common account presentation in Home and Profile for both roles. */
export function AccountOverview({ profile = false }: { profile?: boolean }) {
  const { user, logout, isLoggingOut } = useAuth();
  const coordinator = user?.role === 'FAMILY_COORDINATOR';
  const roleLabel = coordinator ? 'Coordinador familiar' : 'Cuidador/a';

  return (
    <View className={ui.screen}>
      <ScrollView contentContainerClassName={ui.content}>
        <ScreenHeading
          title={profile ? 'Perfil' : `Hola${user?.firstName ? `, ${user.firstName}` : ''}`}
          subtitle={profile ? 'Tu cuenta en Kedeia.' : 'Coordinación de cuidados a domicilio.'}
        />
        <View className={ui.card}>
          <View className="flex-row items-center gap-3">
            <View className="h-12 w-12 items-center justify-center rounded-xl bg-teal-50">
              <UserRound size={24} color={colors.primary} />
            </View>
            <View className="flex-1">
              <Text className="text-lg font-bold text-slate-900">
                {user ? `${user.firstName} ${user.lastName}`.trim() : 'Cargando perfil…'}
              </Text>
              <Text className="mt-1 text-sm font-semibold text-teal-700">{roleLabel}</Text>
            </View>
          </View>
          <Text className="mt-4 text-base text-slate-600" selectable>
            {user?.email}
          </Text>
          {!profile && (
            <Text className="mt-3 text-base leading-6 text-slate-500">
              {coordinator
                ? 'Gestiona las actividades y pautas de medicación, y consulta la bitácora de cuidados.'
                : 'Consulta las actividades del día, registra la medicación y utiliza la bitácora de cuidados.'}
            </Text>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          disabled={isLoggingOut}
          className={ui.dangerButton}
          onPress={() => void logout()}
        >
          {isLoggingOut ? (
            <ActivityIndicator size="small" color="#b91c1c" />
          ) : (
            <LogOut size={18} color="#b91c1c" />
          )}
          <Text className="text-base font-semibold text-red-700">
            {isLoggingOut ? 'Comprobando cambios…' : 'Cerrar sesión'}
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}
