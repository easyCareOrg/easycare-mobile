import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, type Href } from 'expo-router';
import { ArrowRight, HelpCircle, X } from 'lucide-react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useAuth } from '@/auth/AuthContext';
import {
  AppText,
  BrandLogo,
  Button,
  CareCircleIcon,
  CaregiverHandIcon,
  IconBadge,
  NoticeBanner,
} from '@/components/ds';
import { OnboardingAccountFooter } from '@/components/onboarding';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { fontFamilies, iconSizes, iconStrokes, palette, radii, useRoleTheme } from '@/theme';

type RolePathOption = {
  id: 'create-circle' | 'join-circle';
  title: string;
  accessibilityHint: string;
  href: Href;
  roleVariant: 'coordinator' | 'caregiver';
};

const ROLE_OPTIONS: readonly RolePathOption[] = [
  {
    id: 'create-circle',
    title: 'Quiero organizar el cuidado de un familiar',
    accessibilityHint: 'Crear la ficha del adulto sénior e invitar a familiares o cuidadores.',
    href: '/elderly-basic' as Href,
    roleVariant: 'coordinator',
  },
  {
    id: 'join-circle',
    title: 'Me han invitado a un círculo / Soy cuidador',
    accessibilityHint:
      'Introducir un código de invitación, escanear un QR o ir a la sala de espera.',
    href: '/join-circle' as Href,
    roleVariant: 'caregiver',
  },
];

