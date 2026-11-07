import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';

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

function resolveApiUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL?.trim();

  // 1. Servidor remoto / producción (HTTPS o dominio externo)
  if (
    fromEnv &&
    !fromEnv.includes('localhost') &&
    !fromEnv.includes('10.0.2.2') &&
    !fromEnv.includes('127.0.0.1') &&
    fromEnv.startsWith('https://')
  ) {
    return fromEnv.replace(/\/+$/, '');
  }

  // 2. EMULADOR / SIMULADOR (Device.isDevice === false)
  if (!Device.isDevice) {
    const emulatorUrl =
      Platform.select({
        android: 'http://10.0.2.2:8090',
        ios: 'http://localhost:8090',
        default: 'http://localhost:8090',
      }) ?? 'http://localhost:8090';

    if (__DEV__) {
      console.log(`[env] Emulador detectado. Usando backend: ${emulatorUrl}`);
    }
    return emulatorUrl;
  }

  // 3. DISPOSITIVO FÍSICO (Device.isDevice === true)
  // 3a. En desarrollo con Metro activo: auto-detecta la IP del PC en tiempo real
  if (__DEV__) {
    const devServerIp = getDevServerIp();
    if (devServerIp) {
      const autoUrl = `http://${devServerIp}:8090`;
      console.log(`[env] Dispositivo físico con Metro. IP detectada dinámicamente: ${autoUrl}`);
      return autoUrl;
    }
  }

  // 3b. Build instalada (APK standalone sin Metro) o fallo de auto-detección:
  // Usa la IP LAN configurada en .env si es apta para móvil físico
  if (
    fromEnv &&
    fromEnv.length > 0 &&
    !fromEnv.includes('10.0.2.2') &&
    !fromEnv.includes('localhost') &&
    !fromEnv.includes('127.0.0.1')
  ) {
    return fromEnv.replace(/\/+$/, '');
  }

  // 3c. Fallback por defecto si no hay Metro y en .env venía 10.0.2.2 o estaba vacío
  const fallbackLanUrl = (fromEnv || 'http://192.168.1.131:8090').replace(/\/+$/, '');
  if (__DEV__) {
    console.warn(`[env] Dispositivo físico sin Metro. Usando IP LAN fallback: ${fallbackLanUrl}`);
  }
  return fallbackLanUrl;
}

export const env = {
  apiUrl: resolveApiUrl(),
  isDev: __DEV__,
  requestTimeoutMs: 15_000,
  /** Web OAuth client ID — required by Google Sign-In to return an idToken on Android. */
  googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() || '',
  /** iOS OAuth client ID (optional; native iOS config can also come from the Expo plugin). */
  googleIosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim() || '',
} as const;
