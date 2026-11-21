import { ui } from '@/constants/theme';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Link } from 'expo-router';
import { isApiError } from '@/api';
import { useAuth } from '@/auth/AuthContext';
import { ColdStartNotice } from '@/components/ui/ColdStartNotice';
import { env } from '@/config/env';

/** Built-in local demo account (seeded by spring-boot:run against loopback Postgres). */
const DEV_ELDERLY_DEMO_EMAIL = 'adulto.mayor.demo@easycare.test';
const DEV_ELDERLY_DEMO_PASSWORD = 'EasyCareLocalDemo-AdultoMayor';

export default function LoginScreen() {
  const { login, loginWithGoogle, message, phase, logout } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  async function handleSubmit(overrideEmail?: string, overridePassword?: string) {
    setError(null);
    setSubmitting(true);

    try {
      await login({
        email: (overrideEmail || email).trim(),
        password: overridePassword || password,
      });
    } catch (err) {
      setError(isApiError(err) ? err.message : 'No se pudo iniciar sesión');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogle() {
    setError(null);
    setGoogleSubmitting(true);
    try {
      const signedIn = await loginWithGoogle();
      if (!signedIn) {
        return;
      }
    } catch (err) {
      setError(
        isApiError(err)
          ? err.message
          : err instanceof Error
            ? err.message
            : 'No se pudo iniciar sesión con Google',
      );
    } finally {
      setGoogleSubmitting(false);
    }
  }

  const busy = submitting || googleSubmitting;
  const showDevQuickAccess = env.isDev;
  const showElderlyQuickAccess =
    showDevQuickAccess && phase !== 'reauthRequired' && env.isLocalBackend;

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-slate-50"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerClassName="w-full max-w-lg flex-grow self-center justify-center px-5 py-6"
        keyboardShouldPersistTaps="handled"
      >
        <Text className="text-3xl font-bold text-teal-700">easyCare</Text>
        <Text className="mt-2 text-base text-slate-500">Inicia sesión para continuar</Text>
        {message ? (
          <Text className="mt-3 text-sm text-slate-600" accessibilityLiveRegion="polite">
            {message}
          </Text>
        ) : null}
        {phase === 'reauthRequired' ? (
          <Pressable accessibilityRole="button" className="mt-3 py-2" onPress={() => void logout()}>
            <Text className="text-sm font-semibold text-rose-700">
              Cerrar sesión y borrar datos locales
            </Text>
          </Pressable>
        ) : null}

        <View className="mt-8 gap-4">
          <View>
            <Text className="mb-2 text-sm font-medium text-slate-600">Email</Text>
            <TextInput
              className={ui.input}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              placeholder="tu@email.com"
              placeholderTextColor="#94a3b8"
              value={email}
              onChangeText={setEmail}
            />
          </View>

          <View>
            <Text className="mb-2 text-sm font-medium text-slate-600">Contraseña</Text>
            <TextInput
              className={ui.input}
              secureTextEntry
              autoComplete="password"
              placeholder="••••••••"
              placeholderTextColor="#94a3b8"
              value={password}
              onChangeText={setPassword}
            />
          </View>

          {error ? <Text className="text-sm text-rose-600">{error}</Text> : null}

          <ColdStartNotice activeAction={busy} />

          <Pressable
            className={`mt-2 ${ui.primaryButton}`}
            disabled={busy || (!email && !password)}
            onPress={() => {
              void handleSubmit();
            }}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text className="text-base font-semibold text-white">Entrar</Text>
            )}
          </Pressable>

          <View className="my-1 flex-row items-center gap-3">
            <View className="h-px flex-1 bg-slate-200" />
            <Text className="text-xs font-medium text-slate-400">o</Text>
            <View className="h-px flex-1 bg-slate-200" />
          </View>

          <Pressable
            className={ui.secondaryButton}
            disabled={busy}
            onPress={() => {
              void handleGoogle();
            }}
          >
            {googleSubmitting ? (
              <ActivityIndicator color="#0f766e" />
            ) : (
              <Text className="text-base font-semibold text-teal-800">Continuar con Google</Text>
            )}
          </Pressable>

          {showDevQuickAccess ? (
            <View className="mt-4 gap-2">
              <Text className="text-center text-xs text-slate-400">
                Accesos rápidos (Desarrollo)
              </Text>
              <Pressable
                accessibilityRole="button"
                className="items-center rounded-xl bg-slate-200 py-3 active:bg-slate-300"
                disabled={busy}
                onPress={() => {
                  void handleSubmit('carlos.care@easycare.com', 'password123');
                }}
              >
                <Text className="text-sm font-semibold text-slate-700">Entrar como Cuidador</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                className="items-center rounded-xl bg-slate-200 py-3 active:bg-slate-300"
                disabled={busy}
                onPress={() => {
                  void handleSubmit('ana.coord@easycare.com', 'password123');
                }}
              >
                <Text className="text-sm font-semibold text-slate-700">
                  Entrar como Responsable
                </Text>
              </Pressable>
              {showElderlyQuickAccess ? (
                <Pressable
                  accessibilityRole="button"
                  className="items-center rounded-xl bg-slate-200 py-3 active:bg-slate-300"
                  disabled={busy}
                  onPress={() => {
                    void handleSubmit(DEV_ELDERLY_DEMO_EMAIL, DEV_ELDERLY_DEMO_PASSWORD);
                  }}
                >
                  <Text className="text-sm font-semibold text-slate-700">
                    Entrar como Adulto mayor
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>

        <View className="mt-6 flex-row justify-center">
          <Text className="text-slate-500">¿No tienes cuenta? </Text>
          <Link href="/register">
            <Text className="font-semibold text-teal-700">Regístrate</Text>
          </Link>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
