import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Share, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  AlertCircle,
  ArrowRight,
  Check,
  HeartHandshake,
  Info,
  Share2,
  ShieldCheck,
  Tablet,
  UserCheck,
  UserPlus,
} from 'lucide-react-native';
import {
  goBackInOnboarding,
  OnboardingHeader,
  OnboardingScreenShell,
} from '@/components/onboarding';
import { createInvitation, isApiError } from '@/api';
import type { Role } from '@/api/types';
import { useAuth } from '@/auth/AuthContext';
import { useActiveElderly } from '@/context/ActiveElderlyContext';
import { authUserFromAuthResponse, useOnboardingWizard } from '@/context/OnboardingWizardContext';
import { syncDatabase } from '@/database/sync';

type InvitePreset = {
  id: string;
  label: string;
  description: string;
  roles: Role[];
  badge: string;
  icon: typeof HeartHandshake;
};

const PRESETS: InvitePreset[] = [
  {
    id: 'caregiver',
    label: 'Cuidador profesional',
    description: 'Acceso operativo a turnos, medicación y bitácora diaria.',
    roles: ['CAREGIVER'],
    badge: 'Turnos y salud',
    icon: HeartHandshake,
  },
  {
    id: 'coordinator',
    label: 'Familiar co-coordinador',
    description: 'Puede gestionar el círculo, las pautas y las citas médicas.',
    roles: ['FAMILY_COORDINATOR'],
    badge: 'Gestión y pautas',
    icon: ShieldCheck,
  },
  {
    id: 'both',
    label: 'Familiar que también cuida',
    description: 'Coordinación completa con herramientas de cuidador en el hogar.',
    roles: ['CAREGIVER', 'FAMILY_COORDINATOR'],
    badge: 'Acceso total',
    icon: UserCheck,
  },
];

