import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { AuthResponse, AuthUser, OnboardingCircleResponse, Role } from '@/api/types';

export type WizardElderlyDraft = {
  firstName: string;
  lastName: string;
  birthDate: string | null;
  bloodType: string | null;
  allergies: string | null;
};

export type PendingCircleSession = {
  elderlyId: string;
  elderlyFirstName: string;
  roles: Role[];
  auth: AuthResponse;
};

type OnboardingWizardContextType = {
  draft: WizardElderlyDraft;
  setBasicInfo: (input: { firstName: string; lastName: string; birthDate: string | null }) => void;
  setMedicalInfo: (input: { bloodType: string | null; allergies: string | null }) => void;
  clearMedicalInfo: () => void;
  pendingCircle: PendingCircleSession | null;
  setPendingCircle: (response: OnboardingCircleResponse) => void;
  clearPendingCircle: () => void;
  authUserFromPending: () => AuthUser | null;
};

const emptyDraft: WizardElderlyDraft = {
  firstName: '',
  lastName: '',
  birthDate: null,
  bloodType: null,
  allergies: null,
};

const OnboardingWizardContext = createContext<OnboardingWizardContextType | undefined>(undefined);

export function authUserFromAuthResponse(
  auth: AuthResponse,
  overrides?: Partial<AuthUser>,
): AuthUser {
  return {
    userId: auth.userId,
    email: auth.email,
    firstName: auth.firstName,
    lastName: auth.lastName,
    role: auth.role,
    onboardingComplete: auth.onboardingComplete,
    ...overrides,
  };
}

export function OnboardingWizardProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<WizardElderlyDraft>(emptyDraft);
  const [pendingCircle, setPendingCircleState] = useState<PendingCircleSession | null>(null);

  const setBasicInfo = useCallback(
    (input: { firstName: string; lastName: string; birthDate: string | null }) => {
      setDraft((prev) => ({
        ...prev,
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        birthDate: input.birthDate,
      }));
    },
    [],
  );

  const setMedicalInfo = useCallback(
    (input: { bloodType: string | null; allergies: string | null }) => {
      setDraft((prev) => ({
        ...prev,
        bloodType: input.bloodType,
        allergies: input.allergies?.trim() ? input.allergies.trim() : null,
      }));
    },
    [],
  );

  const clearMedicalInfo = useCallback(() => {
    setDraft((prev) => ({
      ...prev,
      bloodType: null,
      allergies: null,
    }));
  }, []);

  const setPendingCircle = useCallback((response: OnboardingCircleResponse) => {
    setPendingCircleState({
      elderlyId: response.elderlyId,
      elderlyFirstName: response.elderlyFirstName,
      roles: response.roles,
      auth: response.auth,
    });
  }, []);

  const clearPendingCircle = useCallback(() => {
    setPendingCircleState(null);
  }, []);

  const authUserFromPending = useCallback(() => {
    if (!pendingCircle) {
      return null;
    }
    return authUserFromAuthResponse(pendingCircle.auth);
  }, [pendingCircle]);

  const value = useMemo(
    () => ({
      draft,
      setBasicInfo,
      setMedicalInfo,
      clearMedicalInfo,
      pendingCircle,
      setPendingCircle,
      clearPendingCircle,
      authUserFromPending,
    }),
    [
      draft,
      setBasicInfo,
      setMedicalInfo,
      clearMedicalInfo,
      pendingCircle,
      setPendingCircle,
      clearPendingCircle,
      authUserFromPending,
    ],
  );

  return (
    <OnboardingWizardContext.Provider value={value}>{children}</OnboardingWizardContext.Provider>
  );
}

export function useOnboardingWizard(): OnboardingWizardContextType {
  const context = useContext(OnboardingWizardContext);
  if (!context) {
    throw new Error('useOnboardingWizard must be used within OnboardingWizardProvider');
  }
  return context;
}
