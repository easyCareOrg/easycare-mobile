import type { ComponentType, ReactNode } from 'react';
import { isValidElement } from 'react';
import { type DimensionValue, Pressable, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { ArrowLeft, type LucideProps } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { AppText, Badge } from '@/components/ds';
import { iconSizes, iconStrokes, useRoleTheme } from '@/theme';

/** Prefer stack back; fall back to the onboarding welcome when history is empty. */
export function goBackInOnboarding(
  router: { canGoBack: () => boolean; back: () => void; replace: (href: Href) => void },
  fallback: Href = '/onboarding' as Href,
) {
  if (router.canGoBack()) {
    router.back();
    return;
  }
  router.replace(fallback);
}

export type OnboardingTopBarProps = {
  /** Current step number in wizard (1-based). If passed with totalSteps, shows "Paso X de Y". */
  step?: number;
  /** Total number of wizard steps. Defaults to 4 when step is provided. */
  totalSteps?: number;
  /** Explicit mode badge text (e.g. "Invitación", "Sala de espera") when `step` is omitted. */
  badge?: string;
  /** Callback when pressing back button. Defaults to router.back(). Pass null to suppress the back handler. */
  onBack?: (() => void) | null;
  /** Whether to show the back button. Defaults to true. */
  showBack?: boolean;
  /** Whether the back button is disabled (e.g. while a request is in flight). */
  backDisabled?: boolean;
  /** Custom accessibility label for the back button. */
  backAccessibilityLabel?: string;
  className?: string;
};

/**
 * Minimal Figma-aligned onboarding top navigation bar:
 * bare 24px back arrow on the left, step label or role-themed mode badge on the right.
 */
export function OnboardingTopBar({
  step,
  totalSteps = 4,
  badge,
  onBack,
  showBack = true,
  backDisabled = false,
  backAccessibilityLabel,
  className,
}: OnboardingTopBarProps) {
  const { t } = useTranslation('onboarding');
  const router = useRouter();
  const theme = useRoleTheme();

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else if (onBack === undefined) {
      goBackInOnboarding(router);
    }
  };

  const hasStep = typeof step === 'number' && totalSteps > 0;
  const stepText = hasStep ? t('header.stepOf', { step, total: totalSteps }) : null;
  const modeBadgeText = !hasStep ? (badge ?? null) : null;

  const resolvedBackLabel =
    backAccessibilityLabel ??
    (hasStep ? t('header.backToPreviousStep') : t('header.backToPreviousMenu'));

  return (
    <View
      className={['min-h-[44px] flex-row items-center justify-between py-1', className]
        .filter(Boolean)
        .join(' ')}
    >
      {showBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={resolvedBackLabel}
          disabled={backDisabled}
          hitSlop={10}
          onPress={handleBack}
          style={({ pressed }) => [{ transform: [{ scale: pressed && !backDisabled ? 0.94 : 1 }] }]}
          className="h-10 w-10 items-start justify-center rounded-full active:opacity-70 disabled:opacity-40"
        >
          <ArrowLeft
            size={iconSizes.md}
            color={theme.neutral.ink}
            strokeWidth={iconStrokes.regular}
          />
        </Pressable>
      ) : (
        <View className="h-10 w-10" />
      )}

      {stepText ? (
        <Text className="font-sans-medium text-[12px] leading-[18px] text-ink">{stepText}</Text>
      ) : modeBadgeText ? (
        <Badge
          label={modeBadgeText}
          tone="brand"
          className="px-3 py-1"
          textClassName="text-[11px]"
        />
      ) : null}
    </View>
  );
}

export type OnboardingProgressBarProps = {
  /**
   * Progress as a fraction from 0 to 1 (e.g. 0.25, 0.5, 1) or a DimensionValue (e.g. "50%").
   */
  progress: number | DimensionValue;
  className?: string;
};

