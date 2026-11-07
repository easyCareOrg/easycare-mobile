import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, type Href } from 'expo-router';
import {
  AlertCircle,
  ArrowRight,
  Check,
  HeartHandshake,
  Info,
  ShieldCheck,
  UserCheck,
} from 'lucide-react-native';
import { OnboardingHeader } from '@/components/onboarding';
import { createCircle, isApiError } from '@/api';
import { useAuth } from '@/auth/AuthContext';
import { authUserFromAuthResponse, useOnboardingWizard } from '@/context/OnboardingWizardContext';

export default function MyRoleScreen() {
  const router = useRouter();
  const { updateAuthenticatedUser } = useAuth();
  const { draft, setPendingCircle } = useOnboardingWizard();
  const [alsoCaregiver, setAlsoCaregiver] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const personName = draft.firstName?.trim() || null;

  async function handleCreateCircle() {
    if (!draft.firstName || !draft.lastName) {
      setError('Faltan los datos básicos del adulto mayor.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const response = await createCircle({
        firstName: draft.firstName,
        lastName: draft.lastName,
        birthDate: draft.birthDate,
        bloodType: draft.bloodType,
        allergies: draft.allergies,
        alsoCaregiver,
      });

      setPendingCircle(response);

      // Keep RootNavigator in onboarding: persist tokens/role but force onboardingComplete=false.
      await updateAuthenticatedUser(
        authUserFromAuthResponse(response.auth, { onboardingComplete: false }),
        {
          accessToken: response.auth.accessToken,
          refreshToken: response.auth.refreshToken ?? null,
        },
      );

      router.push('/invite-circle' as Href);
    } catch (err) {
      setError(isApiError(err) ? err.message : 'No se pudo crear el círculo de cuidado.');
    } finally {
      setSubmitting(false);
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
            step={3}
            totalSteps={4}
            backDisabled={submitting}
            icon={UserCheck}
            title="Tu rol en el círculo"
            subtitle={
              personName
                ? `Como creador del círculo, liderarás la coordinación del cuidado de ${personName}.`
                : 'Como creador del círculo, liderarás la coordinación y asistencia diaria.'
            }
          />

          {/* Main Content Cards */}
          <View className="my-auto w-full gap-3.5">
            {/* Primary Role Card: Coordinador Familiar */}
            <View className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <View className="flex-row items-center justify-between">
                <View className="flex-1 flex-row items-center gap-3 pr-2">
                  <View className="h-11 w-11 items-center justify-center rounded-2xl border border-teal-100 bg-teal-50">
                    <ShieldCheck size={22} color="#0f766e" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-base font-bold text-slate-900">Coordinador Familiar</Text>
                    <Text className="text-xs font-semibold text-teal-700">
                      Rol principal del creador
                    </Text>
                  </View>
                </View>
                <View className="rounded-full border border-teal-200/80 bg-teal-50 px-2.5 py-1">
                  <Text className="text-[11px] font-bold text-teal-800">Asignado</Text>
                </View>
              </View>

              <Text className="mt-2.5 text-sm leading-relaxed text-slate-600">
                {personName
                  ? `Supervisarás la asistencia de ${personName}, gestionarás las pautas médicas y coordinarás al equipo.`
                  : 'Supervisarás toda la asistencia, gestionarás las pautas médicas y coordinarás al equipo de cuidado.'}
              </Text>

              {/* Capabilities chips */}
              <View className="mt-3.5 flex-row flex-wrap gap-1.5 border-t border-slate-100 pt-3">
                <View className="flex-row items-center gap-1.5 rounded-xl border border-teal-100 bg-teal-50/70 px-2.5 py-1.5">
                  <Check size={12} color="#0f766e" strokeWidth={2.5} />
                  <Text className="text-xs font-medium text-teal-900">Pautas y rutinas</Text>
                </View>
                <View className="flex-row items-center gap-1.5 rounded-xl border border-teal-100 bg-teal-50/70 px-2.5 py-1.5">
                  <Check size={12} color="#0f766e" strokeWidth={2.5} />
                  <Text className="text-xs font-medium text-teal-900">Invitar cuidadores</Text>
                </View>
                <View className="flex-row items-center gap-1.5 rounded-xl border border-teal-100 bg-teal-50/70 px-2.5 py-1.5">
                  <Check size={12} color="#0f766e" strokeWidth={2.5} />
                  <Text className="text-xs font-medium text-teal-900">Avisos de emergencia</Text>
                </View>
              </View>
            </View>

            {/* Interactive Toggle Card: Cuidador presencial */}
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: alsoCaregiver }}
              accessibilityLabel="¿También realizas turnos de cuidado presencial?"
              onPress={() => setAlsoCaregiver((prev) => !prev)}
              style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.985 : 1 }] }]}
              className={`rounded-3xl border-2 bg-white p-5 shadow-sm transition-colors ${
                alsoCaregiver
                  ? 'border-teal-700 shadow-teal-700/10'
                  : 'border-slate-200 active:bg-slate-50/60'
              }`}
            >
              <View className="flex-row items-start justify-between gap-3">
                <View className="flex-1 flex-row items-start gap-3">
                  <View
                    className={`h-11 w-11 items-center justify-center rounded-2xl border transition-colors ${
                      alsoCaregiver ? 'border-teal-200 bg-teal-50' : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <HeartHandshake size={22} color={alsoCaregiver ? '#0f766e' : '#64748b'} />
                  </View>
                  <View className="flex-1 pr-1">
                    <Text className="text-base font-bold text-slate-900">
                      ¿También cuidas en persona?
                    </Text>
                    <Text className="mt-1 text-sm leading-relaxed text-slate-500">
                      {personName
                        ? `Actívalo si vas a acudir presencialmente a asistir a ${personName} y registrar tareas diarias.`
                        : 'Actívalo si vas a acudir presencialmente a asistir y registrar tareas diarias.'}
                    </Text>
                  </View>
                </View>

                <View className="items-end gap-1.5">
                  <View
                    className={`rounded-full border px-2 py-0.5 ${
                      alsoCaregiver ? 'border-teal-200 bg-teal-50' : 'border-slate-200 bg-slate-100'
                    }`}
                  >
                    <Text
                      className={`text-[10px] font-bold uppercase tracking-wider ${
                        alsoCaregiver ? 'text-teal-800' : 'text-slate-500'
                      }`}
                    >
                      {alsoCaregiver ? 'Activo' : 'Opcional'}
                    </Text>
                  </View>
                  <View pointerEvents="none">
                    <Switch
                      value={alsoCaregiver}
                      trackColor={{ false: '#cbd5e1', true: '#0f766e' }}
                      thumbColor={alsoCaregiver ? '#ffffff' : '#f8fafc'}
                      ios_backgroundColor="#cbd5e1"
                    />
                  </View>
                </View>
              </View>

              {/* Persistent feature chips - zero height shift */}
              <View className="mt-3.5 flex-row flex-wrap gap-1.5 border-t border-slate-100 pt-3">
                <View
                  className={`flex-row items-center gap-1.5 rounded-xl border px-2.5 py-1.5 ${
                    alsoCaregiver ? 'border-teal-200 bg-teal-50' : 'border-slate-200 bg-slate-50/70'
                  }`}
                >
                  <Check
                    size={12}
                    color={alsoCaregiver ? '#0f766e' : '#94a3b8'}
                    strokeWidth={2.5}
                  />
                  <Text
                    className={`text-xs font-medium ${
                      alsoCaregiver ? 'font-semibold text-teal-900' : 'text-slate-600'
                    }`}
                  >
                    Registro de turnos
                  </Text>
                </View>

                <View
                  className={`flex-row items-center gap-1.5 rounded-xl border px-2.5 py-1.5 ${
                    alsoCaregiver ? 'border-teal-200 bg-teal-50' : 'border-slate-200 bg-slate-50/70'
                  }`}
                >
                  <Check
                    size={12}
                    color={alsoCaregiver ? '#0f766e' : '#94a3b8'}
                    strokeWidth={2.5}
                  />
                  <Text
                    className={`text-xs font-medium ${
                      alsoCaregiver ? 'font-semibold text-teal-900' : 'text-slate-600'
                    }`}
                  >
                    Bitácora operativa diaria
                  </Text>
                </View>

                <View
                  className={`flex-row items-center gap-1.5 rounded-xl border px-2.5 py-1.5 ${
                    alsoCaregiver ? 'border-teal-200 bg-teal-50' : 'border-slate-200 bg-slate-50/70'
                  }`}
                >
                  <Check
                    size={12}
                    color={alsoCaregiver ? '#0f766e' : '#94a3b8'}
                    strokeWidth={2.5}
                  />
                  <Text
                    className={`text-xs font-medium ${
                      alsoCaregiver ? 'font-semibold text-teal-900' : 'text-slate-600'
                    }`}
                  >
                    Check de medicación
                  </Text>
                </View>
              </View>
            </Pressable>

            {/* Helpful Context Micro-copy */}
            <View className="flex-row items-start gap-2.5 rounded-2xl border border-teal-100/80 bg-teal-50/60 p-3.5">
              <Info size={16} color="#0f766e" style={{ marginTop: 1 }} />
              <Text className="flex-1 text-xs leading-relaxed text-teal-900">
                En el siguiente paso podrás invitar a otros familiares o cuidadores profesionales.
                Siempre podrás reajustar los roles desde los ajustes del círculo.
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

          {/* Bottom Actions */}
          <View className="mt-4 gap-3 pt-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Crear Círculo de Cuidado"
              disabled={submitting}
              onPress={() => {
                void handleCreateCircle();
              }}
              style={({ pressed }) => [
                { transform: [{ scale: pressed && !submitting ? 0.985 : 1 }] },
              ]}
              className="flex-row items-center justify-between rounded-2xl bg-teal-700 px-5 py-3.5 shadow-sm shadow-teal-700/25 active:bg-teal-800 disabled:opacity-60"
            >
              <View>
                <Text className="text-base font-bold text-white">
                  {submitting ? 'Creando círculo…' : 'Crear Círculo de Cuidado'}
                </Text>
                <Text className="text-xs text-teal-100/90">
                  {submitting
                    ? 'Guardando configuración'
                    : alsoCaregiver
                      ? 'Coordinador + Cuidador · Siguiente: Invitar'
                      : 'Coordinador Familiar · Siguiente: Invitar'}
                </Text>
              </View>
              <View className="h-8 w-8 items-center justify-center rounded-full bg-white/20">
                {submitting ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <ArrowRight size={16} color="#ffffff" strokeWidth={2.5} />
                )}
              </View>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Volver al paso anterior"
              disabled={submitting}
              onPress={() => router.back()}
              style={({ pressed }) => [
                { transform: [{ scale: pressed && !submitting ? 0.985 : 1 }] },
              ]}
              className="flex-row items-center justify-center rounded-2xl border border-slate-200 bg-white py-3 active:bg-slate-100 disabled:opacity-50"
            >
              <Text className="text-sm font-semibold text-slate-600">Volver</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
