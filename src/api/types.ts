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