export default function OnboardingWelcomeScreen() {
  const { user, logout, isLoggingOut, deleteAccount, isDeletingAccount } = useAuth();
  const router = useRouter();
  const theme = useRoleTheme();
  const [helpOpen, setHelpOpen] = useState(false);

  const userInitial = (user?.firstName?.[0] || user?.email?.[0] || 'E').toUpperCase();

  return (
    <View className="flex-1 bg-surface">
      {/* Upper welcome area with Figma `Inicio 1` bottom blue wash ending right above the white account bar */}
      <View className="relative flex-1 overflow-hidden bg-surface">
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg width="100%" height="100%" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="onboardingWelcomeBg" x1="0%" y1="0%" x2="0%" y2="100%">
                <Stop offset="0%" stopColor={palette.neutral.surface} stopOpacity="1" />
                <Stop offset="70%" stopColor={palette.brandAssets.welcomeWashMid} stopOpacity="1" />
                <Stop
                  offset="100%"
                  stopColor={palette.brandAssets.welcomeWashAccent}
                  stopOpacity="0.22"
                />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#onboardingWelcomeBg)" />
          </Svg>
        </View>

        <SafeAreaView className="flex-1" edges={['top', 'left', 'right']}>
          <ScrollView
            className="flex-1"
            contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
            showsVerticalScrollIndicator={false}
          >
            <View
              className="w-full max-w-lg self-center items-center px-6"
              style={{ paddingTop: 48, paddingBottom: 36 }}
            >
              {/* Hero greeting */}
              <View className="w-full items-center px-2" style={{ gap: 10 }}>
                <AppText
                  variant="title"
                  tone="ink"
                  accessibilityRole="header"
                  className="text-center"
                >
                  {`Hola${user?.firstName ? `, ${user.firstName}` : ''}`}
                </AppText>
                <Text className="text-center font-sans-medium text-[18px] leading-[24px] text-ink-muted">
                  ¿Cómo quisieras comenzar?
                </Text>
              </View>

              {/* Role path cards (Coordinator blue + Caregiver purple) */}
              <View className="w-full" style={{ maxWidth: 312, marginTop: 44, gap: 20 }}>
                {ROLE_OPTIONS.map((option) => {
                  const isCoordinator = option.roleVariant === 'coordinator';
                  const cardBg = isCoordinator ? palette.coordinator.soft : palette.caregiver.soft;
                  const pillBg = isCoordinator
                    ? palette.coordinator.border
                    : palette.caregiver.border;
                  const accentColor = isCoordinator
                    ? palette.coordinator.dark
                    : palette.caregiver.dark;

                  return (
                    <Pressable
                      key={option.id}
                      accessibilityRole="button"
                      accessibilityLabel={option.title}
                      accessibilityHint={option.accessibilityHint}
                      onPress={() => {
                        router.push(option.href);
                      }}
                      style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.985 : 1 }] }]}
                      className="w-full"
                    >
                      <View
                        style={{
                          backgroundColor: cardBg,
                          borderRadius: radii.card,
                          minHeight: 142,
                          padding: 18,
                          gap: 18,
                        }}
                        className={[
                          'w-full justify-between rounded-card',
                          isCoordinator ? 'bg-coordinator-soft' : 'bg-caregiver-soft',
                        ].join(' ')}
                      >
                        <View
                          pointerEvents="none"
                          className="flex-row items-center"
                          style={{ gap: 16, paddingTop: 4 }}
                        >
                          <View className="h-7 w-7 shrink-0 items-center justify-center">
                            {isCoordinator ? (
                              <CaregiverHandIcon size={24} color={accentColor} />
                            ) : (
                              <CareCircleIcon size={24} color={accentColor} />
                            )}
                          </View>
                          <Text className="flex-1 font-sans-medium text-[16px] leading-[22px] text-ink">
                            {option.title}
                          </Text>
                        </View>

                        <View pointerEvents="none" className="w-full items-end">
                          <View
                            style={{ backgroundColor: pillBg, gap: 8 }}
                            className="flex-row items-center rounded-pill px-3.5 py-1.5"
                          >
                            <Text
                              style={{ color: accentColor }}
                              className="font-sans-medium text-[12px] leading-[16px]"
                            >
                              Continuar
                            </Text>
                            <ArrowRight
                              size={14}
                              color={accentColor}
                              strokeWidth={iconStrokes.regular}
                            />
                          </View>
                        </View>
                      </View>
                    </Pressable>
                  );
                })}
              </View>

              {/* Help link (Figma `Texto inicio ayuda`) */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="¿Necesitas ayuda? Haz click para saber más"
                hitSlop={8}
                onPress={() => setHelpOpen(true)}
                style={{ marginTop: 28 }}
                className="px-2 py-1 active:opacity-70"
              >
                <Text className="text-center font-sans text-[12px] leading-[18px] text-ink">
                  {'¿Necesitas ayuda? '}
                  <Text className="font-sans-medium text-ink">Haz click para saber más</Text>
                </Text>
              </Pressable>

              {/* Official Figma easyCare mark + italic/sans wordmark */}
              <View
                style={{ marginTop: 56, gap: 8 }}
                className="flex-row items-center justify-center"
              >
                <BrandLogo size={32} variant="mark" />
                <Text className="text-[24px] leading-[30px] text-ink">
                  <Text style={{ fontFamily: fontFamilies.serifMediumItalic }}>easy</Text>
                  <Text style={{ fontFamily: fontFamilies.sansMedium }}>Care</Text>
                </Text>
              </View>
            </View>
          </ScrollView>
        </SafeAreaView>
      </View>

      {/* Solid white account bar sitting below the gradient */}
      <SafeAreaView
        edges={['bottom', 'left', 'right']}
        className="bg-surface"
        style={{ borderTopWidth: 1, borderTopColor: palette.neutral.border }}
      >
        <View className="w-full max-w-lg self-center px-5 pb-3 pt-3">
          <OnboardingAccountFooter
            email={user?.email}
            initial={userInitial}
            isLoggingOut={isLoggingOut}
            isDeletingAccount={isDeletingAccount}
            dualRoleAvatar
            bordered={false}
            onLogout={() => {
              void logout();
            }}
            onDeleteAccount={() => {
              void deleteAccount();
            }}
          />
        </View>
      </SafeAreaView>

      {/* Help Bottom Sheet explaining Coordinator vs Caregiver paths */}
      <BottomSheetModal
        visible={helpOpen}
        onClose={() => setHelpOpen(false)}
        dismissLabel="Cerrar ayuda de inicio"
        maxHeight="80%"
        keyboardAvoiding={false}
      >
        <View className="mb-3 h-1.5 w-12 self-center rounded-full bg-card-gray" />

        <View className="flex-row items-center justify-between gap-3">
          <View className="min-w-0 flex-1 flex-row items-center gap-3">
            <IconBadge
              size={40}
              tone="brand"
              icon={
                <HelpCircle size={20} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
              }
            />
            <View className="min-w-0 flex-1">
              <AppText variant="subtitle" tone="brandDark" accessibilityRole="header">
                ¿Qué opción debo elegir?
              </AppText>
              <Text className="mt-0.5 font-sans text-[12px] leading-[16px] text-ink-muted">
                Puedes cambiar o combinar roles más adelante
              </Text>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cerrar"
            onPress={() => setHelpOpen(false)}
            className="h-9 w-9 items-center justify-center rounded-full bg-card-gray active:opacity-75"
          >
            <X size={iconSizes.sm} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
          </Pressable>
        </View>

        <View className="mt-4 gap-3">
          <View className="gap-1.5 rounded-card bg-coordinator-soft p-4">
            <View className="flex-row items-center gap-2.5">
              <CaregiverHandIcon size={20} color={palette.coordinator.dark} />
              <Text className="font-sans-semibold text-[14px] text-coordinator-dark">
                Organizar el cuidado (Coordinador familiar)
              </Text>
            </View>
            <Text className="font-sans text-[12px] leading-[18px] text-ink">
              Elige esta opción si vas a crear la ficha médica de tu familiar, definir pautas y
              rutinas e invitar al resto del equipo. También podrás activar el rol de cuidador
              presencial si cuidas en persona.
            </Text>
          </View>

          <View className="gap-1.5 rounded-card bg-caregiver-soft p-4">
            <View className="flex-row items-center gap-2.5">
              <CareCircleIcon size={20} color={palette.caregiver.dark} />
              <Text className="font-sans-semibold text-[14px] text-caregiver-dark">
                Unirme a un círculo (Cuidador o persona invitada)
              </Text>
            </View>
            <Text className="font-sans text-[12px] leading-[18px] text-ink">
              Elige esta opción si otro familiar ya ha creado el círculo y te ha compartido un
              código de 6 caracteres o código QR (como cuidador, co-coordinador o adulto sénior). Si
              aún no lo tienes, podrás esperar en la sala de espera.
            </Text>
          </View>

          <NoticeBanner message="Si quieres iniciar sesión con otra cuenta o empezar de cero, puedes usar «Salir» o «Borrar» en la barra inferior." />

          <Button
            label="Entendido"
            variant="primary"
            size="md"
            fullWidth
            onPress={() => setHelpOpen(false)}
            className="mt-1"
          />
        </View>
      </BottomSheetModal>
    </View>
  );
}
