export const SUPPORTED_LANGUAGES = ['es', 'ca', 'en'] as const;

export type AppLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const DEFAULT_LANGUAGE: AppLanguage = 'es';

export const LANGUAGE_STORAGE_KEY = 'easycare.appLanguage';

export const NAMESPACES = [
  'common',
  'auth',
  'onboarding',
  'home',
  'medication',
  'activities',
  'logbook',
  'shifts',
  'timeEntries',
  'careCircle',
  'familyChat',
  'emergencyCard',
  'weeklyReport',
  'notifications',
  'pantry',
  'profile',
  'elderly',
  'errors',
] as const;

export type AppNamespace = (typeof NAMESPACES)[number];

export type LanguageMetadata = {
  nativeName: string;
  bcp47: string;
};

export const LANGUAGE_METADATA: Record<AppLanguage, LanguageMetadata> = {
  es: { nativeName: 'Español', bcp47: 'es-ES' },
  ca: { nativeName: 'Valencià', bcp47: 'ca-ES' },
  en: { nativeName: 'English', bcp47: 'en-GB' },
};

export function isAppLanguage(value: string): value is AppLanguage {
  return (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
}
