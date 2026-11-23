import { apiClient } from '@/api/client';
import type { ApiResponse } from '@/api/types';

export type FamilyMessageMediaUrlType = 'LOCAL' | 'REMOTE';

export type FamilyMessageMediaResponse = {
  id: string;
  elderlyId: string;
  senderId: string;
  body: string;
  contentType: string;
  mediaUrl: string;
  mediaUrlType: FamilyMessageMediaUrlType;
  createdAt: string;
  updatedAt: string;
};

const UPLOAD_TIMEOUT_MS = 60_000;

function deriveFilename(localFileUri: string): string {
  const withoutQuery = localFileUri.split('?')[0] ?? localFileUri;
  const slash = withoutQuery.lastIndexOf('/');
  const name = slash >= 0 ? withoutQuery.slice(slash + 1) : withoutQuery;
  return name || 'chat-image.jpg';
}

function deriveMimeType(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.png')) {
    return 'image/png';
  }
  if (lower.endsWith('.webp')) {
    return 'image/webp';
  }
  if (lower.endsWith('.heic') || lower.endsWith('.heif')) {
    return 'image/heic';
  }
  if (lower.endsWith('.gif')) {
    return 'image/gif';
  }
  return 'image/jpeg';
}

/**
 * Uploads a local image file for a family chat message (Cloudinary via multipart).
 * The message row must already exist on the server (sync push first).
 */
export async function uploadFamilyMessageImage(
  id: string,
  localFileUri: string,
): Promise<FamilyMessageMediaResponse> {
  const filename = deriveFilename(localFileUri);
  const formData = new FormData();
  formData.append('file', {
    uri: localFileUri,
    name: filename,
    type: deriveMimeType(filename),
  } as unknown as Blob);

  const response = await apiClient.post<ApiResponse<FamilyMessageMediaResponse>>(
    `/api/family-messages/${id}/image`,
    formData,
    {
      headers: {
        Accept: 'application/json',
        'Content-Type': 'multipart/form-data',
      },
      timeout: UPLOAD_TIMEOUT_MS,
    },
  );

  return response.data.data;
}

/** Returns a short-lived signed Cloudinary delivery URL for an image message. */
export async function fetchFamilyMessageMediaUrl(id: string): Promise<string> {
  const response = await apiClient.get<ApiResponse<{ mediaUrl: string }>>(
    `/api/family-messages/${id}/media-url`,
  );
  return response.data.data.mediaUrl;
}
