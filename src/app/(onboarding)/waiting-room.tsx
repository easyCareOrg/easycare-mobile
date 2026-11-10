import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, type Href } from 'expo-router';
import {
  ArrowRight,
  Check,
  Clock,
  HeartHandshake,
  Info,
  KeyRound,
  LogOut,
  Share2,
  ShieldCheck,
  Trash2,
} from 'lucide-react-native';
import { OnboardingHeader } from '@/components/onboarding';
import { useAuth } from '@/auth/AuthContext';

export default function WaitingRoomScreen() {
  const router = useRouter();
  const { user, logout, isLoggingOut, deleteAccount, isDeletingAccount } = useAuth();
  const busy = isLoggingOut || isDeletingAccount;

  const userInitial = (user?.firstName?.[0] || user?.email?.[0] || 'E').toUpperCase();
  const fullName =
    [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Usuario de easyCare';

  function handleBack() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/onboarding' as Href);
    }
  }

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top', 'bottom', 'left', 'right']}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ flexGrow: 1 }}
        showsVerticalScrollIndicator={false}
      >
        <View className="w-full max-w-lg flex-1 self-center justify-between px-5 py-4">
          {/* Top Brand & Navigation Header */}
          <OnboardingHeader
            badge="Sala de espera"
            onBack={handleBack}
            backDisabled={busy}
            icon={Clock}
            title="Tu cuenta ya está lista"
            subtitle="Tu perfil está registrado en easyCare. En cuanto el coordinador familiar genere un código, podrás unirte al círculo en segundos."
          />

          {/* Main Content Cards */}
          <View className="my-auto w-full gap-3.5">
            {/* Profile Summary Card */}
            <View className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <View className="flex-row items-center justify-between">
                <View className="mr-3 flex-1 flex-row items-center gap-3">
                  <View className="h-12 w-12 items-center justify-center rounded-2xl bg-teal-700 shadow-sm shadow-teal-700/20">
                    <Text className="text-base font-bold text-white">{userInitial}</Text>
                  </View>
                  <View className="flex-1">
                    <Text className="text-base font-bold text-slate-900" numberOfLines={1}>
                      {fullName}
                    </Text>
                    <Text className="text-xs text-slate-500" numberOfLines={1}>
                      {user?.email ?? 'Sin correo asignado'}
                    </Text>
                  </View>
                </View>

                <View className="flex-row items-center gap-1 rounded-full border border-teal-200/80 bg-teal-50 px-2.5 py-1">
                  <Check size={12} color="#0f766e" strokeWidth={2.5} />
                  <Text className="text-[11px] font-bold text-teal-800">Verificada</Text>
                </View>
              </View>

              <View className="mt-3.5 flex-row flex-wrap gap-1.5 border-t border-slate-100 pt-3">
                <View className="flex-row items-center gap-1.5 rounded-xl border border-teal-100 bg-teal-50/70 px-2.5 py-1.5">
                  <ShieldCheck size={12} color="#0f766e" strokeWidth={2.5} />
                  <Text className="text-xs font-medium text-teal-900">Perfil individual listo</Text>
                </View>
                <View className="flex-row items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-1.5">
                  <Clock size={12} color="#64748b" strokeWidth={2.5} />
                  <Text className="text-xs font-medium text-slate-600">
                    Pendiente de vinculación
                  </Text>
                </View>
              </View>
            </View>

            {/* Steps / What happens next Card */}
            <View className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <Text className="mb-3.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                Qué puedes hacer ahora
              </Text>

              <View className="gap-3.5">
                {/* Step 1 */}
                <View className="flex-row items-start gap-3">
                  <View className="h-8 w-8 items-center justify-center rounded-xl border border-teal-100 bg-teal-50">
                    <KeyRound size={16} color="#0f766e" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-sm font-bold text-slate-900">
                      1. Solicita el código de 6 caracteres
                    </Text>
                    <Text className="mt-0.5 text-xs leading-relaxed text-slate-500">
                      Pide al coordinador familiar que genere la invitación desde la sección «Equipo
                      de Cuidado» de su app easyCare.
                    </Text>
                  </View>
                </View>

                {/* Step 2 */}
                <View className="flex-row items-start gap-3">
                  <View className="h-8 w-8 items-center justify-center rounded-xl border border-teal-100 bg-teal-50">
                    <Share2 size={16} color="#0f766e" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-sm font-bold text-slate-900">
                      2. Recíbelo en tu móvil
                    </Text>
                    <Text className="mt-0.5 text-xs leading-relaxed text-slate-500">
                      El coordinador puede enviártelo fácilmente por WhatsApp, SMS o dártelo en
                      mano.
                    </Text>
                  </View>
                </View>

                {/* Step 3 */}
                <View className="flex-row items-start gap-3">
                  <View className="h-8 w-8 items-center justify-center rounded-xl border border-teal-100 bg-teal-50">
                    <HeartHandshake size={16} color="#0f766e" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-sm font-bold text-slate-900">
                      3. Únete y accede a los cuidados
                    </Text>
                    <Text className="mt-0.5 text-xs leading-relaxed text-slate-500">
                      Introduce el código en easyCare para sincronizar al instante tareas, turnos y
                      pautas médicas.
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Helpful Context Micro-copy */}
            <View className="flex-row items-start gap-2.5 rounded-2xl border border-teal-100/80 bg-teal-50/60 p-3.5">
              <Info size={16} color="#0f766e" style={{ marginTop: 1 }} />
              <Text className="flex-1 text-xs leading-relaxed text-teal-900">
                Tu cuenta permanecerá activa de forma segura. Podrás salir y volver a entrar cuando
                quieras sin perder tu configuración.
              </Text>
            </View>
          </View>

          {/* Bottom Actions */}
          <View className="mt-4 gap-4 pt-2">
            {/* Primary Action Button */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Introducir código de invitación"
              disabled={busy}
              onPress={() => router.replace('/join-circle' as Href)}
              style={({ pressed }) => [
                {
                  transform: [{ scale: pressed && !busy ? 0.985 : 1 }],
                },
              ]}
              className="flex-row items-center justify-between rounded-2xl bg-teal-700 px-5 py-3.5 shadow-sm shadow-teal-700/25 active:bg-teal-800 disabled:opacity-50"
            >
              <View>
                <Text className="text-base font-bold text-white">Introducir código</Text>
                <Text className="text-xs text-teal-100/90">
                  ¿Ya tienes el código? Pulsa aquí para unirte
                </Text>
              </View>
              <View className="h-8 w-8 items-center justify-center rounded-full bg-white/20">
                <ArrowRight size={16} color="#ffffff" strokeWidth={2.5} />
              </View>
            </Pressable>

            {/* Bottom Account Controls */}
            <View className="border-t border-slate-200/80 pt-3">
              <View className="flex-row items-center justify-between">
                <View className="mr-3 flex-1 flex-row items-center gap-2.5">
                  <View className="h-8 w-8 items-center justify-center rounded-full bg-teal-700">
                    <Text className="text-xs font-bold text-white">{userInitial}</Text>
                  </View>
                  <View className="flex-1">
                    <Text className="text-[11px] font-medium text-slate-400">Sesión iniciada</Text>
                    <Text className="text-xs font-semibold text-slate-800" numberOfLines={1}>
                      {user?.email ?? 'Usuario de easyCare'}
                    </Text>
                  </View>
                </View>

                <View className="flex-row items-center gap-2">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Borrar cuenta"
                    disabled={busy}
                    onPress={() => {
                      void deleteAccount();
                    }}
                    style={({ pressed }) => [
                      { transform: [{ scale: pressed && !busy ? 0.95 : 1 }] },
                    ]}
                    className="flex-row items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 active:bg-red-100 disabled:opacity-50"
                  >
                    {isDeletingAccount ? (
                      <ActivityIndicator size="small" color="#b91c1c" />
                    ) : (
                      <Trash2 size={14} color="#b91c1c" />
                    )}
                    <Text className="text-xs font-semibold text-red-700">
                      {isDeletingAccount ? 'Borrando…' : 'Borrar'}
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Cerrar sesión"
                    disabled={busy}
                    onPress={() => {
                      void logout();
                    }}
                    style={({ pressed }) => [
                      { transform: [{ scale: pressed && !busy ? 0.95 : 1 }] },
                    ]}
                    className="flex-row items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 active:bg-slate-100 disabled:opacity-50"
                  >
                    {isLoggingOut ? (
                      <ActivityIndicator size="small" color="#0f766e" />
                    ) : (
                      <LogOut size={14} color="#64748b" />
                    )}
                    <Text className="text-xs font-semibold text-slate-600">
                      {isLoggingOut ? 'Cerrando…' : 'Salir'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
