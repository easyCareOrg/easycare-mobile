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
import { useTranslation } from 'react-i18next';
import { ArrowRight, Lock, LogOut, Mail, User, Wrench } from 'lucide-react-native';
import { isApiError } from '@/api';
import { useAuth } from '@/auth/AuthContext';
import {
  AuthBackButton,
  AuthBrandHeader,
  AuthDivider,
  AuthErrorBanner,
  AuthGoogleButton,
  PasswordVisibilityButton,
} from '@/components/auth/AuthChrome';
import {
  AccordionCard,
  Button,
  Card,
  CareCircleIcon,
  CaregiverHandIcon,
  Input,
  NoticeBanner,
} from '@/components/ds';
import { ColdStartNotice } from '@/components/ui/ColdStartNotice';
import { env } from '@/config/env';
import { iconSizes, iconStrokes, palette, useRoleTheme } from '@/theme';

/** Optional local dev quick-access credentials (configured via local .env only). */
const DEV_CAREGIVER_EMAIL = process.env.EXPO_PUBLIC_DEV_CAREGIVER_EMAIL?.trim() || '';
const DEV_CAREGIVER_PASSWORD = process.env.EXPO_PUBLIC_DEV_CAREGIVER_PASSWORD || '';
const DEV_COORDINATOR_EMAIL = process.env.EXPO_PUBLIC_DEV_COORDINATOR_EMAIL?.trim() || '';
const DEV_COORDINATOR_PASSWORD = process.env.EXPO_PUBLIC_DEV_COORDINATOR_PASSWORD || '';
const DEV_ELDERLY_EMAIL = process.env.EXPO_PUBLIC_DEV_ELDERLY_EMAIL?.trim() || '';
const DEV_ELDERLY_PASSWORD = process.env.EXPO_PUBLIC_DEV_ELDERLY_PASSWORD || '';

