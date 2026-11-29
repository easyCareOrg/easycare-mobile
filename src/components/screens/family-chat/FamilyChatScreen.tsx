import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import {
  Check,
  CheckCheck,
  Clock3,
  ImagePlus,
  MessageCircle,
  Send,
  Trash2,
  X,
} from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import {
  AppText,
  Badge,
  Button,
  Card,
  DualRoleGradientSurface,
  FLOATING_TAB_BAR_CLEARANCE,
  IconBadge,
  SuccessToast,
} from '@/components/ds';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';
import {
  markMessagesRead,
  pruneFamilyMessagesLocally,
  sendFamilyImageMessage,
  sendFamilyMessage,
  softDeleteFamilyMessage,
} from '@/database/repositories/familyChat';
import type { MessageDeliveryStatus } from '@/domain/familyChatStatus';
import { useAvailableElderlies } from '@/hooks/useAvailableElderlies';
import { useFamilyChat, type FamilyChatMessageItem } from '@/hooks/useFamilyChat';
import { getDateBcp47Tag } from '@/i18n/dateLocale';
import { t as translate } from '@/i18n/core';
import { prepareFamilyChatImage } from '@/services/familyChatImagePrepare';
import {
  drainFamilyChatImageUploads,
  resolveFamilyChatImageUri,
} from '@/services/familyChatImageUploadWorker';
import { runSyncSafe, syncManager } from '@/services/syncService';
import { iconSizes, iconStrokes, palette, radii, useRoleTheme } from '@/theme';
import { AttachImageSourceSheet, DeleteMessageConfirmSheet } from './FamilyChatModals';

const CHAT_OPEN_POLL_MS = 5_000;
const FALLBACK_HEADER_HEIGHT = 56;

function formatTime(value: Date): string {
  return value.toLocaleTimeString(getDateBcp47Tag(), { hour: '2-digit', minute: '2-digit' });
}

