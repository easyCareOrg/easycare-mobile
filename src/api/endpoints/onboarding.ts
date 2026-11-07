import { apiDelete, apiPost } from '@/api/client';
import type {
  AcceptInvitationRequest,
  CreateCircleRequest,
  CreateInvitationRequest,
  InvitationResponse,
  OnboardingCircleResponse,
} from '@/api/types';

export function createCircle(payload: CreateCircleRequest): Promise<OnboardingCircleResponse> {
  return apiPost<OnboardingCircleResponse>('/api/onboarding/create-circle', payload);
}

export function acceptInvitation(
  payload: AcceptInvitationRequest,
): Promise<OnboardingCircleResponse> {
  return apiPost<OnboardingCircleResponse>('/api/onboarding/accept-invitation', payload);
}

export function createInvitation(
  elderlyId: string,
  payload: CreateInvitationRequest,
): Promise<InvitationResponse> {
  return apiPost<InvitationResponse>(`/api/elderlies/${elderlyId}/invitations`, payload);
}

export async function deleteMyAccount(): Promise<void> {
  await apiDelete<null>('/api/onboarding/account');
}
