import type { ComponentType, ReactNode } from 'react';
import { isValidElement } from 'react';
import { type DimensionValue, Pressable, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { ArrowLeft, Heart, type LucideProps } from 'lucide-react-native';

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
  /** Current step number in wizard (1-based). If passed with totalSteps, badge shows "Paso X de Y". */
  step?: number;
  /** Total number of wizard steps. Defaults to 4 when step is provided. */
  totalSteps?: number;
  /** Explicit badge text (e.g. "Invitación", "Sala de espera"). Overridden if step is provided unless step is omitted. */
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
  const router = useRouter();

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else if (onBack === undefined) {
      goBackInOnboarding(router);
    }
  };

  const badgeText =
    typeof step === 'number' && totalSteps > 0 ? `Paso ${step} de ${totalSteps}` : (badge ?? null);

  const resolvedBackLabel =
    backAccessibilityLabel ??
    (typeof step === 'number' ? 'Volver al paso anterior' : 'Volver al menú anterior');

  return (
    <View className={`flex-row items-center justify-between py-2 ${className ?? ''}`}>
      {/* Left Slot: Back Button or spacer to balance header */}
      {showBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={resolvedBackLabel}
          disabled={backDisabled}
          onPress={handleBack}
          style={({ pressed }) => [{ transform: [{ scale: pressed && !backDisabled ? 0.95 : 1 }] }]}
          className="h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 bg-white shadow-sm disabled:opacity-50"
        >
          <ArrowLeft size={18} color="#0f172a" />
        </Pressable>
      ) : badgeText ? (
        <View className="h-10 w-10" />
      ) : null}

      {/* Center Slot: Brand Logo */}
      <View className="flex-row items-center gap-2">
        <View className="h-8 w-8 items-center justify-center rounded-xl bg-teal-700 shadow-sm shadow-teal-700/20">
          <Heart size={15} color="#ffffff" fill="#ffffff" />
        </View>
        <Text className="text-lg font-bold tracking-tight text-slate-900">easyCare</Text>
      </View>

      {/* Right Slot: Step / Mode Badge or spacer */}
      {badgeText ? (
        <View className="rounded-full border border-teal-200/80 bg-teal-50 px-3 py-1">
          <Text className="text-xs font-bold text-teal-800">{badgeText}</Text>
        </View>
      ) : showBack ? (
        <View className="h-10 w-10" />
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
  const widthStyle: { width: DimensionValue } =
    typeof progress === 'number'
      ? { width: `${Math.min(100, Math.max(0, Math.round(progress * 1000) / 10))}%` }
      : { width: progress };

  return (
    <View
      className={`mt-3 mb-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 ${className ?? ''}`}
    >
      <View className="h-full rounded-full bg-teal-700" style={widthStyle} />
    </View>
  );
}

export type OnboardingHeroProps = {
  /** Lucide icon component */
  icon?: ComponentType<LucideProps>;
  iconColor?: string;
  title?: ReactNode;
  subtitle?: ReactNode;
  className?: string;
};

export function OnboardingHero({
  icon: Icon,
  iconColor = '#0f766e',
  title,
  subtitle,
  className,
}: OnboardingHeroProps) {
  if (!Icon && !title && !subtitle) {
    return null;
  }

  return (
    <View className={`mt-2 mb-4 ${className ?? ''}`}>
      {Icon && (
        <View className="h-12 w-12 items-center justify-center rounded-2xl border border-teal-100 bg-teal-50">
          <Icon size={24} color={iconColor} />
        </View>
      )}

      {title != null &&
        (isValidElement(title) ? (
          title
        ) : (
          <Text className="mt-3 text-2xl font-bold tracking-tight text-slate-900">{title}</Text>
        ))}

      {subtitle != null &&
        (isValidElement(subtitle) ? (
          subtitle
        ) : (
          <Text className="mt-1 text-sm leading-relaxed text-slate-500">{subtitle}</Text>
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
  /** Lucide icon component for the hero section */
  icon?: ComponentType<LucideProps>;
  iconColor?: string;
  title?: ReactNode;
  subtitle?: ReactNode;
  children?: ReactNode;
};

/**
 * Shared onboarding header component providing:
 * 1. Top navigation bar with back action, easyCare brand logo, and step/mode badge.
 * 2. Visual step progress bar.
 * 3. Hero header with feature icon, title, and descriptive subtitle.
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

      {hasProgressBar && <OnboardingProgressBar progress={computedProgress} />}

      <OnboardingHero
        icon={icon}
        iconColor={iconColor}
        title={title}
        subtitle={subtitle}
        className={hasProgressBar ? 'mt-2 mb-4' : 'mt-4 mb-4'}
      />

      {children}
    </View>
  );
}
