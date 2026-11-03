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
import type { Role } from '@/api/types';
import { useAuth } from '@/auth/AuthContext';

const ROLES: { value: Role; label: string }[] = [
  { value: 'FAMILY_COORDINATOR', label: 'Coordinador familiar' },
  { value: 'CAREGIVER', label: 'Cuidador/a' },
];

export default function RegisterScreen() {
  const { register } = useAuth();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('CAREGIVER');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const canSubmit =
    firstName.trim().length > 0 &&
    lastName.trim().length > 0 &&
    email.trim().length > 0 &&
    password.length >= 8;

  async function handleSubmit() {
    setError(null);
    setSubmitting(true);

    try {
      await register({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        password,
        role,
      });
    } catch (err) {
      setError(isApiError(err) ? err.message : 'No se pudo registrar');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-slate-50"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerClassName="w-full max-w-lg flex-grow self-center justify-center px-5 py-6"
        keyboardShouldPersistTaps="handled"
      >
        <Text className="text-3xl font-bold text-teal-700">Crear cuenta</Text>
        <Text className="mt-2 text-base text-slate-500">Regístrate en Kedeia</Text>

        <View className="mt-8 gap-4">
          <View>
            <Text className="mb-2 text-sm font-medium text-slate-600">Nombre</Text>
            <TextInput
              className={ui.input}
              autoComplete="given-name"
              placeholder="Ana"
              placeholderTextColor="#94a3b8"
              value={firstName}
              onChangeText={setFirstName}
            />
          </View>

          <View>
            <Text className="mb-2 text-sm font-medium text-slate-600">Apellido</Text>
            <TextInput
              className={ui.input}
              autoComplete="family-name"
              placeholder="García"
              placeholderTextColor="#94a3b8"
              value={lastName}
              onChangeText={setLastName}
            />
          </View>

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
              autoComplete="new-password"
              placeholder="Mínimo 8 caracteres"
              placeholderTextColor="#94a3b8"
              value={password}
              onChangeText={setPassword}
            />
          </View>

          <View>
            <Text className="mb-2 text-sm font-medium text-slate-600">Rol</Text>
            <View className="flex-row gap-2">
              {ROLES.map((option) => {
                const selected = role === option.value;
                return (
                  <Pressable
                    key={option.value}
                    className={`flex-1 items-center rounded-xl border px-3 py-3 ${
                      selected ? 'border-teal-700 bg-teal-50' : 'border-slate-200 bg-white'
                    }`}
                    onPress={() => setRole(option.value)}
                  >
                    <Text
                      className={`text-center text-sm font-medium ${
                        selected ? 'text-teal-800' : 'text-slate-600'
                      }`}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {error ? <Text className="text-sm text-rose-600">{error}</Text> : null}

          <Pressable
            className={`mt-2 ${ui.primaryButton}`}
            disabled={submitting || !canSubmit}
            onPress={() => {
              void handleSubmit();
            }}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text className="text-base font-semibold text-white">Registrarme</Text>
            )}
          </Pressable>
        </View>

        <View className="mt-6 flex-row justify-center">
          <Text className="text-slate-500">¿Ya tienes cuenta? </Text>
          <Link href="/login">
            <Text className="font-semibold text-teal-700">Inicia sesión</Text>
          </Link>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
