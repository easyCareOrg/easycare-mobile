import {
  GoogleSignin,
  isErrorWithCode,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import { env } from '@/config/env';

let configured = false;

function ensureConfigured(): void {
  if (configured) {
    return;
  }
  if (!env.googleWebClientId) {
    throw new Error(
      'Falta EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID. Configúralo en .env y reconstruye el cliente de desarrollo.',
    );
  }
  GoogleSignin.configure({
    webClientId: env.googleWebClientId,
    iosClientId: env.googleIosClientId || undefined,
    offlineAccess: false,
  });
  configured = true;
}

export type GoogleSignInResult =
  | { ok: true; idToken: string }
  | { ok: false; cancelled: true }
  | { ok: false; cancelled: false; message: string };

/**
 * Opens the native Google account picker and returns an ID token for the backend.
 */
export async function signInWithGoogle(): Promise<GoogleSignInResult> {
  try {
    ensureConfigured();
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();

    if (response.type === 'cancelled') {
      return { ok: false, cancelled: true };
    }

    const idToken = response.data.idToken;
    if (!idToken) {
      return {
        ok: false,
        cancelled: false,
        message: 'Google no devolvió un idToken. Revisa el Web Client ID.',
      };
    }

    return { ok: true, idToken };
  } catch (error) {
    if (isErrorWithCode(error) && error.code === statusCodes.SIGN_IN_CANCELLED) {
      return { ok: false, cancelled: true };
    }
    if (isErrorWithCode(error) && error.code === statusCodes.IN_PROGRESS) {
      return { ok: false, cancelled: false, message: 'Inicio de sesión con Google en curso' };
    }
    if (isErrorWithCode(error) && error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      return {
        ok: false,
        cancelled: false,
        message: 'Google Play Services no está disponible en este dispositivo',
      };
    }
    const message = error instanceof Error ? error.message : 'No se pudo iniciar sesión con Google';
    return { ok: false, cancelled: false, message };
  }
}

export async function signOutGoogle(): Promise<void> {
  try {
    ensureConfigured();
    await GoogleSignin.signOut();
  } catch {
    // Best-effort; local session logout still proceeds.
  }
}
