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

  // 3c. Sin Metro ni URL válida configurada para dispositivo físico
  const fallbackUrl = (fromEnv || '').replace(/\/+$/, '');
  if (!fallbackUrl) {
    const message =
      '[env] EXPO_PUBLIC_API_URL no está configurada para dispositivo físico sin Metro.';
    if (__DEV__) {
      console.warn(message);
    } else {
      console.error(message);
    }
  } else if (__DEV__) {
    console.warn(`[env] Dispositivo físico sin Metro. Usando URL configurada: ${fallbackUrl}`);
  }
  return fallbackUrl;
}

/**
 * Strict local/LAN apiUrl check without URL.hostname (RN 0.86 mishandles IPv6 / userinfo).
 * Whole-string http://localhost | [::1] | IPv4, optional port/path; no userinfo or domains.
 */
const LOCAL_HTTP_API_URL =
  /^http:\/\/(localhost|\[::1\]|(?:\d{1,3}\.){3}\d{1,3})(?::\d{1,5})?(?:\/[^\s]*)?$/;

function isLoopbackOrPrivateIpv4(host: string): boolean {
  const octets = host.split('.');
  if (octets.length !== 4) {
    return false;
  }

  const parts = octets.map((part) => Number(part));
  if (parts.some((n, i) => !Number.isInteger(n) || n < 0 || n > 255 || octets[i] !== String(n))) {
    return false;
  }

  const [a, b] = parts;
  if (a === 127) {
    return true; // loopback 127.0.0.0/8 (includes 127.0.0.1)
  }
  if (a === 10) {
    return true; // 10.0.0.0/8 (includes 10.0.2.2)
  }
  if (a === 172 && b >= 16 && b <= 31) {
    return true; // 172.16.0.0/12
  }
  if (a === 192 && b === 168) {
    return true; // 192.168.0.0/16
  }

  return false;
}

function isLocalDevApiUrl(apiUrl: string): boolean {
  const match = LOCAL_HTTP_API_URL.exec(apiUrl.trim());
  if (!match) {
    return false;
  }

  const host = match[1];
  if (host === 'localhost' || host === '[::1]') {
    return true;
  }

  return isLoopbackOrPrivateIpv4(host);
}

const apiUrl = resolveApiUrl();

export const env = {
  apiUrl,
  isDev: __DEV__,
  /** Local/LAN backend suitable for built-in demo quick access. */
  isLocalBackend: isLocalDevApiUrl(apiUrl),
  requestTimeoutMs: 60_000,
  /** Web OAuth client ID — required by Google Sign-In to return an idToken on Android. */
  googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() || '',
  /** iOS OAuth client ID (optional; native iOS config can also come from the Expo plugin). */
  googleIosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim() || '',
} as const;
