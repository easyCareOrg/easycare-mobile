import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { Check, Clock, Info, Pill, RefreshCw, WifiOff, X } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import SuccessToast from '@/components/screens/logbook/SuccessToast';
import { ElderlyLinkingStatusPanel } from '@/components/ui/ElderlyLinkingStatusPanel';
import { JoinCircleModal } from '@/components/ui/JoinCircleModal';
import { ScreenHeading } from '@/components/ui/ScreenHeading';
import { ui } from '@/constants/theme';
import { useActiveElderly } from '@/context/ActiveElderlyContext';
import { captureLocalWriteToken, type LocalWriteToken } from '@/database/localWrites';
import { DoseAlreadyRecordedError, recordDose } from '@/database/repositories/medicationLogs';
import { resolveElderlyLinkingStatus } from '@/domain/elderlyLinkingStatus';
import { elderlyDoseStatusLabel, isActionableElderlyDose } from '@/domain/elderlyMedication';
import { formatMadridTime } from '@/domain/madridTime';
import { formatDoseText } from '@/domain/medication';
import { useTodayDoses, type Dose } from '@/hooks/useTodayDoses';
import { useSyncStatus } from '@/sync/SyncProvider';
import {
  dismissDoseSyncNotice,
  getDoseSyncNoticesForScope,
  subscribeDoseSyncNotices,
} from '@/sync/doseSyncNotices';
import { runSyncSafe } from '@/services/syncService';
import { ElderlyDoseConfirmSheet } from './ElderlyDoseConfirmSheet';

type DoseSession = {
  scopeKey: string;
  dose: Dose;
  writeToken: LocalWriteToken;
  errorMessage: string | null;
};

