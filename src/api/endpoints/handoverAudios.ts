import { apiClient } from '@/api/client';
import type { ApiResponse } from '@/api/types';

export type HandoverAudioProcessingStatus =
  'PENDING' | 'UPLOADING' | 'UPLOADED' | 'PROCESSING' | 'EXTRACTING' | 'COMPLETED' | 'ERROR';

export type HandoverAudioUrlType = 'LOCAL' | 'REMOTE';

export type HandoverAudioResponse = {
  id: string;
  elderlyId: string;
  caregiverId: string;
  audioUrl: string;
  urlType: HandoverAudioUrlType;
  processingStatus: HandoverAudioProcessingStatus;
  transcriptionText: string | null;
  summaryText: string | null;
  extractedTags: string | null;
  recordedAt: string;
  createdAt: string;
  updatedAt: string;
};

const UPLOAD_TIMEOUT_MS = 60_000;

function deriveFilename(localFileUri: string): string {
  const withoutQuery = localFileUri.split('?')[0] ?? localFileUri;
  const slash = withoutQuery.lastIndexOf('/');
  const name = slash >= 0 ? withoutQuery.slice(slash + 1) : withoutQuery;
  return name || 'handover-audio.m4a';
}

function deriveMimeType(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.m4a') || lower.endsWith('.mp4')) {
    return 'audio/mp4';
  }
  if (lower.endsWith('.mp3')) {
    return 'audio/mpeg';
  }
  if (lower.endsWith('.wav')) {
    return 'audio/wav';
  }
  if (lower.endsWith('.caf')) {
    return 'audio/x-caf';
  }
  return 'application/octet-stream';
}

/**
 * Uploads a local audio file to the backend (Cloudinary via multipart).
 * The handover row must already exist on the server (sync push first).
 */
export async function uploadHandoverAudio(
  id: string,
  localFileUri: string,
): Promise<HandoverAudioResponse> {
  const filename = deriveFilename(localFileUri);
  const formData = new FormData();
  formData.append('file', {
    uri: localFileUri,
    name: filename,
    type: deriveMimeType(filename),
  } as unknown as Blob);

  const response = await apiClient.post<ApiResponse<HandoverAudioResponse>>(
    `/api/handover-audios/${id}/audio`,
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

/**
 * Returns a short-lived signed Cloudinary delivery URL for playback.
 * Prefer this over a cached remote URL when the user taps play.
 */
export async function fetchHandoverAudioPlaybackUrl(id: string): Promise<string> {
  const response = await apiClient.get<ApiResponse<{ audioUrl: string }>>(
    `/api/handover-audios/${id}/playback-url`,
  );
  return response.data.data.audioUrl;
}