export function OnboardingProgressBar({ progress, className }: OnboardingProgressBarProps) {
  const percentNow =
    typeof progress === 'number'
      ? Math.min(100, Math.max(0, Math.round(progress * 100)))
      : undefined;

  const widthStyle: { width: DimensionValue } =
    typeof progress === 'number'
      ? { width: `${Math.min(100, Math.max(0, Math.round(progress * 1000) / 10))}%` }
      : { width: progress };

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={
        percentNow !== undefined ? { min: 0, max: 100, now: percentNow } : undefined
      }
      className={['mt-2 mb-3 h-1.5 w-full overflow-hidden rounded-chip bg-brand-soft', className]
        .filter(Boolean)
        .join(' ')}
    >
      <View className="h-full rounded-chip bg-brand-dark" style={widthStyle} />
    </View>
  );
}

export type OnboardingHeroProps = {
  /** Optional Lucide icon component (omitted by default in the Figma-aligned minimal hero). */
  icon?: ComponentType<LucideProps>;
  iconColor?: string;
  title?: ReactNode;
  subtitle?: ReactNode;
  className?: string;
};

export function OnboardingHero({
  icon: Icon,
  iconColor,
  title,
  subtitle,
  className,
}: OnboardingHeroProps) {
  const theme = useRoleTheme();

  if (!Icon && !title && !subtitle) {
    return null;
  }

  return (
    <View className={['mt-2 mb-3 gap-2', className].filter(Boolean).join(' ')}>
      {Icon ? (
        <View className="h-11 w-11 items-center justify-center rounded-compact bg-brand-soft">
          <Icon size={22} color={iconColor ?? theme.brand.dark} strokeWidth={iconStrokes.regular} />
        </View>
      ) : null}

      {title != null &&
        (isValidElement(title) ? (
          title
        ) : (
          <AppText variant="title" tone="brandDark" accessibilityRole="header">
            {title}
          </AppText>
        ))}

      {subtitle != null &&
        (isValidElement(subtitle) ? (
          subtitle
        ) : (
          <Text className="font-sans text-[13px] leading-[19px] text-ink-muted">{subtitle}</Text>
        ))}
    </View>
  );
}

export type OnboardingHeaderProps = OnboardingTopBarProps & {
  /**
   * Progress value. If omitted and step/totalSteps are provided, progress is calculated automatically as step / totalSteps.
   */
  progress?: number | DimensionValue;
  /** Whether to show the progress bar. Defaults to true if step/totalSteps or progress is provided. */
  showProgress?: boolean;
  /** Optional Lucide icon component for the hero section. */
  icon?: ComponentType<LucideProps>;
  iconColor?: string;
  title?: ReactNode;
  subtitle?: ReactNode;
  children?: ReactNode;
};

/**
 * Shared onboarding header component providing:
 * 1. Minimal Figma-aligned top navigation bar (back arrow + step / mode indicator).
 * 2. Optional role-themed progress bar.
 * 3. Source Serif 4 hero title in `brand-dark` with descriptive subtitle.
 */
export function OnboardingHeader({
  step,
  totalSteps = 4,
  badge,
  onBack,
  showBack = true,
  backDisabled = false,
  backAccessibilityLabel,
  progress,
  showProgress = true,
  icon,
  iconColor,
  title,
  subtitle,
  children,
  className,
}: OnboardingHeaderProps) {
  const computedProgress: number | DimensionValue | null =
    progress != null
      ? progress
      : typeof step === 'number' && totalSteps > 0
        ? Math.min(1, Math.max(0, step / totalSteps))
        : null;

  const hasProgressBar = showProgress && computedProgress != null;

  return (
    <View className={className}>
      <OnboardingTopBar
        step={step}
        totalSteps={totalSteps}
        badge={badge}
        onBack={onBack}
        showBack={showBack}
        backDisabled={backDisabled}
        backAccessibilityLabel={backAccessibilityLabel}
      />

      {hasProgressBar ? <OnboardingProgressBar progress={computedProgress} /> : null}

      <OnboardingHero
        icon={icon}
        iconColor={iconColor}
        title={title}
        subtitle={subtitle}
        className={hasProgressBar ? 'mt-1 mb-3' : 'mt-2 mb-3'}
      />

      {children}
    </View>
  );
}
