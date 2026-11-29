import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { LANGUAGE_STORAGE_KEY } from './config';

export type LanguageStorage = {
  getLanguage: () => Promise<string | null>;
  setLanguage: (language: string) => Promise<void>;
};

const memoryFallback = new Map<string, string>();

function canUseLocalStorage(): boolean {
  try {
    return typeof globalThis.localStorage?.getItem === 'function';
  } catch {
    return false;
  }
}

async function readWithFallback(): Promise<string | null> {
  if (Platform.OS !== 'web') {
    try {
      return await SecureStore.getItemAsync(LANGUAGE_STORAGE_KEY);
    } catch {
      // SecureStore may be unavailable in Node tests or before a native rebuild.
    }
  }

  if (canUseLocalStorage()) {
    try {
      return globalThis.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    } catch {
      // Ignore web storage failures and fall through to memory.
    }
  }

  return memoryFallback.get(LANGUAGE_STORAGE_KEY) ?? null;
}

async function writeWithFallback(language: string): Promise<void> {
  if (Platform.OS !== 'web') {
    try {
      await SecureStore.setItemAsync(LANGUAGE_STORAGE_KEY, language);
      return;
    } catch {
      // Fall through to web/memory storage.
    }
  }

  if (canUseLocalStorage()) {
    try {
      globalThis.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
      return;
    } catch {
      // Fall through to memory.
    }
  }

  memoryFallback.set(LANGUAGE_STORAGE_KEY, language);
}

export const languageStorage: LanguageStorage = {
  getLanguage: readWithFallback,
  setLanguage: writeWithFallback,
};

/** Test helper: replace SecureStore-backed persistence without touching auth keys. */
export function createMemoryLanguageStorage(
  initial: string | null = null,
): LanguageStorage & { store: Map<string, string> } {
  const store = new Map<string, string>();
  if (initial !== null) {
    store.set(LANGUAGE_STORAGE_KEY, initial);
  }
  return {
    store,
    getLanguage: async () => store.get(LANGUAGE_STORAGE_KEY) ?? null,
    setLanguage: async (language: string) => {
      store.set(LANGUAGE_STORAGE_KEY, language);
    },
  };
}
