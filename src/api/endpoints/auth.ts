import { apiPost } from '@/api/client';
import type {
  AuthResponse,
  GoogleAuthRequest,
  LoginRequest,
  LogoutRequest,
  RefreshTokenRequest,
  RegisterRequest,
} from '@/api/types';

const LOGOUT_TIMEOUT_MS = 3_500;

export function login(payload: LoginRequest): Promise<AuthResponse> {
  return apiPost<AuthResponse>('/api/auth/login', payload);
}

export function register(payload: RegisterRequest): Promise<AuthResponse> {
  return apiPost<AuthResponse>('/api/auth/register', payload);
}

export function loginWithGoogle(payload: GoogleAuthRequest): Promise<AuthResponse> {
  return apiPost<AuthResponse>('/api/auth/google', payload);
}

export function refreshSession(refreshToken: string): Promise<AuthResponse> {
  return apiPost<AuthResponse>('/api/auth/refresh', {
    refreshToken,
  } satisfies RefreshTokenRequest);
}

export async function logoutSession(refreshToken: string | null): Promise<void> {
  if (!refreshToken) {
    return;
  }
  await apiPost<null>('/api/auth/logout', { refreshToken } satisfies LogoutRequest, {
    timeout: LOGOUT_TIMEOUT_MS,
  });
}
