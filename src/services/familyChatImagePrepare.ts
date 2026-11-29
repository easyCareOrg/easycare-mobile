import { Image } from 'react-native';
import { File } from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';
import { t } from '@/i18n/core';

const MAX_LONG_EDGE_PX = 1600;
const COMPRESS_QUALITY = 0.7;
const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Resizes/compresses a picked image for family chat upload.
 * Rejects files that remain larger than {@link MAX_BYTES} after compression.
 */
export async function prepareFamilyChatImage(localUri: string): Promise<string> {
  const { width, height } = await getImageSize(localUri);
  const longEdge = Math.max(width, height);
  const actions: ImageManipulator.Action[] = [];
  if (longEdge > MAX_LONG_EDGE_PX) {
    const scale = MAX_LONG_EDGE_PX / longEdge;
    actions.push({
      resize: {
        width: Math.round(width * scale),
        height: Math.round(height * scale),
      },
    });
  }

  const manipulated = await ImageManipulator.manipulateAsync(localUri, actions, {
    compress: COMPRESS_QUALITY,
    format: ImageManipulator.SaveFormat.JPEG,
  });

  const preparedUri = manipulated.uri;
  const size = fileSizeBytes(preparedUri);
  if (size != null && size > MAX_BYTES) {
    throw new Error(t('familyChat:errors.imageTooLarge'));
  }
  return preparedUri;
}

function getImageSize(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    Image.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      (error) =>
        reject(error instanceof Error ? error : new Error(t('familyChat:errors.imageReadFailed'))),
    );
  });
}

function fileSizeBytes(uri: string): number | null {
  try {
    if (!uri.startsWith('file://')) {
      return null;
    }
    const file = new File(uri);
    if (!file.exists) {
      return null;
    }
    return typeof file.size === 'number' ? file.size : null;
  } catch {
    return null;
  }
}
