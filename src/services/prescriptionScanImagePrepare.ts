import { Directory, File, Paths } from 'expo-file-system';
import { prepareFamilyChatImage } from '@/services/familyChatImagePrepare';

/**
 * Resizes/compresses a picked image and persists a stable copy under
 * `Paths.document/prescription-scans/` for the offline upload queue.
 */
export async function preparePrescriptionScanImage(localUri: string): Promise<string> {
  const preparedUri = await prepareFamilyChatImage(localUri);

  const scanDir = new Directory(Paths.document, 'prescription-scans');
  if (!scanDir.exists) {
    scanDir.create({ intermediates: true, idempotent: true });
  }

  const filename = `scan-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const target = new File(scanDir, filename);
  const source = new File(preparedUri);
  if (source.exists) {
    await source.copy(target);
  } else {
    // Web / non-file URIs: keep the prepared URI as-is.
    return preparedUri;
  }
  return target.uri;
}
