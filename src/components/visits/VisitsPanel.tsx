import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, Text, View } from 'react-native';
import { Plus } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import type { SelectOption } from '@/components/screens/medication/SelectField';
import { colors } from '@/constants/theme';
import type { Visit } from '@/database/models';
import { captureLocalWriteToken, type LocalWriteToken } from '@/database/localWrites';
import {
  createVisit,
  deleteVisit,
  isVisitPendingSync,
  updateVisit,
} from '@/database/repositories/visits';
import { todayIso } from '@/domain/recurrence';
import { formatAttendee, timeOfDay, upcomingVisits, type VisitInput } from '@/domain/visits';
import type { CareCircleMemberItem } from '@/hooks/useCareMemberships';
import { useVisitAttendees } from '@/hooks/useVisitAttendees';
import type { VisitsState } from '@/hooks/useVisits';
import { runSyncSafe } from '@/services/syncService';
import { VisitCard } from './VisitCard';
import { VisitDetailSheet } from './VisitDetailSheet';
import { VisitFormSheet } from './VisitFormSheet';

type Props = {
  canCoordinate: boolean;
  offline: boolean;
  state: VisitsState;
  members: CareCircleMemberItem[];
  /** True while the circle memberships of this elderly are still loading from the database. */
  membersLoading: boolean;
  onSaved: (message: string) => void;
};

type FormState = { visit: Visit | null; token: LocalWriteToken; contextKey: string };

const NOT_DOWNLOADED = 'Aún no hay datos descargados. Conéctate a Internet para sincronizar';

function confirmDelete(title: string, onConfirm: () => void) {
  const message = `¿Eliminar la visita «${title}»? Si no hay conexión, la baja quedará pendiente de sincronizar.`;
  if (Platform.OS === 'web') {
    if (window.confirm(message)) {
      onConfirm();
    }
    return;
  }
  Alert.alert('Eliminar visita', message, [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Eliminar', style: 'destructive', onPress: onConfirm },
  ]);
}

/** Re-evaluates "upcoming" every minute so finished visits leave the list on their own. */
function useNow(): { today: string; nowTime: string } {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  return { today: todayIso(), nowTime: timeOfDay(now) };
}

