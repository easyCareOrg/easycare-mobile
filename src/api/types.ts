export type Role = 'FAMILY_COORDINATOR' | 'CAREGIVER';

/** Envelope returned by kedeia-backend for all REST responses. */
export type ApiResponse<T> = {
  status: number;
  message: string;
  data: T;
};

export type AuthUser = {
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
};

export type AuthResponse = {
  accessToken: string;
  tokenType: string;
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
};

export type LoginRequest = {
  email: string;
  password: string;
};

export type RegisterRequest = {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  role: Role;
};

export type HealthStatus = 'UP' | 'DOWN' | 'UNKNOWN';

export type HealthResponse = {
  status: HealthStatus;
};

export type TaskStatus = 'PENDING' | 'COMPLETED' | 'SKIPPED';

export type RoutineRecurrence = 'DAILY' | 'WEEKLY' | 'CUSTOM';

/** Mirrors `FamilyCoordinatorResponse` in kedeia-backend (GET /api/elderly/family-coordinator). */
export type FamilyCoordinatorResponse = {
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
  elderlyId: string;
};

/** Mirrors `RoutineResponse` in kedeia-backend. `scheduledTime` is "HH:mm" or "HH:mm:ss". */
export type RoutineResponse = {
  id: string;
  elderlyId: string;
  title: string;
  description: string | null;
  recurrence: RoutineRecurrence;
  scheduledTime: string | null;
};

/** Body of POST /api/routines (`CreateRoutineRequest`). */
export type CreateRoutineRequest = {
  elderlyId: string;
  title: string;
  description: string;
  recurrence: RoutineRecurrence;
  scheduledTime: string;
};

/** Body of PUT /api/routines/{id} (`UpdateRoutineRequest`). */
export type UpdateRoutineRequest = CreateRoutineRequest;

/** Routine fields edited in the form (the elderly id comes from the family coordinator). */
export type RoutineDraft = Omit<CreateRoutineRequest, 'elderlyId'>;

/** Mirrors `DailyTaskResponse` in kedeia-backend. */
export type DailyTask = {
  id: string;
  elderlyId: string;
  routineId: string | null;
  routineTitle: string | null;
  routineDescription: string | null;
  scheduledTime: string | null;
  recurrence: RoutineRecurrence | null;
  caregiverId: string | null;
  caregiverName: string | null;
  scheduledDate: string;
  status: TaskStatus;
  completedAt: string | null;
  notes: string | null;
};

/** Body of POST /api/daily-tasks (`CreateDailyTaskRequest`). */
export type CreateDailyTaskRequest = {
  elderlyId: string;
  routineId: string;
  caregiverId?: string | null;
  scheduledDate: string;
  notes?: string | null;
};
