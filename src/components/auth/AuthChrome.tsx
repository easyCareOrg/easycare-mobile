import { Pressable, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { AlertCircle, ArrowLeft, Eye, EyeOff } from 'lucide-react-native';
import Svg, { Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { AppText, BrandLogo, Button, DualRoleGradientSurface } from '@/components/ds';
import { iconSizes, iconStrokes, palette, radii, useRoleTheme } from '@/theme';

type AuthBackButtonProps = {
  fallbackHref?: Href;
  /** `pill`: grey pill with label. `icon`: bare 24px arrow (design system reference screens). */
  variant?: 'pill' | 'icon';
};

/**
 * Back control for `(auth)` screens returning to the welcome screen.
 */
export function AuthBackButton({
  fallbackHref = '/welcome' as Href,
  variant = 'pill',
}: AuthBackButtonProps) {
  const router = useRouter();
  const theme = useRoleTheme();
  const { t } = useTranslation('common');

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(fallbackHref);
    }
  };

  if (variant === 'icon') {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('actions.back')}
        hitSlop={12}
        onPress={goBack}
        className="h-11 w-11 items-center justify-center self-start rounded-full active:bg-card-gray"
      >
        <ArrowLeft
          size={iconSizes.md}
          color={theme.neutral.ink}
          strokeWidth={iconStrokes.regular}
        />
      </Pressable>
    );
  }

  return (
    <View className="flex-row items-center">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('actions.back')}
        hitSlop={8}
        onPress={goBack}
        className="flex-row items-center gap-1.5 self-start rounded-pill bg-card-gray px-3.5 py-2 active:opacity-75"
      >
        <ArrowLeft
          size={iconSizes.sm}
          color={theme.neutral.ink}
          strokeWidth={iconStrokes.regular}
        />
        <Text className="font-sans-medium text-[13px] text-ink">{t('actions.back')}</Text>
      </Pressable>
    </View>
  );
}

type AuthBrandHeaderProps = {
  title: string;
  subtitle: string;
};

/**
 * Shared brand identity header for pre-role `(auth)` screens.
 * Uses the provisional dual-role soft gradient behind the official BrandLogo
 * to reflect both Coordinator (blue) and Caregiver (purple) journeys before sign-in.
 */
export function AuthBrandHeader({ title, subtitle }: AuthBrandHeaderProps) {
  return (
    <View className="items-center">
      {/* TODO(dual-role-gradient): provisional, revisar estilo final */}
      <DualRoleGradientSurface
        tone="soft"
        borderRadius={radii.outlined}
        className="items-center justify-center"
        style={{
          width: 72,
          height: 72,
          borderWidth: 1.5,
          borderColor: palette.coordinator.border,
        }}
      >
        <View style={{ position: 'relative', zIndex: 1 }}>
          <BrandLogo size={42} variant="mark" />
        </View>
      </DualRoleGradientSurface>

      <AppText
        variant="title"
        tone="brandDark"
        accessibilityRole="header"
        className="mt-4 text-center"
      >
        {title}
      </AppText>
      <Text className="mt-1.5 text-center font-sans text-[14px] leading-[20px] text-ink-muted">
        {subtitle}
      </Text>
    </View>
  );
}

export function GoogleLogoIcon({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1Z"
        fill="#4285F4"
      />
      <Path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
        fill="#34A853"
      />
      <Path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A10.96 10.96 0 0 0 1 12c0 1.77.42 3.45 1.18 4.93l3.66-2.84Z"
        fill="#FBBC05"
      />
      <Path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
        fill="#EA4335"
      />
    </Svg>
  );
}

type AuthGoogleButtonProps = {
  loading: boolean;
  disabled: boolean;
  onPress: () => void;
};

export function AuthGoogleButton({ loading, disabled, onPress }: AuthGoogleButtonProps) {
  const { t } = useTranslation('auth');
  return (
    <Button
      variant="outline"
      size="lg"
      fullWidth
      loading={loading}
      disabled={disabled}
      label={t('google.continue')}
      leftIcon={<GoogleLogoIcon size={18} />}
      style={{ borderRadius: radii.pill }}
      textClassName="shrink text-center"
      onPress={onPress}
    />
  );
}

export function AuthDivider({ label }: { label?: string }) {
  const { t } = useTranslation('auth');
  return (
    <View className="my-0.5 flex-row items-center gap-4">
      <View className="h-px flex-1 bg-brand-border" />
      <Text className="font-sans-medium text-[16px] text-ink">{label ?? t('chrome.divider')}</Text>
      <View className="h-px flex-1 bg-brand-border" />
    </View>
  );
}

export function AuthErrorBanner({ message }: { message: string }) {
  const theme = useRoleTheme();

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      className="flex-row items-center gap-2.5 rounded-compact border border-red-200 bg-red-50 p-3.5"
    >
      <AlertCircle size={18} color={theme.status.danger} strokeWidth={iconStrokes.regular} />
      <Text className="flex-1 font-sans-medium text-[13px] leading-[18px] text-red-700">
        {message}
      </Text>
    </View>
  );
}

type PasswordVisibilityButtonProps = {
  visible: boolean;
  disabled?: boolean;
  onToggle: () => void;
};

export function PasswordVisibilityButton({
  visible,
  disabled = false,
  onToggle,
}: PasswordVisibilityButtonProps) {
  const theme = useRoleTheme();
  const { t } = useTranslation('auth');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={visible ? t('chrome.hidePassword') : t('chrome.showPassword')}
      accessibilityState={{ selected: visible, disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={onToggle}
      className="h-9 w-9 items-center justify-center rounded-full active:bg-brand-soft/60 disabled:opacity-40"
    >
      {visible ? (
        <EyeOff size={iconSizes.md} color={theme.neutral.muted} strokeWidth={iconStrokes.thin} />
      ) : (
        <Eye size={iconSizes.md} color={theme.neutral.muted} strokeWidth={iconStrokes.thin} />
      )}
    </Pressable>
  );
}
