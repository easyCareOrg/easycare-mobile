import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  type TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link } from 'expo-router';
import { Check, Lock, Mail, User } from 'lucide-react-native';
import { isApiError } from '@/api';
import { useAuth } from '@/auth/AuthContext';
import {
  AuthBrandHeader,
  AuthDivider,
  AuthErrorBanner,
  AuthGoogleButton,
  PasswordVisibilityButton,
} from '@/components/auth/AuthChrome';
import { Button, Input } from '@/components/ds';
import { ColdStartNotice } from '@/components/ui/ColdStartNotice';
import { iconStrokes, useRoleTheme } from '@/theme';

const MIN_PASSWORD_LENGTH = 8;

export default function RegisterScreen() {
  const { register, loginWithGoogle } = useAuth();
  const theme = useRoleTheme();

  const lastNameRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const confirmPasswordRef = useRef<TextInput>(null);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  const busy = submitting || googleSubmitting;
  const passwordMeetsLength = password.length >= MIN_PASSWORD_LENGTH;
  const passwordsMatch = confirmPassword.length > 0 && confirmPassword === password;
  const confirmPasswordError =
    confirmPassword.length > 0 && confirmPassword !== password
      ? 'Las contraseñas no coinciden'
      : null;

  const canSubmit =
    firstName.trim().length > 0 &&
    lastName.trim().length > 0 &&
    email.trim().length > 0 &&
    passwordMeetsLength &&
    passwordsMatch;

  async function handleSubmit() {
    if (!canSubmit) {
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      await register({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        password,
      });
    } catch (err) {
      setError(isApiError(err) ? err.message : 'No se pudo registrar');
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

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} className="flex-1 bg-surface">
      <KeyboardAvoidingView
        className="flex-1 bg-surface"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerClassName="w-full max-w-lg flex-grow self-center justify-center gap-5 px-5 py-6"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <AuthBrandHeader
            title="Crear cuenta"
            subtitle="Regístrate en easyCare. Eliges cómo empezar en el siguiente paso."
          />

          <View className="gap-4 rounded-card bg-surface p-5">
            <Input
              label="Nombre"
              leftIcon={
                <User size={18} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />
              }
              autoComplete="given-name"
              textContentType="givenName"
              returnKeyType="next"
              editable={!busy}
              placeholder="Ana"
              value={firstName}
              onChangeText={setFirstName}
              onSubmitEditing={() => lastNameRef.current?.focus()}
            />

            <Input
              inputRef={lastNameRef}
              label="Apellido"
              leftIcon={
                <User size={18} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />
              }
              autoComplete="family-name"
              textContentType="familyName"
              returnKeyType="next"
              editable={!busy}
              placeholder="García"
              value={lastName}
              onChangeText={setLastName}
              onSubmitEditing={() => emailRef.current?.focus()}
            />

            <Input
              inputRef={emailRef}
              label="Email"
              leftIcon={
                <Mail size={18} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />
              }
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              keyboardType="email-address"
              returnKeyType="next"
              editable={!busy}
              placeholder="tu@email.com"
              value={email}
              onChangeText={setEmail}
              onSubmitEditing={() => passwordRef.current?.focus()}
            />

            <View className="gap-1.5">
              <Input
                inputRef={passwordRef}
                label="Contraseña"
                leftIcon={
                  <Lock size={18} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />
                }
                rightAccessory={
                  <PasswordVisibilityButton
                    visible={showPassword}
                    disabled={busy}
                    onToggle={() => setShowPassword((prev) => !prev)}
                  />
                }
                secureTextEntry={!showPassword}
                autoComplete="new-password"
                textContentType="newPassword"
                returnKeyType="next"
                editable={!busy}
                placeholder="Mínimo 8 caracteres"
                value={password}
                onChangeText={setPassword}
                onSubmitEditing={() => confirmPasswordRef.current?.focus()}
              />

              <View className="flex-row items-center gap-1.5 px-0.5">
                {passwordMeetsLength ? (
                  <Check size={14} color={theme.status.success} strokeWidth={2.2} />
                ) : null}
                <Text
                  className={
                    passwordMeetsLength
                      ? 'font-sans-medium text-[12px] text-green-700'
                      : 'font-sans text-[12px] text-ink-muted'
                  }
                >
                  {passwordMeetsLength
                    ? 'Contraseña válida (8 o más caracteres)'
                    : `Mínimo ${MIN_PASSWORD_LENGTH} caracteres (${password.length}/${MIN_PASSWORD_LENGTH})`}
                </Text>
              </View>
            </View>

            <View className="gap-1.5">
              <Input
                inputRef={confirmPasswordRef}
                label="Confirmar contraseña"
                leftIcon={
                  <Lock size={18} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />
                }
                rightAccessory={
                  <PasswordVisibilityButton
                    visible={showConfirmPassword}
                    disabled={busy}
                    onToggle={() => setShowConfirmPassword((prev) => !prev)}
                  />
                }
                secureTextEntry={!showConfirmPassword}
                autoComplete="new-password"
                textContentType="newPassword"
                returnKeyType="done"
                editable={!busy}
                placeholder="Repite tu contraseña"
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                error={confirmPasswordError}
                onSubmitEditing={() => {
                  if (!busy && canSubmit) {
                    void handleSubmit();
                  }
                }}
              />

              {passwordsMatch && passwordMeetsLength ? (
                <View className="flex-row items-center gap-1.5 px-0.5">
                  <Check size={14} color={theme.status.success} strokeWidth={2.2} />
                  <Text className="font-sans-medium text-[12px] text-green-700">
                    Las contraseñas coinciden
                  </Text>
                </View>
              ) : null}
            </View>

            {error ? <AuthErrorBanner message={error} /> : null}

            <ColdStartNotice activeAction={busy} />

            <Button
              variant="primary"
              size="lg"
              fullWidth
              label="Registrarme"
              loading={submitting}
              disabled={busy || !canSubmit}
              className="mt-1"
              onPress={() => {
                void handleSubmit();
              }}
            />

            <AuthDivider />

            <AuthGoogleButton
              loading={googleSubmitting}
              disabled={busy}
              onPress={() => {
                void handleGoogle();
              }}
            />
          </View>

          <View className="flex-row flex-wrap items-center justify-center gap-1 pt-1">
            <Text className="font-sans text-[14px] text-ink-muted">¿Ya tienes cuenta?</Text>
            <Link href="/login" asChild>
              <Pressable
                accessibilityRole="link"
                hitSlop={8}
                className="px-1 py-1.5 active:opacity-70"
              >
                <Text className="font-sans-semibold text-[14px] text-brand-dark">
                  Inicia sesión
                </Text>
              </Pressable>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
