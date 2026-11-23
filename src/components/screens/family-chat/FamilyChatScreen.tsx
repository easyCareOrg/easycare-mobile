import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Check, CheckCheck, Clock3, ImagePlus, Send, Trash2, X } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import { ScreenHeading } from '@/components/ui/ScreenHeading';
import { colors } from '@/constants/theme';
import { useAvailableElderlies } from '@/hooks/useAvailableElderlies';
import { useFamilyChat, type FamilyChatMessageItem } from '@/hooks/useFamilyChat';
import {
  markMessagesRead,
  pruneFamilyMessagesLocally,
  sendFamilyImageMessage,
  sendFamilyMessage,
  softDeleteFamilyMessage,
} from '@/database/repositories/familyChat';
import type { MessageDeliveryStatus } from '@/domain/familyChatStatus';
import { prepareFamilyChatImage } from '@/services/familyChatImagePrepare';
import {
  drainFamilyChatImageUploads,
  resolveFamilyChatImageUri,
} from '@/services/familyChatImageUploadWorker';
import { runSyncSafe, syncManager } from '@/services/syncService';

const CHAT_OPEN_POLL_MS = 5_000;

function formatTime(value: Date): string {
  return value.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
}

function formatDay(value: Date): string {
  return value.toLocaleDateString('es-ES', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
}

function StatusTicks({ status }: { status: MessageDeliveryStatus }) {
  if (status === 'pending') {
    return <Clock3 size={14} color="#94a3b8" />;
  }
  if (status === 'read') {
    return <CheckCheck size={14} color="#38bdf8" />;
  }
  return <Check size={14} color="#94a3b8" />;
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

  const accessibilityLabel = isImage
    ? `${isMine ? 'Tú' : senderName}: imagen${message.body ? `, ${message.body}` : ''}`
    : `${isMine ? 'Tú' : senderName}: ${message.body}`;

  return (
    <Pressable
      onLongPress={() => {
        if (isMine) {
          onDelete(item);
        }
      }}
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel}
      className={`mb-2 max-w-[82%] overflow-hidden rounded-2xl ${
        isMine ? 'self-end bg-teal-700' : 'self-start border border-slate-200 bg-white'
      } ${isImage ? 'p-1.5' : 'px-3.5 py-2.5'}`}
    >
      {!isMine ? (
        <Text
          className={`mb-1 text-[11px] font-bold uppercase tracking-wide text-teal-700 ${
            isImage ? 'px-2 pt-1' : ''
          }`}
        >
          {senderName}
        </Text>
      ) : null}

      {isImage ? (
        <Pressable
          accessibilityRole="imagebutton"
          accessibilityLabel="Ampliar imagen"
          disabled={!imageUri}
          onPress={() => {
            if (imageUri) {
              onOpenImage(imageUri);
            }
          }}
        >
          <View className="relative overflow-hidden rounded-xl bg-slate-200">
            {imageUri ? (
              <Image
                source={{ uri: imageUri }}
                style={{ width: 220, height: 220 }}
                contentFit="cover"
              />
            ) : (
              <View className="h-[220px] w-[220px] items-center justify-center">
                <ActivityIndicator color={colors.primary} />
              </View>
            )}
            {uploading ? (
              <View className="absolute inset-0 items-center justify-center bg-black/35">
                <ActivityIndicator color="#ffffff" />
                <Text className="mt-2 text-xs font-medium text-white">Subiendo…</Text>
              </View>
            ) : null}
          </View>
        </Pressable>
      ) : null}

      {message.body ? (
        <Text
          className={`text-[15px] leading-5 ${isMine ? 'text-white' : 'text-slate-900'} ${
            isImage ? 'px-2 pt-2' : ''
          }`}
        >
          {message.body}
        </Text>
      ) : null}

      <View
        className={`mt-1 flex-row items-center justify-end gap-1.5 ${isImage ? 'px-2 pb-1' : ''}`}
      >
        <Text className={`text-[11px] ${isMine ? 'text-teal-100' : 'text-slate-400'}`}>
          {formatTime(message.createdAt)}
        </Text>
        {isMine ? <StatusTicks status={status} /> : null}
      </View>
    </Pressable>
  );
}

