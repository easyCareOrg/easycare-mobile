import { DEFAULT_LANGUAGE, isAppLanguage, type AppLanguage } from './config';
import type { LanguageStorage } from './storage';

/**
 * Normalize BCP-47 / system tags to a supported app language.
 * Valencian variants (`ca-ES-valencia`, etc.) collapse to `ca`.
 */
export function normalizeLanguageTag(tag: string | null | undefined): AppLanguage {
  if (!tag || typeof tag !== 'string') {
    return DEFAULT_LANGUAGE;
  }

  const normalized = tag.trim().replace(/_/g, '-').toLowerCase();
  if (!normalized) {
    return DEFAULT_LANGUAGE;
  }

  const primary = normalized.split('-')[0] ?? '';

  if (primary === 'ca' || normalized.includes('valencia') || normalized.includes('valencian')) {
    return 'ca';
  }
  if (primary === 'es') {
    return 'es';
  }
  if (primary === 'en') {
    return 'en';
  }

  return DEFAULT_LANGUAGE;
}

/**
 * Defensive device locale read — safe in Node tests and when the native
 * module is missing before a dev-client rebuild.
 */
export function detectDeviceLanguageTag(): string | null {
  try {
    // Lazy require keeps Node unit tests from failing at import time.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Localization = require('expo-localization') as {
      getLocales?: () => { languageTag?: string; languageCode?: string }[];
    };
    const locales = Localization.getLocales?.();
    if (!Array.isArray(locales) || locales.length === 0) {
      return null;
    }
    const first = locales[0];
    return first?.languageTag ?? first?.languageCode ?? null;
  } catch {
    return null;
  }
}

export async function resolveInitialLanguage(storage: LanguageStorage): Promise<AppLanguage> {
  try {
    const stored = await storage.getLanguage();
    if (stored && isAppLanguage(stored)) {
      return stored;
    }
    if (stored) {
      return normalizeLanguageTag(stored);
    }
  } catch {
    // Ignore storage failures and continue with device detection.
  }

  return normalizeLanguageTag(detectDeviceLanguageTag());
}
