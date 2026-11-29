const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { createTypescriptLoader } = require('./load-typescript.cjs');

function createI18nLoader(extraOverrides = {}) {
  return createTypescriptLoader({
    'react-native': {
      Platform: { OS: 'web' },
    },
    'expo-secure-store': {
      getItemAsync: async () => null,
      setItemAsync: async () => {},
      deleteItemAsync: async () => {},
    },
    'expo-localization': {
      getLocales: () => [],
    },
    ...extraOverrides,
  });
}

test('normalizeLanguageTag maps supported and unsupported tags', () => {
  const load = createI18nLoader();
  const { normalizeLanguageTag } = load('src/i18n/detector.ts');

  assert.equal(normalizeLanguageTag('es-ES'), 'es');
  assert.equal(normalizeLanguageTag('es'), 'es');
  assert.equal(normalizeLanguageTag('ca-ES'), 'ca');
  assert.equal(normalizeLanguageTag('ca'), 'ca');
  assert.equal(normalizeLanguageTag('ca-ES-valencia'), 'ca');
  assert.equal(normalizeLanguageTag('ca_ES_valencia'), 'ca');
  assert.equal(normalizeLanguageTag('en-US'), 'en');
  assert.equal(normalizeLanguageTag('en-GB'), 'en');
  assert.equal(normalizeLanguageTag('fr-FR'), 'es');
  assert.equal(normalizeLanguageTag('de'), 'es');
  assert.equal(normalizeLanguageTag(''), 'es');
  assert.equal(normalizeLanguageTag(null), 'es');
  assert.equal(normalizeLanguageTag(undefined), 'es');
});

test('detectDeviceLanguageTag does not throw without native locales', () => {
  const load = createI18nLoader({
    'expo-localization': {
      getLocales: () => {
        throw new Error('native module missing');
      },
    },
  });
  const { detectDeviceLanguageTag, normalizeLanguageTag } = load('src/i18n/detector.ts');
  assert.equal(detectDeviceLanguageTag(), null);
  assert.equal(normalizeLanguageTag(detectDeviceLanguageTag()), 'es');
});

function flattenStrings(value, prefix = '', out = {}) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    if (prefix) {
      out[prefix] = value;
    }
    return out;
  }
  for (const key of Object.keys(value).sort()) {
    const next = prefix ? `${prefix}.${key}` : key;
    flattenStrings(value[key], next, out);
  }
  return out;
}

function extractPlaceholders(str) {
  return [...new Set([...str.matchAll(/\{\{\s*([^}\s,]+)(?:,[^}]*)?\s*\}\}/g)].map((m) => m[1]))]
    .sort();
}

test('locale namespaces keep structural parity across es/ca/en', () => {
  const load = createI18nLoader();
  const { resources } = load('src/i18n/resources.ts');
  const { NAMESPACES } = load('src/i18n/config.ts');

  for (const namespace of NAMESPACES) {
    const esFlat = flattenStrings(resources.es[namespace]);
    const caFlat = flattenStrings(resources.ca[namespace]);
    const enFlat = flattenStrings(resources.en[namespace]);
    const esKeys = Object.keys(esFlat).sort();
    const caKeys = Object.keys(caFlat).sort();
    const enKeys = Object.keys(enFlat).sort();
    assert.deepEqual(caKeys, esKeys, `ca missing/extra keys in namespace ${namespace}`);
    assert.deepEqual(enKeys, esKeys, `en missing/extra keys in namespace ${namespace}`);

    for (const key of esKeys) {
      for (const [lang, map] of [
        ['es', esFlat],
        ['ca', caFlat],
        ['en', enFlat],
      ]) {
        const val = map[key];
        assert.equal(typeof val, 'string', `${lang}/${namespace}:${key} must be a string`);
        assert.ok(val.trim().length > 0, `${lang}/${namespace}:${key} must not be empty`);
        const withoutDouble = val.replace(/\{\{[^}]*\}\}/g, '');
        assert.equal(
          /\{[a-zA-Z0-9_]+\}/.test(withoutDouble),
          false,
          `${lang}/${namespace}:${key} has single-brace placeholder: "${val}"`,
        );
      }

      const esVars = extractPlaceholders(esFlat[key]);
      assert.deepEqual(
        extractPlaceholders(caFlat[key]),
        esVars,
        `ca interpolation mismatch in ${namespace}:${key}`,
      );
      assert.deepEqual(
        extractPlaceholders(enFlat[key]),
        esVars,
        `en interpolation mismatch in ${namespace}:${key}`,
      );
      assert.equal(
        /[¿¡]/.test(caFlat[key]),
        false,
        `ca/${namespace}:${key} must not contain Spanish inverted punctuation`,
      );
      assert.equal(
        /[¿¡]/.test(enFlat[key]),
        false,
        `en/${namespace}:${key} must not contain Spanish inverted punctuation`,
      );

      if (key.endsWith('_one')) {
        assert.ok(
          Object.hasOwn(esFlat, `${key.slice(0, -4)}_other`),
          `missing _other plural for ${namespace}:${key}`,
        );
      }
      if (key.endsWith('_other')) {
        assert.ok(
          Object.hasOwn(esFlat, `${key.slice(0, -6)}_one`),
          `missing _one plural for ${namespace}:${key}`,
        );
      }
    }
  }
});