export default function LoginScreen() {
  const { t } = useTranslation('auth');
  const { login, loginWithGoogle, message, phase, logout } = useAuth();
  const theme = useRoleTheme();
  const passwordRef = useRef<TextInput>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
      setError(isApiError(err) ? err.message : t('login.failed'));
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
        isApiError(err) ? err.message : err instanceof Error ? err.message : t('google.failed'),
      );
    } finally {
      setGoogleSubmitting(false);
    }
  }

  const busy = submitting || googleSubmitting;
  const canSubmit = Boolean(email || password);
  const hasDevCaregiver = Boolean(DEV_CAREGIVER_EMAIL && DEV_CAREGIVER_PASSWORD);
  const hasDevCoordinator = Boolean(DEV_COORDINATOR_EMAIL && DEV_COORDINATOR_PASSWORD);
  const showElderlyQuickAccess =
    env.isDev &&
    phase !== 'reauthRequired' &&
    env.isLocalBackend &&
    Boolean(DEV_ELDERLY_EMAIL && DEV_ELDERLY_PASSWORD);
  const showDevQuickAccess =
    env.isDev && (hasDevCaregiver || hasDevCoordinator || showElderlyQuickAccess);

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} className="flex-1 bg-surface">
      <KeyboardAvoidingView
        className="flex-1 bg-surface"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {phase !== 'reauthRequired' ? (
          <View className="w-full max-w-lg self-center px-5 pt-2">
            <AuthBackButton />
          </View>
        ) : null}

        <ScrollView
          contentContainerClassName="w-full max-w-lg flex-grow self-center justify-center gap-5 px-5 py-6"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <AuthBrandHeader title="easyCare" subtitle={t('login.subtitle')} />

          {message || phase === 'reauthRequired' ? (
            <Card variant="muted" className="gap-3">
              {message ? (
                <View accessibilityLiveRegion="polite">
                  <NoticeBanner message={message} />
                </View>
              ) : null}

              {phase === 'reauthRequired' ? (
                <Button
                  variant="danger"
                  size="sm"
                  fullWidth
                  disabled={busy}
                  label={t('login.logoutAndWipe')}
                  leftIcon={
                    <LogOut
                      size={iconSizes.sm}
                      color={theme.status.danger}
                      strokeWidth={iconStrokes.regular}
                    />
                  }
                  textClassName="shrink text-center"
                  onPress={() => void logout()}
                />
              ) : null}
            </Card>
          ) : null}

          <View className="gap-4 rounded-card bg-surface p-5">
            <Input
              label={t('fields.email')}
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
              placeholder={t('fields.emailPlaceholder')}
              value={email}
              onChangeText={setEmail}
              onSubmitEditing={() => passwordRef.current?.focus()}
            />

            <Input
              inputRef={passwordRef}
              label={t('fields.password')}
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
              autoComplete="password"
              textContentType="password"
              returnKeyType="done"
              editable={!busy}
              placeholder="••••••••"
              value={password}
              onChangeText={setPassword}
              onSubmitEditing={() => {
                if (!busy && canSubmit) {
                  void handleSubmit();
                }
              }}
            />

            {error ? <AuthErrorBanner message={error} /> : null}

            <ColdStartNotice activeAction={busy} />

            <Button
              variant="primary"
              size="lg"
              fullWidth
              label={t('login.submit')}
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

          {showDevQuickAccess ? (
            <AccordionCard
              title={t('login.devQuickAccess')}
              defaultExpanded={false}
              leading={
                <Wrench size={18} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
              }
            >
              {hasDevCaregiver ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('login.devAsCaregiver')}
                  disabled={busy}
                  onPress={() => {
                    void handleSubmit(DEV_CAREGIVER_EMAIL, DEV_CAREGIVER_PASSWORD);
                  }}
                  style={({ pressed }) => [
                    { transform: [{ scale: pressed && !busy ? 0.985 : 1 }] },
                  ]}
                  className="min-h-[46px] flex-row items-center justify-between gap-3 rounded-compact border border-caregiver-border bg-caregiver-soft px-3.5 py-2.5 disabled:opacity-50"
                >
                  <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
                    <CaregiverHandIcon size={18} color={palette.caregiver.dark} />
                    <Text className="flex-1 font-sans-medium text-[14px] text-caregiver-dark">
                      {t('login.devAsCaregiver')}
                    </Text>
                  </View>
                  <ArrowRight
                    size={iconSizes.sm}
                    color={palette.caregiver.dark}
                    strokeWidth={iconStrokes.regular}
                  />
                </Pressable>
              ) : null}

              {hasDevCoordinator ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('login.devAsCoordinator')}
                  disabled={busy}
                  onPress={() => {
                    void handleSubmit(DEV_COORDINATOR_EMAIL, DEV_COORDINATOR_PASSWORD);
                  }}
                  style={({ pressed }) => [
                    { transform: [{ scale: pressed && !busy ? 0.985 : 1 }] },
                  ]}
                  className="min-h-[46px] flex-row items-center justify-between gap-3 rounded-compact border border-coordinator-border bg-coordinator-soft px-3.5 py-2.5 disabled:opacity-50"
                >
                  <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
                    <CareCircleIcon size={18} color={palette.coordinator.dark} />
                    <Text className="flex-1 font-sans-medium text-[14px] text-coordinator-dark">
                      {t('login.devAsCoordinator')}
                    </Text>
                  </View>
                  <ArrowRight
                    size={iconSizes.sm}
                    color={palette.coordinator.dark}
                    strokeWidth={iconStrokes.regular}
                  />
                </Pressable>
              ) : null}

              {showElderlyQuickAccess ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('login.devAsElderly')}
                  disabled={busy}
                  onPress={() => {
                    void handleSubmit(DEV_ELDERLY_EMAIL, DEV_ELDERLY_PASSWORD);
                  }}
                  style={({ pressed }) => [
                    { transform: [{ scale: pressed && !busy ? 0.985 : 1 }] },
                  ]}
                  className="min-h-[46px] flex-row items-center justify-between gap-3 rounded-compact border border-brand-border/60 bg-card-gray px-3.5 py-2.5 disabled:opacity-50"
                >
                  <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
                    <User size={18} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
                    <Text className="flex-1 font-sans-medium text-[14px] text-ink">
                      {t('login.devAsElderly')}
                    </Text>
                  </View>
                  <ArrowRight
                    size={iconSizes.sm}
                    color={theme.neutral.ink}
                    strokeWidth={iconStrokes.regular}
                  />
                </Pressable>
              ) : null}
            </AccordionCard>
          ) : null}

          <View className="flex-row flex-wrap items-center justify-center gap-1 pt-1">
            <Text className="font-sans text-[14px] text-ink-muted">{t('login.noAccount')}</Text>
            <Link href="/register" replace asChild>
              <Pressable
                accessibilityRole="link"
                hitSlop={8}
                className="px-1 py-1.5 active:opacity-70"
              >
                <Text className="font-sans-semibold text-[14px] text-brand-dark">
                  {t('login.registerLink')}
                </Text>
              </Pressable>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
