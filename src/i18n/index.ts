export { getAcceptLanguageHeader, getAppLanguage, i18n, setAppLanguage, t } from './instance';
export {
  DEFAULT_LANGUAGE,
  LANGUAGE_METADATA,
  LANGUAGE_STORAGE_KEY,
  NAMESPACES,
  SUPPORTED_LANGUAGES,
  isAppLanguage,
  type AppLanguage,
  type AppNamespace,
  type LanguageMetadata,
} from './config';
export { detectDeviceLanguageTag, normalizeLanguageTag, resolveInitialLanguage } from './detector';
export { getDateBcp47Tag, getDateFnsLocale, resolveAppLanguage } from './dateLocale';
export { createMemoryLanguageStorage, languageStorage, type LanguageStorage } from './storage';
export { resources } from './resources';
export { I18nProvider, useI18n, type I18nContextValue } from './I18nProvider';
