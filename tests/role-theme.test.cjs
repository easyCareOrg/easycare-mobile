const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadTypescript } = require('./load-typescript.cjs');

const {
  DEFAULT_THEME_VARIANT,
  getRoleTheme,
  resolveOnboardingThemeVariant,
  resolveThemeVariant,
} = loadTypescript('src/theme/roleTheme.ts');
const { palette, fontFamilies } = loadTypescript('src/theme/tokens.ts');

test('resolveThemeVariant maps operational roles and falls back to editable default', () => {
  assert.equal(DEFAULT_THEME_VARIANT, 'coordinator');
  assert.equal(resolveThemeVariant('FAMILY_COORDINATOR'), 'coordinator');
  assert.equal(resolveThemeVariant('CAREGIVER'), 'caregiver');
  assert.equal(resolveThemeVariant('ELDERLY'), DEFAULT_THEME_VARIANT);
  assert.equal(resolveThemeVariant(null), DEFAULT_THEME_VARIANT);
  assert.equal(resolveThemeVariant(undefined), DEFAULT_THEME_VARIANT);
  assert.equal(resolveThemeVariant(null, 'caregiver'), 'caregiver');
});

test('getRoleTheme returns exact Figma coordinator (blue) and caregiver (purple) tokens', () => {
  const coordinator = getRoleTheme('FAMILY_COORDINATOR');
  assert.equal(coordinator.variant, 'coordinator');
  assert.equal(coordinator.brand.dark, '#3C60AF');
  assert.equal(coordinator.brand.primary, '#3968D0');
  assert.equal(coordinator.brand.border, '#B8C6E5');
  assert.equal(coordinator.brand.soft, '#E9F1FD');
  assert.equal(coordinator.cssVariables['--brand-primary'], '#3968D0');
  assert.equal(coordinator.cssVariables['--brand-soft'], '#E9F1FD');

  const caregiver = getRoleTheme('CAREGIVER');
  assert.equal(caregiver.variant, 'caregiver');
  assert.equal(caregiver.brand.dark, '#64288F');
  assert.equal(caregiver.brand.secondary, '#9B82AD');
  assert.equal(caregiver.brand.primary, '#C077E0');
  assert.equal(caregiver.brand.border, '#D9B8E5');
  assert.equal(caregiver.brand.soft, '#F5EDFF');
  assert.equal(caregiver.cssVariables['--brand-primary'], '#C077E0');
  assert.equal(caregiver.cssVariables['--brand-dark'], '#64288F');

  assert.equal(coordinator.neutral.ink, palette.neutral.ink);
  assert.equal(caregiver.accent.yellow, '#F7DD90');
  assert.equal(caregiver.accent.yellowSoft, '#FFF2CD');
});

test('resolveOnboardingThemeVariant switches between caregiver and coordinator flows', () => {
  assert.equal(resolveOnboardingThemeVariant('join-circle'), 'caregiver');
  assert.equal(resolveOnboardingThemeVariant('waiting-room'), 'caregiver');
  assert.equal(resolveOnboardingThemeVariant('elderly-basic'), 'coordinator');
  assert.equal(resolveOnboardingThemeVariant('elderly-medical'), 'coordinator');
  assert.equal(resolveOnboardingThemeVariant('my-role'), 'coordinator');
  assert.equal(resolveOnboardingThemeVariant('invite-circle'), 'coordinator');
  assert.equal(resolveOnboardingThemeVariant('onboarding'), DEFAULT_THEME_VARIANT);
  assert.equal(resolveOnboardingThemeVariant(undefined), DEFAULT_THEME_VARIANT);
});

test('fontFamilies expose Inter and Source Serif 4 weights', () => {
  assert.equal(fontFamilies.serifMedium, 'SourceSerif4_500Medium');
  assert.equal(fontFamilies.serifMediumItalic, 'SourceSerif4_500Medium_Italic');
  assert.equal(fontFamilies.sansRegular, 'Inter_400Regular');
  assert.equal(fontFamilies.sansMedium, 'Inter_500Medium');
});