function formatDay(value: Date): string {
  return value.toLocaleDateString(getDateBcp47Tag(), {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
}

function StatusTicks({ status }: { status: MessageDeliveryStatus }) {
  if (status === 'pending') {
    return <Clock3 size={13} color="rgba(255, 255, 255, 0.72)" strokeWidth={iconStrokes.regular} />;
  }
  if (status === 'read') {
    return <CheckCheck size={14} color={palette.accent.yellow} strokeWidth={iconStrokes.active} />;
  }
  return <Check size={14} color="rgba(255, 255, 255, 0.78)" strokeWidth={iconStrokes.regular} />;
}

function MessageBubble({
  item,
  onDelete,
  onOpenImage,
}: {
  item: FamilyChatMessageItem;
  onDelete: (item: FamilyChatMessageItem) => void;
  onOpenImage: (uri: string) => void;
}) {
  const theme = useRoleTheme();
  const { t } = useTranslation('familyChat');
  const { message, isMine, senderName, status } = item;
  const isImage = message.contentType === 'image';
  const [imageUri, setImageUri] = useState<string | null>(
    message.localMediaPath ?? (message.mediaUrl?.startsWith('http') ? message.mediaUrl : null),
  );
  const uploading = isImage && message.mediaUrlType === 'LOCAL';

  useEffect(() => {
    if (!isImage) {
      return;
    }
    let cancelled = false;
    void resolveFamilyChatImageUri(message).then((uri) => {
      if (!cancelled && uri) {
        setImageUri(uri);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isImage, message, message.localMediaPath, message.mediaUrl, message.mediaUrlType]);

  const authorLabel = isMine ? t('bubble.you') : senderName;
  const accessibilityLabel = isImage
    ? message.body
      ? t('bubble.imageWithCaptionA11y', { author: authorLabel, caption: message.body })
      : t('bubble.imageA11y', { author: authorLabel })
    : t('bubble.textA11y', { author: authorLabel, body: message.body });

  return (
    <Pressable
      onLongPress={() => {
        if (isMine) {
          onDelete(item);
        }
      }}
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={isMine ? t('bubble.deleteHint') : undefined}
      className={`mb-2 max-w-[82%] overflow-hidden rounded-card ${
        isMine
          ? 'self-end rounded-br-[6px] bg-brand-dark'
          : 'self-start rounded-bl-[6px] bg-card-gray'
      } ${isImage ? 'p-1.5' : 'px-3.5 py-2.5'}`}
    >
      {!isMine ? (
        <Text
          numberOfLines={1}
          className={`mb-1 font-sans-semibold text-[12px] leading-[16px] text-brand-dark ${
            isImage ? 'px-2 pt-1' : ''
          }`}
        >
          {senderName}
        </Text>
      ) : null}

      {isImage ? (
        <Pressable
          accessibilityRole="imagebutton"
          accessibilityLabel={t('bubble.enlargeImage')}
          disabled={!imageUri}
          onPress={() => {
            if (imageUri) {
              onOpenImage(imageUri);
            }
          }}
        >
          <View className="relative overflow-hidden rounded-compact bg-card-gray">
            {imageUri ? (
              <Image
                source={{ uri: imageUri }}
                style={{ width: 220, height: 220 }}
                contentFit="cover"
              />
            ) : (
              <View className="h-[220px] w-[220px] items-center justify-center">
                <ActivityIndicator color={theme.brand.primary} />
              </View>
            )}
            {uploading ? (
              <View className="absolute inset-0 items-center justify-center bg-black/40">
                <ActivityIndicator color={palette.neutral.surface} />
                <Text className="mt-2 font-sans-medium text-[12px] text-white">
                  {t('bubble.uploading')}
                </Text>
              </View>
            ) : null}
          </View>
        </Pressable>
      ) : null}

      {message.body ? (
        <Text
          className={`font-sans text-[15px] leading-[21px] ${
            isMine ? 'text-white' : 'text-ink'
          } ${isImage ? 'px-2 pt-2' : ''}`}
        >
          {message.body}
        </Text>
      ) : null}

      <View
        className={`mt-1 flex-row items-center justify-end gap-1.5 ${isImage ? 'px-2 pb-1' : ''}`}
      >
        <Text
          className={`font-sans text-[11px] leading-[14px] ${
            isMine ? 'text-white' : 'text-ink-muted'
          }`}
        >
          {formatTime(message.createdAt)}
        </Text>
        {isMine ? <StatusTicks status={status} /> : null}
      </View>
    </Pressable>
  );
}

export default function FamilyChatScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const theme = useRoleTheme();
  const { t } = useTranslation('familyChat');
  const { canCoordinate, canCaregive } = useCurrentElderlyPermissions();
  const isDualRole = canCoordinate && canCaregive;

  const { elderlyId: elderlyIdParam } = useLocalSearchParams<{ elderlyId?: string }>();
  const { activeElderly, activeElderlyId, setActiveElderlyId } = useAvailableElderlies();
  const deepLinkElderlyId =
    typeof elderlyIdParam === 'string' && elderlyIdParam.length > 0 ? elderlyIdParam : null;

  useEffect(() => {
    if (deepLinkElderlyId && deepLinkElderlyId !== activeElderlyId) {
      setActiveElderlyId(deepLinkElderlyId);
    }
  }, [activeElderlyId, deepLinkElderlyId, setActiveElderlyId]);

  const { items, unreadMessageIds, listExtraData, isLoading } = useFamilyChat(
    activeElderlyId,
    user?.userId ?? null,
  );
  const [draft, setDraft] = useState('');
  const [inputFocused, setInputFocused] = useState(false);
  const [sending, setSending] = useState(false);
  const [pendingImageUri, setPendingImageUri] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [attachSheetOpen, setAttachSheetOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<FamilyChatMessageItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [fullscreenUri, setFullscreenUri] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);

  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const containerRef = useRef<View>(null);
  const [measuredTopOffset, setMeasuredTopOffset] = useState<number | null>(null);

  useEffect(() => {
    if (Platform.OS === 'web') {
      return undefined;
    }
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => setIsKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setIsKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const handleContainerLayout = useCallback(() => {
    if (Platform.OS === 'web') {
      return;
    }
    containerRef.current?.measureInWindow((_x, y) => {
      if (Number.isFinite(y) && y >= 0) {
        setMeasuredTopOffset((prev) => (prev !== null && Math.abs(prev - y) < 1 ? prev : y));
      }
    });
  }, []);

  const keyboardVerticalOffset = measuredTopOffset ?? insets.top + FALLBACK_HEADER_HEIGHT;
  const composerBottomPadding = isKeyboardVisible
    ? 10
    : Math.max(insets.bottom, 12) + (FLOATING_TAB_BAR_CLEARANCE - 16);

  const elderlyName = activeElderly
    ? `${activeElderly.firstName} ${activeElderly.lastName}`.trim()
    : null;

  useEffect(() => {
    void runSyncSafe();
    void drainFamilyChatImageUploads();
    const interval = setInterval(() => {
      syncManager.poll();
    }, CHAT_OPEN_POLL_MS);
    return () => clearInterval(interval);
  }, [activeElderlyId]);

  useEffect(() => {
    if (!activeElderlyId || !user?.userId || unreadMessageIds.length === 0) {
      return;
    }
    const timer = setTimeout(() => {
      void markMessagesRead({
        elderlyId: activeElderlyId,
        userId: user.userId,
        messageIds: unreadMessageIds,
      }).then(() => runSyncSafe());
    }, 400);
    return () => clearTimeout(timer);
  }, [activeElderlyId, unreadMessageIds, user?.userId]);

  useEffect(() => {
    if (!activeElderlyId) {
      return;
    }
    void pruneFamilyMessagesLocally(activeElderlyId);
  }, [activeElderlyId, items.length]);

  const listData = useMemo(() => items, [items]);
  const canSend = Boolean(pendingImageUri) || draft.trim().length > 0;

  const pickImage = useCallback(async (source: 'library' | 'camera') => {
    setAttachSheetOpen(false);
    setPicking(true);
    try {
      const permission =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          translate('familyChat:permission.title'),
          source === 'camera'
            ? translate('familyChat:permission.camera')
            : translate('familyChat:permission.gallery'),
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

      const prepared = await prepareFamilyChatImage(result.assets[0].uri);
      setPendingImageUri(prepared);
    } catch (error) {
      Alert.alert(
        translate('familyChat:errors.loadImageTitle'),
        error instanceof Error ? error.message : translate('familyChat:errors.tryAgain'),
      );
    } finally {
      setPicking(false);
    }
  }, []);

  const onAttach = useCallback(() => {
    Keyboard.dismiss();
    setAttachSheetOpen(true);
  }, []);

  const onSend = useCallback(async () => {
    if (!activeElderlyId || !user?.userId || sending || !canSend) {
      return;
    }
    const body = draft.trim();
    const imageUri = pendingImageUri;
    setSending(true);
    try {
      setDraft('');
      setPendingImageUri(null);
      if (imageUri) {
        await sendFamilyImageMessage({
          elderlyId: activeElderlyId,
          senderId: user.userId,
          localUri: imageUri,
          caption: body,
        });
        void drainFamilyChatImageUploads();
      } else {
        await sendFamilyMessage({
          elderlyId: activeElderlyId,
          senderId: user.userId,
          body,
        });
        void runSyncSafe();
      }
    } catch (error) {
      setDraft(body);
      setPendingImageUri(imageUri);
      Alert.alert(
        translate('familyChat:errors.sendTitle'),
        error instanceof Error ? error.message : translate('familyChat:errors.tryAgain'),
      );
    } finally {
      setSending(false);
    }
  }, [activeElderlyId, canSend, draft, pendingImageUri, sending, user]);

  const onRequestDelete = useCallback((item: FamilyChatMessageItem) => {
    Keyboard.dismiss();
    setDeleteTarget(item);
  }, []);

  const onConfirmDelete = useCallback(async (item: FamilyChatMessageItem) => {
    setDeleting(true);
    try {
      await softDeleteFamilyMessage(item.message);
      setDeleteTarget(null);
      setToast(translate('familyChat:toast.deleted'));
      void runSyncSafe();
    } catch (error) {
      Alert.alert(
        translate('familyChat:errors.deleteTitle'),
        error instanceof Error ? error.message : translate('familyChat:errors.tryAgain'),
      );
    } finally {
      setDeleting(false);
    }
  }, []);

  const renderEmptyStateIcon = (useDualGradient: boolean) => {
    const icon = (
      <MessageCircle
        size={iconSizes.md}
        color={theme.brand.dark}
        strokeWidth={iconStrokes.regular}
      />
    );
    if (useDualGradient) {
      return (
        // TODO(dual-role-gradient): provisional, revisar estilo final
        <DualRoleGradientSurface
          tone="soft"
          borderRadius={radii.full}
          className="items-center justify-center"
          style={{ width: 52, height: 52 }}
        >
          <View style={{ position: 'relative', zIndex: 1 }}>{icon}</View>
        </DualRoleGradientSurface>
      );
    }
    return <IconBadge size={52} tone="brand" icon={icon} />;
  };

  if (!activeElderlyId) {
    return (
      <View
        className="flex-1 bg-surface"
        style={{ paddingBottom: FLOATING_TAB_BAR_CLEARANCE + insets.bottom }}
      >
        <View className="w-full max-w-3xl self-center gap-6 px-5 pt-4">
          <View className="gap-1.5">
            <AppText variant="title" tone="brandDark" accessibilityRole="header">
              {t('screen.title')}
            </AppText>
            <Text className="font-sans-medium text-[12px] leading-[16px] text-ink-muted">
              {t('screen.selectCircle')}
            </Text>
          </View>

          <Card variant="outlined" className="items-center gap-3 rounded-card p-6">
            {renderEmptyStateIcon(true)}
            <AppText variant="subtitle" tone="brandDark" className="text-center">
              {t('screen.noCircle.title')}
            </AppText>
            <Text className="text-center font-sans text-[13px] leading-[19px] text-ink-muted">
              {t('screen.noCircle.body')}
            </Text>
            <View className="mt-1 w-full">
              <Button
                label={t('screen.noCircle.goToCareCircle')}
                variant="brand"
                size="md"
                fullWidth
                onPress={() => router.push('/care-circle' as Href)}
              />
            </View>
          </Card>
        </View>
      </View>
    );
  }

  return (
    <View ref={containerRef} onLayout={handleContainerLayout} className="flex-1 bg-surface">
      <SuccessToast message={toast ?? ''} visible={toast !== null} onDismiss={dismissToast} />

      <KeyboardAvoidingView
        className="flex-1 bg-surface"
        behavior={Platform.OS === 'web' ? undefined : 'padding'}
        keyboardVerticalOffset={keyboardVerticalOffset}
      >
        {/* Header */}
        <View className="bg-surface">
          <View className="w-full max-w-3xl self-center gap-1 px-5 pb-2 pt-3">
            <AppText variant="title" tone="brandDark" accessibilityRole="header">
              {t('screen.title')}
            </AppText>
            <Text
              numberOfLines={1}
              className="font-sans-medium text-[12px] leading-[16px] text-ink-muted"
            >
              {elderlyName
                ? t('screen.circleOf', { name: elderlyName })
                : t('screen.circleMessages')}
            </Text>
          </View>
        </View>

        {/* Feed / Loading / Empty */}
        {isLoading ? (
          <View className="flex-1 items-center justify-center gap-2.5 px-5">
            <ActivityIndicator color={theme.brand.primary} />
            <Text className="font-sans text-[13px] text-ink-muted">{t('screen.loading')}</Text>
          </View>
        ) : listData.length === 0 ? (
          <View className="flex-1 items-center justify-center px-5 py-6">
            <Card
              variant="outlined"
              className="w-full max-w-md items-center gap-3 rounded-card p-6"
            >
              {renderEmptyStateIcon(isDualRole)}
              <AppText variant="subtitle" tone="brandDark" className="text-center">
                {t('screen.empty.title')}
              </AppText>
              <Text className="text-center font-sans text-[13px] leading-[19px] text-ink-muted">
                {t('screen.empty.body')}
              </Text>
            </Card>
          </View>
        ) : (
          <FlatList
            data={listData}
            extraData={listExtraData}
            inverted
            keyExtractor={(item) => item.message.id}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            showsVerticalScrollIndicator={false}
            contentContainerClassName="w-full max-w-3xl self-center px-5 py-3"
            renderItem={({ item, index }) => {
              const previous = listData[index + 1];
              const showDay =
                !previous ||
                formatDay(previous.message.createdAt) !== formatDay(item.message.createdAt);
              return (
                <View>
                  {showDay ? (
                    <Badge
                      label={formatDay(item.message.createdAt)}
                      tone="neutral"
                      className="mb-2.5 mt-3 self-center px-3 py-1"
                      textClassName="text-[11px] capitalize"
                    />
                  ) : null}
                  <MessageBubble
                    item={item}
                    onDelete={onRequestDelete}
                    onOpenImage={setFullscreenUri}
                  />
                </View>
              );
            }}
          />
        )}

        {/* Composer dock */}
        <View style={{ paddingBottom: composerBottomPadding }} className="bg-surface pt-2">
          <View className="w-full max-w-3xl self-center px-4">
            {pendingImageUri ? (
              <View className="mb-2.5 flex-row items-center gap-3 rounded-compact bg-brand-soft p-2">
                <View className="relative overflow-hidden rounded-[12px]">
                  <Image
                    source={{ uri: pendingImageUri }}
                    style={{ width: 64, height: 64 }}
                    contentFit="cover"
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('composer.removeImage')}
                    onPress={() => setPendingImageUri(null)}
                    className="absolute right-1 top-1 h-6 w-6 items-center justify-center rounded-full bg-ink active:opacity-80"
                  >
                    <X size={13} color={palette.neutral.surface} strokeWidth={iconStrokes.active} />
                  </Pressable>
                </View>
                <Text className="flex-1 font-sans text-[12px] leading-[17px] text-ink-muted">
                  {t('composer.captionHint')}
                </Text>
              </View>
            ) : null}

            <View className="flex-row items-end gap-2">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('composer.attachImage')}
                disabled={sending || picking}
                onPress={onAttach}
                style={({ pressed }) => [
                  { transform: [{ scale: pressed && !sending && !picking ? 0.95 : 1 }] },
                ]}
                className={`h-11 w-11 shrink-0 items-center justify-center rounded-full border-[1.5px] border-brand-border ${
                  sending || picking ? 'bg-card-gray opacity-60' : 'bg-brand-soft active:opacity-85'
                }`}
              >
                {picking ? (
                  <ActivityIndicator color={theme.brand.dark} size="small" />
                ) : (
                  <ImagePlus size={20} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
                )}
              </Pressable>

              <View
                style={{ borderRadius: 22 }}
                className={`min-h-[44px] flex-1 justify-center overflow-hidden rounded-outlined border-[1.5px] bg-surface px-4 ${
                  inputFocused ? 'border-brand-dark' : 'border-brand-border'
                }`}
              >
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  onFocus={() => setInputFocused(true)}
                  onBlur={() => setInputFocused(false)}
                  placeholder={
                    pendingImageUri
                      ? t('composer.captionPlaceholder')
                      : t('composer.messagePlaceholder')
                  }
                  placeholderTextColor={theme.neutral.muted}
                  multiline
                  maxLength={2000}
                  textAlignVertical="center"
                  style={{
                    minHeight: 41,
                    maxHeight: 112,
                    paddingTop: 10,
                    paddingBottom: 10,
                    lineHeight: 20,
                  }}
                  className="font-sans text-[15px] text-ink"
                />
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('composer.send')}
                disabled={sending || !canSend}
                onPress={() => void onSend()}
                style={({ pressed }) => [
                  { transform: [{ scale: pressed && !sending && canSend ? 0.95 : 1 }] },
                ]}
                className={`h-11 w-11 shrink-0 items-center justify-center rounded-full ${
                  sending
                    ? 'bg-brand-dark opacity-80'
                    : !canSend
                      ? 'bg-card-gray'
                      : 'bg-brand-dark active:opacity-90'
                }`}
              >
                {sending ? (
                  <ActivityIndicator color={theme.brand.onPrimary} size="small" />
                ) : (
                  <Send
                    size={18}
                    color={canSend ? theme.brand.onPrimary : theme.neutral.muted}
                    strokeWidth={iconStrokes.regular}
                  />
                )}
              </Pressable>
            </View>

            {!isKeyboardVisible ? (
              <View className="mt-1.5 flex-row items-center gap-1.5 px-1">
                <Trash2 size={12} color={theme.neutral.muted} strokeWidth={iconStrokes.regular} />
                <Text className="flex-1 font-sans text-[11px] leading-[15px] text-ink-muted">
                  {t('composer.deleteHint')}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </KeyboardAvoidingView>

      <AttachImageSourceSheet
        visible={attachSheetOpen}
        disabled={picking || sending}
        onPickGallery={() => void pickImage('library')}
        onPickCamera={() => void pickImage('camera')}
        onClose={() => setAttachSheetOpen(false)}
      />

      <DeleteMessageConfirmSheet
        item={deleteTarget}
        isDeleting={deleting}
        onConfirm={(item) => void onConfirmDelete(item)}
        onClose={() => setDeleteTarget(null)}
      />

      <Modal
        visible={Boolean(fullscreenUri)}
        transparent
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setFullscreenUri(null)}
      >
        <View className="flex-1 bg-black">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('screen.closeImage')}
            onPress={() => setFullscreenUri(null)}
            style={{ top: Math.max(insets.top, 16) + 8 }}
            className="absolute right-4 z-10 h-10 w-10 items-center justify-center rounded-full bg-white/15 active:opacity-80"
          >
            <X size={22} color={palette.neutral.surface} strokeWidth={iconStrokes.regular} />
          </Pressable>
          {fullscreenUri ? (
            <Image
              source={{ uri: fullscreenUri }}
              style={{ flex: 1, width: '100%' }}
              contentFit="contain"
            />
          ) : null}
        </View>
      </Modal>
    </View>
  );
}
