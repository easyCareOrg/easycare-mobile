import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { AlertCircle, ArrowRight, Check, HelpCircle, Info, KeyRound, X } from 'lucide-react-native';
import {
  goBackInOnboarding,
  OnboardingHeader,
  OnboardingScreenShell,
} from '@/components/onboarding';
import { acceptInvitation, isApiError } from '@/api';
import { useAuth } from '@/auth/AuthContext';
import { useActiveElderly } from '@/context/ActiveElderlyContext';
import { authUserFromAuthResponse } from '@/context/OnboardingWizardContext';
import { syncDatabase } from '@/database/sync';

const CODE_LENGTH = 6;

export default function JoinCircleScreen() {
  const router = useRouter();
  const { updateAuthenticatedUser } = useAuth();
  const { setActiveElderlyId } = useActiveElderly();

  const [code, setCode] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputRef = useRef<TextInput>(null);
  const inFlightRef = useRef(false);

  function handleCodeChange(value: string) {
    const sanitized = value
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .slice(0, CODE_LENGTH);
    setCode(sanitized);
    if (error) {
      setError(null);
    }
  }

  async function handleJoin() {
    const normalized = code.trim().toUpperCase();
    if (normalized.length < CODE_LENGTH) {
      setError('Introduce el código completo de 6 caracteres.');
      inputRef.current?.focus();
      return;
    }
    if (inFlightRef.current) {
      return;
    }

    setError(null);
    inFlightRef.current = true;
    setSubmitting(true);
    try {
      const response = await acceptInvitation({ code: normalized });
      // Flip auth first so RootNavigator can leave onboarding even if sync is slow/fails.
      await updateAuthenticatedUser(authUserFromAuthResponse(response.auth), {
        accessToken: response.auth.accessToken,
        refreshToken: response.auth.refreshToken ?? null,
      });
      setActiveElderlyId(response.elderlyId);
      try {
        await syncDatabase();
      } catch (syncErr) {
        console.warn('[onboarding] Sync after join failed; background sync will retry', syncErr);
      }
    } catch (err) {
      setError(isApiError(err) ? err.message : 'No se pudo unir al círculo. Revisa el código.');
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  }

  const isComplete = code.length === CODE_LENGTH;
  const slots = Array.from({ length: CODE_LENGTH }, (_, i) => code[i] ?? '');

  return (
    <OnboardingScreenShell
      keyboardAvoiding
      header={
        <OnboardingHeader
          badge="Invitación"
          backDisabled={submitting}
          icon={KeyRound}
          title="Unirme con código"
          subtitle="Introduce el código de 6 caracteres facilitado por el coordinador familiar para integrarte en su círculo de cuidado."
        />
      }
      footer={
        <View className="gap-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Unirme al círculo de cuidado"
            disabled={!isComplete || submitting}
            onPress={() => {
              void handleJoin();
            }}
            style={({ pressed }) => [
              {
                transform: [{ scale: pressed && isComplete && !submitting ? 0.985 : 1 }],
              },
            ]}
            className="flex-row items-center justify-between rounded-2xl bg-teal-700 px-5 py-3.5 shadow-sm shadow-teal-700/25 disabled:opacity-50"
          >
            <View>
              <Text className="text-base font-bold text-white">
                {submitting ? 'Verificando código…' : 'Unirme al círculo'}
              </Text>
              <Text className="text-xs text-teal-100/90">
                {submitting
                  ? 'Sincronizando base de datos local'
                  : isComplete
                    ? 'Código listo · Pulsa para unirte'
                    : 'Introduce el código de 6 caracteres'}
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
            accessibilityLabel="Volver al menú anterior"
            disabled={submitting}
            onPress={() => goBackInOnboarding(router)}
            style={({ pressed }) => [
              { transform: [{ scale: pressed && !submitting ? 0.985 : 1 }] },
            ]}
            className="flex-row items-center justify-center rounded-2xl border border-slate-200 bg-white py-3 disabled:opacity-50"
          >
            <Text className="text-sm font-semibold text-slate-600">Volver</Text>
          </Pressable>
        </View>
      }
    >
      <View className="w-full gap-3.5">
        <View className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <View className="mb-3 flex-row items-center justify-between">
            <Text className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Código de acceso <Text className="text-teal-700">*</Text>
            </Text>
            {isComplete ? (
              <View className="flex-row items-center gap-1 rounded-full border border-teal-200/80 bg-teal-50 px-2.5 py-0.5">
                <Check size={12} color="#0f766e" strokeWidth={2.5} />
                <Text className="text-[11px] font-bold text-teal-800">Completo</Text>
              </View>
            ) : (
              <View className="rounded-full bg-slate-100 px-2.5 py-0.5">
                <Text className="text-[11px] font-medium text-slate-500">
                  {code.length} de {CODE_LENGTH} caracteres
                </Text>
              </View>
            )}
          </View>

          {/* Interactive 6-Cell Code Display with Accessible Overlay Input */}
          <Pressable
            accessibilityRole="none"
            accessibilityLabel="Campo de código de invitación de 6 caracteres"
            onPress={() => inputRef.current?.focus()}
            className="relative w-full"
          >
            <View className="flex-row items-center justify-between gap-2">
              {slots.map((char, index) => {
                const isSlotActive = isFocused && index === code.length;
                const hasChar = Boolean(char);

                let cellStyle = 'border-slate-200 bg-slate-50';
                if (isSlotActive) {
                  cellStyle = 'border-2 border-teal-700 bg-teal-50';
                } else if (hasChar) {
                  cellStyle = 'border-teal-700 bg-white';
                }

                return (
                  <View
                    key={index}
                    className={`h-14 flex-1 items-center justify-center rounded-2xl border ${cellStyle}`}
                  >
                    {hasChar ? (
                      <Text className="font-mono text-2xl font-black text-slate-900">{char}</Text>
                    ) : isSlotActive ? (
                      <Text className="text-xl font-bold text-teal-700">|</Text>
                    ) : (
                      <Text className="text-base font-bold text-slate-300">·</Text>
                    )}
                  </View>
                );
              })}
            </View>

            {/* Accessible overlay TextInput */}
            <TextInput
              ref={inputRef}
              value={code}
              onChangeText={handleCodeChange}
              maxLength={CODE_LENGTH}
              autoCapitalize="characters"
              autoCorrect={false}
              keyboardType="default"
              returnKeyType="go"
              editable={!submitting}
              onSubmitEditing={() => {
                if (isComplete && !submitting) {
                  void handleJoin();
                }
              }}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                opacity: 0,
              }}
            />
          </Pressable>

          {/* Sub-label and Clear Button */}
          <View className="mt-3 flex-row items-center justify-between">
            <Text className="text-[11px] text-slate-400">
              No distingue mayúsculas o minúsculas.
            </Text>
            {code.length > 0 && !submitting && (
              <Pressable
                onPress={() => {
                  setCode('');
                  setError(null);
                  inputRef.current?.focus();
                }}
                hitSlop={8}
                className="flex-row items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-1"
              >
                <X size={12} color="#475569" />
                <Text className="text-xs font-medium text-slate-600">Borrar</Text>
              </Pressable>
            )}
          </View>
        </View>

        {/* Informative Card: Where to find the code */}
        <View className="flex-row items-start gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
          <View className="h-10 w-10 items-center justify-center rounded-2xl border border-teal-100 bg-teal-50">
            <HelpCircle size={20} color="#0f766e" />
          </View>
          <View className="flex-1">
            <Text className="text-sm font-bold text-slate-900">¿Dónde encuentro este código?</Text>
            <Text className="mt-1 text-xs leading-relaxed text-slate-500">
              El coordinador familiar puede crearlo desde la app en «Invitar al círculo» y
              compartírtelo por WhatsApp, mensaje o en persona.
            </Text>
          </View>
        </View>

        {/* Waiting Room Secondary Card */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ir a la sala de espera si no tienes código"
          disabled={submitting}
          onPress={() => router.push('/waiting-room' as Href)}
          style={({ pressed }) => [{ transform: [{ scale: pressed && !submitting ? 0.985 : 1 }] }]}
          className="flex-row items-center justify-between rounded-3xl border border-slate-200 bg-white p-4 shadow-sm disabled:opacity-50"
        >
          <View className="flex-1 pr-3">
            <Text className="text-sm font-bold text-slate-900">
              ¿Todavía no tienes un código de invitación?
            </Text>
            <Text className="mt-0.5 text-xs leading-relaxed text-slate-500">
              Accede a la sala de espera para verificar tu perfil hasta recibir la invitación.
            </Text>
          </View>
          <View className="h-8 w-8 items-center justify-center rounded-xl border border-teal-200/80 bg-teal-50">
            <ArrowRight size={15} color="#0f766e" />
          </View>
        </Pressable>

        {/* Helpful Context Micro-copy */}
        <View className="flex-row items-start gap-2.5 rounded-2xl border border-teal-100/80 bg-teal-50/60 p-3.5">
          <Info size={16} color="#0f766e" style={{ marginTop: 1 }} />
          <Text className="flex-1 text-xs leading-relaxed text-teal-900">
            Al introducir el código te vincularás con el rol de esa invitación (cuidador, familiar o
            adulto mayor) y accederás a lo previsto en ese círculo de cuidado.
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
