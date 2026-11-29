import { Pressable, Text, View } from 'react-native';
import { Camera, Image as ImageIcon, ImagePlus, Trash2, X } from 'lucide-react-native';
import { ActionRowCard, AppText, Button, Card, IconBadge } from '@/components/ds';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import type { FamilyChatMessageItem } from '@/hooks/useFamilyChat';
import { iconSizes, iconStrokes, useRoleTheme } from '@/theme';

type AttachImageSourceSheetProps = {
  visible: boolean;
  disabled?: boolean;
  onPickGallery: () => void;
  onPickCamera: () => void;
  onClose: () => void;
};

/**
 * Design System bottom sheet to choose between gallery or camera when attaching
 * a photo in Family Chat.
 */
export function AttachImageSourceSheet({
  visible,
  disabled = false,
  onPickGallery,
  onPickCamera,
  onClose,
}: AttachImageSourceSheetProps) {
  const theme = useRoleTheme();

  if (!visible) {
    return null;
  }

  return (
    <BottomSheetModal
      visible
      onClose={onClose}
      dismissDisabled={disabled}
      dismissLabel="Cerrar selector de origen de foto"
      keyboardAvoiding={false}
      maxHeight="65%"
      sheetStyle={{ paddingTop: 14 }}
    >
      <View className="mb-3 h-1.5 w-12 self-center rounded-full bg-card-gray" />

      <View className="flex-row items-center justify-between gap-3">
        <View className="min-w-0 flex-1 flex-row items-center gap-3">
          <IconBadge
            size={42}
            tone="brand"
            icon={
              <ImagePlus size={20} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
            }
          />
          <View className="min-w-0 flex-1">
            <AppText variant="subtitle" tone="brandDark" accessibilityRole="header">
              Enviar foto
            </AppText>
            <Text className="mt-0.5 font-sans text-[12px] leading-[16px] text-ink-muted">
              Elige desde dónde compartir una imagen con el círculo
            </Text>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          disabled={disabled}
          onPress={onClose}
          className="h-9 w-9 shrink-0 items-center justify-center rounded-full bg-card-gray active:opacity-75 disabled:opacity-40"
        >
          <X size={18} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
        </Pressable>
      </View>

      <View className="mt-5 gap-3">
        <ActionRowCard
          label="Elegir de la galería"
          disabled={disabled}
          leadingIcon={
            <ImageIcon
              size={iconSizes.sm}
              color={theme.brand.dark}
              strokeWidth={iconStrokes.regular}
            />
          }
          onPress={onPickGallery}
        />

        <ActionRowCard
          label="Hacer una foto"
          disabled={disabled}
          leadingIcon={
            <Camera
              size={iconSizes.sm}
              color={theme.brand.dark}
              strokeWidth={iconStrokes.regular}
            />
          }
          onPress={onPickCamera}
        />

        <View className="mt-1">
          <Button
            label="Cancelar"
            variant="outline"
            size="md"
            fullWidth
            disabled={disabled}
            onPress={onClose}
          />
        </View>
      </View>
    </BottomSheetModal>
  );
}

type DeleteMessageConfirmSheetProps = {
  item: FamilyChatMessageItem | null;
  isDeleting: boolean;
  onConfirm: (item: FamilyChatMessageItem) => void;
  onClose: () => void;
};

/**
 * Design System confirmation sheet to soft-delete one of the user's own chat messages.
 */
export function DeleteMessageConfirmSheet({
  item,
  isDeleting,
  onConfirm,
  onClose,
}: DeleteMessageConfirmSheetProps) {
  const theme = useRoleTheme();

  if (!item) {
    return null;
  }

  const isImage = item.message.contentType === 'image';
  const bodyPreview = item.message.body.trim();
  const previewText = bodyPreview
    ? isImage
      ? `Foto · ${bodyPreview}`
      : bodyPreview
    : isImage
      ? 'Foto enviada al círculo'
      : '';

  return (
    <BottomSheetModal
      visible
      onClose={onClose}
      dismissDisabled={isDeleting}
      dismissLabel="Cerrar confirmación de borrado de mensaje"
      keyboardAvoiding={false}
      maxHeight="70%"
      sheetStyle={{ paddingTop: 14 }}
    >
      <View className="mb-3 h-1.5 w-12 self-center rounded-full bg-card-gray" />

      <View className="flex-row items-center justify-end">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          disabled={isDeleting}
          onPress={onClose}
          className="h-9 w-9 items-center justify-center rounded-full bg-card-gray active:opacity-75 disabled:opacity-40"
        >
          <X size={18} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
        </Pressable>
      </View>

      <View className="items-center gap-3 px-2 pb-1">
        <View
          style={{ width: 52, height: 52, borderRadius: 26 }}
          className="items-center justify-center bg-red-100"
        >
          <Trash2
            size={iconSizes.md - 2}
            color={theme.status.danger}
            strokeWidth={iconStrokes.regular}
          />
        </View>

        <AppText
          variant="subtitle"
          tone="danger"
          accessibilityRole="header"
          className="text-center"
        >
          ¿Eliminar mensaje?
        </AppText>

        <Text className="text-center font-sans text-[14px] leading-[21px] text-ink-muted">
          Se eliminará este mensaje para todo el círculo de cuidado.
        </Text>

        {previewText ? (
          <Card variant="muted" className="w-full px-3.5 py-2.5">
            <Text numberOfLines={2} className="font-sans text-[13px] leading-[19px] text-ink">
              {previewText}
            </Text>
          </Card>
        ) : null}

        <View className="mt-2 w-full gap-2.5">
          <Button
            variant="danger"
            size="md"
            fullWidth
            loading={isDeleting}
            disabled={isDeleting}
            accessibilityLabel="Confirmar eliminación del mensaje"
            label={isDeleting ? 'Eliminando…' : 'Eliminar mensaje'}
            leftIcon={
              <Trash2
                size={iconSizes.sm}
                color={theme.status.danger}
                strokeWidth={iconStrokes.regular}
              />
            }
            onPress={() => onConfirm(item)}
          />

          <Button
            variant="outline"
            size="md"
            fullWidth
            disabled={isDeleting}
            label="Cancelar"
            onPress={onClose}
          />
        </View>
      </View>
    </BottomSheetModal>
  );
}
