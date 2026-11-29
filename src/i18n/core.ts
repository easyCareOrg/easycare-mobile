import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_METADATA,
  NAMESPACES,
  isAppLanguage,
  type AppLanguage,
} from './config';
import { resources } from './resources';
import './types';

/**
 * i18next bootstrap without native storage dependencies, so `src/domain/`,
 * repositories and services can import `t` and still run under Node tests.
 */
if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources,
    lng: DEFAULT_LANGUAGE,
    fallbackLng: DEFAULT_LANGUAGE,
    defaultNS: 'common',
    ns: [...NAMESPACES],
    interpolation: { escapeValue: false },
    returnNull: false,
    initAsync: false,
  });
}

export function getAppLanguage(): AppLanguage {
  return isAppLanguage(i18n.language) ? i18n.language : DEFAULT_LANGUAGE;
}

export function getAcceptLanguageHeader(language?: AppLanguage | string | null): string {
  const resolved =
    language != null && language !== ''
      ? isAppLanguage(language)
        ? language
        : DEFAULT_LANGUAGE
      : getAppLanguage();
  return LANGUAGE_METADATA[resolved].bcp47;
}

export const t = i18n.t.bind(i18n);

export { i18n };