function DoseRow({ dose, onRegister }: { dose: Dose; onRegister: (dose: Dose) => void }) {
  const name = dose.medication?.name ?? 'Medicamento';
  const doseText = formatDoseText(dose.prescription.doseAmount, dose.prescription.doseUnit);
  const scheduled = formatMadridTime(dose.scheduledTime);
  const label = elderlyDoseStatusLabel(dose.status);
  const actionable = isActionableElderlyDose(dose.status);
  const administeredAt = dose.log?.administeredAt
    ? formatMadridTime(dose.log.administeredAt.getTime())
    : null;

  return (
    <View
      accessibilityLabel={`${name}, ${doseText}, a las ${scheduled}, ${label}`}
      className="rounded-2xl border border-slate-200 bg-white p-4"
    >
      <View className="flex-row gap-3">
        <View className="h-12 w-12 items-center justify-center rounded-xl bg-teal-50">
          <Pill color="#0f766e" size={22} />
        </View>
        <View className="flex-1 gap-1">
          <View className="flex-row flex-wrap items-center gap-2">
            <Text className="text-lg font-bold text-slate-900">{name}</Text>
            <View className="rounded-md bg-slate-100 px-2 py-0.5">
              <Text className="text-xs font-bold uppercase text-slate-700">{label}</Text>
            </View>
          </View>
          <Text className="text-base text-slate-700">{doseText}</Text>
          <View className="mt-1 flex-row flex-wrap items-center gap-x-3 gap-y-1">
            <View className="flex-row items-center gap-1">
              <Clock color="#64748b" size={16} />
              <Text className="text-base text-slate-600">{scheduled}</Text>
            </View>
            {dose.status === 'ADMINISTERED' && administeredAt ? (
              <View className="flex-row items-center gap-1">
                <Check color="#15803d" size={16} strokeWidth={3} />
                <Text className="text-base font-semibold text-green-700">
                  Registrada a las {administeredAt}
                </Text>
              </View>
            ) : null}
          </View>
          {dose.prescription.instructions ? (
            <View className="mt-2 flex-row gap-1.5 rounded-lg bg-sky-50 px-3 py-2">
              <Info color="#0369a1" size={14} style={{ marginTop: 2 }} />
              <Text className="flex-1 text-sm text-sky-900">{dose.prescription.instructions}</Text>
            </View>
          ) : null}
          {actionable ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Registrar toma de ${name}`}
              className={`mt-3 self-start ${ui.primaryButton}`}
              onPress={() => onRegister(dose)}
            >
              <Text className={ui.buttonText}>Registrar toma</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

export default function ElderlyMedicationScreen() {
  const { user } = useAuth();
  const { activeElderlyId, isLoading: membershipLoading } = useActiveElderly();
  const { dosesByElderly, isLoading, error, retry, madridToday } = useTodayDoses(activeElderlyId);
  const sync = useSyncStatus();
  const [noticeTick, setNoticeTick] = useState(0);
  const [doseSession, setDoseSession] = useState<DoseSession | null>(null);
  const [isSaving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [joinOpen, setJoinOpen] = useState(false);
  const dismissToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    return subscribeDoseSyncNotices(() => {
      setNoticeTick((value) => value + 1);
    });
  }, []);

  const notices = useMemo(
    () => getDoseSyncNoticesForScope(user?.userId, activeElderlyId),
    [user?.userId, activeElderlyId, noticeTick],
  );

  const doseScopeKey = `${user?.userId ?? ''}|${activeElderlyId ?? ''}|${madridToday}`;
  const activeDose = doseSession && doseSession.scopeKey === doseScopeKey ? doseSession.dose : null;
  const writeToken =
    doseSession && doseSession.scopeKey === doseScopeKey ? doseSession.writeToken : null;
  const errorMessage =
    doseSession && doseSession.scopeKey === doseScopeKey ? doseSession.errorMessage : null;

  const doses = activeElderlyId ? (dosesByElderly.get(activeElderlyId) ?? []) : [];
  const isSyncing = sync.status === 'syncing' || sync.status === 'pending';
  const offline = sync.connection === 'offline' || sync.connection === 'unavailable';
  const waitingFirstSync =
    Boolean(activeElderlyId) && sync.lastSyncedAt == null && isSyncing && doses.length === 0;
  const linkingPhase = resolveElderlyLinkingStatus({
    activeElderlyId,
    connection: sync.connection,
    status: sync.status,
    lastSyncedAt: sync.lastSyncedAt,
  });

  function open(dose: Dose) {
    if (!user || !activeElderlyId || !isActionableElderlyDose(dose.status)) {
      return;
    }
    setDoseSession({
      scopeKey: doseScopeKey,
      dose,
      writeToken: captureLocalWriteToken(user.userId, activeElderlyId),
      errorMessage: null,
    });
  }

  function close() {
    if (!isSaving) {
      setDoseSession(null);
    }
  }

  async function confirm() {
    if (!activeDose || !user || !writeToken || isSaving) {
      return;
    }
    setSaving(true);
    setDoseSession((current) =>
      current && current.scopeKey === doseScopeKey ? { ...current, errorMessage: null } : current,
    );
    try {
      await recordDose({
        prescription: activeDose.prescription,
        scheduledTime: activeDose.scheduledTime,
        caregiverId: user.userId,
        outcome: 'ADMINISTERED',
        reason: '',
        moduleDate: madridToday,
        token: writeToken,
      });
      setDoseSession(null);
      setToast('Toma registrada.');
      void runSyncSafe();
    } catch (caught) {
      if (caught instanceof DoseAlreadyRecordedError) {
        setDoseSession(null);
        setToast(
          caught.status === 'ADMINISTERED'
            ? 'Esta toma ya estaba registrada.'
            : 'Esta toma ya se registró como no administrada.',
        );
      } else {
        setDoseSession((current) =>
          current && current.scopeKey === doseScopeKey
            ? {
                ...current,
                errorMessage:
                  caught instanceof Error && caught.message
                    ? caught.message
                    : 'No se ha podido guardar. Inténtalo de nuevo.',
              }
            : current,
        );
      }
    } finally {
      setSaving(false);
    }
  }

  function retryAll() {
    retry();
    void sync.retry();
  }

  if (membershipLoading || !user) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-slate-50">
        <ActivityIndicator color="#0f766e" />
        <Text className="text-base text-slate-500">Cargando medicación…</Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-slate-50">
      <ScrollView contentContainerClassName={ui.content} keyboardShouldPersistTaps="handled">
        <ScreenHeading
          title="Medicación de hoy"
          subtitle="Consulta tus tomas y confirma cuando las hayas tomado."
        />

        {linkingPhase === 'active' && offline ? (
          <View
            accessibilityRole="alert"
            className="flex-row items-start gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3"
          >
            <WifiOff color="#475569" size={18} />
            <Text className="flex-1 text-sm leading-5 text-slate-700">
              Sin conexión. Puedes consultar lo ya descargado y registrar tomas; se enviarán al
              recuperar la red.
            </Text>
          </View>
        ) : null}

        {linkingPhase === 'active'
          ? notices.map((notice) => (
              <View
                key={notice.id}
                accessibilityRole="alert"
                className="flex-row items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3"
              >
                <Text className="flex-1 text-sm leading-5 text-amber-950">{notice.message}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Cerrar aviso"
                  className="h-10 w-10 items-center justify-center rounded-full bg-amber-100"
                  onPress={() => dismissDoseSyncNotice(notice.id)}
                >
                  <X color="#92400e" size={18} />
                </Pressable>
              </View>
            ))
          : null}

        {linkingPhase !== 'active' ? (
          <ElderlyLinkingStatusPanel
            phase={linkingPhase}
            onRetry={() => {
              void sync.retry();
            }}
            onIntroduceCode={() => setJoinOpen(true)}
          />
        ) : error ? (
          <View className="gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3">
            <Text accessibilityRole="alert" className="text-sm text-red-800">
              {error}
            </Text>
            <Pressable
              accessibilityRole="button"
              className="min-h-12 flex-row items-center justify-center gap-2 rounded-xl bg-white px-4"
              onPress={retryAll}
            >
              <RefreshCw color="#b91c1c" size={16} />
              <Text className="text-base font-semibold text-red-800">Reintentar</Text>
            </Pressable>
          </View>
        ) : waitingFirstSync ? (
          <View className="items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-8">
            <ActivityIndicator color="#0f766e" />
            <Text className="text-center text-base text-slate-600">Descargando tu medicación…</Text>
          </View>
        ) : isLoading ? (
          <Text className="py-10 text-center text-slate-500">Cargando medicación…</Text>
        ) : doses.length === 0 ? (
          <Text className="py-10 text-center text-lg text-slate-600">
            No tienes tomas previstas para hoy
          </Text>
        ) : (
          doses.map((dose) => <DoseRow key={dose.key} dose={dose} onRegister={open} />)
        )}
      </ScrollView>

      <SuccessToast message={toast ?? ''} onDismiss={dismissToast} visible={toast !== null} />

      {activeDose ? (
        <ElderlyDoseConfirmSheet
          dose={activeDose}
          errorMessage={errorMessage}
          isSaving={isSaving}
          onCancel={close}
          onConfirm={() => {
            void confirm();
          }}
        />
      ) : null}

      <JoinCircleModal
        visible={joinOpen}
        onJoined={() => {
          setJoinOpen(false);
          setToast('Te has unido de nuevo al círculo de cuidado.');
          void runSyncSafe();
        }}
        onClose={() => setJoinOpen(false)}
      />
    </View>
  );
}
