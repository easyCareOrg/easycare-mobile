import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, type Href } from 'expo-router';
import { ArrowRight, Heart, HeartHandshake, KeyRound, LogOut, Trash2 } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';

const OPTIONS = [
  {
    id: 'create-circle',
    title: 'Quiero organizar el cuidado de un familiar',
    description: 'Crearé la ficha del adulto mayor e invitaré a familiares o cuidadores.',
    href: '/elderly-basic' as Href,
    icon: HeartHandshake,
    actionLabel: 'Comenzar configuración',
    cardBorder: 'border-2 border-teal-600/30',
    cardActiveBorder: 'active:border-teal-700',
    iconBoxStyle: 'bg-teal-50 border-teal-100',
    iconColor: '#0f766e',
    buttonContainerStyle: 'bg-teal-700 shadow-sm shadow-teal-700/25 active:bg-teal-800',
    buttonTextStyle: 'text-white',
    buttonIconBoxStyle: 'bg-white/20',
    buttonIconColor: '#ffffff',
  },
  {
    id: 'join-circle',
    title: 'Me han invitado a un círculo / Soy cuidador',
    description: 'Tengo un código de invitación o quiero dejar lista mi cuenta profesional.',
    href: '/join-circle' as Href,
    icon: KeyRound,
    actionLabel: 'Introducir código de invitación',
    cardBorder: 'border border-slate-200',
    cardActiveBorder: 'active:border-teal-700',
    iconBoxStyle: 'bg-teal-50/60 border-teal-100/60',
    iconColor: '#0f766e',
    buttonContainerStyle: 'border border-teal-200/80 bg-teal-50/70 active:bg-teal-100/70',
    buttonTextStyle: 'text-teal-800',
    buttonIconBoxStyle: 'bg-teal-200/60',
    buttonIconColor: '#0f766e',
  },
] as const;

export default function OnboardingWelcomeScreen() {
  const { user, logout, isLoggingOut, deleteAccount, isDeletingAccount } = useAuth();
  const router = useRouter();
  const busy = isLoggingOut || isDeletingAccount;

  const userInitial = (user?.firstName?.[0] || user?.email?.[0] || 'E').toUpperCase();

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top', 'bottom', 'left', 'right']}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ flexGrow: 1 }}
        showsVerticalScrollIndicator={false}
      >
        <View className="w-full max-w-lg flex-1 self-center justify-between px-5 py-4">
          {/* Top Brand Header */}
          <View>
            <View className="items-center justify-center py-2">
              <View className="flex-row items-center gap-2.5">
                <View className="h-9 w-9 items-center justify-center rounded-2xl bg-teal-700 shadow-sm shadow-teal-700/20">
                  <Heart size={18} color="#ffffff" fill="#ffffff" />
                </View>
                <Text className="text-xl font-bold tracking-tight text-slate-900">easyCare</Text>
              </View>
            </View>

            {/* Greeting */}
            <View className="mt-2 mb-3 items-center">
              <Text className="text-2xl font-bold tracking-tight text-slate-900 text-center">
                {`Hola${user?.firstName ? `, ${user.firstName}` : ''}`}
              </Text>
              <Text className="mt-1 text-base text-slate-500 text-center">
                ¿Cómo vas a empezar hoy en easyCare?
              </Text>
            </View>
          </View>

          {/* Option Cards centered with natural proportions */}
          <View className="my-auto w-full gap-4 py-3">
            {OPTIONS.map((option) => {
              const Icon = option.icon;

              return (
                <Pressable
                  key={option.id}
                  accessibilityRole="button"
                  accessibilityLabel={option.title}
                  accessibilityHint={option.description}
                  onPress={() => {
                    router.push(option.href);
                  }}
                  style={({ pressed }) => [
                    {
                      transform: [{ scale: pressed ? 0.985 : 1 }],
                    },
                  ]}
                  className={`rounded-3xl bg-white p-5 shadow-sm active:bg-slate-50/50 ${option.cardBorder} ${option.cardActiveBorder}`}
                >
                  {/* Top: Icon */}
                  <View
                    pointerEvents="none"
                    className={`h-12 w-12 items-center justify-center rounded-2xl border ${option.iconBoxStyle}`}
                  >
                    <Icon size={24} color={option.iconColor} />
                  </View>

                  {/* Body: Title & Description */}
                  <View pointerEvents="none" className="mt-4 mb-5">
                    <Text className="text-lg font-bold leading-snug text-slate-900">
                      {option.title}
                    </Text>
                    <Text className="mt-1.5 text-sm leading-relaxed text-slate-500">
                      {option.description}
                    </Text>
                  </View>

                  {/* Bottom: Action Button with Arrow Indicator */}
                  <View
                    pointerEvents="none"
                    className={`flex-row items-center justify-between rounded-2xl px-4 py-3 ${option.buttonContainerStyle}`}
                  >
                    <Text className={`text-sm font-semibold ${option.buttonTextStyle}`}>
                      {option.actionLabel}
                    </Text>
                    <View
                      pointerEvents="none"
                      className={`h-6 w-6 items-center justify-center rounded-full ${option.buttonIconBoxStyle}`}
                    >
                      <ArrowRight size={14} color={option.buttonIconColor} strokeWidth={2.5} />
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>

          {/* Bottom section: Account summary & Single Logout Button */}
          <View className="border-t border-slate-200/80 pt-4">
            <View className="flex-row items-center justify-between">
              <View className="mr-3 flex-1 flex-row items-center gap-2.5">
                <View className="h-9 w-9 items-center justify-center rounded-full bg-teal-700">
                  <Text className="text-xs font-bold text-white">{userInitial}</Text>
                </View>
                <View className="flex-1">
                  <Text className="text-[11px] font-medium text-slate-400">
                    Sesión iniciada como
                  </Text>
                  <Text className="text-sm font-semibold text-slate-800" numberOfLines={1}>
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
                  className="flex-row items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 active:bg-slate-100 disabled:opacity-50"
                >
                  {isLoggingOut ? (
                    <ActivityIndicator size="small" color="#0f766e" />
                  ) : (
                    <LogOut size={15} color="#64748b" />
                  )}
                  <Text className="text-xs font-semibold text-slate-600">
                    {isLoggingOut ? 'Cerrando…' : 'Salir'}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
