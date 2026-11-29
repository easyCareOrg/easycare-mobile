import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { Bell, Info, Trash2, TriangleAlert, User, X } from 'lucide-react-native';
import type { AuthUser } from '@/api/types';
import {
  AccessibilityCircleIcon,
  AppText,
  Badge,
  Button,
  Card,
  DualRoleGradientSurface,
  IconBadge,
  NoticeBanner,
} from '@/components/ds';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import {
  DELETE_ACCOUNT_COUNTDOWN_SECONDS,
  PROFILE_PLACEHOLDERS,
  getDeleteAccountConfirmLabel,
  getUserFullName,
  getUserInitials,
  type ProfilePlaceholderKey,
} from '@/domain/profile';
import { iconSizes, iconStrokes, palette, radii, useRoleTheme } from '@/theme';

type MyProfileSheetProps = {
  visible: boolean;
  user: AuthUser | null;
  roleLabel: string;
  activeElderlyName: string | null;
  isDualRole: boolean;
  onClose: () => void;
};

type DetailRowProps = {
  label: string;
  value: string;
  selectable?: boolean;
};

function DetailRow({ label, value, selectable = false }: DetailRowProps) {
  return (
    <View className="gap-0.5">
      <Text className="font-sans-medium text-[11px] uppercase tracking-wider text-ink-muted">
        {label}
      </Text>
      <Text
        selectable={selectable}
        className="font-sans-medium text-[15px] leading-[21px] text-ink"
      >
        {value}
      </Text>
    </View>
  );
}

/**
 * Read-only placeholder modal for "Mi perfil" showing real authenticated account data
 * until profile editing endpoints are available in the backend.
 */
export function MyProfileSheet({
  visible,
  user,
  roleLabel,
  activeElderlyName,
  isDualRole,
  onClose,
}: MyProfileSheetProps) {
  const theme = useRoleTheme();
  const fullName = getUserFullName(user);
  const initials = getUserInitials(user);

  const avatarInner = user ? (
    <Text className="font-serif-semibold text-[18px] leading-[22px] text-brand-dark">
      {initials}
    </Text>
  ) : (
    <User size={20} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
  );

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      dismissLabel="Cerrar ventana de Mi perfil"
      keyboardAvoiding={false}
      maxHeight="85%"
      sheetStyle={{ paddingTop: 14 }}
    >
      <View className="mb-3 h-1.5 w-12 self-center rounded-full bg-card-gray" />

      <View className="flex-row items-center justify-between gap-3">
        <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
          <AppText variant="subtitle" tone="brandDark" accessibilityRole="header">
            Mi perfil
          </AppText>
          <Badge label="Próximamente" tone="warning" />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          onPress={onClose}
          className="h-9 w-9 items-center justify-center rounded-full bg-card-gray active:opacity-75"
        >
          <X size={18} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
        </Pressable>
      </View>

      <ScrollView
        className="mt-4"
        contentContainerClassName="gap-4 pb-1"
        showsVerticalScrollIndicator={false}
      >
        <View className="flex-row items-center gap-3.5">
          {isDualRole ? (
            // TODO(dual-role-gradient): provisional, revisar estilo final
            <DualRoleGradientSurface
              tone="soft"
              borderRadius={radii.full}
              className="items-center justify-center"
              style={{
                width: 48,
                height: 48,
                borderWidth: 1.5,
                borderColor: palette.coordinator.border,
              }}
            >
              <View style={{ position: 'relative', zIndex: 1 }}>{avatarInner}</View>
            </DualRoleGradientSurface>
          ) : (
            <View
              style={{ width: 48, height: 48, borderRadius: 24 }}
              className="items-center justify-center border-[1.5px] border-brand-border bg-brand-soft"
            >
              {avatarInner}
            </View>
          )}
          <View className="min-w-0 flex-1">
            <Text numberOfLines={1} className="font-sans-medium text-[16px] text-ink">
              {fullName}
            </Text>
            <Text numberOfLines={1} className="mt-0.5 font-sans text-[12px] text-ink-muted">
              {roleLabel}
            </Text>
          </View>
        </View>

        <Card variant="muted" className="gap-3.5">
          <DetailRow label="Nombre" value={user?.firstName?.trim() || 'No indicado'} />
          <View className="h-px bg-surface" />
          <DetailRow label="Apellidos" value={user?.lastName?.trim() || 'No indicado'} />
          <View className="h-px bg-surface" />
          <DetailRow
            label="Correo electrónico"
            value={user?.email?.trim() || 'No indicado'}
            selectable
          />
          <View className="h-px bg-surface" />
          <DetailRow label="Rol activo" value={roleLabel} />
          {activeElderlyName ? (
            <>
              <View className="h-px bg-surface" />
              <DetailRow label="Círculo activo" value={activeElderlyName} />
            </>
          ) : null}
        </Card>

        <NoticeBanner message="Próximamente podrás editar tus datos personales, contraseña y foto de perfil desde aquí." />

        <Button label="Entendido" variant="brand" size="md" fullWidth onPress={onClose} />
      </ScrollView>
    </BottomSheetModal>
  );
}

type ProfilePlaceholderSheetProps = {
  placeholderKey: ProfilePlaceholderKey | null;
  isDualRole: boolean;
  onClose: () => void;
};

