import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Camera, Check, FileText, Image as ImageIcon, X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Badge, IconBadge } from '@/components/ds';
import {
  MAX_ATTACHMENTS_PER_ENTRY,
  formatFileSize,
  isImageMimeType,
  type DraftAttachment,
} from '@/domain/attachments';
import {
  AttachmentValidationError,
  cleanupTempAttachmentUri,
  preparePickedDocumentAttachment,
  preparePickedImageAttachment,
} from '@/services/logbookAttachmentPrepare';
import { iconSizes, iconStrokes, palette, useRoleTheme } from '@/theme';

interface AttachmentPickerSectionProps {
  attachments: DraftAttachment[];
  onChange: (next: DraftAttachment[]) => void;
  disabled?: boolean;
}

export default function AttachmentPickerSection({
  attachments,
  onChange,
  disabled = false,
}: AttachmentPickerSectionProps) {
  const { t } = useTranslation('logbook');
  const theme = useRoleTheme();
  const [pickingSource, setPickingSource] = useState<'camera' | 'gallery' | 'document' | null>(
    null,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isBusy = disabled || pickingSource !== null;
  const reachedMax = attachments.length >= MAX_ATTACHMENTS_PER_ENTRY;

  const handlePickImage = async (source: 'camera' | 'gallery') => {
    if (isBusy) {
      return;
    }
    setErrorMessage(null);

    if (reachedMax) {
      setErrorMessage(t('attachments.errors.maxCount', { max: MAX_ATTACHMENTS_PER_ENTRY }));
      return;
    }

    setPickingSource(source);
    try {
      const permission =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          t('attachments.permission.title'),
          source === 'camera'
            ? t('attachments.permission.camera')
            : t('attachments.permission.gallery'),
        );
        return;
      }

      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ['images'],
              quality: 1,
              allowsEditing: false,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              quality: 1,
              allowsEditing: false,
              selectionLimit: 1,
            });

      if (result.canceled || !result.assets?.[0]?.uri) {
        return;
      }

      const asset = result.assets[0];
      const prepared = await preparePickedImageAttachment(
        {
          uri: asset.uri,
          fileName: asset.fileName,
          mimeType: asset.mimeType,
          fileSize: asset.fileSize,
          source,
        },
        attachments.length,
      );
      onChange([...attachments, prepared]);
    } catch (error) {
      if (error instanceof AttachmentValidationError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage(
          error instanceof Error ? error.message : t('attachments.errors.readFailed'),
        );
      }
    } finally {
      setPickingSource(null);
    }
  };

  const handlePickDocument = async () => {
    if (isBusy) {
      return;
    }
    setErrorMessage(null);

    if (reachedMax) {
      setErrorMessage(t('attachments.errors.maxCount', { max: MAX_ATTACHMENTS_PER_ENTRY }));
      return;
    }

    setPickingSource('document');
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (result.canceled || !result.assets?.[0]?.uri) {
        return;
      }

      const asset = result.assets[0];
      const prepared = await preparePickedDocumentAttachment(
        {
          uri: asset.uri,
          name: asset.name,
          mimeType: asset.mimeType,
          size: asset.size,
        },
        attachments.length,
      );
      onChange([...attachments, prepared]);
    } catch (error) {
      if (error instanceof AttachmentValidationError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage(
          error instanceof Error ? error.message : t('attachments.errors.readFailed'),
        );
      }
    } finally {
      setPickingSource(null);
    }
  };

  const handleRemove = (target: DraftAttachment) => {
    setErrorMessage(null);
    cleanupTempAttachmentUri(target.localUri);
    onChange(attachments.filter((item) => item.id !== target.id));
  };

  return (
    <View className="gap-2.5">
      <View className="flex-row items-center justify-between gap-2">
        <Text className="font-sans-medium text-[13px] text-ink-muted">
          {t('attachments.sectionTitle')}
        </Text>
        <Badge
          label={t('attachments.countBadge', {
            count: attachments.length,
            max: MAX_ATTACHMENTS_PER_ENTRY,
          })}
          tone={attachments.length > 0 ? 'brand' : 'neutral'}
          className="px-2.5 py-0.5"
        />
      </View>

      <View className="flex-row gap-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('attachments.a11y.pickCamera')}
          disabled={isBusy}
          onPress={() => void handlePickImage('camera')}
          style={({ pressed }) => [{ transform: [{ scale: pressed && !isBusy ? 0.98 : 1 }] }]}
          className="min-h-[44px] flex-1 flex-row items-center justify-center gap-1.5 rounded-compact border-[1.5px] border-brand-border bg-brand-soft px-2 py-2.5 active:opacity-80 disabled:opacity-50"
        >
          {pickingSource === 'camera' ? (
            <ActivityIndicator size="small" color={theme.brand.dark} />
          ) : (
            <Camera
              size={iconSizes.sm}
              color={theme.brand.dark}
              strokeWidth={iconStrokes.regular}
            />
          )}
          <Text numberOfLines={1} className="font-sans-medium text-[13px] text-brand-dark">
            {t('attachments.sources.camera')}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('attachments.a11y.pickGallery')}
          disabled={isBusy}
          onPress={() => void handlePickImage('gallery')}
          style={({ pressed }) => [{ transform: [{ scale: pressed && !isBusy ? 0.98 : 1 }] }]}
          className="min-h-[44px] flex-1 flex-row items-center justify-center gap-1.5 rounded-compact border-[1.5px] border-brand-border bg-brand-soft px-2 py-2.5 active:opacity-80 disabled:opacity-50"
        >
          {pickingSource === 'gallery' ? (
            <ActivityIndicator size="small" color={theme.brand.dark} />
          ) : (
            <ImageIcon
              size={iconSizes.sm}
              color={theme.brand.dark}
              strokeWidth={iconStrokes.regular}
            />
          )}
          <Text numberOfLines={1} className="font-sans-medium text-[13px] text-brand-dark">
            {t('attachments.sources.gallery')}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('attachments.a11y.pickDocument')}
          disabled={isBusy}
          onPress={() => void handlePickDocument()}
          style={({ pressed }) => [{ transform: [{ scale: pressed && !isBusy ? 0.98 : 1 }] }]}
          className="min-h-[44px] flex-1 flex-row items-center justify-center gap-1.5 rounded-compact border-[1.5px] border-brand-border bg-brand-soft px-2 py-2.5 active:opacity-80 disabled:opacity-50"
        >
          {pickingSource === 'document' ? (
            <ActivityIndicator size="small" color={theme.brand.dark} />
          ) : (
            <FileText
              size={iconSizes.sm}
              color={theme.brand.dark}
              strokeWidth={iconStrokes.regular}
            />
          )}
          <Text numberOfLines={1} className="font-sans-medium text-[13px] text-brand-dark">
            {t('attachments.sources.document')}
          </Text>
        </Pressable>
      </View>

      {errorMessage ? (
        <View
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          className="rounded-compact border border-red-200 bg-red-50 px-3.5 py-2.5"
        >
          <Text className="font-sans-medium text-[12px] leading-[17px] text-red-700">
            {errorMessage}
          </Text>
        </View>
      ) : null}

      {attachments.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="gap-2.5 py-0.5"
        >
          {attachments.map((item) => {
            const isImage = isImageMimeType(item.mimeType);
            if (isImage) {
              return (
                <View
                  key={item.id}
                  className="relative h-[88px] w-[88px] overflow-hidden rounded-compact border border-brand-border/80 bg-card-gray"
                >
                  <Image
                    source={{ uri: item.localUri }}
                    style={{ width: 88, height: 88 }}
                    contentFit="cover"
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('attachments.a11y.removeDraft', { name: item.fileName })}
                    hitSlop={6}
                    onPress={() => handleRemove(item)}
                    className="absolute right-1.5 top-1.5 h-6 w-6 items-center justify-center rounded-full bg-ink active:opacity-80"
                  >
                    <X size={13} color={palette.neutral.surface} strokeWidth={iconStrokes.active} />
                  </Pressable>
                  <View className="absolute bottom-0 left-0 right-0 bg-black/55 px-1.5 py-0.5">
                    <Text numberOfLines={1} className="font-sans text-[10px] text-white">
                      {item.fileName}
                    </Text>
                  </View>
                </View>
              );
            }

            return (
              <View
                key={item.id}
                className="min-h-[88px] w-[216px] justify-between rounded-compact border-[1.5px] border-brand-border bg-surface p-2.5"
              >
                <View className="flex-row items-start gap-2.5">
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
                      {formatFileSize(item.fileSize)} · {t('attachments.pdfBadge')}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('attachments.a11y.removeDraft', { name: item.fileName })}
                    hitSlop={6}
                    onPress={() => handleRemove(item)}
                    className="h-6 w-6 shrink-0 items-center justify-center rounded-full bg-card-gray active:opacity-75"
                  >
                    <X size={13} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
                  </Pressable>
                </View>

                <View className="mt-2 flex-row items-center gap-1">
                  <Check size={12} color={theme.brand.dark} strokeWidth={iconStrokes.active} />
                  <Text className="font-sans-medium text-[11px] text-brand-dark">
                    {t('attachments.readyToSave')}
                  </Text>
                </View>
              </View>
            );
          })}
        </ScrollView>
      ) : null}

      <Text className="font-sans text-[12px] leading-[16px] text-ink-muted">
        {t('attachments.hint', { max: MAX_ATTACHMENTS_PER_ENTRY })}
      </Text>
    </View>
  );
}
