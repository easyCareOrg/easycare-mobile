import {
  GoogleSignin,
  isErrorWithCode,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import { env } from '@/config/env';
import { t } from '@/i18n/core';

let configured = false;

function ensureConfigured(): void {
  if (configured) {
    return;
  }
  if (!env.googleWebClientId) {
    throw new Error(t('auth:google.missingClientId'));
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
        message: t('auth:google.missingIdToken'),
      };
    }

    return { ok: true, idToken };
  } catch (error) {
    if (isErrorWithCode(error) && error.code === statusCodes.SIGN_IN_CANCELLED) {
      return { ok: false, cancelled: true };
    }
    if (isErrorWithCode(error) && error.code === statusCodes.IN_PROGRESS) {
      return { ok: false, cancelled: false, message: t('auth:google.inProgress') };
    }
    if (isErrorWithCode(error) && error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      return {
        ok: false,
        cancelled: false,
        message: t('auth:google.playServicesUnavailable'),
      };
    }
    const message = error instanceof Error ? error.message : t('auth:google.failed');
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
