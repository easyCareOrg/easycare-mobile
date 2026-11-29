import type { Role } from '@/api/types';
import { palette } from './tokens';

export type ThemeVariant = 'coordinator' | 'caregiver';

/**
 * Editable default palette used when no operational role is active
 * (e.g., auth, onboarding welcome, elderly shell).
 */
export const DEFAULT_THEME_VARIANT: ThemeVariant = 'coordinator';

export type BrandPalette = {
  dark: string;
  primary: string;
  secondary: string;
  border: string;
  soft: string;
  onPrimary: string;
};

export type RoleTheme = {
  variant: ThemeVariant;
  brand: BrandPalette;
  neutral: typeof palette.neutral;
  accent: typeof palette.accent;
  status: typeof palette.status;
  cssVariables: Record<string, string>;
};

const BRAND_BY_VARIANT: Record<ThemeVariant, BrandPalette> = {
  coordinator: palette.coordinator,
  caregiver: palette.caregiver,
};

export function resolveThemeVariant(
  role: Role | null | undefined,
  fallback: ThemeVariant = DEFAULT_THEME_VARIANT,
): ThemeVariant {
  if (role === 'CAREGIVER') {
    return 'caregiver';
  }
  if (role === 'FAMILY_COORDINATOR') {
    return 'coordinator';
  }
  return fallback;
}

export function buildBrandCssVariables(brand: BrandPalette): Record<string, string> {
  return {
    '--brand-dark': brand.dark,
    '--brand-primary': brand.primary,
    '--brand-secondary': brand.secondary,
    '--brand-border': brand.border,
    '--brand-soft': brand.soft,
    '--brand-on-primary': brand.onPrimary,
  };
}

export function getRoleThemeByVariant(variant: ThemeVariant): RoleTheme {
  const brand = BRAND_BY_VARIANT[variant];
  return {
    variant,
    brand,
    neutral: palette.neutral,
    accent: palette.accent,
    status: palette.status,
    cssVariables: buildBrandCssVariables(brand),
  };
}

export function getRoleTheme(
  role: Role | null | undefined,
  fallback: ThemeVariant = DEFAULT_THEME_VARIANT,
): RoleTheme {
  return getRoleThemeByVariant(resolveThemeVariant(role, fallback));
}

/**
 * Resolves the active onboarding route segment to its corresponding role theme:
 * - Caregiver onboarding flow (`join-circle`, `waiting-room`) -> purple (`caregiver`)
 * - Coordinator onboarding flow (`elderly-basic`, `elderly-medical`, `my-role`, `invite-circle`) -> blue (`coordinator`)
 */
export function resolveOnboardingThemeVariant(
  screenSegment: string | undefined,
  fallback: ThemeVariant = DEFAULT_THEME_VARIANT,
): ThemeVariant {
  if (screenSegment === 'join-circle' || screenSegment === 'waiting-room') {
    return 'caregiver';
  }
  if (
    screenSegment === 'elderly-basic' ||
    screenSegment === 'elderly-medical' ||
    screenSegment === 'my-role' ||
    screenSegment === 'invite-circle'
  ) {
    return 'coordinator';
  }
  return fallback;
}