export default function InviteCircleScreen() {
  const router = useRouter();
  const { updateAuthenticatedUser } = useAuth();
  const { setActiveElderlyId } = useActiveElderly();
  const { draft, pendingCircle, clearPendingCircle } = useOnboardingWizard();
  const [busyPreset, setBusyPreset] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [latestCode, setLatestCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const generateInFlightRef = useRef(false);
  const finishInFlightRef = useRef(false);

  const elderlyName = pendingCircle?.elderlyFirstName || draft.firstName || 'tu familiar';
  const elderlyId = pendingCircle?.elderlyId;

  const canFinish = useMemo(
    () => Boolean(pendingCircle?.auth && elderlyId),
    [pendingCircle, elderlyId],
  );

  async function handleGenerate(preset: InvitePreset) {
    if (!elderlyId) {
      setError('No se encontró el círculo recién creado. Vuelve a intentarlo.');
      return;
    }
    if (generateInFlightRef.current || finishing) {
      return;
    }
    setError(null);
    generateInFlightRef.current = true;
    setBusyPreset(preset.label);
    try {
      const invitation = await createInvitation(elderlyId, { roles: preset.roles });
      setLatestCode(invitation.code);
      try {
        await Share.share({
          message: `Únete al círculo de cuidado de ${elderlyName} en easyCare con el código ${invitation.code}`,
        });
      } catch {
        // Sharing may be cancelled; the code remains visible on screen.
      }
    } catch (err) {
      setError(isApiError(err) ? err.message : 'No se pudo generar la invitación.');
    } finally {
      generateInFlightRef.current = false;
      setBusyPreset(null);
    }
  }

  async function handleReshare() {
    if (!latestCode) return;
    try {
      await Share.share({
        message: `Únete al círculo de cuidado de ${elderlyName} en easyCare con el código ${latestCode}`,
      });
    } catch {
      // Ignored — user may cancel the share sheet.
    }
  }

  async function handleFinish() {
    if (!pendingCircle || !elderlyId) {
      setError('No hay una sesión de onboarding pendiente.');
      return;
    }
    if (finishInFlightRef.current) {
      return;
    }
    setError(null);
    finishInFlightRef.current = true;
    setFinishing(true);
    try {
      // Flip auth first so RootNavigator can leave onboarding even if sync is slow/fails.
      await updateAuthenticatedUser(authUserFromAuthResponse(pendingCircle.auth), {
        accessToken: pendingCircle.auth.accessToken,
        refreshToken: pendingCircle.auth.refreshToken ?? null,
      });
      setActiveElderlyId(elderlyId);
      clearPendingCircle();
      try {
        await syncDatabase();
      } catch (syncErr) {
        console.warn('[onboarding] Sync after finish failed; background sync will retry', syncErr);
      }
    } catch (err) {
      setError(
        isApiError(err)
          ? err.message
          : err instanceof Error
            ? err.message
            : 'No se pudo finalizar el onboarding.',
      );
    } finally {
      finishInFlightRef.current = false;
      setFinishing(false);
    }
  }

  return (
    <OnboardingScreenShell
      header={
        <OnboardingHeader
          step={4}
          totalSteps={4}
          backDisabled={finishing || Boolean(busyPreset)}
          icon={UserPlus}
          title="Invita a tu círculo"
          subtitle={`El círculo de ${elderlyName} ya está creado. Las invitaciones son opcionales y puedes generarlas ahora o más adelante.`}
        />
      }
      footer={
        <View className="gap-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Ir al panel de ${elderlyName}`}
            disabled={!canFinish || finishing}
            onPress={() => {
              void handleFinish();
            }}
            style={({ pressed }) => [
              { transform: [{ scale: pressed && canFinish && !finishing ? 0.985 : 1 }] },
            ]}
            className="flex-row items-center justify-between rounded-2xl bg-teal-700 px-5 py-3.5 shadow-sm shadow-teal-700/25 disabled:opacity-60"
          >
            <View>
              <Text className="text-base font-bold text-white">
                {finishing ? 'Preparando espacio…' : `Ir al panel de ${elderlyName}`}
              </Text>
              <Text className="text-xs text-teal-100/90">
                {finishing
                  ? 'Sincronizando base de datos local'
                  : latestCode
                    ? 'Finalizar y acceder al círculo'
                    : 'Finalizar onboarding y acceder'}
              </Text>
            </View>
            <View className="h-8 w-8 items-center justify-center rounded-full bg-white/20">
              {finishing ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <ArrowRight size={16} color="#ffffff" strokeWidth={2.5} />
              )}
            </View>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Volver al paso anterior"
            disabled={finishing || Boolean(busyPreset)}
            onPress={() => goBackInOnboarding(router)}
            style={({ pressed }) => [
              { transform: [{ scale: pressed && !finishing && !busyPreset ? 0.985 : 1 }] },
            ]}
            className="flex-row items-center justify-center rounded-2xl border border-slate-200 bg-white py-3 disabled:opacity-50"
          >
            <Text className="text-sm font-semibold text-slate-600">Volver</Text>
          </Pressable>
        </View>
      }
    >
      <View className="w-full gap-3.5">
        {/* Presets List */}
        <View className="gap-2.5">
          <Text className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Selecciona un perfil a invitar
          </Text>

          {PRESETS.map((preset) => {
            const Icon = preset.icon;
            const isBusy = busyPreset === preset.label;
            const isDisabled = Boolean(busyPreset) || finishing;

            return (
              <Pressable
                key={preset.id}
                accessibilityRole="button"
                accessibilityLabel={`Generar invitación para ${preset.label}`}
                accessibilityHint={preset.description}
                disabled={isDisabled}
                onPress={() => {
                  void handleGenerate(preset);
                }}
                style={({ pressed }) => [
                  {
                    transform: [{ scale: pressed && !isDisabled ? 0.985 : 1 }],
                  },
                ]}
                className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm disabled:opacity-60"
              >
                <View className="flex-row items-start justify-between gap-3">
                  <View className="flex-1 flex-row items-start gap-3">
                    <View className="h-11 w-11 items-center justify-center rounded-2xl border border-teal-100 bg-teal-50">
                      <Icon size={22} color="#0f766e" />
                    </View>
                    <View className="flex-1 pr-1">
                      <Text className="text-base font-bold text-slate-900">{preset.label}</Text>
                      <Text className="mt-0.5 text-xs leading-relaxed text-slate-500">
                        {preset.description}
                      </Text>
                    </View>
                  </View>

                  <View className="items-end gap-2">
                    <View className="rounded-full border border-teal-200/80 bg-teal-50 px-2 py-0.5">
                      <Text className="text-[10px] font-bold uppercase tracking-wider text-teal-800">
                        {preset.badge}
                      </Text>
                    </View>

                    <View className="flex-row items-center gap-1.5 rounded-xl border border-teal-200/90 bg-teal-50/80 px-2.5 py-1.5">
                      {isBusy ? (
                        <ActivityIndicator size="small" color="#0f766e" />
                      ) : (
                        <>
                          <Share2 size={13} color="#0f766e" />
                          <Text className="text-xs font-semibold text-teal-800">Invitar</Text>
                        </>
                      )}
                    </View>
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* Generated Code Highlight Card */}
        {latestCode ? (
          <View className="rounded-3xl border-2 border-teal-600/30 bg-teal-50/50 p-4 shadow-sm">
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-2">
                <View className="h-6 w-6 items-center justify-center rounded-full bg-teal-700">
                  <Check size={13} color="#ffffff" strokeWidth={3} />
                </View>
                <Text className="text-xs font-bold uppercase tracking-wider text-teal-900">
                  Código generado
                </Text>
              </View>
              <View className="rounded-full bg-teal-100 px-2.5 py-0.5">
                <Text className="text-[11px] font-semibold text-teal-800">
                  Listo para compartir
                </Text>
              </View>
            </View>

            {/* Big Code display box */}
            <View className="mt-3 items-center justify-center rounded-2xl border border-teal-200 bg-white py-3 px-4 shadow-xs">
              <Text className="text-center font-mono text-3xl font-extrabold tracking-[0.25em] text-teal-950">
                {latestCode}
              </Text>
            </View>

            <Text className="mt-2 text-center text-xs text-teal-800">
              Compártelo por WhatsApp, mensaje o díctalo a la persona invitada.
            </Text>

            {/* Re-share Action Button */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Compartir código nuevamente"
              onPress={() => {
                void handleReshare();
              }}
              style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.985 : 1 }] }]}
              className="mt-3 flex-row items-center justify-center gap-2 rounded-xl bg-teal-700 py-2.5 px-4"
            >
              <Share2 size={14} color="#ffffff" />
              <Text className="text-xs font-bold text-white">Reenviar o compartir de nuevo</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Tablet note card */}
        <View className="flex-row items-start gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
          <View className="h-10 w-10 items-center justify-center rounded-2xl border border-teal-100 bg-teal-50">
            <Tablet size={20} color="#0f766e" />
          </View>
          <View className="flex-1">
            <Text className="text-sm font-bold text-slate-900">
              ¿Y la tablet o pantalla de {elderlyName}?
            </Text>
            <Text className="mt-1 text-xs leading-relaxed text-slate-500">
              Podrás vincular el dispositivo del adulto mayor más adelante desde los ajustes del
              círculo. Ese proceso se configura por separado.
            </Text>
          </View>
        </View>

        {/* Helpful Context Micro-copy */}
        <View className="flex-row items-start gap-2.5 rounded-2xl border border-teal-100/80 bg-teal-50/60 p-3.5">
          <Info size={16} color="#0f766e" style={{ marginTop: 1 }} />
          <Text className="flex-1 text-xs leading-relaxed text-teal-900">
            Las invitaciones son opcionales. Puedes acceder ahora al panel y gestionar nuevas
            invitaciones o permisos en cualquier momento.
          </Text>
        </View>

        {/* Error Banner */}
        {error && (
          <View className="flex-row items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5">
            <AlertCircle size={18} color="#e11d48" />
            <Text className="flex-1 text-sm font-medium text-rose-700">{error}</Text>
          </View>
        )}
      </View>
    </OnboardingScreenShell>
  );
}
