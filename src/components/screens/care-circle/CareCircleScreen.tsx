import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  Clock3,
  KeyRound,
  PauseCircle,
  Pencil,
  Plus,
  QrCode,
  RotateCcw,
  ShieldAlert,
  User,
  UserMinus,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react-native';
import { isApiError, listPendingInvitations, revokeInvitation } from '@/api';
import type { InvitationResponse, Role } from '@/api/types';
import {
  AppSwitch,
  AppText,
  Badge,
  Button,
  Card,
  CareCircleIcon,
  CaregiverHandIcon,
  DualRoleGradientSurface,
  FLOATING_TAB_BAR_CLEARANCE,
  IconBadge,
  NoticeBanner,
  SegmentedControl,
  SuccessToast,
} from '@/components/ds';
import {
  CareCircleActionModal,
  type CareCircleModalConfig,
} from '@/components/ui/CareCircleActionModal';
import { ElderlyFormModal } from '@/components/ui/ElderlyFormModal';
import { InviteMemberModal } from '@/components/ui/InviteMemberModal';
import { JoinCircleModal } from '@/components/ui/JoinCircleModal';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';
import { CareMembership, type Elderly } from '@/database/models';
import {
  reactivateCareMembership,
  revokeCareMembership,
  suspendCareMembership,
  updateCareMembershipRoles,
} from '@/database/repositories/careMemberships';
import {
  buildCareCircleFilterOptions,
  buildRoleChangeCopy,
  canCoordinateCircle,
  formatInviteExpiryShort,
  getCareCircleTopActions,
  getEmptyCareCircleFilterMessage,
  getMemberStatusMeta,
  hasDualCareRole,
  type CareCircleStatusFilter,
} from '@/domain/careCircle';
import { useAvailableElderlies } from '@/hooks/useAvailableElderlies';
import { useCareMemberships, type CareCircleMemberItem } from '@/hooks/useCareMemberships';
import { runSyncSafe } from '@/services/syncService';
import { iconStrokes, radii, useRoleTheme } from '@/theme';
import { MemberProfileSheet } from './MemberProfileSheet';

function fullNameOfElderly(elderly: Elderly): string {
  return `${elderly.firstName} ${elderly.lastName}`.trim() || 'Adulto sénior';
}

