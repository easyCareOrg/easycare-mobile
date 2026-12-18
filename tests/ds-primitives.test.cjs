const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadTypescript } = require('./load-typescript.cjs');

const { iconSizes, iconStrokes, palette, radii } = loadTypescript('src/theme/tokens.ts');
const {
  BADGE_CONTAINER_CLASSES,
  BADGE_TEXT_CLASSES,
  DUAL_ROLE_GRADIENT_STOPS,
  getButtonContainerClassName,
  getButtonTextClassName,
  getCardClassName,
  getTextClassName,
} = loadTypescript('src/components/ds/variants.ts');

test('Figma corner radius and icon tokens match Design System sheets', () => {
  assert.equal(palette.neutral.cardGray, '#F2F3F6');
  assert.equal(palette.neutral.checkBorder, '#A09C9C');
  assert.equal(radii.compact, 16);
  assert.equal(radii.card, 20);
  assert.equal(radii.outlined, 25);
  assert.equal(radii.chip, 30);
  assert.equal(radii.pill, 40);
  assert.equal(radii.navBar, 57);
  assert.deepEqual(iconSizes, { sm: 16, md: 24, lg: 32, audio: 50 });
  assert.equal(iconStrokes.thin, 1.2);
  assert.equal(iconStrokes.regular, 1.5);
});

test('getTextClassName resolves Source Serif 4 and Inter variants with tones and italic', () => {
  assert.match(getTextClassName('title', 'ink'), /font-serif-medium/);
  assert.match(getTextClassName('title', 'ink'), /text-\[32px\]/);
  assert.match(getTextClassName('title', 'ink', true), /font-serif-medium-italic/);
  assert.doesNotMatch(getTextClassName('title', 'ink', true), /(^|\s)italic(\s|$)/);
  assert.match(getTextClassName('subtitle', 'brandDark'), /font-serif-medium/);
  assert.match(getTextClassName('subtitle', 'brandDark'), /text-brand-dark/);
  assert.match(getTextClassName('subtitle', 'brandDark', true), /font-serif-medium-italic/);
  assert.doesNotMatch(getTextClassName('subtitle', 'brandDark', true), /(^|\s)italic(\s|$)/);
  assert.match(getTextClassName('body2', 'muted', true), /font-sans/);
  assert.match(getTextClassName('body2', 'muted', true), /italic/);
  assert.match(getTextClassName('body2', 'muted', true), /text-ink-muted/);
});

test('getCardClassName maps all four Figma card surfaces', () => {
  assert.match(getCardClassName('outlined'), /rounded-outlined/);
  assert.match(getCardClassName('outlined'), /border-brand-border/);
  assert.match(getCardClassName('soft'), /rounded-card/);
  assert.match(getCardClassName('soft'), /bg-brand-soft/);
  assert.match(getCardClassName('muted'), /bg-card-gray/);
  assert.match(getCardClassName('compact'), /rounded-compact/);
});

test('Button and Badge variant helpers produce expected classes', () => {
  assert.match(getButtonContainerClassName('brand', 'md', false), /rounded-pill/);
  assert.match(getButtonContainerClassName('brand', 'md', false), /bg-brand-border/);
  assert.match(getButtonContainerClassName('brand', 'md', false), /\bself-start\b/);
  assert.match(getButtonContainerClassName('accent', 'sm', true), /bg-accent-yellow-soft/);
  assert.match(getButtonContainerClassName('accent', 'sm', true), /w-full/);
  assert.match(getButtonContainerClassName('primary', 'md', false, 'flex-1'), /\bself-stretch\b/);
  assert.doesNotMatch(
    getButtonContainerClassName('primary', 'md', false, 'flex-1'),
    /\bself-start\b/,
  );
  assert.match(
    getButtonContainerClassName('primary', 'md', false, 'flex-[1.4]'),
    /\bself-stretch\b/,
  );
  assert.doesNotMatch(
    getButtonContainerClassName('outline', 'md', false, 'mt-1 self-center'),
    /\bself-start\b/,
  );
  assert.match(getButtonTextClassName('brand', 'md'), /text-brand-dark/);
  assert.match(getButtonTextClassName('brand', 'md'), /\btext-center\b/);
  assert.match(getButtonTextClassName('brand', 'md'), /\bshrink\b/);
  assert.match(getButtonTextClassName('primary', 'lg'), /text-white/);

  assert.match(BADGE_CONTAINER_CLASSES.warning, /bg-accent-yellow-soft/);
  assert.match(BADGE_CONTAINER_CLASSES.brand, /bg-brand-soft/);
  assert.match(BADGE_TEXT_CLASSES.brand, /text-brand-dark/);
});

test('provisional dual-role gradient stops bridge Coordinator blue and Caregiver purple', () => {
  assert.deepEqual(DUAL_ROLE_GRADIENT_STOPS.soft, ['#E9F1FD', '#F5EDFF']);
  assert.deepEqual(DUAL_ROLE_GRADIENT_STOPS.strong, ['#3968D0', '#C077E0']);
});
