import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { CheckCircle2, Download, FileText, Lock, Share2, WifiOff, X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ds';
import { formatFileSize, isImageMimeType } from '@/domain/attachments';
import { formatLogbookEntryMeta } from '@/domain/logbook';
import {
  localAttachmentFileExists,
  resolveAndCacheLogbookAttachment,
  resolveAttachmentPreviewUri,
  saveLogbookAttachmentToDevice,
  shareOrOpenLogbookAttachment,
} from '@/services/logbookAttachmentWorker';
import { iconSizes, iconStrokes, palette, useRoleTheme } from '@/theme';
import type { LogbookAttachmentItem } from './types';

interface AttachmentViewerModalProps {
  visible: boolean;
  attachments: readonly LogbookAttachmentItem[];
  initialIndex: number;
  authorName?: string;
  entryTime?: string;
  onClose: () => void;
}

export default function AttachmentViewerModal({
  visible,
  attachments,
  initialIndex,
  authorName = '',
  entryTime = '',
  onClose,
}: AttachmentViewerModalProps) {
  const { t } = useTranslation('logbook');
  const insets = useSafeAreaInsets();
  const theme = useRoleTheme();

  const syncKey = visible ? `${attachments.map((a) => a.id).join(',')}:${initialIndex}` : 'closed';
  const [prevSyncKey, setPrevSyncKey] = useState(syncKey);
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [resolvedUriById, setResolvedUriById] = useState<Record<string, string | null>>({});
  const [loadingImageId, setLoadingImageId] = useState<string | null>(null);
  const [activeAction, setActiveAction] = useState<'download' | 'share' | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  if (syncKey !== prevSyncKey) {
    setPrevSyncKey(syncKey);
    const bounded = Math.max(0, Math.min(initialIndex, Math.max(0, attachments.length - 1)));
    setCurrentIndex(bounded);
    setErrorMessage(null);
    setSavedMessage(null);
  }

  useEffect(() => {
    if (!savedMessage) {
      return;
    }
    const timer = setTimeout(() => {
      setSavedMessage(null);
    }, 4_000);
    return () => clearTimeout(timer);
  }, [savedMessage]);

  const safeIndex = Math.max(0, Math.min(currentIndex, Math.max(0, attachments.length - 1)));
  const current = attachments[safeIndex] ?? null;
  const isImage = current ? isImageMimeType(current.mimeType) : false;

  useEffect(() => {
    if (!visible || !current || !isImage) {
      return;
    }

    let cancelled = false;
    const targetId = current.id;
    const immediate =
      current.localFilePath && localAttachmentFileExists(current.localFilePath)
        ? current.localFilePath
        : current.fileUrl.startsWith('http')
          ? current.fileUrl
          : null;

    if (immediate) {
      void Promise.resolve().then(() => {
        if (!cancelled) {
          setResolvedUriById((prev) => ({ ...prev, [targetId]: immediate }));
        }
      });
    } else {
      void Promise.resolve().then(() => {
        if (!cancelled) {
          setLoadingImageId(targetId);
        }
      });
    }

    void resolveAttachmentPreviewUri(current)
      .then(async (previewUri) => {
        if (previewUri) {
          return previewUri;
        }
        return resolveAndCacheLogbookAttachment(targetId, { forceRetry: true });
      })
      .then((uri) => {
        if (!cancelled) {
          setResolvedUriById((prev) => ({ ...prev, [targetId]: uri }));
          setLoadingImageId((prev) => (prev === targetId ? null : prev));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [visible, current, isImage]);

  const isBusy = activeAction !== null;
  const isSaving = activeAction === 'download';
  const isSharing = activeAction === 'share';

  const handleDownload = async () => {
    if (!current || isBusy) {
      return;
    }
    setErrorMessage(null);
    setSavedMessage(null);
    setActiveAction('download');
    try {
      const result = await saveLogbookAttachmentToDevice(current);
      if (result.status === 'saved') {
        setSavedMessage(t('attachments.viewer.savedToDevice', { name: result.fileName }));
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : t('attachments.viewer.downloadFailed'),
      );
    } finally {
      setActiveAction(null);
    }
  };

  const handleShare = async () => {
    if (!current || isBusy) {
      return;
    }
    setErrorMessage(null);
    setSavedMessage(null);
    setActiveAction('share');
    try {
      await shareOrOpenLogbookAttachment(current);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : t('attachments.viewer.downloadFailed'),
      );
    } finally {
      setActiveAction(null);
    }
  };

  if (!visible || !current) {
    return null;
  }

  const validLocalUri =
    current.localFilePath && localAttachmentFileExists(current.localFilePath)
      ? current.localFilePath
      : null;
  const activeImageUri = resolvedUriById[current.id] ?? validLocalUri ?? null;
  const isImageLoading = isImage && loadingImageId === current.id && !activeImageUri;
  const metaLine = formatLogbookEntryMeta(authorName, entryTime);

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View
        className="flex-1 bg-black"
        style={{
          paddingTop: Math.max(insets.top, 14),
          paddingBottom: Math.max(insets.bottom, 16),
        }}
      >
        {/* Top header */}
        <View className="flex-row items-start justify-between gap-3 px-4 pb-3 pt-2">
          <View className="min-w-0 flex-1">
            <Text className="font-sans-semibold text-[11px] uppercase tracking-wider text-white/60">
              {t('attachments.viewer.overline')}
            </Text>
            <Text
              numberOfLines={1}
              className="mt-0.5 font-sans-semibold text-[17px] leading-[22px] text-white"
            >
              {current.fileName}
            </Text>
            {metaLine ? (
              <Text className="mt-0.5 font-sans text-[12px] text-white/70">{metaLine}</Text>
            ) : null}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('attachments.a11y.closeViewer')}
            onPress={onClose}
            className="h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 active:opacity-80"
          >
            <X size={20} color={palette.neutral.surface} strokeWidth={iconStrokes.regular} />
          </Pressable>
        </View>

        {savedMessage ? (
          <View
            accessibilityRole="alert"
            className="mx-4 mb-2 flex-row items-center gap-2 rounded-compact border border-emerald-400/40 bg-emerald-500/20 px-3.5 py-2.5"
          >
            <CheckCircle2 size={16} color="#6EE7B7" strokeWidth={iconStrokes.regular} />
            <Text
              numberOfLines={2}
              className="min-w-0 flex-1 font-sans-medium text-[13px] leading-[18px] text-emerald-100"
            >
              {savedMessage}
            </Text>
          </View>
        ) : null}

        {errorMessage ? (
          <View
            accessibilityRole="alert"
            className="mx-4 mb-2 rounded-compact border border-red-400/40 bg-red-500/20 px-3.5 py-2.5"
          >
            <Text className="font-sans-medium text-[13px] leading-[18px] text-red-100">
              {errorMessage}
            </Text>
          </View>
        ) : null}

        {/* Main viewer body */}
        <View className="flex-1 items-center justify-center px-4">
          {isImage ? (
            activeImageUri ? (
              <Image
                source={{ uri: activeImageUri }}
                style={{ width: '100%', height: '100%' }}
                contentFit="contain"
              />
            ) : isImageLoading ? (
              <ActivityIndicator size="large" color={palette.neutral.surface} />
            ) : (
              <View className="w-full max-w-sm items-center gap-3 rounded-card border border-white/15 bg-white/10 p-6">
                <WifiOff
                  size={iconSizes.lg}
                  color={palette.neutral.surface}
                  strokeWidth={iconStrokes.regular}
                />
                <Text className="text-center font-sans text-[14px] leading-[20px] text-white/85">
                  {t('attachments.viewer.offlineUnavailable')}
                </Text>
              </View>
            )
          ) : (
            <View className="w-full max-w-sm items-center gap-4 rounded-card border border-white/15 bg-white/10 p-6">
              <View className="h-16 w-16 items-center justify-center rounded-full bg-red-500/20">
                <FileText size={32} color="#FCA5A5" strokeWidth={iconStrokes.regular} />
              </View>

              <View className="items-center gap-1">
                <Text
                  numberOfLines={2}
                  className="text-center font-sans-semibold text-[16px] leading-[22px] text-white"
                >
                  {current.fileName}
                </Text>
                <Text className="font-sans text-[13px] text-white/70">
                  {formatFileSize(current.fileSize)} · {t('attachments.pdfBadge')}
                </Text>
              </View>

              <Text className="text-center font-sans text-[13px] leading-[19px] text-white/75">
                {t('attachments.viewer.pdfHint')}
              </Text>

              <View className="w-full gap-2.5">
                <Button
                  label={
                    isSaving ? t('attachments.viewer.saving') : t('attachments.viewer.downloadPdf')
                  }
                  variant="primary"
                  size="lg"
                  fullWidth
                  loading={isSaving}
                  disabled={isBusy}
                  onPress={() => void handleDownload()}
                />

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('attachments.a11y.share')}
                  disabled={isBusy}
                  onPress={() => void handleShare()}
                  className="min-h-[44px] w-full flex-row items-center justify-center gap-2 rounded-pill border border-white/25 bg-white/10 px-4 py-2.5 active:opacity-80 disabled:opacity-60"
                >
                  {isSharing ? (
                    <ActivityIndicator size="small" color={palette.neutral.surface} />
                  ) : (
                    <Share2
                      size={16}
                      color={palette.neutral.surface}
                      strokeWidth={iconStrokes.regular}
                    />
                  )}
                  <Text className="font-sans-medium text-[14px] text-white">
                    {isSharing
                      ? t('attachments.viewer.downloading')
                      : t('attachments.viewer.openPdf')}
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>

        {/* Bottom actions, thumbnail strip & privacy notice */}
        <View className="items-center gap-3 px-4 pt-3">
          {isImage ? (
            <View className="flex-row items-center justify-center gap-3">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('attachments.a11y.download')}
                disabled={isBusy}
                onPress={() => void handleDownload()}
                style={{ backgroundColor: theme.brand.primary }}
                className="min-h-[44px] flex-row items-center justify-center gap-2 rounded-pill px-5 py-2.5 active:opacity-85 disabled:opacity-60"
              >
                {isSaving ? (
                  <ActivityIndicator size="small" color={palette.neutral.surface} />
                ) : (
                  <Download
                    size={16}
                    color={palette.neutral.surface}
                    strokeWidth={iconStrokes.regular}
                  />
                )}
                <Text className="font-sans-semibold text-[14px] text-white">
                  {isSaving ? t('attachments.viewer.saving') : t('attachments.viewer.download')}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('attachments.a11y.share')}
                disabled={isBusy}
                onPress={() => void handleShare()}
                className="min-h-[44px] flex-row items-center justify-center gap-2 rounded-pill border border-white/25 bg-white/15 px-4 py-2.5 active:opacity-80 disabled:opacity-60"
              >
                {isSharing ? (
                  <ActivityIndicator size="small" color={palette.neutral.surface} />
                ) : (
                  <Share2
                    size={16}
                    color={palette.neutral.surface}
                    strokeWidth={iconStrokes.regular}
                  />
                )}
                <Text className="font-sans-medium text-[14px] text-white">
                  {isSharing ? t('attachments.viewer.downloading') : t('attachments.viewer.share')}
                </Text>
              </Pressable>
            </View>
          ) : null}

          {attachments.length > 1 ? (
            <>
              <Text className="font-sans-medium text-[13px] text-white/80">
                {t('attachments.viewer.counter', {
                  current: safeIndex + 1,
                  total: attachments.length,
                })}
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="items-center gap-2.5 px-2"
              >
                {attachments.map((item, idx) => {
                  const selected = idx === safeIndex;
                  const thumbIsImage = isImageMimeType(item.mimeType);
                  const thumbUri =
                    resolvedUriById[item.id] ??
                    item.localFilePath ??
                    (item.fileUrl.startsWith('http') ? item.fileUrl : null);

                  return (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      accessibilityLabel={t('attachments.a11y.selectThumbnail', {
                        name: item.fileName,
                      })}
                      accessibilityState={{ selected }}
                      onPress={() => {
                        setCurrentIndex(idx);
                        setErrorMessage(null);
                        setSavedMessage(null);
                      }}
                      style={
                        selected
                          ? { borderColor: theme.brand.primary, borderWidth: 2 }
                          : { borderColor: 'rgba(255, 255, 255, 0.2)', borderWidth: 1 }
                      }
                      className="h-[52px] w-[52px] items-center justify-center overflow-hidden rounded-[12px] bg-white/10"
                    >
                      {thumbIsImage && thumbUri ? (
                        <Image
                          source={{ uri: thumbUri }}
                          style={{ width: 52, height: 52 }}
                          contentFit="cover"
                        />
                      ) : (
                        <View className="items-center justify-center gap-0.5">
                          <FileText
                            size={18}
                            color={palette.neutral.surface}
                            strokeWidth={iconStrokes.regular}
                          />
                          <Text className="font-sans-semibold text-[9px] text-white/80">
                            {t('attachments.pdfBadge')}
                          </Text>
                        </View>
                      )}
                    </Pressable>
                  );
                })}
              </ScrollView>
            </>
          ) : null}

          <View className="flex-row items-center gap-1.5 pb-1">
            <Lock size={12} color="rgba(255, 255, 255, 0.6)" strokeWidth={iconStrokes.regular} />
            <Text className="font-sans text-[12px] text-white/60">
              {t('attachments.viewer.sharedOnlyWithCircle')}
            </Text>
          </View>
        </View>
      </View>
    </Modal>
  );
}
