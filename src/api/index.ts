export {
  apiClient,
  apiDelete,
  apiGet,
  apiPost,
  apiPut,
  setAuthTokenGetter,
  setUnauthorizedHandler,
} from './client';
export { ApiError, isApiError } from './errors';
export { getHealth } from './endpoints/health';
export { login, register } from './endpoints/auth';
export { pullSync, pushSync } from './endpoints/sync';
export type {
  ApiResponse,
  AuthResponse,
  AuthUser,
  HealthResponse,
  HealthStatus,
  LoginRequest,
  RegisterRequest,
  Role,
} from './types';
export type {
  PullSyncResponse,
  PushSyncRequest,
  SyncChanges,
  SyncTableChanges,
} from './endpoints/sync';
