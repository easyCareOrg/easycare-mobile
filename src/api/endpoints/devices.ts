import { apiDelete, apiPost } from '@/api/client';
import type { ApiResponse } from '@/api/types';

export async function registerPushToken(expoPushToken: string, platform: string): Promise<void> {
  await apiPost<ApiResponse<null>>('/api/devices/push-token', {
    expoPushToken,
    platform,
  });
}

export async function unregisterPushToken(token: string): Promise<void> {
  await apiDelete<ApiResponse<null>>(`/api/devices/push-token?token=${encodeURIComponent(token)}`);
}
