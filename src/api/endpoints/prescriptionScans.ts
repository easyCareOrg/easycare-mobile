import { apiClient } from '@/api/client';
import type { ApiResponse } from '@/api/types';

export type PrescriptionScanProcessingStatus =
  'PENDING' | 'UPLOADING' | 'UPLOADED' | 'PROCESSING' | 'EXTRACTING' | 'COMPLETED' | 'ERROR';

export type PrescriptionScanUrlType = 'LOCAL' | 'REMOTE';

export type PrescriptionScanFailureCode = 'UNREADABLE' | 'GROQ_ERROR';

export type PrescriptionScanResponse = {
  id: string;
  elderlyId: string;
  coordinatorId: string;
  imageUrl: string;
  urlType: PrescriptionScanUrlType;
  processingStatus: PrescriptionScanProcessingStatus;
  failureCode: PrescriptionScanFailureCode | null;
  failureMessage: string | null;
  scannedAt: string;
  createdAt: string;
  updatedAt: string;
};

const UPLOAD_TIMEOUT_MS = 60_000;

function deriveFilename(localFileUri: string): string {
  const withoutQuery = localFileUri.split('?')[0] ?? localFileUri;
  const slash = withoutQuery.lastIndexOf('/');
  const name = slash >= 0 ? withoutQuery.slice(slash + 1) : withoutQuery;
  return name || 'prescription-scan.jpg';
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
  return 'image/jpeg';
}

/**
 * Uploads a local prescription-scan image (Cloudinary via multipart).
 * The scan row must already exist on the server (sync push first).
 */
export async function uploadPrescriptionScanImage(
  id: string,
  localFileUri: string,
): Promise<PrescriptionScanResponse> {
  const filename = deriveFilename(localFileUri);
  const formData = new FormData();
  formData.append('file', {
    uri: localFileUri,
    name: filename,
    type: deriveMimeType(filename),
  } as unknown as Blob);

  const response = await apiClient.post<ApiResponse<PrescriptionScanResponse>>(
    `/api/prescription-scans/${id}/image`,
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

/** Retries AI processing when status is ERROR and a remote image exists. */
export async function retryPrescriptionScan(id: string): Promise<PrescriptionScanResponse> {
  const response = await apiClient.post<ApiResponse<PrescriptionScanResponse>>(
    `/api/prescription-scans/${id}/retry`,
  );
  return response.data.data;
}

/** Soft-deletes the scan (+ items) and destroys remote image storage. */
export async function discardPrescriptionScan(id: string): Promise<void> {
  await apiClient.post(`/api/prescription-scans/${id}/discard`);
}
