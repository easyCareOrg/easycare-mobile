import { Platform } from 'react-native';
import Constants from 'expo-constants';

/**
 * Obtiene dinámicamente la IP del ordenador que ejecuta el servidor de desarrollo (Metro).
 * Expo conoce esta dirección porque es la que usa el móvil para comunicarse con el PC.
 */
function getDevServerIp(): string | null {
  // 1. Expo expone la dirección 'IP:puerto' de Metro en hostUri
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const ip = hostUri.split(':')[0];
    if (ip && ip !== 'localhost' && ip !== '127.0.0.1') {
      return ip;
    }
  }

  // 2. Alternativa compatible con Development Builds y Expo Go
  const debuggerHost =
    Constants.expoGoConfig?.debuggerHost ??
    (Constants as { manifest?: { debuggerHost?: string } }).manifest?.debuggerHost;
  if (debuggerHost) {
    const ip = debuggerHost.split(':')[0];
    if (ip && ip !== 'localhost' && ip !== '127.0.0.1') {
      return ip;
    }
  }

  return null;
}

/**
 * URL base por defecto según la plataforma si no se detecta la IP del dev server:
 * - Emulador Android: 10.0.2.2:8090
 * - iOS / Web: localhost:8090
 */
const PLATFORM_DEFAULT_API_URL =
  Platform.select({
    android: 'http://10.0.2.2:8090',
    ios: 'http://localhost:8090',
    default: 'http://localhost:8090',
  }) ?? 'http://localhost:8090';

function resolveApiUrl(): string {
  // 1. Prioridad máxima: variable de entorno explícita (p. ej. en producción o staging)
  const fromEnv = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (fromEnv && fromEnv.length > 0) {
    return fromEnv.replace(/\/+$/, '');
  }

  // 2. En desarrollo: auto-detección dinámica de la IP de la máquina de Metro
  if (__DEV__) {
    const devServerIp = getDevServerIp();
    if (devServerIp) {
      const autoUrl = `http://${devServerIp}:8090`;
      console.log(`[env] IP detectada automáticamente para backend: ${autoUrl}`);
      return autoUrl;
    }
  }

  // 3. Fallback por plataforma si no se pudo auto-detectar
  const fallbackUrl = PLATFORM_DEFAULT_API_URL.replace(/\/+$/, '');
  if (__DEV__) {
    console.warn(`[env] Usando URL por defecto de plataforma: ${fallbackUrl}`);
  }
  return fallbackUrl;
}

export const env = {
  apiUrl: resolveApiUrl(),
  isDev: __DEV__,
  requestTimeoutMs: 15_000,
} as const;