test('native app.json locales cover all supported languages and permission keys', () => {
  const root = path.resolve(__dirname, '..');
  const appJson = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
  const locales = appJson.expo?.locales;
  assert.ok(locales, 'expo.locales must be configured in app.json');

  const expectedLangs = ['es', 'ca', 'en'];
  assert.deepEqual(Object.keys(locales).sort(), [...expectedLangs].sort());
  assert.equal(appJson.expo?.ios?.infoPlist?.CFBundleAllowMixedLocalizations, true);

  const requiredIosKeys = [
    'NSCameraUsageDescription',
    'NSMicrophoneUsageDescription',
    'NSPhotoLibraryUsageDescription',
  ];
  for (const lang of expectedLangs) {
    const filePath = path.resolve(root, locales[lang]);
    assert.ok(fs.existsSync(filePath), `missing native locale file ${locales[lang]}`);
    const content = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    for (const key of requiredIosKeys) {
      assert.equal(typeof content.ios?.[key], 'string', `${lang} missing ios.${key}`);
      assert.ok(content.ios[key].trim().length > 0, `${lang} empty ios.${key}`);
      assert.equal(
        content.ios[key].includes('"'),
        false,
        `${lang} ios.${key} must not contain unescaped double quotes`,
      );
    }
  }
});

test('setAppLanguage changes runtime language and persists with injected storage', async () => {
  const load = createI18nLoader();
  const { createMemoryLanguageStorage } = load('src/i18n/storage.ts');
  const { setAppLanguage, getAppLanguage, i18n, getAcceptLanguageHeader } = load(
    'src/i18n/instance.ts',
  );
  const storage = createMemoryLanguageStorage();

  assert.equal(getAppLanguage(), 'es');
  assert.equal(getAcceptLanguageHeader(), 'es-ES');

  await setAppLanguage('ca', storage);
  assert.equal(getAppLanguage(), 'ca');
  assert.equal(i18n.language, 'ca');
  assert.equal(await storage.getLanguage(), 'ca');
  assert.equal(getAcceptLanguageHeader(), 'ca-ES');

  await setAppLanguage('en', storage);
  assert.equal(getAppLanguage(), 'en');
  assert.equal(await storage.getLanguage(), 'en');
  assert.equal(getAcceptLanguageHeader(), 'en-GB');

  await setAppLanguage('es', storage);
  assert.equal(getAppLanguage(), 'es');
});

test('resolveInitialLanguage prefers persisted value over device', async () => {
  const load = createI18nLoader({
    'expo-localization': {
      getLocales: () => [{ languageTag: 'en-US', languageCode: 'en' }],
    },
  });
  const { createMemoryLanguageStorage } = load('src/i18n/storage.ts');
  const { resolveInitialLanguage } = load('src/i18n/detector.ts');

  const withStored = createMemoryLanguageStorage('ca');
  assert.equal(await resolveInitialLanguage(withStored), 'ca');

  const withoutStored = createMemoryLanguageStorage();
  assert.equal(await resolveInitialLanguage(withoutStored), 'en');
});

test('date helpers use European English (en-GB)', async () => {
  const load = createI18nLoader();
  const { getDateBcp47Tag, getDateFnsLocale } = load('src/i18n/dateLocale.ts');
  const { setAppLanguage } = load('src/i18n/instance.ts');

  assert.equal(getDateBcp47Tag('en'), 'en-GB');
  assert.equal(getDateBcp47Tag('es'), 'es-ES');
  assert.equal(getDateBcp47Tag('ca'), 'ca-ES');
  assert.equal(getDateFnsLocale('en').code, 'en-GB');

  try {
    await setAppLanguage('en');
    assert.equal(getDateBcp47Tag(), 'en-GB');
  } finally {
    await setAppLanguage('es');
  }
});

test('formatVitalUnit localizes canonical heart-rate units across es/ca/en', async () => {
  const load = createI18nLoader();
  const { formatVitalUnit, formatVitalValueWithUnit } = load('src/domain/logbook.ts');
  const { setAppLanguage } = load('src/i18n/instance.ts');

  try {
    await setAppLanguage('es');
    assert.equal(formatVitalUnit('lpm'), 'lpm');
    assert.equal(formatVitalValueWithUnit('74', 'lpm'), '74 lpm');

    await setAppLanguage('ca');
    assert.equal(formatVitalUnit('lpm'), 'ppm');
    assert.equal(formatVitalValueWithUnit('74', 'lpm'), '74 ppm');

    await setAppLanguage('en');
    assert.equal(formatVitalUnit('lpm'), 'bpm');
    assert.equal(formatVitalValueWithUnit('74', 'lpm'), '74 bpm');
    assert.equal(formatVitalUnit('mmHg'), 'mmHg');
  } finally {
    await setAppLanguage('es');
  }
});
