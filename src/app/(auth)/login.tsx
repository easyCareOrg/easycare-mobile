import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Link } from 'expo-router';
import { isApiError } from '@/api';
import { useAuth } from '@/auth/AuthContext';

export default function LoginScreen() {
  const { login, message, phase, logout } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-slate-100"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View className="flex-1 justify-center px-6">
        <Text className="text-3xl font-bold text-blue-600">Kedeia</Text>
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
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-base text-slate-900"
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
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-base text-slate-900"
              secureTextEntry
              autoComplete="password"
              placeholder="••••••••"
              placeholderTextColor="#94a3b8"
              value={password}
              onChangeText={setPassword}
            />
          </View>

          {error ? <Text className="text-sm text-rose-600">{error}</Text> : null}

          <Pressable
            className="mt-2 items-center rounded-xl bg-blue-600 py-3.5 active:bg-blue-700 disabled:opacity-60"
            disabled={submitting || (!email && !password)}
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

          {/* Botones de desarrollo rápidos */}
          <View className="mt-4 gap-2">
            <Text className="text-center text-xs text-slate-400">Accesos rápidos (Desarrollo)</Text>
            <Pressable
              className="items-center rounded-xl bg-slate-200 py-3 active:bg-slate-300"
              onPress={() => {
                void handleSubmit('carlos.care@kedeia.com', 'password123');
              }}
            >
              <Text className="text-sm font-semibold text-slate-700">Entrar como Cuidador</Text>
            </Pressable>
            <Pressable
              className="items-center rounded-xl bg-slate-200 py-3 active:bg-slate-300"
              onPress={() => {
                void handleSubmit('ana.coord@kedeia.com', 'password123');
              }}
            >
              <Text className="text-sm font-semibold text-slate-700">Entrar como Responsable</Text>
            </Pressable>
          </View>
        </View>

        <View className="mt-6 flex-row justify-center">
          <Text className="text-slate-500">¿No tienes cuenta? </Text>
          <Link href="/register">
            <Text className="font-semibold text-blue-600">Regístrate</Text>
          </Link>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
