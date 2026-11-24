import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  Clock3,
  MessageCircle,
  PauseCircle,
  Pencil,
  QrCode,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  UserMinus,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react-native';
import { isApiError, listPendingInvitations, revokeInvitation } from '@/api';
import type { InvitationResponse, Role } from '@/api/types';
import SuccessToast from '@/components/screens/logbook/SuccessToast';
import {
  CareCircleActionModal,
  type CareCircleModalConfig,
} from '@/components/ui/CareCircleActionModal';
import { ElderlyFormModal } from '@/components/ui/ElderlyFormModal';
import { InviteMemberModal } from '@/components/ui/InviteMemberModal';
import { ScreenHeading } from '@/components/ui/ScreenHeading';
import { colors, ui } from '@/constants/theme';
import { useCurrentElderlyPermissions } from '@/context/ActiveElderlyContext';
import { CareMembership } from '@/database/models';
import {
  reactivateCareMembership,
  revokeCareMembership,
  suspendCareMembership,
  updateCareMembershipRoles,
} from '@/database/repositories/careMemberships';
import { useAvailableElderlies } from '@/hooks/useAvailableElderlies';
import { useCareMemberships, type CareCircleMemberItem } from '@/hooks/useCareMemberships';
import { runSyncSafe } from '@/services/syncService';

type StatusFilter = 'ACTIVE' | 'PENDING' | 'INACTIVE' | 'REVOKED';

function formatInviteExpiryShort(expiresAt: string): string {
  const parsed = new Date(expiresAt.endsWith('Z') ? expiresAt : `${expiresAt}Z`);
  if (Number.isNaN(parsed.getTime())) {
    return 'Válida 7 días';
  }
  return `Caduca ${parsed.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
  })}`;
}

function statusBadge(status: CareCircleMemberItem['status']) {
  if (status === 'ACTIVE') {
    return { label: 'ACTIVO', bg: 'bg-teal-100', text: 'text-teal-800' };
  }
  if (status === 'INACTIVE') {
    return { label: 'SUSPENDIDO', bg: 'bg-amber-100', text: 'text-amber-800' };
  }
  return { label: 'DESVINCULADO', bg: 'bg-rose-100', text: 'text-rose-700' };
}

function buildRoleChangeCopy(
  item: CareCircleMemberItem,
  role: Role,
  enabled: boolean,
): { title: string; description: string } {
  if (role === 'FAMILY_COORDINATOR') {
    if (enabled) {
      return {
        title: 'Añadir rol de Coordinador',
        description: item.isCurrentUser
          ? '¿Quieres añadirte el rol de Coordinador familiar? Podrás gestionar pautas médicas, rutinas y permisos del equipo.'
          : `¿Quieres otorgar permisos de Coordinador familiar a ${item.fullName}? Podrá gestionar pautas médicas, rutinas y los miembros del círculo.`,
      };
    }
    return {
      title: 'Quitar rol de Coordinador',
      description: item.isCurrentUser
        ? '¿Quieres quitarte el rol de Coordinador familiar? Dejarás de poder gestionar miembros del equipo o editar pautas médicas en este círculo.'
        : `¿Quieres retirar el rol de Coordinador familiar a ${item.fullName}? Conservará únicamente sus permisos como cuidador/a.`,
    };
  }

  if (enabled) {
    return {
      title: 'Añadir rol de Cuidador/a',
      description: item.isCurrentUser
        ? '¿Quieres añadirte el rol de Cuidador/a? Podrás completar tareas diarias, registrar tomas de medicación y añadir entradas en la bitácora.'
        : `¿Quieres añadir el rol de Cuidador/a a ${item.fullName}? Podrá completar tareas, registrar tomas y escribir en la bitácora.`,
    };
  }

  return {
    title: 'Quitar rol de Cuidador/a',
    description: item.isCurrentUser
      ? '¿Quieres quitarte el rol de Cuidador/a? Conservarás la coordinación familiar y médica, pero dejarás de registrar tomas y entradas operativas.'
      : `¿Quieres retirar el rol de Cuidador/a a ${item.fullName}? Conservará únicamente sus permisos de coordinación.`,
  };
}