/**
 * Clean Design System placeholder modal for upcoming Profile sections
 * (Notificaciones, Accesibilidad, FAQ).
 */
export function ProfilePlaceholderSheet({
  placeholderKey,
  isDualRole,
  onClose,
}: ProfilePlaceholderSheetProps) {
  const theme = useRoleTheme();

  if (!placeholderKey) {
    return null;
  }

  const meta = PROFILE_PLACEHOLDERS[placeholderKey];

  const iconNode =
    placeholderKey === 'notifications' ? (
      <Bell size={iconSizes.md - 2} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
    ) : placeholderKey === 'accessibility' ? (
      <AccessibilityCircleIcon size={iconSizes.md - 2} color={theme.brand.dark} />
    ) : (
      <Info size={iconSizes.md - 2} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
    );

  return (
    <BottomSheetModal
      visible
      onClose={onClose}
      dismissLabel={`Cerrar aviso de ${meta.title}`}
      keyboardAvoiding={false}
      maxHeight="70%"
      sheetStyle={{ paddingTop: 14 }}
    >
      <View className="mb-3 h-1.5 w-12 self-center rounded-full bg-card-gray" />

      <View className="flex-row items-center justify-end">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          onPress={onClose}
          className="h-9 w-9 items-center justify-center rounded-full bg-card-gray active:opacity-75"
        >
          <X size={18} color={theme.neutral.ink} strokeWidth={iconStrokes.regular} />
        </Pressable>
      </View>

      <View className="items-center gap-3 px-2 pb-2">
        {isDualRole ? (
          // TODO(dual-role-gradient): provisional, revisar estilo final
          <DualRoleGradientSurface
            tone="soft"
            borderRadius={radii.full}
            className="items-center justify-center"
            style={{ width: 52, height: 52 }}
          >
            <View style={{ position: 'relative', zIndex: 1 }}>{iconNode}</View>
          </DualRoleGradientSurface>
        ) : (
          <IconBadge icon={iconNode} tone="brand" size={52} />
        )}

        <Badge label={meta.badge} tone="warning" className="self-center" />

        <AppText
          variant="subtitle"
          tone="brandDark"
          accessibilityRole="header"
          className="text-center"
        >
          {meta.title}
        </AppText>

        <Text className="text-center font-sans text-[14px] leading-[21px] text-ink-muted">
          {meta.description}
        </Text>

        <View className="mt-2 w-full">
          <Button label="Entendido" variant="brand" size="md" fullWidth onPress={onClose} />
        </View>
      </View>
    </BottomSheetModal>
  );
}

type DeleteAccountConfirmSheetProps = {
  visible: boolean;
  isDeleting: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

function DeleteAccountConfirmSheetContent({
  isDeleting,
  onConfirm,
  onClose,
}: Omit<DeleteAccountConfirmSheetProps, 'visible'>) {
  const theme = useRoleTheme();
  const [remainingSeconds, setRemainingSeconds] = useState(DELETE_ACCOUNT_COUNTDOWN_SECONDS);

  useEffect(() => {
    if (remainingSeconds <= 0) {
      return undefined;
    }
    const timer = setInterval(() => {
      setRemainingSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [remainingSeconds]);

  const confirmDisabled = isDeleting || remainingSeconds > 0;
  const confirmLabel = getDeleteAccountConfirmLabel(remainingSeconds, isDeleting);

  return (
    <BottomSheetModal
      visible
      onClose={onClose}
      dismissDisabled={isDeleting}
      dismissLabel="Cerrar confirmación de borrado de cuenta"
      keyboardAvoiding={false}
      maxHeight="75%"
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

      <View className="items-center gap-3 px-2 pb-2">
        <View
          style={{ width: 52, height: 52, borderRadius: 26 }}
          className="items-center justify-center bg-red-100"
        >
          <TriangleAlert
            size={iconSizes.md}
            color={theme.status.danger}
            strokeWidth={iconStrokes.regular}
          />
        </View>

        <Badge label="Acción irreversible" tone="danger" className="self-center" />

        <AppText
          variant="subtitle"
          tone="danger"
          accessibilityRole="header"
          className="text-center"
        >
          ¿Borrar tu cuenta?
        </AppText>

        <Text className="text-center font-sans text-[14px] leading-[21px] text-ink-muted">
          Se eliminará tu cuenta del servidor junto con los círculos e invitaciones que hayas
          creado. Esta acción no se puede deshacer.
        </Text>

        <View className="mt-2 w-full gap-2.5">
          <Button
            variant="danger"
            size="md"
            fullWidth
            disabled={confirmDisabled}
            accessibilityLabel="Confirmar borrado de cuenta"
            label={confirmLabel}
            leftIcon={
              isDeleting ? (
                <ActivityIndicator size="small" color={theme.status.danger} />
              ) : (
                <Trash2
                  size={iconSizes.sm}
                  color={theme.status.danger}
                  strokeWidth={iconStrokes.regular}
                />
              )
            }
            onPress={onConfirm}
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

/**
 * Destructive confirmation modal with a 3-second safety countdown before enabling
 * account deletion.
 */
export function DeleteAccountConfirmSheet({ visible, ...rest }: DeleteAccountConfirmSheetProps) {
  if (!visible) {
    return null;
  }
  return <DeleteAccountConfirmSheetContent {...rest} />;
}
