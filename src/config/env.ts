import { Platform } from 'react-native';

/**
 * Defaults by platform when EXPO_PUBLIC_API_URL is not set.
 * - Android emulator reaches the host via 10.0.2.2
 * - iOS simulator can use localhost
 * - Physical devices must set EXPO_PUBLIC_API_URL to your LAN IP
 */
const PLATFORM_DEFAULT_API_URL =
  Platform.select({
    android: 'http://10.0.2.2:8090',
    ios: 'http://localhost:8090',
    default: 'http://localhost:8090',
  }) ?? 'http://localhost:8090';

function resolveApiUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL?.trim();
  const url = (fromEnv && fromEnv.length > 0 ? fromEnv : PLATFORM_DEFAULT_API_URL).replace(
    /\/+$/,
    '',
  );

  if (__DEV__ && !fromEnv) {
    console.warn(
      `[env] EXPO_PUBLIC_API_URL not set. Using platform default: ${url}. ` +
        'Copy .env.example to .env for an explicit value.',
    );
  }

  return url;
}

export const env = {
  apiUrl: resolveApiUrl(),
  isDev: __DEV__,
  requestTimeoutMs: 15_000,
} as const;
