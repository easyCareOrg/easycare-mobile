import axios, {
  AxiosError,
  AxiosHeaders,
  type AxiosInstance,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from 'axios';
import { env } from '@/config/env';
import { getAcceptLanguageHeader, t } from '@/i18n/core';
import { coldStartTracker } from './coldStart';
import type { ApiResponse, HealthResponse } from './types';
import { ApiError } from './errors';

/**
 * Token provider hook for the auth layer.
 * AuthContext registers itself here so call sites stay unchanged.
 */
type AuthTokenGetter = () => string | null | Promise<string | null>;
type AuthTokenRefresher = () => Promise<string | null>;
type UnauthorizedHandler = () => void;

type RetriableRequestConfig = InternalAxiosRequestConfig & {
  _retry?: boolean;
  _coldStartId?: number;
};

let getAccessToken: AuthTokenGetter = () => null;
let refreshTokenHandler: AuthTokenRefresher | null = null;
let onUnauthorized: UnauthorizedHandler | null = null;

export function setAuthTokenGetter(getter: AuthTokenGetter): void {
  getAccessToken = getter;
}

export function getCurrentAccessToken(): string | null | Promise<string | null> {
  return getAccessToken();
}

export function setAuthTokenRefresher(refresher: AuthTokenRefresher | null): void {
  refreshTokenHandler = refresher;
}

export async function refreshAccessToken(): Promise<string | null> {
  if (!refreshTokenHandler) {
    return null;
  }
  return refreshTokenHandler();
}

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  onUnauthorized = handler;
}

export function notifyUnauthorized(): void {
  onUnauthorized?.();
}

function createApiClient(): AxiosInstance {
  const client = axios.create({
    baseURL: env.apiUrl,
    timeout: env.requestTimeoutMs,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
  });

  client.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
    (config as RetriableRequestConfig)._coldStartId = coldStartTracker.trackRequestStart();

    const headers = AxiosHeaders.from(config.headers);
    headers.set('Accept-Language', getAcceptLanguageHeader());
    config.headers = headers;

    const requestUrl = config.url ?? '';
    if (requestUrl.includes('/api/auth/')) {
      return config;
    }

    const token = await getAccessToken();

    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
      config.headers = headers;
    }

    return config;
  });

  client.interceptors.response.use(
    (response) => {
      const trackedConfig = response.config as RetriableRequestConfig | undefined;
      if (trackedConfig?._coldStartId !== undefined) {
        coldStartTracker.trackRequestEnd(trackedConfig._coldStartId, true);
      }
      return response;
    },
    async (error: AxiosError<{ error?: string; message?: string; data?: unknown }>) => {
      const originalRequest = error.config as RetriableRequestConfig | undefined;
      if (originalRequest?._coldStartId !== undefined) {
        coldStartTracker.trackRequestEnd(originalRequest._coldStartId, Boolean(error.response));
      }

      if (!error.response) {
        throw new ApiError(t('errors:network.unreachable'), {
          code: 'NETWORK_ERROR',
          details: error.message,
        });
      }

      const { status, data } = error.response;
      const message = data?.message ?? data?.error ?? t('errors:network.serverError', { status });
      const requestUrl = originalRequest?.url ?? '';
      const isAuthEndpoint = requestUrl.includes('/api/auth/');

      if (status === 401 && !isAuthEndpoint) {
        if (originalRequest && !originalRequest._retry && refreshTokenHandler) {
          originalRequest._retry = true;
          const refreshedToken = await refreshTokenHandler();
          if (refreshedToken) {
            const headers = AxiosHeaders.from(originalRequest.headers);
            headers.set('Authorization', `Bearer ${refreshedToken}`);
            originalRequest.headers = headers;
            return client(originalRequest);
          }
        }
        onUnauthorized?.();
      }

      throw new ApiError(message, {
        status,
        code: `HTTP_${status}`,
        details: data?.data ?? data,
      });
    },
  );

  return client;
}

/** Shared Axios instance for all HTTP calls to easycare-backend. */
export const apiClient = createApiClient();

/** POST against an ApiResponse-wrapped endpoint; returns the inner payload. */
export async function apiPost<T>(
  url: string,
  body?: unknown,
  config?: AxiosRequestConfig,
): Promise<T> {
  const response = await apiClient.post<ApiResponse<T>>(url, body, config);
  return response.data.data;
}

/** GET against an ApiResponse-wrapped endpoint; returns the inner payload. */
export async function apiGet<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const response = await apiClient.get<ApiResponse<T>>(url, config);
  return response.data.data;
}

/** PUT against an ApiResponse-wrapped endpoint; returns the inner payload. */
export async function apiPut<T>(
  url: string,
  body?: unknown,
  config?: AxiosRequestConfig,
): Promise<T> {
  const response = await apiClient.put<ApiResponse<T>>(url, body, config);
  return response.data.data;
}

/** DELETE against an ApiResponse-wrapped endpoint; returns the inner payload (usually none). */
export async function apiDelete<T = void>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const response = await apiClient.delete<ApiResponse<T>>(url, config);
  return response.data.data;
}

let activeWarmup: Promise<boolean> | null = null;

/**
 * Sends a silent background health check to wake up the Render container
 * before the user submits credentials or starts an interactive action.
 */
export function warmUpServer(): Promise<boolean> {
  if (!coldStartTracker.isServerLikelyCold()) {
    return Promise.resolve(true);
  }
  if (activeWarmup) {
    return activeWarmup;
  }

  activeWarmup = (async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const { data } = await apiClient.get<HealthResponse>('/actuator/health', {
          timeout: 65_000,
        });
        if (data?.status === 'UP') {
          return true;
        }
      } catch {
        if (!coldStartTracker.isServerLikelyCold()) {
          return true;
        }
        if (attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 2_000));
        }
      }
    }
    return false;
  })().finally(() => {
    activeWarmup = null;
  });

  return activeWarmup;
}
