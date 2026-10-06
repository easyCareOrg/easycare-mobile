import { apiPost } from '@/api/client';
import type { AuthResponse, LoginRequest, RegisterRequest } from '@/api/types';

export function login(payload: LoginRequest): Promise<AuthResponse> {
  return apiPost<AuthResponse>('/api/auth/login', payload);
}

export function register(payload: RegisterRequest): Promise<AuthResponse> {
  return apiPost<AuthResponse>('/api/auth/register', payload);
}
