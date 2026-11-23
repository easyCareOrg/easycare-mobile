import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Plus,
  Users,
  WifiOff,
} from 'lucide-react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useAuth } from '@/auth/AuthContext';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { ShiftDetailSheet } from '@/components/shifts/ShiftDetailSheet';
import { ShiftFormSheet } from '@/components/shifts/ShiftFormSheet';
import SuccessToast from '@/components/screens/logbook/SuccessToast';
import { DatePickerField } from '@/components/tasks/DatePickerField';
import { ElderlyContextSwitcherSheet } from '@/components/ui/ElderlyContextSwitcherSheet';
import { ElderlyFormModal } from '@/components/ui/ElderlyFormModal';
import { JoinCircleModal } from '@/components/ui/JoinCircleModal';
import { VisitsPanel } from '@/components/visits/VisitsPanel';
import { colors } from '@/constants/theme';
import type { CareShift } from '@/database/models';
import { captureLocalWriteToken, type LocalWriteToken } from '@/database/localWrites';
import {
  createCareShift,
  deleteCareShift,
  updateCareShift,
  type CareShiftInput,
} from '@/database/repositories/careShifts';
import { formatShiftSyncStatus } from '@/domain/careShifts';
import {
  agendaRangeLabel,
  buildShiftAgenda,
  resolveCaregiverFullName,
  shiftWeekNavDate,
  type ShiftAgendaRow,
} from '@/domain/careShiftsPresentation';
import { todayIso } from '@/domain/recurrence';
import { formatLastUpdate } from '@/domain/visits';
import { useAvailableElderlies } from '@/hooks/useAvailableElderlies';
import { useCareMemberships } from '@/hooks/useCareMemberships';
import { useCareShifts } from '@/hooks/useCareShifts';
import { useVisits } from '@/hooks/useVisits';
import { runSyncSafe } from '@/services/syncService';
import { useSyncStatus } from '@/sync/SyncProvider';
import { formatIsoDate } from '@/utils/time';

type Props = {
  canCoordinate: boolean;
};

type FormSheetState = {
  shift: CareShift | null;
  token: LocalWriteToken;
  contextKey: string;
};

type DetailSheetState = {
  shift: CareShift;
  row: ShiftAgendaRow;
  contextKey: string;
};

function confirmDelete(isWeekly: boolean, onConfirm: () => void) {
  const title = isWeekly ? 'Eliminar serie' : 'Eliminar turno';
  const message = isWeekly
    ? '¿Eliminar esta serie de turnos? La baja quedará pendiente de sincronizar.'
    : '¿Eliminar este turno? La baja quedará pendiente de sincronizar.';
  if (Platform.OS === 'web') {
    if (window.confirm(message)) {
      onConfirm();
    }
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Eliminar', style: 'destructive', onPress: onConfirm },
  ]);
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

type CalendarTab = 'visits' | 'shifts';

/** `tab` route param; visits is the default calendar. */
function resolveInitialTab(raw: string | string[] | undefined): CalendarTab {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === 'shifts' ? 'shifts' : 'visits';
}

/** Tab that opened /shifts; unknown or missing values fall back to Home. */
function resolveShiftsOrigin(raw: string | string[] | undefined): Href {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === 'activities') {
    return '/activities';
  }
  if (value === 'logbook') {
    return '/logbook';
  }
  return '/';
}