export default function FamilyChatScreen() {
  const { user } = useAuth();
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
  const [sending, setSending] = useState(false);
  const [pendingImageUri, setPendingImageUri] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [fullscreenUri, setFullscreenUri] = useState<string | null>(null);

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
    setPicking(true);
    try {
      const permission =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          'Permiso necesario',
          source === 'camera'
            ? 'Activa el acceso a la cámara para enviar fotos.'
            : 'Activa el acceso a la galería para enviar fotos.',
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
        'No se pudo cargar la imagen',
        error instanceof Error ? error.message : 'Inténtalo de nuevo.',
      );
    } finally {
      setPicking(false);
    }
  }, []);

  const onAttach = useCallback(() => {
    Alert.alert('Enviar imagen', 'Elige el origen de la foto', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Galería', onPress: () => void pickImage('library') },
      { text: 'Cámara', onPress: () => void pickImage('camera') },
    ]);
  }, [pickImage]);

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
        'No se pudo enviar',
        error instanceof Error ? error.message : 'Inténtalo de nuevo.',
      );
    } finally {
      setSending(false);
    }
  }, [activeElderlyId, canSend, draft, pendingImageUri, sending, user]);

  const onDelete = useCallback((item: FamilyChatMessageItem) => {
    Alert.alert('Eliminar mensaje', '¿Quieres eliminar este mensaje para el círculo?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: () => {
          void softDeleteFamilyMessage(item.message).then(() => runSyncSafe());
        },
      },
    ]);
  }, []);

  if (!activeElderlyId) {
    return (
      <View className="flex-1 bg-slate-50 px-5 pt-4">
        <ScreenHeading title="Chat familiar" subtitle="Selecciona un círculo activo para chatear" />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-slate-50">
      <View className="border-b border-slate-200 bg-white px-5 pb-3 pt-4">
        <ScreenHeading
          title="Chat familiar"
          subtitle={elderlyName ? `Círculo de ${elderlyName}` : 'Mensajes del círculo'}
        />
      </View>

      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={listData}
          extraData={listExtraData}
          inverted
          keyExtractor={(item) => item.message.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 12 }}
          ListEmptyComponent={
            <View className="items-center px-6 py-16">
              <Text className="text-center text-sm text-slate-500">
                Todavía no hay mensajes. Escribe el primero o envía una foto al círculo.
              </Text>
            </View>
          }
          renderItem={({ item, index }) => {
            const previous = listData[index + 1];
            const showDay =
              !previous ||
              formatDay(previous.message.createdAt) !== formatDay(item.message.createdAt);
            return (
              <View>
                {showDay ? (
                  <Text className="mb-2 mt-3 self-center text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    {formatDay(item.message.createdAt)}
                  </Text>
                ) : null}
                <MessageBubble item={item} onDelete={onDelete} onOpenImage={setFullscreenUri} />
              </View>
            );
          }}
        />
      )}

      <View className="border-t border-slate-200 bg-white px-3 py-2.5">
        {pendingImageUri ? (
          <View className="mb-2 flex-row items-start gap-2">
            <View className="relative overflow-hidden rounded-xl">
              <Image
                source={{ uri: pendingImageUri }}
                style={{ width: 72, height: 72 }}
                contentFit="cover"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Quitar imagen"
                onPress={() => setPendingImageUri(null)}
                className="absolute right-1 top-1 h-6 w-6 items-center justify-center rounded-full bg-black/60"
              >
                <X size={14} color="#ffffff" />
              </Pressable>
            </View>
            <Text className="flex-1 pt-1 text-xs text-slate-500">
              Caption opcional. Se enviará al círculo con la imagen.
            </Text>
          </View>
        ) : null}

        <View className="flex-row items-end gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Adjuntar imagen"
            disabled={sending || picking}
            onPress={onAttach}
            className={`h-11 w-11 items-center justify-center rounded-full border border-slate-200 ${
              sending || picking ? 'bg-slate-100' : 'bg-white active:bg-slate-50'
            }`}
          >
            {picking ? (
              <ActivityIndicator color={colors.primary} size="small" />
            ) : (
              <ImagePlus size={20} color="#0f766e" />
            )}
          </Pressable>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={pendingImageUri ? 'Añade un caption…' : 'Escribe un mensaje…'}
            placeholderTextColor="#94a3b8"
            multiline
            maxLength={2000}
            className="max-h-28 min-h-11 flex-1 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[15px] text-slate-900"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Enviar mensaje"
            disabled={sending || !canSend}
            onPress={() => void onSend()}
            className={`h-11 w-11 items-center justify-center rounded-full ${
              sending || !canSend ? 'bg-slate-200' : 'bg-teal-700 active:bg-teal-800'
            }`}
          >
            {sending ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <Send size={18} color="#ffffff" />
            )}
          </Pressable>
        </View>
        <View className="mt-1 flex-row items-center gap-1 px-1">
          <Trash2 size={12} color="#94a3b8" />
          <Text className="text-[11px] text-slate-400">
            Mantén pulsado un mensaje tuyo para eliminarlo
          </Text>
        </View>
      </View>

      <Modal
        visible={Boolean(fullscreenUri)}
        transparent
        animationType="fade"
        onRequestClose={() => setFullscreenUri(null)}
      >
        <View className="flex-1 bg-black">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cerrar imagen"
            onPress={() => setFullscreenUri(null)}
            className="absolute right-4 top-12 z-10 h-10 w-10 items-center justify-center rounded-full bg-white/15"
          >
            <X size={22} color="#ffffff" />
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
