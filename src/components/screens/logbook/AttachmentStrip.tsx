import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { FileText, Image as ImageIcon, Paperclip, RotateCw } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Badge, IconBadge, type BadgeTone } from '@/components/ds';
import { formatFileSize, isImageMimeType } from '@/domain/attachments';
import {
  localAttachmentFileExists,
  resolveAttachmentPreviewUri,
  retryLogbookAttachmentUploads,
} from '@/services/logbookAttachmentWorker';
import { iconStrokes, useRoleTheme } from '@/theme';
import type { LogbookAttachmentItem } from './types';

interface AttachmentStripProps {
  attachments: readonly LogbookAttachmentItem[];
  onOpenAttachment: (index: number) => void;
}

function ImageAttachmentThumb({
  attachment,
  onPress,
}: {
  attachment: LogbookAttachmentItem;
  onPress: () => void;
}) {
  const { t } = useTranslation('logbook');
  const theme = useRoleTheme();
  const initialUri =
    attachment.localFilePath && localAttachmentFileExists(attachment.localFilePath)
      ? attachment.localFilePath
      : attachment.fileUrl.startsWith('http')
        ? attachment.fileUrl
        : null;
  const [uri, setUri] = useState<string | null>(initialUri);
  const [loading, setLoading] = useState<boolean>(!initialUri);

  useEffect(() => {
    let cancelled = false;
    void resolveAttachmentPreviewUri(attachment).then((resolved) => {
      if (!cancelled) {
        if (resolved) {
          setUri(resolved);
        }
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [attachment]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('attachments.a11y.openAttachment', { name: attachment.fileName })}
      onPress={onPress}
      style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.97 : 1 }] }]}
      className="h-[64px] w-[64px] overflow-hidden rounded-[12px] border border-brand-border/70 bg-card-gray"
    >
      {uri ? (
        <Image
          source={{ uri }}
          style={{ width: 64, height: 64 }}
          contentFit="cover"
          onError={() => setUri(null)}
        />
      ) : loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="small" color={theme.brand.primary} />
        </View>
      ) : (
        <View className="flex-1 items-center justify-center">
          <ImageIcon size={20} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />
        </View>
      )}
    </Pressable>
  );
}

type AttachmentStatusLabelKey =
  'attachments.status.pending' | 'attachments.status.uploading' | 'attachments.status.error';

function resolveAggregateStatusBadge(
  attachments: readonly LogbookAttachmentItem[],
): { labelKey: AttachmentStatusLabelKey; tone: BadgeTone } | null {
  if (attachments.some((item) => item.uploadStatus === 'ERROR')) {
    return { labelKey: 'attachments.status.error', tone: 'danger' };
  }
  if (attachments.some((item) => item.uploadStatus === 'UPLOADING')) {
    return { labelKey: 'attachments.status.uploading', tone: 'brand' };
  }
  if (attachments.some((item) => item.uploadStatus === 'PENDING' || item.urlType === 'LOCAL')) {
    return { labelKey: 'attachments.status.pending', tone: 'warning' };
  }
  return null;
}

export default function AttachmentStrip({ attachments, onOpenAttachment }: AttachmentStripProps) {
  const { t } = useTranslation('logbook');
  const theme = useRoleTheme();
  const [isRetrying, setIsRetrying] = useState(false);
  const [missingFileNotice, setMissingFileNotice] = useState(false);

  if (attachments.length === 0) {
    return null;
  }

  const statusBadge = resolveAggregateStatusBadge(attachments);
  const failedLocalIds = attachments
    .filter((item) => item.uploadStatus === 'ERROR' && item.urlType === 'LOCAL')
    .map((item) => item.id);

  const handleRetryUploads = async () => {
    if (isRetrying || failedLocalIds.length === 0) {
      return;
    }
    setIsRetrying(true);
    setMissingFileNotice(false);
    try {
      const { hasMissingFiles } = await retryLogbookAttachmentUploads(failedLocalIds);
      if (hasMissingFiles) {
        setMissingFileNotice(true);
      }
    } finally {
      setIsRetrying(false);
    }
  };

  return (
    <View className="mt-2.5 gap-2">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="items-center gap-2.5"
      >
        {attachments.map((item, index) => {
          if (isImageMimeType(item.mimeType)) {
            return (
              <ImageAttachmentThumb
                key={item.id}
                attachment={item}
                onPress={() => onOpenAttachment(index)}
              />
            );
          }

          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={t('attachments.a11y.openAttachment', { name: item.fileName })}
              onPress={() => onOpenAttachment(index)}
              style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.98 : 1 }] }]}
              className="min-h-[64px] max-w-[232px] flex-row items-center gap-2.5 rounded-compact border border-brand-border/80 bg-card-gray/75 px-3 py-2"
            >
              <IconBadge
                size={36}
                tone="danger"
                className="shrink-0"
                icon={
                  <FileText
                    size={18}
                    color={theme.status.danger}
                    strokeWidth={iconStrokes.regular}
                  />
                }
              />
              <View className="min-w-0 flex-1">
                <Text
                  numberOfLines={1}
                  className="font-sans-medium text-[13px] leading-[18px] text-ink"
                >
                  {item.fileName}
                </Text>
                <Text className="mt-0.5 font-sans text-[11px] leading-[15px] text-ink-muted">
                  {formatFileSize(item.fileSize)} · {t('attachments.documentLabel')}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      <View className="flex-row flex-wrap items-center gap-2">
        <View className="flex-row items-center gap-1">
          <Paperclip size={12} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />
          <Text className="font-sans-medium text-[11px] leading-[15px] text-ink-muted">
            {t('attachments.summaryCount', { count: attachments.length })}
          </Text>
        </View>
        {statusBadge ? (
          <Badge label={t(statusBadge.labelKey)} tone={statusBadge.tone} className="px-2 py-0.5" />
        ) : null}
        {failedLocalIds.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('attachments.a11y.retryUpload')}
            disabled={isRetrying}
            hitSlop={8}
            onPress={() => void handleRetryUploads()}
            className="flex-row items-center gap-1 rounded-pill border border-brand-border bg-brand-soft px-2.5 py-1 active:opacity-80 disabled:opacity-60"
          >
            {isRetrying ? (
              <ActivityIndicator size="small" color={theme.brand.dark} />
            ) : (
              <RotateCw size={12} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
            )}
            <Text className="font-sans-medium text-[11px] leading-[14px] text-brand-dark">
              {t('attachments.actions.retry')}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {missingFileNotice ? (
        <Text className="font-sans text-[11px] leading-[15px] text-ink-muted">
          {t('attachments.errors.localFileMissing')}
        </Text>
      ) : null}
    </View>
  );
}
