import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { RefreshCw, WifiOff } from 'lucide-react-native';
import { ScreenHeading } from '@/components/ui/ScreenHeading';
import { ui } from '@/constants/theme';
import { useActiveElderly } from '@/context/ActiveElderlyContext';
import { DoseAlreadyRecordedError, recordDose } from '@/database/repositories/medicationLogs';
import type { DoseOutcome } from '@/domain/emar';
import { useTodayDoses, type Dose } from '@/hooks/useTodayDoses';
import { cancelDoseReminders } from '@/services/reminderScheduler';
import { runSyncSafe } from '@/services/syncService';
import { useSyncStatus } from '@/sync/SyncProvider';
import { dateToTime } from '@/utils/time';
import SuccessToast from '../logbook/SuccessToast';
import { DoseCard } from './DoseCard';
import { DoseRecordSheet } from './DoseRecordSheet';

type Props = {
  caregiverId: string;
  headerSlot?: ReactNode;
};

const SUCCESS_MESSAGES: Record<DoseOutcome, string> = {
  ADMINISTERED: 'Toma registrada como administrada.',
  OMITTED: 'Toma registrada como omitida.',
  REFUSED: 'Toma registrada como rechazada.',
};

function alreadyRecordedMessage(status: string, administeredAt: number | Date | null): string {
  if (status === 'ADMINISTERED') {
    const time = administeredAt ? ` a las ${dateToTime(new Date(administeredAt))}` : '';
    return `Esta toma ya se registró como administrada${time}. Se conserva el registro original.`;
  }
  return 'Esta toma ya se registró como no administrada. Se conserva el registro original.';
}

type StatProps = { value: number; label: string; boxClass: string; textClass: string };

function Stat({ value, label, boxClass, textClass }: StatProps) {
  return (
    <View
      accessibilityLabel={`${label}: ${value}`}
      className={`flex-1 items-center rounded-2xl py-4 ${boxClass}`}
    >
      <Text className={`text-3xl font-extrabold ${textClass}`}>{value}</Text>
      <Text className={`mt-1 text-xs font-bold uppercase ${textClass}`}>{label}</Text>
    </View>
  );
}

type DoseSession = {
  scopeKey: string;
  dose: Dose;
  errorMessage: string | null;
};

export default function CaregiverMedication({ caregiverId, headerSlot }: Props) {
  const router = useRouter();
  const { activeElderlyId, isLoading: membershipLoading } = useActiveElderly();
  const { doseKey } = useLocalSearchParams<{ doseKey?: string }>();
  const { elderlies, dosesByElderly, isLoading, error, retry, madridToday } =
    useTodayDoses(activeElderlyId);
  const sync = useSyncStatus();
  const [doseSession, setDoseSession] = useState<DoseSession | null>(null);
  const [isSaving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);
  const offline = sync.connection === 'offline' || sync.connection === 'unavailable';

  const doseScopeKey = `${activeElderlyId ?? ''}|${madridToday}`;
  const activeDose = doseSession && doseSession.scopeKey === doseScopeKey ? doseSession.dose : null;
  const errorMessage =
    doseSession && doseSession.scopeKey === doseScopeKey ? doseSession.errorMessage : null;

  const selected = activeElderlyId
    ? (elderlies.find((elderly) => elderly.id === activeElderlyId) ?? null)
    : null;
  const doses = selected ? (dosesByElderly.get(selected.id) ?? []) : [];
  const administered = doses.filter((dose) => dose.status === 'ADMINISTERED').length;
  const pending = doses.filter((dose) => dose.status === 'PENDING').length;
  const loadingDoses = membershipLoading || isLoading;

  function retryAll() {
    retry();
    void sync.retry();
  }

  function open(dose: Dose) {
    setNotice(null);
    setDoseSession({ scopeKey: doseScopeKey, dose, errorMessage: null });
  }

  useEffect(() => {
    if (!doseKey || typeof doseKey !== 'string') {
      return;
    }
    const all = Array.from(dosesByElderly.values()).flat();
    const match = all.find((dose) => `${dose.prescription.id}:${dose.scheduledTime}` === doseKey);
    if (!match || match.status !== 'PENDING') {
      return;
    }
    const timeoutId = setTimeout(() => {
      open(match);
      router.setParams({ doseKey: undefined });
    }, 0);
    return () => clearTimeout(timeoutId);
  }, [doseKey, dosesByElderly, doseScopeKey]);

  function close() {
    if (!isSaving) {
      setDoseSession(null);
    }
  }

  async function submit(outcome: DoseOutcome, reason: string) {
    if (!activeDose) {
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
        caregiverId,
        outcome,
        reason,
        moduleDate: madridToday,
      });
      void cancelDoseReminders(activeDose.prescription.id, activeDose.scheduledTime);
      setDoseSession(null);
      setToast(SUCCESS_MESSAGES[outcome]);
      void runSyncSafe();
    } catch (caught) {
      if (caught instanceof DoseAlreadyRecordedError) {
        setDoseSession(null);
        setNotice(alreadyRecordedMessage(caught.status, caught.administeredAt));
      } else {
        setDoseSession((current) =>
          current && current.scopeKey === doseScopeKey
            ? {
                ...current,
                errorMessage:
                  caught instanceof Error && caught.message
                    ? `No se ha podido guardar: ${caught.message}`
                    : 'No se ha podido guardar. Inténtalo de nuevo.',
              }
            : current,
        );
      }
    } finally {
      setSaving(false);
    }
  }

  function showRecorded(dose: Dose) {
    if (dose.log) {
      setNotice(alreadyRecordedMessage(dose.log.status, dose.log.administeredAt));
    }
  }

  return (
    <View className="flex-1 bg-slate-50">
      <ScrollView contentContainerClassName={ui.content} keyboardShouldPersistTaps="handled">
        <ScreenHeading
          title="Medicación"
          subtitle="Registro electrónico de administración (eMAR)"
        />

        {headerSlot}

        {offline ? (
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

        <View className="flex-row gap-3">
          <Stat
            boxClass="bg-green-100"
            label="Tomadas"
            textClass="text-green-800"
            value={administered}
          />
          <Stat
            boxClass="bg-amber-100"
            label="Pendientes"
            textClass="text-amber-800"
            value={pending}
          />
          <Stat
            boxClass="bg-slate-200"
            label="Total"
            textClass="text-slate-700"
            value={doses.length}
          />
        </View>

        {notice ? (
          <Text
            accessibilityLiveRegion="polite"
            className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900"
          >
            {notice}
          </Text>
        ) : null}

        {error ? (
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
        ) : loadingDoses ? (
          <Text className="py-10 text-center text-slate-500">Cargando medicación…</Text>
        ) : !selected ? (
          <Text className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            No tienes ninguna persona mayor asignada en este dispositivo.
          </Text>
        ) : doses.length === 0 ? (
          <Text className="py-10 text-center text-slate-500">Hoy no hay tomas programadas.</Text>
        ) : (
          doses.map((dose) => (
            <DoseCard key={dose.key} dose={dose} onRecordedPress={showRecorded} onRegister={open} />
          ))
        )}
      </ScrollView>

      <SuccessToast message={toast ?? ''} onDismiss={dismissToast} visible={toast !== null} />

      {activeDose ? (
        <DoseRecordSheet
          dose={activeDose}
          errorMessage={errorMessage}
          isSaving={isSaving}
          onClose={close}
          onSubmit={submit}
        />
      ) : null}
    </View>
  );
}
