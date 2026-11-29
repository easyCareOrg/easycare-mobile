import { getAppLanguage, i18n } from './core';
import { isAppLanguage, type AppLanguage } from './config';
import { languageStorage, type LanguageStorage } from './storage';

export { getAcceptLanguageHeader, getAppLanguage, i18n, t } from './core';

/**
 * Change the active language, persist it, and keep Accept-Language in sync.
 * Safe to call outside React (domain/services).
 */
export async function setAppLanguage(
  language: AppLanguage,
  storage: LanguageStorage = languageStorage,
): Promise<AppLanguage> {
  if (!isAppLanguage(language)) {
    return getAppLanguage();
  }
  await storage.setLanguage(language);
  await i18n.changeLanguage(language);
  return language;
}