export default function ShiftsScreen({ canCoordinate }: Props) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { from, tab: tabParam } = useLocalSearchParams<{
    from?: string | string[];
    tab?: string | string[];
  }>();
  const [tab, setTab] = useState<CalendarTab>(() => resolveInitialTab(tabParam));
  const [lastTabParam, setLastTabParam] = useState(tabParam);
  // Re-entering the screen from another shortcut selects the requested tab.
  if (lastTabParam !== tabParam) {
    setLastTabParam(tabParam);
    setTab(resolveInitialTab(tabParam));
  }
  const visitsState = useVisits();
  const { user } = useAuth();
  const sync = useSyncStatus();
  const {
    shifts,
    records,
    caregiversById,
    elderlyId,
    userId,
    lastSyncedAt,
    isLoading,
    accessDenied,
  } = useCareShifts();
  const { members, isLoading: membersLoading } = useCareMemberships(elderlyId);
  const { elderlies, setActiveElderlyId, rolesByElderlyId } = useAvailableElderlies();

  const contextKey = userId && elderlyId ? `${userId}|${elderlyId}` : null;
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [formSheet, setFormSheet] = useState<FormSheetState | null>(null);
  const [detailSheet, setDetailSheet] = useState<DetailSheetState | null>(null);
  const [isSaving, setSaving] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [boundContextKey, setBoundContextKey] = useState(contextKey);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [addElderlyOpen, setAddElderlyOpen] = useState(false);
  const [joinCircleOpen, setJoinCircleOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Close any open form/detail when the care context changes (render-time adjust).
  if (boundContextKey !== contextKey) {
    setBoundContextKey(contextKey);
    setFormSheet(null);
    setDetailSheet(null);
    setSheetError(null);
    setActionError(null);
    setSaving(false);
    setSwitcherOpen(false);
  }

  // Drop detail/form if the underlying shift disappeared.
  if (detailSheet && !shifts.some((item) => item.id === detailSheet.shift.id)) {
    setDetailSheet(null);
  }
  if (formSheet?.shift && !shifts.some((item) => item.id === formSheet.shift!.id)) {
    setFormSheet(null);
  }

  const membersById = useMemo(() => {
    const map = new Map<string, string>();
    for (const member of members) {
      map.set(member.userId, member.fullName);
    }
    return map;
  }, [members]);

  const lookup = useMemo(() => ({ caregiversById, membersById }), [caregiversById, membersById]);

  const agenda = useMemo(
    () => buildShiftAgenda({ records, anchorDate: selectedDate, lookup }),
    [lookup, records, selectedDate],
  );

  const range = useMemo(() => agendaRangeLabel(selectedDate), [selectedDate]);

  // Authorized elderly only — never fall back to another circle when active is invalid.
  const activeElderly = useMemo(
    () => (elderlyId ? (elderlies.find((item) => item.id === elderlyId) ?? null) : null),
    [elderlies, elderlyId],
  );
  const elderlyName = activeElderly
    ? `${activeElderly.firstName} ${activeElderly.lastName}`.trim()
    : null;

  const offline = sync.connection === 'offline' || sync.connection === 'unavailable';
  const syncStatus = formatShiftSyncStatus({ offline, lastSyncedAt });
  const lastUpdateLine =
    tab === 'visits'
      ? visitsState.lastSyncedAt !== null
        ? `Última actualización: ${formatLastUpdate(visitsState.lastSyncedAt)}`
        : 'Aún sin sincronizar'
      : syncStatus.lastUpdateLine;
  const showNotDownloadedEmpty =
    !syncStatus.hasDownloaded && shifts.length === 0 && !accessDenied && elderlyId !== null;
  const pendingCount = sync.pendingCount ?? 0;

  function openDetail(row: ShiftAgendaRow) {
    if (!userId || !elderlyId) {
      return;
    }
    const shift = shifts.find((item) => item.id === row.shiftId);
    if (!shift) {
      return;
    }
    setSheetError(null);
    setDetailSheet({
      shift,
      row,
      contextKey: `${userId}|${elderlyId}`,
    });
  }

  function openForm(shift: CareShift | null) {
    if (!userId || !elderlyId) {
      return;
    }
    setDetailSheet(null);
    setSheetError(null);
    setFormSheet({
      shift,
      token: captureLocalWriteToken(userId, elderlyId),
      contextKey: `${userId}|${elderlyId}`,
    });
  }

  async function submit(draft: CareShiftInput) {
    if (!user || !elderlyId || !userId || !formSheet || formSheet.contextKey !== contextKey) {
      setSheetError('El contexto de cuidado ha cambiado.');
      setFormSheet(null);
      return;
    }
    setSaving(true);
    setSheetError(null);
    try {
      if (formSheet.shift) {
        await updateCareShift(user, formSheet.shift, draft, formSheet.token);
      } else {
        await createCareShift(user, elderlyId, draft, formSheet.token);
      }
      setFormSheet(null);
      void runSyncSafe();
    } catch (error) {
      setSheetError(errorMessage(error, 'No se pudo guardar el turno.'));
    } finally {
      setSaving(false);
    }
  }

  async function remove(shift: CareShift, token: LocalWriteToken, openedKey: string) {
    if (!user || !userId || !elderlyId || openedKey !== contextKey) {
      setActionError('El contexto de cuidado ha cambiado.');
      setFormSheet(null);
      return;
    }
    setActionError(null);
    try {
      await deleteCareShift(user, shift, token);
      setFormSheet(null);
      void runSyncSafe();
    } catch (error) {
      setActionError(errorMessage(error, 'No se pudo eliminar el turno.'));
    }
  }

  function goBack() {
    router.replace(resolveShiftsOrigin(from));
  }

  return (
    <View className="flex-1 bg-[#f8fafc]" style={{ paddingTop: insets.top }}>
      <ScrollView
        contentContainerClassName="gap-4 px-5 pb-10 pt-3"
        keyboardShouldPersistTaps="handled"
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Volver"
          onPress={goBack}
          hitSlop={4}
          className="min-h-[44px] min-w-[44px] flex-row items-center gap-1.5 self-start rounded-xl pr-2 active:bg-slate-100"
        >
          <ArrowLeft size={22} color={colors.text} />
          <Text className="text-base font-medium text-[#08233f]">Volver</Text>
        </Pressable>

        <View className="flex-row items-start justify-between gap-3">
          <View className="min-w-0 flex-1 gap-1">
            <Text className="text-2xl font-bold text-[#08233f]" accessibilityRole="header">
              Calendarios
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                elderlyName
                  ? `Persona mayor activa: ${elderlyName}. Pulsa para cambiar.`
                  : 'Seleccionar persona mayor'
              }
              disabled={elderlies.length === 0}
              onPress={() => setSwitcherOpen(true)}
              className="flex-row items-center gap-1"
            >
              <Text className="flex-1 text-sm text-[#355370]" numberOfLines={2}>
                {elderlyName
                  ? `Visitas y coordinación del equipo de ${elderlyName}`
                  : 'Selecciona una persona mayor para ver sus calendarios'}
              </Text>
              {elderlies.length > 0 ? <ChevronDown color="#355370" size={16} /> : null}
            </Pressable>
          </View>
          <SyncStatusBadge variant="full" />
        </View>

        <View className="flex-row items-center gap-2 rounded-xl border border-[#dce5ef] bg-white px-3 py-2.5">
          <Cloud color={offline ? '#b45309' : '#0f7f7a'} size={18} />
          <Text className="flex-1 text-sm text-slate-700" accessibilityLiveRegion="polite">
            {lastUpdateLine}
          </Text>
        </View>

        {syncStatus.offlineNotice ? (
          <View
            accessibilityLiveRegion="polite"
            className="flex-row items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2"
          >
            <WifiOff color="#b45309" size={16} />
            <Text className="flex-1 text-sm text-amber-900">{syncStatus.offlineNotice}</Text>
          </View>
        ) : null}

        {pendingCount > 0 ? (
          <View className="flex-row items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
            <Text className="flex-1 text-sm text-amber-900">
              {pendingCount === 1
                ? '1 cambio pendiente de sincronizar'
                : `${pendingCount} cambios pendientes de sincronizar`}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Reintentar sincronización"
              disabled={sync.status === 'syncing'}
              onPress={() => void sync.retry()}
            >
              <Text className="text-sm font-semibold text-[#0f7f7a]">
                {sync.status === 'syncing' ? 'Sincronizando…' : 'Reintentar'}
              </Text>
            </Pressable>
          </View>
        ) : null}

        <View
          accessibilityRole="tablist"
          className="flex-row gap-1 rounded-2xl border border-[#dce5ef] bg-slate-100 p-1"
        >
          {(
            [
              ['visits', 'Visitas', CalendarDays],
              ['shifts', 'Turnos', Users],
            ] as const
          ).map(([value, label, Icon]) => {
            const selected = tab === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => setTab(value)}
                className={`min-h-12 flex-1 flex-row items-center justify-center gap-2 rounded-xl px-3 ${
                  selected ? 'bg-white' : 'bg-transparent'
                }`}
                style={
                  selected
                    ? {
                        shadowColor: '#0f172a',
                        shadowOpacity: 0.08,
                        shadowRadius: 4,
                        shadowOffset: { width: 0, height: 1 },
                        elevation: 1,
                      }
                    : undefined
                }
              >
                <Icon color={selected ? '#0f7f7a' : '#475569'} size={18} />
                <Text
                  className={`text-base font-bold ${selected ? 'text-[#0f7f7a]' : 'text-slate-600'}`}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {tab === 'visits' ? (
          accessDenied ? (
            <Text className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-6 text-center text-sm text-amber-900">
              No tienes acceso a esta persona. Selecciona otra en el círculo de cuidado.
            </Text>
          ) : (
            <VisitsPanel
              canCoordinate={canCoordinate}
              offline={offline}
              state={visitsState}
              members={members}
              membersLoading={membersLoading}
              onSaved={setToast}
            />
          )
        ) : (
          <>
            <View className="flex-row items-start justify-between gap-3">
              <View className="min-w-0 flex-1 gap-0.5">
                <Text className="text-lg font-bold text-[#08233f]">Cuadrante de turnos</Text>
                <Text className="text-sm text-[#355370]">
                  {canCoordinate
                    ? 'Planifica la cobertura del equipo'
                    : 'Tus turnos y los relevos del equipo'}
                </Text>
              </View>
              {canCoordinate ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Nuevo turno"
                  className="min-h-11 flex-row items-center gap-1 rounded-xl bg-[#0f7f7a] px-3 py-2"
                  disabled={!elderlyId || isLoading || accessDenied}
                  onPress={() => openForm(null)}
                >
                  <Plus color="#ffffff" size={16} strokeWidth={2.5} />
                  <Text className="text-sm font-semibold text-white">Nuevo turno</Text>
                </Pressable>
              ) : null}
            </View>

            <View className="flex-row items-center gap-2">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Semana anterior"
                className="h-10 w-10 items-center justify-center rounded-xl border border-[#dce5ef] bg-white"
                onPress={() => setSelectedDate((current) => shiftWeekNavDate(current, -1))}
              >
                <ChevronLeft color={colors.text} size={18} />
              </Pressable>
              <View className="min-w-0 flex-1">
                <Text className="mb-1 text-center text-xs font-semibold text-slate-500">
                  {formatIsoDate(range.start)} – {formatIsoDate(range.end)}
                </Text>
                <DatePickerField value={selectedDate} onChange={setSelectedDate} />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Semana siguiente"
                className="h-10 w-10 items-center justify-center rounded-xl border border-[#dce5ef] bg-white"
                onPress={() => setSelectedDate((current) => shiftWeekNavDate(current, 1))}
              >
                <ChevronRight color={colors.text} size={18} />
              </Pressable>
            </View>

            {actionError ? (
              <Text className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {actionError}
              </Text>
            ) : null}

            {isLoading ? (
              <View className="items-center gap-3 py-12">
                <ActivityIndicator color={colors.primary} />
                <Text className="text-slate-500">Cargando turnos…</Text>
              </View>
            ) : accessDenied ? (
              <Text className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-6 text-center text-sm text-amber-900">
                No tienes acceso a esta persona. Selecciona otra en el círculo de cuidado.
              </Text>
            ) : elderlyId === null ? (
              <Text className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-6 text-center text-sm text-amber-900">
                Selecciona una persona mayor para ver su calendario de turnos.
              </Text>
            ) : showNotDownloadedEmpty ? (
              <Text className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-6 text-center text-sm text-amber-900">
                {syncStatus.notDownloadedMessage}
              </Text>
            ) : agenda.length === 0 ? (
              <Text className="py-10 text-center text-slate-500">
                No hay turnos en esta semana.
              </Text>
            ) : (
              <View className="gap-4">
                {agenda.map((group) => (
                  <View key={group.date} className="gap-2">
                    <Text className="text-sm font-semibold text-slate-500">{group.title}</Text>
                    <View className="overflow-hidden rounded-xl border border-[#dce5ef] bg-white">
                      {group.rows.map((row, index) => {
                        const own = Boolean(user && row.caregiverId === user.userId);
                        const name = resolveCaregiverFullName(row.caregiverId, lookup);
                        const accent = own ? '#823df8' : '#0f7f7a';
                        return (
                          <Pressable
                            key={row.key}
                            accessibilityRole="button"
                            accessibilityLabel={`Detalle del turno de ${name}`}
                            onPress={() => openDetail(row)}
                            className={`flex-row items-center gap-3 px-3 py-3 ${
                              index > 0 ? 'border-t border-slate-100' : ''
                            }`}
                            style={{ backgroundColor: own ? '#f7f2ff' : '#ffffff' }}
                          >
                            <View className="w-14 items-start">
                              <Text
                                className="font-bold"
                                style={{
                                  color: accent,
                                  fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
                                  fontSize: 13,
                                }}
                              >
                                {row.startLabel}
                              </Text>
                              <Text
                                className="font-bold"
                                style={{
                                  color: accent,
                                  fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
                                  fontSize: 13,
                                }}
                              >
                                {row.endLabel}
                              </Text>
                              {row.timeHint ? (
                                <Text className="mt-0.5 text-[10px] text-slate-500">
                                  {row.timeHint}
                                </Text>
                              ) : null}
                            </View>
                            <View className="min-w-0 flex-1 gap-0.5">
                              <View className="flex-row flex-wrap items-center gap-1.5">
                                <Text
                                  className="text-base font-bold text-[#08233f]"
                                  numberOfLines={1}
                                >
                                  {name}
                                </Text>
                                {own ? (
                                  <Text className="rounded-md bg-[#ebe0ff] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#823df8]">
                                    Tu turno
                                  </Text>
                                ) : null}
                              </View>
                              <Text className="text-xs leading-4 text-slate-500" numberOfLines={2}>
                                {row.handoverLine}
                              </Text>
                            </View>
                            <ChevronRight color="#94a3b8" size={18} />
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>

      {tab === 'shifts' && detailSheet && detailSheet.contextKey === contextKey ? (
        <ShiftDetailSheet
          key={`detail|${detailSheet.contextKey}|${detailSheet.shift.id}|${detailSheet.row.occurrenceStartDate}`}
          shift={detailSheet.shift}
          occurrence={{
            occurrenceStartDate: detailSheet.row.occurrenceStartDate,
            absoluteStartDate: detailSheet.row.absoluteStartDate,
            absoluteStartTime: detailSheet.row.absoluteStartTime,
            absoluteEndDate: detailSheet.row.absoluteEndDate,
            absoluteEndTime: detailSheet.row.absoluteEndTime,
          }}
          lookup={lookup}
          canCoordinate={canCoordinate}
          onClose={() => setDetailSheet(null)}
          onEdit={() => openForm(detailSheet.shift)}
        />
      ) : null}

      {tab === 'shifts' && canCoordinate && formSheet && formSheet.contextKey === contextKey ? (
        <ShiftFormSheet
          key={`${formSheet.contextKey}|${formSheet.shift?.id ?? 'new'}`}
          caregivers={members}
          defaultStartDate={selectedDate}
          errorMessage={sheetError}
          existing={records}
          isSaving={isSaving}
          onClose={() => {
            if (!isSaving) {
              setFormSheet(null);
            }
          }}
          onDelete={
            formSheet.shift
              ? () => {
                  const opened = formSheet;
                  confirmDelete(opened.shift?.rule.assignmentType === 'WEEKLY', () => {
                    if (!opened.shift) {
                      return;
                    }
                    void remove(opened.shift, opened.token, opened.contextKey);
                  });
                }
              : undefined
          }
          onSubmit={(draft) => {
            void submit(draft);
          }}
          shift={formSheet.shift}
        />
      ) : null}

      <ElderlyContextSwitcherSheet
        visible={switcherOpen}
        elderlies={elderlies}
        activeElderlyId={elderlyId}
        rolesByElderlyId={rolesByElderlyId}
        canManageActiveCircle={Boolean(activeElderly && canCoordinate)}
        canOpenFamilyChat={Boolean(activeElderly)}
        onSelectElderly={(id) => {
          setActiveElderlyId(id);
          setSwitcherOpen(false);
        }}
        onOpenCareCircle={() => {
          setSwitcherOpen(false);
          router.push('/care-circle');
        }}
        onOpenFamilyChat={() => {
          setSwitcherOpen(false);
          router.push('/family-chat');
        }}
        onAddElderly={() => {
          setSwitcherOpen(false);
          setAddElderlyOpen(true);
        }}
        onJoinCircle={() => {
          setSwitcherOpen(false);
          setJoinCircleOpen(true);
        }}
        onClose={() => setSwitcherOpen(false)}
      />

      <ElderlyFormModal
        visible={addElderlyOpen}
        mode="create"
        onSaved={() => setToast('Nuevo círculo de cuidado creado.')}
        onClose={() => setAddElderlyOpen(false)}
      />

      <JoinCircleModal
        visible={joinCircleOpen}
        onJoined={(res) => setToast(`Te has unido al círculo de ${res.elderlyFirstName}.`)}
        onClose={() => setJoinCircleOpen(false)}
      />

      <SuccessToast
        message={toast ?? ''}
        visible={toast !== null}
        onDismiss={() => setToast(null)}
      />
    </View>
  );
}
