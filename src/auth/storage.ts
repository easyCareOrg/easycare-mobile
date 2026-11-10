import * as SecureStore from 'expo-secure-store';
import type { AuthUser, Role } from '@/api/types';

const TOKEN_KEY = 'easycare.accessToken';
const REFRESH_TOKEN_KEY = 'easycare.refreshToken';
const USER_KEY = 'easycare.user';

function normalizeStoredUser(raw: unknown): AuthUser | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const value = raw as Partial<AuthUser>;
  if (
    typeof value.userId !== 'string' ||
    typeof value.email !== 'string' ||
    typeof value.firstName !== 'string' ||
    typeof value.lastName !== 'string'
  ) {
    return null;
  }

  const role =
    value.role === 'FAMILY_COORDINATOR' || value.role === 'CAREGIVER' ? (value.role as Role) : null;

  // Legacy sessions (pre-Google) have no onboardingComplete; treat them as done.
  const onboardingComplete =
    typeof value.onboardingComplete === 'boolean' ? value.onboardingComplete : true;

  return {
    userId: value.userId,
    email: value.email,
    firstName: value.firstName,
    lastName: value.lastName,
    role,
    onboardingComplete,
  };
}

export async function saveSession(
  accessToken: string,
  user: AuthUser,
  refreshToken?: string | null,
): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, accessToken);
  if (refreshToken) {
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken);
  } else {
    await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  }
  await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
}

export async function getAccessToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function getRefreshToken(): Promise<string | null> {
  return SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
}

export async function getStoredUser(): Promise<AuthUser | null> {
  const raw = await SecureStore.getItemAsync(USER_KEY);
  if (!raw) {
    return null;
  }

  try {
    return normalizeStoredUser(JSON.parse(raw));
  } catch {
    return null;
  }
}

export async function clearSession(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  await SecureStore.deleteItemAsync(USER_KEY);
}
