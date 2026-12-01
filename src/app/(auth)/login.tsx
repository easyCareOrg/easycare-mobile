import { useId, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  type TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ArrowRight, LogOut } from 'lucide-react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { isApiError } from '@/api';
import { useAuth } from '@/auth/AuthContext';
import {
  AuthBackButton,
  AuthDivider,
  AuthErrorBanner,
  GoogleLogoIcon,
  PasswordVisibilityButton,
} from '@/components/auth/AuthChrome';
import {
  AppText,
  BrandLogo,
  BrandWordmark,
  Button,
  Card,
  Input,
  NoticeBanner,
} from '@/components/ds';
import { iconSizes, iconStrokes, palette, useRoleTheme } from '@/theme';

const FIELD_LABEL_CLASS = 'text-[16px] leading-[22px]';
const FIELD_BOX_CLASS = 'min-h-[56px]';

export default function LoginScreen() {
  const { t } = useTranslation('auth');
  const { login, loginWithGoogle, message, phase, logout } = useAuth();
  const theme = useRoleTheme();
  const passwordRef = useRef<TextInput>(null);
  const bgWashId = `login-bg-wash-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  async function handleSubmit() {
    setError(null);
    setSubmitting(true);

    try {
      await login({
        email: email.trim(),
        password,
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

  return (
    <View className="relative flex-1 bg-surface">
      {/* Soft white → light blue vertical wash */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id={bgWashId} x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor={palette.neutral.surface} stopOpacity="1" />
              <Stop offset="45%" stopColor={palette.brandAssets.welcomeWashMid} stopOpacity="1" />
              <Stop
                offset="100%"
                stopColor={palette.brandAssets.welcomeWashAccent}
                stopOpacity="0.3"
              />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${bgWashId})`} />
        </Svg>
      </View>

      <SafeAreaView edges={['top', 'bottom', 'left', 'right']} className="flex-1">
        <KeyboardAvoidingView
          className="flex-1"
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerClassName="w-full max-w-lg flex-grow self-center px-7 pb-8 pt-6"
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {phase !== 'reauthRequired' ? (
              <View className="-ml-2.5 mb-4">
                <AuthBackButton variant="icon" />
              </View>
            ) : null}

            {/* Brand row */}
            <View className="flex-row items-center gap-3">
              <BrandLogo size={56} variant="light" />
              <BrandWordmark size={28} />
            </View>

            <AppText variant="title" tone="ink" accessibilityRole="header" className="mt-9">
              {t('login.title')}
            </AppText>

            {message || phase === 'reauthRequired' ? (
              <Card variant="muted" className="mt-5 gap-3">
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

            <View className="mt-7 gap-5">
              <Input
                label={t('fields.email')}
                labelClassName={FIELD_LABEL_CLASS}
                fieldClassName={FIELD_BOX_CLASS}
                inputClassName="text-[16px]"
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
                labelClassName={FIELD_LABEL_CLASS}
                fieldClassName={FIELD_BOX_CLASS}
                inputClassName="text-[16px]"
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

              <Button
                variant="accent"
                size="lg"
                fullWidth
                label={t('login.submit')}
                loading={submitting}
                disabled={busy || !canSubmit}
                className="relative mt-2 min-h-[58px]"
                textClassName="text-[16px]"
                rightIcon={
                  <View pointerEvents="none" className="absolute right-6">
                    <ArrowRight
                      size={iconSizes.md}
                      color={theme.neutral.ink}
                      strokeWidth={iconStrokes.regular}
                    />
                  </View>
                }
                onPress={() => {
                  void handleSubmit();
                }}
              />

              <AuthDivider />

              <Button
                variant="outline"
                size="lg"
                fullWidth
                loading={googleSubmitting}
                disabled={busy}
                label={t('google.continue')}
                leftIcon={<GoogleLogoIcon size={iconSizes.md} />}
                className="min-h-[56px] gap-3"
                textClassName="shrink text-center text-[16px]"
                onPress={() => {
                  void handleGoogle();
                }}
              />

              <View className="flex-row flex-wrap items-center justify-center gap-1 pt-2">
                <Text className="font-sans text-[16px] text-ink">{t('login.noAccount')}</Text>
                <Link href="/register" replace asChild>
                  <Pressable
                    accessibilityRole="link"
                    hitSlop={8}
                    className="px-1 py-1.5 active:opacity-70"
                  >
                    <Text className="font-sans-semibold text-[16px] text-brand-dark">
                      {t('login.registerLink')}
                    </Text>
                  </Pressable>
                </Link>
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
