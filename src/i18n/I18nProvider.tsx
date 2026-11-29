import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_METADATA,
  SUPPORTED_LANGUAGES,
  type AppLanguage,
  type LanguageMetadata,
} from './config';
import { resolveInitialLanguage } from './detector';
import { i18n, setAppLanguage } from './instance';
import { languageStorage, type LanguageStorage } from './storage';

export type I18nContextValue = {
  isReady: boolean;
  language: AppLanguage;
  languages: typeof LANGUAGE_METADATA;
  supportedLanguages: typeof SUPPORTED_LANGUAGES;
  setLanguage: (language: AppLanguage) => Promise<void>;
};

const I18nContext = createContext<I18nContextValue | null>(null);

type I18nProviderProps = {
  children: ReactNode;
  storage?: LanguageStorage;
};

export function I18nProvider({ children, storage = languageStorage }: I18nProviderProps) {
  const [language, setLanguageState] = useState<AppLanguage>(DEFAULT_LANGUAGE);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const resolved = await resolveInitialLanguage(storage);
      if (cancelled) {
        return;
      }
      await i18n.changeLanguage(resolved);
      if (cancelled) {
        return;
      }
      setLanguageState(resolved);
      setIsReady(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [storage]);

  const setLanguage = useCallback(
    async (next: AppLanguage) => {
      const applied = await setAppLanguage(next, storage);
      setLanguageState(applied);
    },
    [storage],
  );

  const value: I18nContextValue = {
    isReady,
    language,
    languages: LANGUAGE_METADATA,
    supportedLanguages: SUPPORTED_LANGUAGES,
    setLanguage,
  };

  return (
    <I18nextProvider i18n={i18n}>
      <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
    </I18nextProvider>
  );
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return ctx;
}

export type { LanguageMetadata };
