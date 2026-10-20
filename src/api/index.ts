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
export { getFamilyCoordinator } from './endpoints/elderly';
export { createRoutine, updateRoutine } from './endpoints/routines';
export { createDailyTask, deleteDailyTask, getDailyTasks } from './endpoints/dailyTasks';
export type {
  ApiResponse,
  AuthResponse,
  AuthUser,
  CreateDailyTaskRequest,
  CreateRoutineRequest,
  DailyTask,
  FamilyCoordinatorResponse,
  HealthResponse,
  HealthStatus,
  LoginRequest,
  RegisterRequest,
  Role,
  RoutineDraft,
  RoutineRecurrence,
  RoutineResponse,
  TaskStatus,
  UpdateRoutineRequest,
} from './types';
export type {
  PullSyncResponse,
  PushSyncRequest,
  SyncChanges,
  SyncTableChanges,
} from './endpoints/sync';