export default function CareCircleScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const theme = useRoleTheme();

  const {
    elderlies,
    activeElderly,
    activeElderlyId,
    setActiveElderlyId,
    rolesByElderlyId,
    isLoading: elderlyLoading,
  } = useAvailableElderlies();
  const {
    canCoordinate,
    canCaregive,
    isLoading: permissionsLoading,
  } = useCurrentElderlyPermissions();
  const {
    members,
    activeCount,
    inactiveCount,
    revokedCount,
    isLoading: membersLoading,
  } = useCareMemberships(activeElderlyId);

  const isDualRole = canCoordinate && canCaregive;
  const topActions = useMemo(
    () => getCareCircleTopActions({ canCoordinate, canCaregive }),
    [canCoordinate, canCaregive],
  );

  const [filter, setFilter] = useState<CareCircleStatusFilter>('ACTIVE');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [modal, setModal] = useState<CareCircleModalConfig | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);

  const [invitationsState, setInvitationsState] = useState<{
    elderlyId: string;
    items: InvitationResponse[];
  } | null>(null);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [selectedInvitation, setSelectedInvitation] = useState<InvitationResponse | null>(null);
  const [addElderlyOpen, setAddElderlyOpen] = useState(false);
  const [editingElderlyId, setEditingElderlyId] = useState<string | null>(null);
  const [joinCircleOpen, setJoinCircleOpen] = useState(false);
  const [profileMemberId, setProfileMemberId] = useState<string | null>(null);

  useEffect(() => {
    if (!activeElderlyId || !canCoordinate) {
      return undefined;
    }
    let cancelled = false;
    void listPendingInvitations(activeElderlyId)
      .then((items) => {
        if (!cancelled) {
          setInvitationsState({ elderlyId: activeElderlyId, items });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setInvitationsState((prev) =>
            prev?.elderlyId === activeElderlyId ? prev : { elderlyId: activeElderlyId, items: [] },
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeElderlyId, canCoordinate]);

  const invitationsLoading = Boolean(
    activeElderlyId && canCoordinate && invitationsState?.elderlyId !== activeElderlyId,
  );
  const pendingInvitations = useMemo(
    () =>
      activeElderlyId && canCoordinate && invitationsState?.elderlyId === activeElderlyId
        ? invitationsState.items
        : [],
    [activeElderlyId, canCoordinate, invitationsState],
  );

  const filterOptions = useMemo(
    () =>
      buildCareCircleFilterOptions({
        activeCount,
        pendingCount: pendingInvitations.length,
        inactiveCount,
        revokedCount,
      }),
    [activeCount, pendingInvitations.length, inactiveCount, revokedCount],
  );

  const filteredMembers = useMemo(
    () => (filter === 'PENDING' ? [] : members.filter((member) => member.status === filter)),
    [members, filter],
  );

  const editingElderly = useMemo(
    () =>
      editingElderlyId ? (elderlies.find((item) => item.id === editingElderlyId) ?? null) : null,
    [elderlies, editingElderlyId],
  );

  const profileMember = useMemo(
    () =>
      profileMemberId
        ? (members.find((member) => member.membership.id === profileMemberId) ?? null)
        : null,
    [members, profileMemberId],
  );

  const elderlyName = activeElderly ? fullNameOfElderly(activeElderly) : 'Adulto sénior';

  function showErrorNotice(message: string) {
    setModal({
      mode: 'notice',
      tone: 'danger',
      icon: 'error',
      title: 'No se pudo completar la acción',
      description: message,
      confirmLabel: 'Entendido',
    });
  }

  async function handleConfirmModal() {
    if (!modal?.onConfirm) {
      setModal(null);
      return;
    }
    await modal.onConfirm();
  }

  function handleRequestToggleRole(item: CareCircleMemberItem, role: Role, enabled: boolean) {
    if (role === 'FAMILY_COORDINATOR' && !enabled && item.isSoleActiveCoordinator) {
      setModal({
        mode: 'notice',
        tone: 'warning',
        icon: 'warning',
        title: 'Coordinador obligatorio',
        description:
          'Debe haber al menos un Coordinador Familiar activo en este círculo. Asigna primero el rol de coordinador a otro miembro antes de retirarlo.',
        confirmLabel: 'Entendido',
      });
      return;
    }

    const nextSet = new Set<Role>(item.roles);
    if (enabled) {
      nextSet.add(role);
    } else {
      nextSet.delete(role);
    }
    const nextRoles = Array.from(nextSet);

    if (nextRoles.length === 0) {
      setModal({
        mode: 'notice',
        tone: 'warning',
        icon: 'warning',
        title: 'Al menos un rol obligatorio',
        description: `No puedes dejar a ${
          item.isCurrentUser ? 'tu propia cuenta' : item.fullName
        } sin ningún rol asignado mientras su membresía esté activa.`,
        detailBadge: item.isCurrentUser
          ? 'Si quieres abandonar este círculo de cuidado de forma definitiva, usa «Desvincular».'
          : 'Si quieres pausar su acceso temporalmente usa «Suspender», o si ya no va a colaborar más usa «Desvincular».',
        confirmLabel: 'Entendido',
      });
      return;
    }

    const copy = buildRoleChangeCopy(item, role, enabled);
    setModal({
      mode: 'confirm',
      tone: role === 'FAMILY_COORDINATOR' ? 'coordinator' : 'caregiver',
      icon: 'role',
      title: copy.title,
      description: copy.description,
      detailBadge: `Permisos tras el cambio: ${CareMembership.formatRolesLabel(nextRoles)}`,
      confirmLabel: 'Confirmar cambio',
      onConfirm: async () => {
        setBusyId(item.membership.id);
        try {
          await updateCareMembershipRoles(item.membership, nextRoles);
          setModal(null);
          setToast('Permisos actualizados.');
          void runSyncSafe();
        } catch (error) {
          showErrorNotice(
            error instanceof Error ? error.message : 'No se pudieron actualizar los permisos.',
          );
        } finally {
          setBusyId(null);
        }
      },
    });
  }

  function handleRequestSuspend(item: CareCircleMemberItem) {
    if (item.isCurrentUser) {
      return;
    }
    const rolesLabel = CareMembership.formatRolesLabel(item.roles);
    setModal({
      mode: 'confirm',
      tone: 'warning',
      icon: 'suspend',
      title: 'Suspender acceso temporalmente',
      description: `¿Quieres suspender de forma provisional a ${item.fullName}? Su acceso quedará en pausa, pero se conservará el historial y su configuración de roles para una futura reactivación rápida.`,
      detailBadge: `Roles conservados: ${rolesLabel}`,
      confirmLabel: 'Suspender',
      onConfirm: async () => {
        setBusyId(item.membership.id);
        try {
          await suspendCareMembership(item.membership);
          setModal(null);
          setToast(`Acceso de ${item.fullName} suspendido temporalmente.`);
          void runSyncSafe();
        } catch (error) {
          showErrorNotice(
            error instanceof Error ? error.message : 'No se pudo suspender la membresía.',
          );
        } finally {
          setBusyId(null);
        }
      },
    });
  }

  function handleRequestRevoke(item: CareCircleMemberItem) {
    const rolesLabel = CareMembership.formatRolesLabel(item.roles);
    setModal({
      mode: 'confirm',
      tone: 'danger',
      icon: 'revoke',
      title: 'Desvincular definitivamente',
      description: `¿Quieres desvincular de forma definitiva a ${
        item.isCurrentUser ? 'tu cuenta' : item.fullName
      }? Se cortará la relación con ${elderlyName}, se limpiarán los datos locales de su dispositivo al sincronizar y no podrá reactivarse desde aquí.`,
      detailBadge: `Roles conservados en el historial: ${rolesLabel}`,
      confirmLabel: 'Desvincular',
      onConfirm: async () => {
        setBusyId(item.membership.id);
        try {
          await revokeCareMembership(item.membership);
          setModal(null);
          setToast(`${item.fullName} ha sido desvinculado/a definitivamente.`);
          void runSyncSafe();
        } catch (error) {
          showErrorNotice(
            error instanceof Error ? error.message : 'No se pudo desvincular al miembro.',
          );
        } finally {
          setBusyId(null);
        }
      },
    });
  }

  function handleRequestReactivate(item: CareCircleMemberItem) {
    const rolesToRestore: Role[] = item.roles.length > 0 ? item.roles : ['CAREGIVER'];
    setModal({
      mode: 'confirm',
      tone: 'brand',
      icon: 'reactivate',
      title: 'Reactivar acceso',
      description: `¿Quieres reactivar el acceso de ${item.fullName} al círculo de cuidado de ${elderlyName}? Volverá a sincronizar los datos del paciente con sus roles conservados.`,
      detailBadge: `Permisos a restaurar: ${CareMembership.formatRolesLabel(rolesToRestore)}`,
      confirmLabel: 'Reactivar acceso',
      onConfirm: async () => {
        setBusyId(item.membership.id);
        try {
          await reactivateCareMembership(item.membership);
          setModal(null);
          setToast(`Acceso reactivado para ${item.fullName}.`);
          void runSyncSafe();
        } catch (error) {
          showErrorNotice(
            error instanceof Error ? error.message : 'No se pudo reactivar la membresía.',
          );
        } finally {
          setBusyId(null);
        }
      },
    });
  }

  function handleRequestCancelInvitation(invitation: InvitationResponse) {
    if (!activeElderlyId) {
      return;
    }
    const rolesLabel = CareMembership.formatRolesLabel(invitation.roles);
    setModal({
      mode: 'confirm',
      tone: 'danger',
      icon: 'revoke',
      title: 'Cancelar invitación pendiente',
      description: `¿Quieres anular el código ${invitation.code}? Nadie podrá utilizar este QR ni este código temporal para unirse a ${elderlyName}.`,
      detailBadge: `Perfil invitado: ${rolesLabel}`,
      confirmLabel: 'Anular código',
      cancelLabel: 'Volver',
      onConfirm: async () => {
        setBusyId(invitation.id);
        try {
          await revokeInvitation(activeElderlyId, invitation.id);
          setInvitationsState((prev) => ({
            elderlyId: activeElderlyId,
            items: (prev?.elderlyId === activeElderlyId ? prev.items : []).filter(
              (item) => item.id !== invitation.id,
            ),
          }));
          setModal(null);
          setToast(`Invitación ${invitation.code} cancelada.`);
        } catch (error) {
          showErrorNotice(
            isApiError(error)
              ? error.message
              : error instanceof Error
                ? error.message
                : 'No se pudo cancelar la invitación.',
          );
        } finally {
          setBusyId(null);
        }
      },
    });
  }

  const isLoading = elderlyLoading || permissionsLoading || membersLoading;
  const emptyFilterLabel = getEmptyCareCircleFilterMessage(filter);

  return (
    <View className="flex-1 bg-surface">
      <SuccessToast message={toast ?? ''} visible={toast !== null} onDismiss={dismissToast} />

      <CareCircleActionModal
        modal={modal}
        isSubmitting={busyId !== null}
        onClose={() => setModal(null)}
        onConfirm={() => {
          void handleConfirmModal();
        }}
      />

      <MemberProfileSheet
        member={profileMember}
        elderlyName={elderlyName}
        onClose={() => setProfileMemberId(null)}
      />

      <ElderlyFormModal
        visible={addElderlyOpen}
        mode="create"
        onSaved={() => setToast('Nuevo círculo de cuidado creado.')}
        onClose={() => setAddElderlyOpen(false)}
      />

      <ElderlyFormModal
        visible={editingElderly !== null}
        mode="edit"
        elderly={editingElderly}
        onSaved={() => setToast('Ficha médica actualizada.')}
        onClose={() => setEditingElderlyId(null)}
      />

      <JoinCircleModal
        visible={joinCircleOpen}
        onJoined={(res) => setToast(`Te has unido al círculo de ${res.elderlyFirstName}.`)}
        onClose={() => setJoinCircleOpen(false)}
      />

      {activeElderly && activeElderlyId ? (
        <InviteMemberModal
          visible={inviteModalOpen}
          elderlyId={activeElderlyId}
          elderlyName={elderlyName}
          initialInvitation={selectedInvitation}
          onInvitationCreated={(created) => {
            setInvitationsState((prev) => {
              const current = prev?.elderlyId === activeElderlyId ? prev.items : [];
              return {
                elderlyId: activeElderlyId,
                items: [created, ...current.filter((item) => item.id !== created.id)],
              };
            });
          }}
          onClose={() => {
            setInviteModalOpen(false);
            setSelectedInvitation(null);
          }}
        />
      ) : null}

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerClassName="w-full max-w-3xl self-center gap-6 px-5 pt-4"
        contentContainerStyle={{ paddingBottom: FLOATING_TAB_BAR_CLEARANCE + insets.bottom }}
      >
        {/* Screen title & Figma subtitle */}
        <View className="gap-1.5">
          <AppText variant="title" tone="brandDark" accessibilityRole="header">
            Círculo de cuidado
          </AppText>
          <Text className="font-sans-medium text-[12px] leading-[16px] text-ink-muted">
            Personas a tu cuidado y coordinación
          </Text>
        </View>

        {/* Block 1: People under your care (Figma top section + additive role actions) */}
        <View className="gap-3.5">
          <View className="flex-row flex-wrap items-center gap-2">
            {topActions.includes('add-elderly') ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Añadir persona a cuidar"
                onPress={() => setAddElderlyOpen(true)}
                style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.98 : 1 }] }]}
                className="min-h-[34px] flex-row items-center gap-4 self-start rounded-pill bg-brand-border px-3.5 py-1.5 active:opacity-85"
              >
                <Text className="font-sans-semibold text-[12px] leading-[16px] text-brand-dark">
                  Añadir persona a cuidar
                </Text>
                <Plus size={16} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
              </Pressable>
            ) : null}

            {topActions.includes('join-circle') ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Unirme a otro círculo"
                onPress={() => setJoinCircleOpen(true)}
                style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.98 : 1 }] }]}
                className={
                  topActions.includes('add-elderly')
                    ? 'min-h-[34px] flex-row items-center gap-1.5 self-start rounded-pill border border-brand-border bg-surface px-3.5 py-1.5 active:bg-brand-soft/40'
                    : 'min-h-[34px] flex-row items-center gap-4 self-start rounded-pill bg-brand-border px-3.5 py-1.5 active:opacity-85'
                }
              >
                {topActions.includes('add-elderly') ? (
                  <KeyRound size={14} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
                ) : null}
                <Text className="font-sans-semibold text-[12px] leading-[16px] text-brand-dark">
                  Unirme a otro círculo
                </Text>
                {!topActions.includes('add-elderly') ? (
                  <Plus size={16} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
                ) : null}
              </Pressable>
            ) : null}
          </View>

          {elderlyLoading && elderlies.length === 0 ? (
            <View className="items-center gap-2.5 py-6">
              <ActivityIndicator color={theme.brand.primary} />
              <Text className="font-sans text-[13px] text-ink-muted">
                Cargando personas mayores…
              </Text>
            </View>
          ) : elderlies.length === 0 ? (
            <Card variant="outlined" className="items-center gap-3 rounded-card p-5">
              {/* TODO(dual-role-gradient): provisional, revisar estilo final */}
              <DualRoleGradientSurface
                tone="soft"
                borderRadius={radii.full}
                className="items-center justify-center"
                style={{ width: 48, height: 48 }}
              >
                <View style={{ position: 'relative', zIndex: 1 }}>
                  <CareCircleIcon size={24} color={theme.brand.dark} />
                </View>
              </DualRoleGradientSurface>
              <AppText variant="subtitle" tone="brandDark" className="text-center">
                No hay ningún adulto sénior vinculado
              </AppText>
              <Text className="text-center font-sans text-[13px] leading-[19px] text-ink-muted">
                Añade una persona a cuidar o únete a un círculo existente con un código de
                invitación.
              </Text>
            </Card>
          ) : (
            <View className="gap-3">
              {elderlies.map((elderly) => {
                const isSelected = elderly.id === activeElderly?.id;
                const elderlyRoles = rolesByElderlyId.get(elderly.id) ?? [];
                const canEditThisElderly = canCoordinateCircle(elderlyRoles);
                const isDualOnThisElderly = hasDualCareRole(elderlyRoles);
                const name = fullNameOfElderly(elderly);

                const rowContent = (
                  <View
                    style={{ position: 'relative', zIndex: 1 }}
                    className="min-h-[72px] flex-row items-center justify-between gap-3 px-4 py-3"
                  >
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      accessibilityLabel={`${name}, Adulto sénior${isSelected ? ', círculo activo' : ''}`}
                      onPress={() => setActiveElderlyId(elderly.id)}
                      className="min-w-0 flex-1 flex-row items-center gap-3.5"
                    >
                      <View className="shrink-0">
                        <CareCircleIcon size={24} color={theme.brand.dark} />
                      </View>
                      <View className="min-w-0 flex-1 gap-0.5">
                        <Text
                          numberOfLines={1}
                          className="font-sans-medium text-[16px] leading-[22px] text-ink"
                        >
                          {name}
                        </Text>
                        <Text
                          numberOfLines={1}
                          className="font-sans-medium text-[12px] leading-[16px] text-ink-muted"
                        >
                          Adulto sénior
                        </Text>
                      </View>
                    </Pressable>

                    {canEditThisElderly ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Editar ficha médica de ${name}`}
                        hitSlop={8}
                        onPress={() => setEditingElderlyId(elderly.id)}
                        className="h-9 w-9 shrink-0 items-center justify-center rounded-full active:bg-black/5"
                      >
                        <Pencil
                          size={20}
                          color={theme.neutral.ink}
                          strokeWidth={iconStrokes.regular}
                        />
                      </Pressable>
                    ) : null}
                  </View>
                );

                if (isSelected && isDualOnThisElderly) {
                  return (
                    // TODO(dual-role-gradient): provisional, revisar estilo final
                    <DualRoleGradientSurface
                      key={elderly.id}
                      tone="soft"
                      borderRadius={radii.outlined}
                    >
                      {rowContent}
                    </DualRoleGradientSurface>
                  );
                }

                return (
                  <View
                    key={elderly.id}
                    className={
                      isSelected
                        ? 'rounded-outlined bg-brand-soft'
                        : 'rounded-outlined border border-brand-border bg-surface'
                    }
                  >
                    {rowContent}
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* Block 2: Role & team management for the active circle */}
        {activeElderly ? (
          isLoading ? (
            <View className="items-center gap-3 py-8">
              <ActivityIndicator color={theme.brand.primary} />
              <Text className="font-sans text-[14px] text-ink-muted">
                Cargando equipo de cuidado…
              </Text>
            </View>
          ) : !canCoordinate ? (
            <Card variant="outlined" className="gap-4 rounded-card p-5">
              <View className="flex-row items-start gap-3">
                <IconBadge
                  size={44}
                  tone="brand"
                  icon={
                    <ShieldAlert
                      size={22}
                      color={theme.brand.dark}
                      strokeWidth={iconStrokes.regular}
                    />
                  }
                />
                <View className="min-w-0 flex-1">
                  <AppText variant="subtitle" tone="brandDark">
                    Acceso solo para coordinación
                  </AppText>
                  <Text className="mt-1 font-sans text-[13px] leading-[19px] text-ink-muted">
                    En el círculo de {elderlyName} tienes permisos de cuidador/a, por lo que no
                    puedes modificar los roles del equipo ni gestionar invitaciones.
                  </Text>
                </View>
              </View>
              <Button
                label="Ir a Inicio"
                variant="brand"
                size="md"
                fullWidth
                onPress={() => router.replace('/')}
              />
            </Card>
          ) : (
            <View className="gap-4">
              {/* Figma section title & description */}
              <View className="gap-1.5">
                <AppText variant="subtitle" tone="brandDark" accessibilityRole="header">
                  Modifica tu rol en el cuidado
                </AppText>
                <Text className="font-sans-medium text-[12px] leading-[17px] text-ink-muted">
                  Puedes activar el doble rol (Coordinador + Cuidador) en tu propia cuenta o en
                  cualquier miembro.
                </Text>
              </View>

              {/* Invite member button (full width) */}
              <Button
                label="Invitar miembro"
                accessibilityLabel="Invitar nuevo miembro al círculo"
                variant="brand"
                size="md"
                fullWidth
                leftIcon={
                  <UserPlus size={16} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
                }
                onPress={() => {
                  setSelectedInvitation(null);
                  setInviteModalOpen(true);
                }}
              />

              {/* Minimalist status filter */}
              <SegmentedControl
                options={filterOptions}
                value={filter}
                dualRole={isDualRole}
                onChange={setFilter}
              />

              {filter === 'PENDING' ? (
                invitationsLoading && pendingInvitations.length === 0 ? (
                  <View className="items-center gap-2 py-8">
                    <ActivityIndicator color={theme.brand.primary} />
                    <Text className="font-sans text-[13px] text-ink-muted">
                      Cargando invitaciones pendientes…
                    </Text>
                  </View>
                ) : pendingInvitations.length === 0 ? (
                  <Card variant="outlined" className="items-center gap-3 rounded-card p-5">
                    <Text className="text-center font-sans text-[14px] text-ink-muted">
                      {emptyFilterLabel}
                    </Text>
                    <Button
                      label="Invitar miembro al círculo"
                      variant="brand"
                      size="sm"
                      leftIcon={
                        <UserPlus
                          size={15}
                          color={theme.brand.dark}
                          strokeWidth={iconStrokes.regular}
                        />
                      }
                      onPress={() => {
                        setSelectedInvitation(null);
                        setInviteModalOpen(true);
                      }}
                      className="self-center"
                    />
                  </Card>
                ) : (
                  <View className="gap-3">
                    {pendingInvitations.map((invitation) => {
                      const isBusy = busyId === invitation.id;
                      const rolesLabel = CareMembership.formatRolesLabel(invitation.roles);
                      return (
                        <Card
                          key={invitation.id}
                          variant="outlined"
                          className="gap-3.5 rounded-card px-4 py-4"
                        >
                          <View className="flex-row items-center gap-3">
                            <IconBadge
                              size={36}
                              tone="brand"
                              icon={
                                <QrCode
                                  size={18}
                                  color={theme.brand.dark}
                                  strokeWidth={iconStrokes.regular}
                                />
                              }
                            />
                            <View className="min-w-0 flex-1">
                              <Text
                                numberOfLines={1}
                                className="font-sans-medium text-[15px] leading-[20px] text-ink"
                              >
                                {rolesLabel}
                              </Text>
                              <View className="mt-1 flex-row flex-wrap items-center gap-2">
                                <Text className="font-mono text-[12px] font-bold text-brand-dark">
                                  Código: {invitation.code}
                                </Text>
                                <View className="flex-row items-center gap-1">
                                  <Clock3
                                    size={12}
                                    color={theme.neutral.muted}
                                    strokeWidth={iconStrokes.regular}
                                  />
                                  <Text className="font-sans text-[12px] text-ink-muted">
                                    {formatInviteExpiryShort(invitation.expiresAt)}
                                  </Text>
                                </View>
                              </View>
                            </View>
                            <Badge label="Pendiente" tone="brand" className="px-2.5 py-0.5" />
                          </View>

                          <View className="h-px bg-brand-border/50" />

                          <View className="flex-row flex-wrap items-center justify-end gap-2">
                            <Button
                              label="Anular"
                              accessibilityLabel={`Anular invitación ${invitation.code}`}
                              variant="danger"
                              size="sm"
                              disabled={isBusy}
                              leftIcon={
                                <XCircle
                                  size={15}
                                  color={theme.status.danger}
                                  strokeWidth={iconStrokes.regular}
                                />
                              }
                              onPress={() => handleRequestCancelInvitation(invitation)}
                            />
                            <Button
                              label="Ver QR / Código"
                              accessibilityLabel={`Ver QR y compartir código ${invitation.code}`}
                              variant="brand"
                              size="sm"
                              disabled={isBusy}
                              leftIcon={
                                <QrCode
                                  size={15}
                                  color={theme.brand.dark}
                                  strokeWidth={iconStrokes.regular}
                                />
                              }
                              onPress={() => {
                                setSelectedInvitation(invitation);
                                setInviteModalOpen(true);
                              }}
                            />
                          </View>
                        </Card>
                      );
                    })}
                  </View>
                )
              ) : filteredMembers.length === 0 ? (
                <Card variant="outlined" className="rounded-card p-5">
                  <Text className="text-center font-sans text-[14px] text-ink-muted">
                    {emptyFilterLabel}
                  </Text>
                </Card>
              ) : (
                <View className="gap-3.5">
                  {filteredMembers.map((member) => {
                    const statusMeta = getMemberStatusMeta(member.status);
                    const isCoordinatorRole = member.roles.includes('FAMILY_COORDINATOR');
                    const isCaregiverRole = member.roles.includes('CAREGIVER');
                    const isElderlyMember = member.roles.includes('ELDERLY');
                    const isBusy = busyId === member.membership.id;
                    const isActive = member.status === 'ACTIVE';
                    const isSuspended = member.status === 'INACTIVE';
                    const memberHasDualRole = isActive && hasDualCareRole(member.roles);

                    return (
                      <Card
                        key={member.membership.id}
                        variant="outlined"
                        className="gap-4 rounded-card px-4 py-5"
                      >
                        {/* Member header matching Figma círculo cuidado 5/6 */}
                        <View className="flex-row items-center gap-3">
                          {memberHasDualRole ? (
                            // TODO(dual-role-gradient): provisional, revisar estilo final
                            <DualRoleGradientSurface
                              tone="border"
                              borderRadius={radii.full}
                              className="items-center justify-center"
                              style={{ width: 34, height: 34 }}
                            >
                              <View style={{ position: 'relative', zIndex: 1 }}>
                                <User
                                  size={17}
                                  color={theme.brand.dark}
                                  strokeWidth={iconStrokes.regular}
                                />
                              </View>
                            </DualRoleGradientSurface>
                          ) : (
                            <View
                              style={{ width: 34, height: 34, borderRadius: 17 }}
                              className={`items-center justify-center ${
                                isActive
                                  ? 'bg-brand-border'
                                  : isSuspended
                                    ? 'bg-accent-yellow-soft'
                                    : 'bg-card-gray'
                              }`}
                            >
                              <User
                                size={17}
                                color={
                                  isActive
                                    ? theme.brand.dark
                                    : isSuspended
                                      ? theme.neutral.ink
                                      : theme.neutral.muted
                                }
                                strokeWidth={iconStrokes.regular}
                              />
                            </View>
                          )}

                          <View className="min-w-0 flex-1 gap-0.5">
                            <View className="flex-row flex-wrap items-center gap-1.5">
                              <Text
                                numberOfLines={1}
                                className="font-sans-medium text-[16px] leading-[22px] text-ink"
                              >
                                {member.fullName}
                              </Text>
                              {member.isCurrentUser ? (
                                <Badge
                                  label="Tú"
                                  tone="brand"
                                  className="px-2 py-0.5"
                                  textClassName="text-[11px]"
                                />
                              ) : null}
                              {!isActive ? (
                                <Badge
                                  label={statusMeta.label}
                                  tone={statusMeta.tone}
                                  className="px-2 py-0.5"
                                  textClassName="text-[11px]"
                                />
                              ) : null}
                            </View>
                            {member.email ? (
                              <Text
                                numberOfLines={1}
                                className="font-sans-medium text-[12px] leading-[16px] text-ink-muted"
                              >
                                {member.email}
                              </Text>
                            ) : null}
                          </View>

                          {member.isCurrentUser ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="Ver mi perfil"
                              hitSlop={8}
                              onPress={() => setProfileMemberId(member.membership.id)}
                              className="h-9 w-9 shrink-0 items-center justify-center rounded-full active:bg-card-gray"
                            >
                              <Pencil
                                size={20}
                                color={theme.neutral.ink}
                                strokeWidth={iconStrokes.regular}
                              />
                            </Pressable>
                          ) : null}
                        </View>

                        <View className="h-px bg-brand-border/50" />

                        {isActive && isElderlyMember ? (
                          <View className="rounded-compact bg-brand-soft px-3.5 py-3">
                            <Text className="font-sans-semibold text-[14px] text-brand-dark">
                              Adulto sénior
                            </Text>
                            <Text className="mt-1 font-sans text-[12px] leading-[17px] text-ink">
                              Acceso propio de consulta. Puedes desvincular esta cuenta con la
                              gestión habitual del círculo.
                            </Text>
                          </View>
                        ) : isActive ? (
                          <View className="gap-3">
                            <View className="flex-row items-center justify-between gap-3">
                              <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
                                <Users
                                  size={22}
                                  color={theme.brand.dark}
                                  strokeWidth={iconStrokes.regular}
                                />
                                <Text className="font-sans-medium text-[15px] leading-[20px] text-ink">
                                  Coordinador Familiar
                                </Text>
                              </View>
                              <View
                                pointerEvents={member.isSoleActiveCoordinator ? 'none' : 'auto'}
                                className={
                                  member.isSoleActiveCoordinator ? 'opacity-50' : undefined
                                }
                              >
                                <AppSwitch
                                  accessibilityLabel={`Rol coordinador familiar para ${member.fullName}`}
                                  value={isCoordinatorRole}
                                  disabled={isBusy || member.isSoleActiveCoordinator}
                                  onValueChange={(next) => {
                                    handleRequestToggleRole(member, 'FAMILY_COORDINATOR', next);
                                  }}
                                />
                              </View>
                            </View>

                            <View className="flex-row items-center justify-between gap-3">
                              <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
                                <CaregiverHandIcon size={22} color={theme.brand.dark} />
                                <Text className="font-sans-medium text-[15px] leading-[20px] text-ink">
                                  Cuidador/a
                                </Text>
                              </View>
                              <AppSwitch
                                accessibilityLabel={`Rol cuidador para ${member.fullName}`}
                                value={isCaregiverRole}
                                disabled={isBusy}
                                onValueChange={(next) => {
                                  handleRequestToggleRole(member, 'CAREGIVER', next);
                                }}
                              />
                            </View>
                          </View>
                        ) : isSuspended ? (
                          <NoticeBanner
                            message={`Pausa provisional · Roles conservados: ${CareMembership.formatRolesLabel(member.roles)}`}
                          />
                        ) : (
                          <View className="rounded-compact bg-card-gray px-3.5 py-2.5">
                            <Text className="font-sans text-[12px] leading-[17px] text-ink-muted">
                              Relación finalizada de forma definitiva · Sin acceso al círculo de
                              cuidado.
                            </Text>
                          </View>
                        )}

                        {isActive ? (
                          <View className="flex-row flex-wrap items-center justify-end gap-2">
                            {member.isSoleActiveCoordinator ? (
                              <Text className="font-sans text-[12px] text-ink-muted">
                                Asigna otro coordinador antes de desvincularte
                              </Text>
                            ) : (
                              <>
                                {!member.isCurrentUser && !isElderlyMember ? (
                                  <Button
                                    label="Suspender"
                                    accessibilityLabel={`Suspender temporalmente a ${member.fullName}`}
                                    variant="accent"
                                    size="sm"
                                    disabled={isBusy}
                                    leftIcon={
                                      <PauseCircle
                                        size={15}
                                        color={theme.neutral.ink}
                                        strokeWidth={iconStrokes.regular}
                                      />
                                    }
                                    onPress={() => handleRequestSuspend(member)}
                                  />
                                ) : null}

                                <Button
                                  label="Desvincular"
                                  accessibilityLabel={`Desvincular definitivamente a ${member.fullName}`}
                                  variant="danger"
                                  size="sm"
                                  disabled={isBusy}
                                  leftIcon={
                                    <UserMinus
                                      size={15}
                                      color={theme.status.danger}
                                      strokeWidth={iconStrokes.regular}
                                    />
                                  }
                                  onPress={() => handleRequestRevoke(member)}
                                />
                              </>
                            )}
                          </View>
                        ) : isSuspended ? (
                          <View className="flex-row flex-wrap items-center justify-end gap-2">
                            <Button
                              label="Desvincular"
                              accessibilityLabel={`Desvincular definitivamente a ${member.fullName}`}
                              variant="danger"
                              size="sm"
                              disabled={isBusy}
                              leftIcon={
                                <UserMinus
                                  size={15}
                                  color={theme.status.danger}
                                  strokeWidth={iconStrokes.regular}
                                />
                              }
                              onPress={() => handleRequestRevoke(member)}
                            />

                            <Button
                              label="Reactivar acceso"
                              accessibilityLabel={`Reactivar acceso de ${member.fullName}`}
                              variant="brand"
                              size="sm"
                              disabled={isBusy}
                              leftIcon={
                                <RotateCcw
                                  size={15}
                                  color={theme.brand.dark}
                                  strokeWidth={iconStrokes.regular}
                                />
                              }
                              onPress={() => handleRequestReactivate(member)}
                            />
                          </View>
                        ) : null}
                      </Card>
                    );
                  })}
                </View>
              )}
            </View>
          )
        ) : null}
      </ScrollView>
    </View>
  );
}
