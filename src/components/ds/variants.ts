import { palette } from '@/theme/tokens';

/**
 * Pure TypeScript style/class resolvers for Design System primitives.
 * Kept free of React Native runtime imports so unit tests can validate every variant.
 */

export type DualRoleGradientTone = 'soft' | 'border' | 'strong';

// TODO(dual-role-gradient): provisional, revisar estilo final
export const DUAL_ROLE_GRADIENT_STOPS: Record<
  DualRoleGradientTone,
  readonly [start: string, end: string]
> = {
  soft: [palette.coordinator.soft, palette.caregiver.soft],
  border: [palette.coordinator.border, palette.caregiver.border],
  strong: [palette.coordinator.primary, palette.caregiver.primary],
};

export type TextVariant = 'title' | 'sectionTitle' | 'subtitle' | 'body1' | 'body2' | 'body3';
export type TextTone = 'ink' | 'muted' | 'brand' | 'brandDark' | 'onPrimary' | 'danger';

export const TEXT_VARIANT_CLASSES: Record<TextVariant, string> = {
  title: 'font-serif-medium text-[32px] leading-[38px]',
  sectionTitle: 'font-serif-semibold text-[24px] leading-[30px]',
  subtitle: 'font-serif-medium text-[18px] leading-[24px]',
  body1: 'font-sans-medium text-[16px] leading-[22px]',
  body2: 'font-sans text-[12px] leading-[18px]',
  body3: 'font-sans text-[10px] leading-[14px]',
};

export const TEXT_TONE_CLASSES: Record<TextTone, string> = {
  ink: 'text-ink',
  muted: 'text-ink-muted',
  brand: 'text-brand',
  brandDark: 'text-brand-dark',
  onPrimary: 'text-white',
  danger: 'text-red-600',
};

export function getTextClassName(
  variant: TextVariant,
  tone: TextTone,
  italic = false,
  extra?: string,
): string {
  const baseVariantClass = TEXT_VARIANT_CLASSES[variant];
  const usesSerifMedium = variant === 'title' || variant === 'subtitle';
  const resolvedVariantClass =
    italic && usesSerifMedium
      ? baseVariantClass.replace('font-serif-medium', 'font-serif-medium-italic')
      : baseVariantClass;
  const italicClass = italic && !usesSerifMedium ? 'italic' : '';

  return [resolvedVariantClass, TEXT_TONE_CLASSES[tone], italicClass, extra]
    .filter(Boolean)
    .join(' ');
}

export type CardVariant = 'outlined' | 'soft' | 'muted' | 'compact';

export const CARD_VARIANT_CLASSES: Record<CardVariant, string> = {
  outlined: 'rounded-outlined border-[1.5px] border-brand-border bg-surface p-4',
  soft: 'rounded-card bg-brand-soft p-4',
  muted: 'rounded-card bg-card-gray p-4',
  compact: 'rounded-compact border-[1.5px] border-brand-border bg-surface px-4 py-3',
};

export function getCardClassName(variant: CardVariant, extra?: string): string {
  return [CARD_VARIANT_CLASSES[variant], extra].filter(Boolean).join(' ');
}

export type ButtonVariant = 'brand' | 'primary' | 'accent' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export const BUTTON_CONTAINER_CLASSES: Record<ButtonVariant, string> = {
  brand: 'rounded-pill bg-brand-border active:opacity-85',
  primary: 'rounded-pill bg-brand-dark active:opacity-90',
  accent: 'rounded-pill bg-accent-yellow-soft active:opacity-85',
  outline: 'rounded-compact border-[1.5px] border-brand-border bg-surface active:bg-brand-soft/40',
  ghost: 'rounded-pill bg-transparent active:opacity-70',
  danger: 'rounded-pill border border-red-200 bg-red-50 active:bg-red-100',
};

export const BUTTON_TEXT_CLASSES: Record<ButtonVariant, string> = {
  brand: 'font-sans-medium text-brand-dark',
  primary: 'font-sans-semibold text-white',
  accent: 'font-sans-medium text-ink',
  outline: 'font-sans-medium text-ink',
  ghost: 'font-sans-medium text-brand-dark',
  danger: 'font-sans-semibold text-red-700',
};

export const BUTTON_SIZE_CLASSES: Record<ButtonSize, { container: string; text: string }> = {
  sm: { container: 'min-h-[34px] px-3.5 py-1.5 gap-1.5', text: 'text-[13px] leading-[18px]' },
  md: { container: 'min-h-[44px] px-4 py-2.5 gap-2', text: 'text-[15px] leading-[20px]' },
  lg: { container: 'min-h-[50px] px-5 py-3 gap-2.5', text: 'text-[16px] leading-[22px]' },
};

const EXPLICIT_SELF_ALIGN_RE = /(?:^|\s)self-(?:auto|start|end|center|stretch|baseline)(?=\s|$)/;
const FLEX_GROW_RE = /(?:^|\s)(?:flex-1|flex-auto|flex-\[[^\]]+\]|grow)(?=\s|$)/;

export function getButtonContainerClassName(
  variant: ButtonVariant,
  size: ButtonSize,
  fullWidth = false,
  extra?: string,
): string {
  const alignmentClass = fullWidth
    ? 'w-full'
    : extra && EXPLICIT_SELF_ALIGN_RE.test(extra)
      ? ''
      : extra && FLEX_GROW_RE.test(extra)
        ? 'self-stretch'
        : 'self-start';

  return [
    'flex-row items-center justify-center disabled:opacity-50',
    BUTTON_CONTAINER_CLASSES[variant],
    BUTTON_SIZE_CLASSES[size].container,
    alignmentClass,
    extra,
  ]
    .filter(Boolean)
    .join(' ');
}

export function getButtonTextClassName(
  variant: ButtonVariant,
  size: ButtonSize,
  extra?: string,
): string {
  return ['shrink text-center', BUTTON_TEXT_CLASSES[variant], BUTTON_SIZE_CLASSES[size].text, extra]
    .filter(Boolean)
    .join(' ');
}

export type BadgeTone = 'warning' | 'brand' | 'neutral' | 'danger';

export const BADGE_CONTAINER_CLASSES: Record<BadgeTone, string> = {
  warning: 'rounded-pill bg-accent-yellow-soft px-3 py-1',
  brand: 'rounded-pill bg-brand-soft px-3 py-1',
  neutral: 'rounded-pill bg-card-gray px-3 py-1',
  danger: 'rounded-pill bg-red-50 px-3 py-1',
};

export const BADGE_TEXT_CLASSES: Record<BadgeTone, string> = {
  warning: 'font-sans-medium text-[12px] leading-[16px] text-ink',
  brand: 'font-sans-medium text-[12px] leading-[16px] text-brand-dark',
  neutral: 'font-sans-medium text-[12px] leading-[16px] text-ink-muted',
  danger: 'font-sans-medium text-[12px] leading-[16px] text-red-700',
};
