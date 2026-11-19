export type Role = 'FAMILY_COORDINATOR' | 'CAREGIVER' | 'ELDERLY';

/** Envelope returned by easycare-backend for all REST responses. */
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
  /** Legacy account role; null for new Google users until onboarding. */
  role: Role | null;
  onboardingComplete: boolean;
};

export type AuthResponse = {
  accessToken: string;
  refreshToken?: string | null;
  tokenType: string;
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role | null;
  onboardingComplete: boolean;
};

export type GoogleAuthRequest = {
  idToken: string;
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
  /** Optional legacy field; omit so the user enters multi-path onboarding. */
  role?: Role | null;
};

export type CreateCircleRequest = {
  firstName: string;
  lastName: string;
  birthDate?: string | null;
  bloodType?: string | null;
  allergies?: string | null;
  /** SIP health card number, digits only. */
  sipNumber?: string | null;
  /** Comma-separated list, e.g. "Hipertensión arterial, Diabetes tipo 2". */
  pathologies?: string | null;
  doctorName?: string | null;
  doctorPhone?: string | null;
  alsoCaregiver: boolean;
};

export type UpdateElderlyRequest = {
  firstName: string;
  lastName: string;
  birthDate?: string | null;
  bloodType?: string | null;
  allergies?: string | null;
  /** SIP health card number, digits only. */
  sipNumber?: string | null;
  /** Comma-separated list, e.g. "Hipertensión arterial, Diabetes tipo 2". */
  pathologies?: string | null;
  doctorName?: string | null;
  doctorPhone?: string | null;
};

export type ElderlyResponse = {
  id: string;
  firstName: string;
  lastName: string;
  birthDate: string | null;
  bloodType: string | null;
  allergies: string | null;
  sipNumber: string | null;
  pathologies: string | null;
  doctorName: string | null;
  doctorPhone: string | null;
};

export type AcceptInvitationRequest = {
  code: string;
};

export type CreateInvitationRequest = {
  roles: Role[];
};

export type OnboardingCircleResponse = {
  elderlyId: string;
  elderlyFirstName: string;
  roles: Role[];
  auth: AuthResponse;
};

export type InvitationResponse = {
  id: string;
  code: string;
  elderlyId: string;
  elderlyName: string;
  roles: Role[];
  expiresAt: string;
};

export type RefreshTokenRequest = {
  refreshToken: string;
};

export type LogoutRequest = {
  refreshToken: string | null;
};

export type HealthStatus = 'UP' | 'DOWN' | 'UNKNOWN';

export type HealthResponse = {
  status: HealthStatus;
};
