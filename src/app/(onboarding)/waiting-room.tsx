import { Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { ArrowRight, Clock, KeyRound, Share2, ShieldCheck } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import {
  AppText,
  Badge,
  Button,
  Card,
  CaregiverHandIcon,
  IconBadge,
  NoticeBanner,
} from '@/components/ds';
import {
  goBackInOnboarding,
  OnboardingAccountFooter,
  OnboardingHeader,
  OnboardingScreenShell,
} from '@/components/onboarding';
import { iconStrokes, useRoleTheme } from '@/theme';

const NEXT_STEPS = [
  {
    id: 'request',
    title: '1. Solicita el código de 6 caracteres',
    description:
      'Pide al coordinador familiar que genere la invitación desde la sección «Círculo de cuidado» de su app easyCare.',
  },
  {
    id: 'receive',
    title: '2. Recíbelo en tu móvil',
    description:
      'El coordinador puede enviártelo fácilmente por WhatsApp, SMS o mostrarte el código QR en persona.',
  },
  {
    id: 'join',
    title: '3. Únete y accede a los cuidados',
    description:
      'Introduce el código o escanea el QR en easyCare para sincronizar al instante tareas, turnos y pautas médicas.',
  },
] as const;

export default function WaitingRoomScreen() {
  const router = useRouter();
  const theme = useRoleTheme();
  const { user, logout, isLoggingOut, deleteAccount, isDeletingAccount } = useAuth();
  const busy = isLoggingOut || isDeletingAccount;

  const userInitial = (user?.firstName?.[0] || user?.email?.[0] || 'E').toUpperCase();
  const fullName =
    [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Usuario de easyCare';

  function renderStepIcon(stepId: (typeof NEXT_STEPS)[number]['id']) {
    if (stepId === 'request') {
      return <KeyRound size={16} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />;
    }
    if (stepId === 'receive') {
      return <Share2 size={16} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />;
    }
    return <CaregiverHandIcon size={18} color={theme.brand.dark} />;
  }

  return (
    <OnboardingScreenShell
      header={
        <OnboardingHeader
          badge="Sala de espera"
          onBack={() => goBackInOnboarding(router)}
          backDisabled={busy}
          title="Tu cuenta ya está lista"
          subtitle="Tu perfil está registrado en easyCare. En cuanto el coordinador familiar genere un código, podrás unirte al círculo en segundos."
        />
      }
      footer={
        <View className="gap-3">
          <Button
            variant="primary"
            size="lg"
            fullWidth
            disabled={busy}
            label="Introducir código"
            accessibilityLabel="Introducir código de invitación"
            rightIcon={
              <ArrowRight
                size={18}
                color={theme.brand.onPrimary}
                strokeWidth={iconStrokes.regular}
              />
            }
            onPress={() => router.replace('/join-circle' as Href)}
          />

          <OnboardingAccountFooter
            email={user?.email}
            initial={userInitial}
            isLoggingOut={isLoggingOut}
            isDeletingAccount={isDeletingAccount}
            onLogout={() => {
              void logout();
            }}
            onDeleteAccount={() => {
              void deleteAccount();
            }}
          />
        </View>
      }
    >
      <View className="w-full gap-4">
        {/* Profile Summary Card (Caregiver purple soft tint) */}
        <Card variant="soft" className="gap-3.5 p-5">
          <View className="flex-row items-center justify-between gap-2">
            <View className="min-w-0 flex-1 flex-row items-center gap-3">
              <View className="h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-dark">
                <Text className="font-sans-semibold text-[16px] text-white">{userInitial}</Text>
              </View>
              <View className="min-w-0 flex-1">
                <Text
                  numberOfLines={1}
                  className="font-sans-medium text-[16px] leading-[22px] text-ink"
                >
                  {fullName}
                </Text>
                <Text numberOfLines={1} className="font-sans text-[12px] text-ink-muted">
                  {user?.email ?? 'Sin correo asignado'}
                </Text>
              </View>
            </View>

            <Badge
              label="Verificada"
              tone="brand"
              className="bg-surface px-2.5 py-1"
              textClassName="text-[11px]"
            />
          </View>

          <View className="flex-row flex-wrap gap-2 border-t border-brand-border/50 pt-3">
            <View className="flex-row items-center gap-1.5 rounded-pill border border-brand-border bg-surface px-3 py-1">
              <ShieldCheck size={12} color={theme.brand.dark} strokeWidth={2} />
              <Text className="font-sans-medium text-[12px] text-brand-dark">
                Perfil individual listo
              </Text>
            </View>
            <View className="flex-row items-center gap-1.5 rounded-pill border border-brand-border/60 bg-surface/70 px-3 py-1">
              <Clock size={12} color={theme.neutral.muted} strokeWidth={2} />
              <Text className="font-sans-medium text-[12px] text-ink-muted">
                Pendiente de vinculación
              </Text>
            </View>
          </View>
        </Card>

        {/* Steps Card: What happens next */}
        <Card variant="outlined" className="gap-4 p-5">
          <AppText variant="subtitle" tone="brandDark" accessibilityRole="header">
            Qué puedes hacer ahora
          </AppText>

          <View className="gap-3.5">
            {NEXT_STEPS.map((item) => (
              <View key={item.id} className="flex-row items-start gap-3">
                <IconBadge size={36} tone="brand" icon={renderStepIcon(item.id)} />
                <View className="min-w-0 flex-1">
                  <Text className="font-sans-medium text-[14px] leading-[20px] text-ink">
                    {item.title}
                  </Text>
                  <Text className="mt-0.5 font-sans text-[12px] leading-[18px] text-ink-muted">
                    {item.description}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </Card>

        <NoticeBanner message="Tu cuenta permanecerá activa de forma segura. Podrás salir y volver a entrar cuando quieras sin perder tu configuración." />
      </View>
    </OnboardingScreenShell>
  );
}
