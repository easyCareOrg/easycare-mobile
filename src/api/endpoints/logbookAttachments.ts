import { apiClient } from '@/api/client';
import type { ApiResponse } from '@/api/types';
import type {
  LogbookAttachmentEntryType,
  LogbookAttachmentUploadStatus,
  LogbookAttachmentUrlType,
} from '@/database/models/LogbookAttachment';

export type LogbookAttachmentApiResponse = {
  id: string;
  elderlyId: string;
  caregiverId: string;
  entryType: LogbookAttachmentEntryType;
  entryId: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  fileUrl: string;
  urlType: LogbookAttachmentUrlType;
  uploadStatus: LogbookAttachmentUploadStatus;
  createdAt: string;
  updatedAt: string;
};

const UPLOAD_TIMEOUT_MS = 60_000;

/**
 * Uploads the binary file for a synced logbook_attachments row (Cloudinary via multipart).
 * The attachment row and its parent entry must already exist on the server (sync push first).
 */
export async function uploadLogbookAttachment(
  id: string,
  localFileUri: string,
  fileName: string,
  mimeType: string,
): Promise<LogbookAttachmentApiResponse> {
  const formData = new FormData();
  formData.append('file', {
    uri: localFileUri,
    name: fileName,
    type: mimeType,
  } as unknown as Blob);

  const response = await apiClient.post<ApiResponse<LogbookAttachmentApiResponse>>(
    `/api/logbook-attachments/${id}/file`,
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

/** Returns a short-lived signed Cloudinary delivery URL for a logbook attachment. */
export async function fetchLogbookAttachmentDownloadUrl(id: string): Promise<string> {
  const response = await apiClient.get<ApiResponse<{ downloadUrl: string }>>(
    `/api/logbook-attachments/${id}/download-url`,
  );
  return response.data.data.downloadUrl;
}
