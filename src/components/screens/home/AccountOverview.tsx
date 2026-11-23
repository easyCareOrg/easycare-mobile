import { ActivityIndicator, ScrollView, Text, View, Pressable } from 'react-native';
import { LogOut, Trash2, UserRound } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import { ScreenHeading } from '@/components/ui/ScreenHeading';
import { colors, ui } from '@/constants/theme';
import { useOptionalActiveElderly } from '@/context/ActiveElderlyContext';
import { CareMembership } from '@/database/models';

/** Common account presentation in Home and Profile for both roles. */
export function AccountOverview({ profile = false }: { profile?: boolean }) {
  const { user, logout, isLoggingOut, deleteAccount, isDeletingAccount } = useAuth();
  const activeContext = useOptionalActiveElderly();
  const busy = isLoggingOut || isDeletingAccount;
  const contextualRoles = activeContext?.roles ?? [];
  const coordinator =
    contextualRoles.length > 0
      ? contextualRoles.includes('FAMILY_COORDINATOR')
      : user?.role === 'FAMILY_COORDINATOR';
  const roleLabel =
    contextualRoles.length > 0
      ? CareMembership.formatRolesLabel(contextualRoles)
      : user?.role === 'FAMILY_COORDINATOR'
        ? 'Coordinador familiar'
        : user?.role === 'CAREGIVER'
          ? 'Cuidador/a'
          : user?.role === 'ELDERLY'
            ? 'Adulto mayor'
            : 'Cuenta en easyCare';

  return (
    <View className={ui.screen}>
      <ScrollView contentContainerClassName={ui.content}>
        <ScreenHeading
          title={profile ? 'Perfil' : `Hola${user?.firstName ? `, ${user.firstName}` : ''}`}
          subtitle={profile ? 'Tu cuenta en easyCare.' : 'Coordinación de cuidados a domicilio.'}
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
          disabled={busy}
          className="min-h-12 flex-row items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3.5 active:bg-slate-100 disabled:opacity-60"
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

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Borrar cuenta"
          disabled={busy}
          className={ui.dangerButton}
          onPress={() => void deleteAccount()}
        >
          {isDeletingAccount ? (
            <ActivityIndicator size="small" color="#b91c1c" />
          ) : (
            <Trash2 size={18} color="#b91c1c" />
          )}
          <Text className="text-base font-semibold text-red-700">
            {isDeletingAccount ? 'Borrando cuenta…' : 'Borrar cuenta (pruebas onboarding)'}
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}