export default function CareCircleScreen() {
  const router = useRouter();
  const { activeElderly, activeElderlyId, isLoading: elderlyLoading } = useAvailableElderlies();
  const { canCoordinate, isLoading: permissionsLoading } = useCurrentElderlyPermissions();
  const {
    members,
    activeCount,
    inactiveCount,
    revokedCount,
    isLoading: membersLoading,
  } = useCareMemberships(activeElderlyId);

  const [filter, setFilter] = useState<StatusFilter>('ACTIVE');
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
  const [editElderlyOpen, setEditElderlyOpen] = useState(false);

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

  const filteredMembers = useMemo(
    () => (filter === 'PENDING' ? [] : members.filter((member) => member.status === filter)),
    [members, filter],
  );

  const elderlyName = activeElderly
    ? `${activeElderly.firstName} ${activeElderly.lastName}`.trim()
    : 'Adulto mayor';

  function goBack() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }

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
        tone: 'amber',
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
      tone: role === 'FAMILY_COORDINATOR' ? 'violet' : 'teal',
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
      tone: 'amber',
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
      tone: 'teal',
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

  const emptyFilterLabel =
    filter === 'ACTIVE'
      ? 'No hay miembros activos en este círculo.'
      : filter === 'PENDING'
        ? 'No hay invitaciones pendientes de aceptar.'
        : filter === 'INACTIVE'
          ? 'No hay miembros suspendidos temporalmente.'
          : 'No hay miembros desvinculados.';

  return (
    <View className={ui.screen}>
      <SuccessToast message={toast ?? ''} visible={toast !== null} onDismiss={dismissToast} />

      <CareCircleActionModal
        modal={modal}
        isSubmitting={busyId !== null}
        onClose={() => setModal(null)}
        onConfirm={() => {
          void handleConfirmModal();
        }}
      />

      {activeElderly && activeElderlyId ? (
        <>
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

          <ElderlyFormModal
            visible={editElderlyOpen}
            mode="edit"
            elderly={activeElderly}
            onSaved={() => setToast('Ficha médica actualizada.')}
            onClose={() => setEditElderlyOpen(false)}
          />
        </>
      ) : null}

      <ScrollView contentContainerClassName={ui.content}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Volver"
          onPress={goBack}
          className="self-start flex-row items-center gap-1.5 rounded-lg py-1 pr-3 active:opacity-70"
        >
          <ArrowLeft size={18} color="#0f766e" />
          <Text className="text-sm font-bold text-teal-800">Volver</Text>
        </Pressable>

        <ScreenHeading
          title="Círculo de cuidado"
          subtitle={
            activeElderly
              ? `Miembros y permisos contextuales de ${elderlyName}`
              : 'Gestión de equipo y roles'
          }
        />

        {activeElderly ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Abrir chat familiar"
            onPress={() => router.push('/family-chat')}
            className="mb-2 min-h-11 flex-row items-center justify-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 active:bg-teal-100"
          >
            <MessageCircle size={17} color="#0f766e" />
            <Text className="text-sm font-bold text-teal-800">Chat familiar</Text>
          </Pressable>
        ) : null}

        {isLoading ? (
          <View className="items-center gap-3 py-10">
            <ActivityIndicator color={colors.primary} />
            <Text className="text-base text-slate-500">Cargando equipo de cuidado…</Text>
          </View>
        ) : !activeElderly ? (
          <View className={ui.card}>
            <Text className="text-lg font-bold text-slate-900">
              No hay ningún adulto mayor seleccionado
            </Text>
            <Text className="mt-2 text-base leading-6 text-slate-500">
              Selecciona o vincula primero a una persona mayor para gestionar su círculo de cuidado.
            </Text>
          </View>
        ) : !canCoordinate ? (
          <View className={ui.card}>
            <View className="flex-row items-center gap-3">
              <View className="h-11 w-11 items-center justify-center rounded-xl bg-amber-100">
                <ShieldAlert size={22} color="#b45309" />
              </View>
              <View className="flex-1">
                <Text className="text-lg font-bold text-slate-900">
                  Acceso solo para coordinación
                </Text>
                <Text className="mt-1 text-sm leading-5 text-slate-600">
                  En el círculo de {elderlyName} tienes permisos operativos de cuidado, por lo que
                  no puedes modificar los roles del equipo.
                </Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/')}
              className={`mt-4 ${ui.primaryButton}`}
            >
              <Text className={ui.buttonText}>Ir a Inicio</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View className="flex-row flex-wrap gap-2.5">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Invitar nuevo miembro al círculo"
                onPress={() => {
                  setSelectedInvitation(null);
                  setInviteModalOpen(true);
                }}
                className="min-h-12 flex-1 flex-row items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 active:bg-teal-800"
              >
                <UserPlus size={18} color="#ffffff" />
                <Text className="text-sm font-bold text-white">Invitar miembro</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Editar ficha médica de ${elderlyName}`}
                onPress={() => setEditElderlyOpen(true)}
                className="min-h-12 flex-row items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-3 active:bg-slate-100"
              >
                <Pencil size={16} color="#0f766e" />
                <Text className="text-sm font-bold text-teal-800">Editar ficha</Text>
              </Pressable>
            </View>

            <View className="flex-row items-start gap-3 rounded-2xl border border-teal-200 bg-teal-50 p-4">
              <Users size={20} color="#0f766e" />
              <Text className="flex-1 text-sm leading-5 text-teal-900">
                Puedes activar el <Text className="font-bold">doble rol</Text> (Coordinador +
                Cuidador) en tu propia cuenta o en cualquier miembro para combinar gestión médica y
                atención diaria sin cambiar de cuenta.
              </Text>
            </View>

            <View className="flex-row flex-wrap gap-2">
              {(
                [
                  { key: 'ACTIVE', label: `Activos (${activeCount})` },
                  { key: 'PENDING', label: `Pendientes (${pendingInvitations.length})` },
                  { key: 'INACTIVE', label: `Suspendidos (${inactiveCount})` },
                  { key: 'REVOKED', label: `Desvinculados (${revokedCount})` },
                ] as const
              ).map((chip) => {
                const selected = filter === chip.key;
                return (
                  <Pressable
                    key={chip.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => setFilter(chip.key)}
                    className={`min-h-10 justify-center rounded-full border px-4 ${
                      selected
                        ? 'border-teal-700 bg-teal-700'
                        : 'border-slate-200 bg-white active:bg-slate-100'
                    }`}
                  >
                    <Text
                      className={`text-xs font-bold ${selected ? 'text-white' : 'text-slate-700'}`}
                    >
                      {chip.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {filter === 'PENDING' ? (
              invitationsLoading && pendingInvitations.length === 0 ? (
                <View className="items-center gap-2 py-8">
                  <ActivityIndicator color={colors.primary} />
                  <Text className="text-sm text-slate-500">Cargando invitaciones pendientes…</Text>
                </View>
              ) : pendingInvitations.length === 0 ? (
                <View className={`${ui.card} items-center gap-3`}>
                  <Text className="text-center text-base text-slate-500">{emptyFilterLabel}</Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setSelectedInvitation(null);
                      setInviteModalOpen(true);
                    }}
                    className="flex-row items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 active:bg-teal-100"
                  >
                    <UserPlus size={16} color="#0f766e" />
                    <Text className="text-xs font-bold text-teal-800">
                      Invitar miembro al círculo
                    </Text>
                  </Pressable>
                </View>
              ) : (
                pendingInvitations.map((invitation) => {
                  const isBusy = busyId === invitation.id;
                  const rolesLabel = CareMembership.formatRolesLabel(invitation.roles);
                  return (
                    <View key={invitation.id} className={`${ui.card} gap-3.5`}>
                      <View className="flex-row items-center gap-3">
                        <View className="h-12 w-12 items-center justify-center rounded-2xl bg-sky-50">
                          <QrCode size={22} color="#0369a1" />
                        </View>
                        <View className="flex-1">
                          <Text className="text-base font-bold text-slate-900">{rolesLabel}</Text>
                          <View className="mt-1 flex-row flex-wrap items-center gap-2">
                            <Text className="font-mono text-xs font-bold text-teal-800">
                              Código: {invitation.code}
                            </Text>
                            <View className="flex-row items-center gap-1">
                              <Clock3 size={12} color="#64748b" />
                              <Text className="text-xs text-slate-500">
                                {formatInviteExpiryShort(invitation.expiresAt)}
                              </Text>
                            </View>
                          </View>
                        </View>
                        <View className="rounded-full bg-sky-100 px-2.5 py-1">
                          <Text className="text-[11px] font-bold text-sky-800">PENDIENTE</Text>
                        </View>
                      </View>

                      <View className="flex-row flex-wrap items-center justify-end gap-2">
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Anular invitación ${invitation.code}`}
                          disabled={isBusy}
                          onPress={() => handleRequestCancelInvitation(invitation)}
                          className="min-h-10 flex-row items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 active:bg-rose-100 disabled:opacity-50"
                        >
                          <XCircle size={16} color="#dc2626" />
                          <Text className="text-xs font-bold text-rose-700">Anular</Text>
                        </Pressable>

                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Ver QR y compartir código ${invitation.code}`}
                          disabled={isBusy}
                          onPress={() => {
                            setSelectedInvitation(invitation);
                            setInviteModalOpen(true);
                          }}
                          className="min-h-10 flex-row items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 active:bg-teal-100 disabled:opacity-50"
                        >
                          <QrCode size={16} color="#0f766e" />
                          <Text className="text-xs font-bold text-teal-800">Ver QR / Código</Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })
              )
            ) : filteredMembers.length === 0 ? (
              <View className={ui.card}>
                <Text className="text-center text-base text-slate-500">{emptyFilterLabel}</Text>
              </View>
            ) : (
              filteredMembers.map((member) => {
                const badge = statusBadge(member.status);
                const isCoordinatorRole = member.roles.includes('FAMILY_COORDINATOR');
                const isCaregiverRole = member.roles.includes('CAREGIVER');
                const isElderlyMember = member.roles.includes('ELDERLY');
                const isBusy = busyId === member.membership.id;
                const isActive = member.status === 'ACTIVE';
                const isSuspended = member.status === 'INACTIVE';

                return (
                  <View key={member.membership.id} className={`${ui.card} gap-4`}>
                    <View className="flex-row items-center gap-3">
                      <View
                        className={`h-12 w-12 items-center justify-center rounded-full ${
                          isActive ? 'bg-teal-100' : isSuspended ? 'bg-amber-100' : 'bg-slate-100'
                        }`}
                      >
                        <Text
                          className={`text-base font-bold ${
                            isActive
                              ? 'text-teal-800'
                              : isSuspended
                                ? 'text-amber-800'
                                : 'text-slate-500'
                          }`}
                        >
                          {member.initials}
                        </Text>
                      </View>

                      <View className="flex-1">
                        <View className="flex-row flex-wrap items-center gap-2">
                          <Text className="text-base font-bold text-slate-900">
                            {member.fullName}
                          </Text>
                          {member.isCurrentUser ? (
                            <View className="rounded-full bg-purple-100 px-2 py-0.5">
                              <Text className="text-[11px] font-bold text-purple-800">Tú</Text>
                            </View>
                          ) : null}
                        </View>
                        {member.email ? (
                          <Text className="mt-0.5 text-xs text-slate-500" numberOfLines={1}>
                            {member.email}
                          </Text>
                        ) : null}
                      </View>

                      <View className={`rounded-full px-2.5 py-1 ${badge.bg}`}>
                        <Text className={`text-[11px] font-bold ${badge.text}`}>{badge.label}</Text>
                      </View>
                    </View>

                    {isActive && isElderlyMember ? (
                      <View className="rounded-xl border border-sky-200 bg-sky-50 p-3">
                        <Text className="text-sm font-bold text-sky-950">Adulto mayor</Text>
                        <Text className="mt-1 text-xs leading-5 text-sky-900">
                          Acceso propio de consulta. Puedes desvincular esta cuenta con la gestión
                          habitual del círculo.
                        </Text>
                      </View>
                    ) : isActive ? (
                      <View className="gap-2.5 rounded-xl bg-slate-50 p-3">
                        <View className="flex-row items-center justify-between gap-3">
                          <View className="flex-1 flex-row items-center gap-2.5">
                            <ShieldCheck size={18} color="#7e22ce" />
                            <View className="flex-1">
                              <Text className="text-sm font-bold text-slate-800">
                                Coordinador familiar
                              </Text>
                              <Text className="text-xs text-slate-500">
                                {member.isSoleActiveCoordinator
                                  ? 'Único coordinador activo del círculo'
                                  : 'Gestiona pautas, rutinas y permisos del equipo'}
                              </Text>
                            </View>
                          </View>
                          <Switch
                            accessibilityLabel={`Rol coordinador familiar para ${member.fullName}`}
                            value={isCoordinatorRole}
                            disabled={isBusy || member.isSoleActiveCoordinator}
                            onValueChange={(next) => {
                              handleRequestToggleRole(member, 'FAMILY_COORDINATOR', next);
                            }}
                            trackColor={{ false: '#cbd5e1', true: '#9333ea' }}
                          />
                        </View>

                        <View className="h-px bg-slate-200" />

                        <View className="flex-row items-center justify-between gap-3">
                          <View className="flex-1 flex-row items-center gap-2.5">
                            <Stethoscope size={18} color="#0f766e" />
                            <View className="flex-1">
                              <Text className="text-sm font-bold text-slate-800">Cuidador/a</Text>
                              <Text className="text-xs text-slate-500">
                                Completa tareas, registra tomas y añade entradas en bitácora
                              </Text>
                            </View>
                          </View>
                          <Switch
                            accessibilityLabel={`Rol cuidador para ${member.fullName}`}
                            value={isCaregiverRole}
                            disabled={isBusy}
                            onValueChange={(next) => {
                              handleRequestToggleRole(member, 'CAREGIVER', next);
                            }}
                            trackColor={{ false: '#cbd5e1', true: '#0f766e' }}
                          />
                        </View>
                      </View>
                    ) : isSuspended ? (
                      <View className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                        <Text className="text-xs font-semibold text-amber-900">
                          Pausa provisional · Roles conservados:{' '}
                          {CareMembership.formatRolesLabel(member.roles)}
                        </Text>
                      </View>
                    ) : (
                      <View className="rounded-xl bg-slate-50 p-3">
                        <Text className="text-xs text-slate-500">
                          Relación finalizada de forma definitiva · Sin acceso al círculo de
                          cuidado.
                        </Text>
                      </View>
                    )}

                    {isActive ? (
                      <View className="flex-row flex-wrap items-center justify-end gap-2">
                        {member.isSoleActiveCoordinator ? (
                          <Text className="text-xs text-slate-400">
                            Asigna otro coordinador antes de desvincularte
                          </Text>
                        ) : (
                          <>
                            {!member.isCurrentUser && !isElderlyMember ? (
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`Suspender temporalmente a ${member.fullName}`}
                                disabled={isBusy}
                                onPress={() => handleRequestSuspend(member)}
                                className="min-h-10 flex-row items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 active:bg-amber-100 disabled:opacity-50"
                              >
                                <PauseCircle size={16} color="#b45309" />
                                <Text className="text-xs font-bold text-amber-800">Suspender</Text>
                              </Pressable>
                            ) : null}

                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Desvincular definitivamente a ${member.fullName}`}
                              disabled={isBusy}
                              onPress={() => handleRequestRevoke(member)}
                              className="min-h-10 flex-row items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 active:bg-rose-100 disabled:opacity-50"
                            >
                              <UserMinus size={16} color="#dc2626" />
                              <Text className="text-xs font-bold text-rose-700">Desvincular</Text>
                            </Pressable>
                          </>
                        )}
                      </View>
                    ) : isSuspended ? (
                      <View className="flex-row flex-wrap items-center justify-end gap-2">
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Desvincular definitivamente a ${member.fullName}`}
                          disabled={isBusy}
                          onPress={() => handleRequestRevoke(member)}
                          className="min-h-10 flex-row items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 active:bg-rose-100 disabled:opacity-50"
                        >
                          <UserMinus size={16} color="#dc2626" />
                          <Text className="text-xs font-bold text-rose-700">Desvincular</Text>
                        </Pressable>

                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Reactivar acceso de ${member.fullName}`}
                          disabled={isBusy}
                          onPress={() => handleRequestReactivate(member)}
                          className="min-h-10 flex-row items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 active:bg-teal-100 disabled:opacity-50"
                        >
                          <RotateCcw size={16} color="#0f766e" />
                          <Text className="text-xs font-bold text-teal-800">Reactivar acceso</Text>
                        </Pressable>
                      </View>
                    ) : null}
                  </View>
                );
              })
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}
