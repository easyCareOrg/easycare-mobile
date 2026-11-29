import { ca, enGB, es, type Locale } from 'date-fns/locale';
import { DEFAULT_LANGUAGE, LANGUAGE_METADATA, isAppLanguage, type AppLanguage } from './config';
import { i18n } from './core';

const DATE_FNS_LOCALES: Record<AppLanguage, Locale> = {
  es,
  ca,
  en: enGB,
};

export function resolveAppLanguage(language?: string | null): AppLanguage {
  if (language && isAppLanguage(language)) {
    return language;
  }
  if (language) {
    const primary = language.split('-')[0]?.toLowerCase();
    if (primary && isAppLanguage(primary)) {
      return primary;
    }
  }
  return DEFAULT_LANGUAGE;
}

function currentOrResolved(language?: string | null): AppLanguage {
  if (language != null && language !== '') {
    return resolveAppLanguage(language);
  }
  return resolveAppLanguage(i18n.language);
}

/** BCP-47 tag for Intl.DateTimeFormat (English uses European en-GB). */
export function getDateBcp47Tag(language?: string | null): string {
  return LANGUAGE_METADATA[currentOrResolved(language)].bcp47;
}

/** date-fns Locale matching the active (or provided) app language. */
export function getDateFnsLocale(language?: string | null): Locale {
  return DATE_FNS_LOCALES[currentOrResolved(language)];
}
