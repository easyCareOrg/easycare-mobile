import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { CalendarDays, Clock, RefreshCw, Stethoscope, WifiOff } from 'lucide-react-native';
import { DatePickerField } from '@/components/tasks/DatePickerField';
import { JoinCircleModal } from '@/components/ui/JoinCircleModal';
import { ScreenHeading } from '@/components/ui/ScreenHeading';
import { ui } from '@/constants/theme';
import { useActiveElderly } from '@/context/ActiveElderlyContext';
import { AGENDA_TASK_STATUS_LABELS } from '@/domain/elderlyAgenda';
import { todayIso } from '@/domain/recurrence';
import { useAgendaTasks } from '@/hooks/useAgendaTasks';
import { useCareVisits } from '@/hooks/useCareVisits';
import { useSyncStatus } from '@/sync/SyncProvider';
import { runSyncSafe } from '@/services/syncService';
import { formatIsoDate, formatTime } from '@/utils/time';

function formatSelectedDateLabel(date: string): string {
  try {
    const [year, month, day] = date.split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString('es-ES', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return formatIsoDate(date);
  }
}

export default function ElderlyAgendaScreen() {
  const { activeElderlyId, isLoading: membershipLoading } = useActiveElderly();
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [joinOpen, setJoinOpen] = useState(false);
  const sync = useSyncStatus();
  const agenda = useAgendaTasks(selectedDate, activeElderlyId);
  const visits = useCareVisits(selectedDate, activeElderlyId);

  const dateLabel = useMemo(() => formatSelectedDateLabel(selectedDate), [selectedDate]);
  const isSyncing = sync.status === 'syncing' || sync.status === 'pending';
  const offline = sync.connection === 'offline' || sync.connection === 'unavailable';
  const visitsDownloading =
    Boolean(activeElderlyId) && visits.queryState === 'downloading' && isSyncing;
  const visitsNeverDownloaded =
    Boolean(activeElderlyId) && visits.queryState === 'never_downloaded';

  function retryTasks() {
    agenda.retry();
    void sync.retry();
  }

  function retryVisits() {
    visits.retry();
    void sync.retry();
  }

  if (membershipLoading) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-slate-50">
        <ActivityIndicator color="#0f766e" />
        <Text className="text-base text-slate-500">Cargando agenda…</Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-slate-50">
      <ScrollView contentContainerClassName={ui.content}>
        <ScreenHeading
          title="Tareas y visitas"
          subtitle="Consulta lo previsto para el día que elijas."
        />

        {offline ? (
          <View
            accessibilityRole="alert"
            className="mb-1 flex-row items-start gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3"
          >
            <WifiOff color="#475569" size={18} />
            <Text className="flex-1 text-sm leading-5 text-slate-700">
              Sin conexión. Puedes consultar lo ya descargado; las visitas nuevas se actualizarán al
              recuperar la red.
            </Text>
          </View>
        ) : null}

        {!activeElderlyId ? (
          <View className="gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
            <Text accessibilityRole="alert" className="text-base text-amber-950">
              Tu vinculación no está activa. Pide a tu coordinador familiar una nueva invitación e
              introduce el código aquí.
            </Text>
            <Pressable
              accessibilityRole="button"
              className={`min-h-12 ${ui.primaryButton}`}
              onPress={() => setJoinOpen(true)}
            >
              <Text className={ui.buttonText}>Introducir código de invitación</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View className="rounded-2xl border border-slate-200 bg-white p-4">
              <Text className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Fecha seleccionada
              </Text>
              <Text className="mt-1 text-xl font-bold capitalize text-slate-900">{dateLabel}</Text>
              <View className="mt-3">
                <Text className="mb-1.5 text-sm font-semibold text-slate-700">Cambiar fecha</Text>
                <DatePickerField value={selectedDate} onChange={setSelectedDate} />
              </View>
            </View>

            <View className="mt-2 gap-2">
              <Text className={ui.sectionTitle}>Tareas</Text>
              {agenda.error ? (
                <View className="gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3">
                  <Text accessibilityRole="alert" className="text-sm text-red-800">
                    {agenda.error}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Reintentar tareas"
                    className="min-h-12 flex-row items-center justify-center gap-2 rounded-xl bg-white px-4"
                    onPress={retryTasks}
                  >
                    <RefreshCw color="#b91c1c" size={16} />
                    <Text className="text-base font-semibold text-red-800">Reintentar</Text>
                  </Pressable>
                </View>
              ) : agenda.isLoading ? (
                <Text className="py-6 text-center text-slate-500">Cargando tareas…</Text>
              ) : agenda.tasks.length === 0 ? (
                <Text className="rounded-2xl border border-slate-200 bg-white px-4 py-5 text-center text-base text-slate-600">
                  No hay tareas para esta fecha.
                </Text>
              ) : (
                agenda.tasks.map((task) => (
                  <View
                    key={task.key}
                    accessibilityLabel={`${task.title}, ${
                      task.scheduledTime ? `a las ${formatTime(task.scheduledTime)}, ` : ''
                    }${AGENDA_TASK_STATUS_LABELS[task.status]}`}
                    className="rounded-2xl border border-slate-200 bg-white p-4"
                  >
                    <View className="flex-row flex-wrap items-center gap-2">
                      <Text className="text-lg font-bold text-slate-900">{task.title}</Text>
                      <View className="rounded-md bg-slate-100 px-2 py-0.5">
                        <Text className="text-xs font-bold uppercase text-slate-700">
                          {AGENDA_TASK_STATUS_LABELS[task.status]}
                        </Text>
                      </View>
                    </View>
                    {task.description ? (
                      <Text className="mt-1 text-sm text-slate-600">{task.description}</Text>
                    ) : null}
                    {task.scheduledTime ? (
                      <View className="mt-2 flex-row items-center gap-1.5">
                        <Clock color="#64748b" size={16} />
                        <Text className="text-base text-slate-700">
                          {formatTime(task.scheduledTime)}
                        </Text>
                      </View>
                    ) : (
                      <Text className="mt-2 text-sm text-slate-500">Sin hora prevista</Text>
                    )}
                  </View>
                ))
              )}
            </View>

            <View className="mt-4 gap-2">
              <Text className={ui.sectionTitle}>Visitas</Text>
              {visits.error ? (
                <View className="gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3">
                  <Text accessibilityRole="alert" className="text-sm text-red-800">
                    {visits.error}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Reintentar visitas"
                    className="min-h-12 flex-row items-center justify-center gap-2 rounded-xl bg-white px-4"
                    onPress={retryVisits}
                  >
                    <RefreshCw color="#b91c1c" size={16} />
                    <Text className="text-base font-semibold text-red-800">Reintentar</Text>
                  </Pressable>
                </View>
              ) : visitsDownloading ? (
                <View className="items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-6">
                  <ActivityIndicator color="#0f766e" />
                  <Text className="text-center text-base text-slate-600">Descargando visitas…</Text>
                </View>
              ) : visitsNeverDownloaded ? (
                <View className="items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-6">
                  <CalendarDays color="#0f766e" size={22} />
                  <Text className="text-center text-base text-slate-600">
                    Aún no se han descargado las visitas en este dispositivo. Conéctate para
                    sincronizarlas.
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    className={`min-h-12 ${ui.primaryButton}`}
                    onPress={retryVisits}
                  >
                    <Text className={ui.buttonText}>Reintentar</Text>
                  </Pressable>
                </View>
              ) : visits.isLoading ? (
                <Text className="py-6 text-center text-slate-500">Cargando visitas…</Text>
              ) : visits.visits.length === 0 ? (
                <Text className="rounded-2xl border border-slate-200 bg-white px-4 py-5 text-center text-base text-slate-600">
                  No hay visitas para esta fecha.
                </Text>
              ) : (
                visits.visits.map((visit) => {
                  const professionalName = visit.professionalName?.trim();
                  const professionalLabel = professionalName
                    ? `Profesional: ${professionalName}`
                    : 'Profesional: No indicado';
                  return (
                    <View
                      key={visit.id}
                      accessibilityLabel={`Visita ${visit.title}, ${formatIsoDate(
                        visit.visitDate,
                      )} a las ${formatTime(visit.startTime)}, ${professionalLabel}${
                        visit.specialty ? `, ${visit.specialty}` : ''
                      }`}
                      className="rounded-2xl border border-slate-200 bg-white p-4"
                    >
                      <Text className="text-lg font-bold text-slate-900">{visit.title}</Text>
                      <View className="mt-2 flex-row flex-wrap items-center gap-x-3 gap-y-1">
                        <View className="flex-row items-center gap-1.5">
                          <CalendarDays color="#64748b" size={16} />
                          <Text className="text-base text-slate-700">
                            {formatIsoDate(visit.visitDate)}
                          </Text>
                        </View>
                        <View className="flex-row items-center gap-1.5">
                          <Clock color="#64748b" size={16} />
                          <Text className="text-base text-slate-700">
                            {formatTime(visit.startTime)}
                          </Text>
                        </View>
                      </View>
                      <View className="mt-2 flex-row items-start gap-1.5">
                        <Stethoscope color="#0f766e" size={16} style={{ marginTop: 2 }} />
                        <View className="flex-1">
                          <Text className="text-base text-slate-800">{professionalLabel}</Text>
                          {visit.specialty ? (
                            <Text className="text-sm text-slate-500">{visit.specialty}</Text>
                          ) : null}
                        </View>
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          </>
        )}
      </ScrollView>

      <JoinCircleModal
        visible={joinOpen}
        onJoined={() => {
          setJoinOpen(false);
          void runSyncSafe();
        }}
        onClose={() => setJoinOpen(false)}
      />
    </View>
  );
}