export function VisitsPanel({
  canCoordinate,
  offline,
  state,
  members,
  membersLoading,
  onSaved,
}: Props) {
  const { user } = useAuth();
  const { visits, elderlyId, userId, lastSyncedAt, isLoading } = state;
  const { today, nowTime } = useNow();
  const contextKey = userId && elderlyId ? `${userId}|${elderlyId}` : null;

  const [form, setForm] = useState<FormState | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [isSaving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [boundKey, setBoundKey] = useState(contextKey);

  // Changing person or account closes any open sheet (render-time adjust).
  if (boundKey !== contextKey) {
    setBoundKey(contextKey);
    setForm(null);
    setDetailId(null);
    setFormError(null);
    setActionError(null);
    setSaving(false);
  }

  const upcoming = useMemo(() => upcomingVisits(visits, today, nowTime), [visits, today, nowTime]);
  const detail = detailId ? (visits.find((visit) => visit.id === detailId) ?? null) : null;

  const { candidates, isLoading: candidatesLoading } = useVisitAttendees(
    elderlyId,
    members,
    membersLoading,
  );

  const membersById = useMemo(() => {
    const map = new Map<string, { fullName: string; roles: readonly string[] }>();
    for (const member of members) {
      map.set(member.userId, member);
    }
    for (const candidate of candidates) {
      map.set(candidate.userId, candidate);
    }
    return map;
  }, [members, candidates]);

  const candidateIds = useMemo(() => new Set(candidates.map((c) => c.userId)), [candidates]);
  // Ready when someone can be assigned. Otherwise, before the first download of this circle the
  // memberships are simply missing; after it, the circle really has no active members.
  const circleDownloaded = lastSyncedAt !== null;
  const membersReady = !candidatesLoading && candidates.length > 0;
  const membersMessage = membersReady
    ? null
    : candidatesLoading
      ? 'Cargando miembros del círculo…'
      : !circleDownloaded
        ? offline
          ? 'Conéctate a Internet para descargar los miembros del círculo'
          : 'Descargando miembros del círculo…'
        : 'No hay miembros activos en el círculo a quien asignar la visita.';
  const membershipByUser = useMemo(
    () => new Map(members.map((member) => [member.userId, member] as const)),
    [members],
  );
  // Same rule as sync: only attendees with membership rows (none active) are held for review.
  const needsReview = (visit: Visit) =>
    canCoordinate &&
    isVisitPendingSync(visit) &&
    membershipByUser.has(visit.attendeeId) &&
    !candidateIds.has(visit.attendeeId);

  const attendeeOptions = useMemo<SelectOption[]>(
    () =>
      candidates.map((candidate) => ({
        value: candidate.userId,
        label: formatAttendee(candidate),
        description: candidate.isCurrentUser ? 'Tú' : undefined,
      })),
    [candidates],
  );

  function openForm(visit: Visit | null) {
    if (!userId || !elderlyId || !contextKey) {
      return;
    }
    setDetailId(null);
    setFormError(null);
    setForm({ visit, token: captureLocalWriteToken(userId, elderlyId), contextKey });
  }

  async function submit(input: VisitInput) {
    if (!user || !elderlyId || !form || form.contextKey !== contextKey) {
      setForm(null);
      setActionError('El contexto de cuidado ha cambiado.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (form.visit) {
        await updateVisit(user, form.visit, input, form.token, today);
      } else {
        await createVisit(user, elderlyId, input, form.token, today);
      }
      setForm(null);
      onSaved(
        offline
          ? 'Visita guardada en el dispositivo. Pendiente de sincronizar.'
          : 'Visita guardada.',
      );
      // Background push; never blocks the UI or shows network errors here.
      void runSyncSafe();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'No se pudo guardar la visita.');
    } finally {
      setSaving(false);
    }
  }

  function remove(visit: Visit) {
    if (!user || !userId || !elderlyId || !contextKey) {
      return;
    }
    const token = captureLocalWriteToken(userId, elderlyId);
    const openedKey = contextKey;
    confirmDelete(visit.title, () => {
      void (async () => {
        try {
          if (openedKey !== contextKey) {
            throw new Error('El contexto de cuidado ha cambiado.');
          }
          await deleteVisit(user, visit, token);
          setDetailId(null);
          onSaved('Visita eliminada.');
          void runSyncSafe();
        } catch (error) {
          setActionError(error instanceof Error ? error.message : 'No se pudo eliminar la visita.');
        }
      })();
    });
  }

  const neverDownloaded = lastSyncedAt === null && visits.length === 0;

  return (
    <View className="gap-4">
      <View className="flex-row items-start justify-between gap-3">
        <View className="min-w-0 flex-1 gap-0.5">
          <Text className="text-lg font-bold text-[#08233f]">Próximas visitas</Text>
          <Text className="text-sm text-[#355370]">
            {canCoordinate ? 'Organiza citas y profesionales' : 'Consulta tus próximas citas'}
          </Text>
        </View>
        {canCoordinate ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Nueva visita"
            className="min-h-11 flex-row items-center gap-1 rounded-xl bg-[#0f7f7a] px-3 py-2"
            accessibilityState={{ disabled: !elderlyId || isLoading || !membersReady }}
            disabled={!elderlyId || isLoading || !membersReady}
            onPress={() => openForm(null)}
            style={!elderlyId || isLoading || !membersReady ? { opacity: 0.5 } : undefined}
          >
            <Plus color="#ffffff" size={16} strokeWidth={2.5} />
            <Text className="text-sm font-semibold text-white">Nueva visita</Text>
          </Pressable>
        ) : null}
      </View>

      {canCoordinate && elderlyId && !isLoading && membersMessage ? (
        <Text accessibilityLiveRegion="polite" className="text-sm text-slate-500">
          {membersMessage}
        </Text>
      ) : null}

      {actionError ? (
        <Text className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</Text>
      ) : null}

      {isLoading ? (
        <View className="items-center gap-3 py-12">
          <ActivityIndicator color={colors.primary} />
          <Text className="text-slate-500">Cargando visitas…</Text>
        </View>
      ) : elderlyId === null ? (
        <Text className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-6 text-center text-sm text-amber-900">
          Selecciona una persona mayor para ver su calendario de visitas.
        </Text>
      ) : neverDownloaded ? (
        offline ? (
          <Text
            accessibilityLiveRegion="polite"
            className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-6 text-center text-sm text-amber-900"
          >
            {NOT_DOWNLOADED}
          </Text>
        ) : (
          <View className="items-center gap-3 py-12">
            <ActivityIndicator color={colors.primary} />
            <Text className="text-slate-500">Descargando visitas…</Text>
          </View>
        )
      ) : upcoming.length === 0 ? (
        <Text className="py-10 text-center text-slate-500">No hay visitas programadas</Text>
      ) : (
        <View className="gap-3">
          {upcoming.map((visit) => (
            <VisitCard
              key={visit.id}
              visit={visit}
              pendingSync={isVisitPendingSync(visit)}
              needsReview={needsReview(visit)}
              onPress={() => setDetailId(visit.id)}
            />
          ))}
        </View>
      )}

      {detail ? (
        <VisitDetailSheet
          key={`detail|${contextKey}|${detail.id}`}
          visit={detail}
          today={today}
          attendeeLabel={formatAttendee(membersById.get(detail.attendeeId))}
          pendingSync={isVisitPendingSync(detail)}
          needsReview={needsReview(detail)}
          editBlockedMessage={membersMessage}
          canEdit={canCoordinate}
          onClose={() => setDetailId(null)}
          onEdit={() => openForm(detail)}
          onDelete={() => remove(detail)}
        />
      ) : null}

      {canCoordinate && form && form.contextKey === contextKey ? (
        <VisitFormSheet
          key={`form|${form.contextKey}|${form.visit?.id ?? 'new'}`}
          visit={form.visit}
          today={today}
          attendeeOptions={attendeeOptions}
          existing={visits}
          isSaving={isSaving}
          errorMessage={formError}
          onSubmit={(input) => void submit(input)}
          onClose={() => {
            if (!isSaving) {
              setForm(null);
            }
          }}
        />
      ) : null}
    </View>
  );
}
