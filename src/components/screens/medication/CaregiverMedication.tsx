import { ui } from '@/constants/theme';
import { ScreenHeading } from '@/components/ui/ScreenHeading';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { DoseAlreadyRecordedError, recordDose } from '@/database/repositories/medicationLogs';
import type { DoseOutcome } from '@/domain/emar';
import { useTodayDoses, type Dose } from '@/hooks/useTodayDoses';
import { runSyncSafe } from '@/services/syncService';
import { dateToTime } from '@/utils/time';
import SuccessToast from '../logbook/SuccessToast';
import { DoseCard } from './DoseCard';
import { DoseRecordSheet } from './DoseRecordSheet';

type Props = {
  caregiverId: string;
  initialElderlyId?: string;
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

export default function CaregiverMedication({ caregiverId, initialElderlyId }: Props) {
  const { elderlies, dosesByElderly, isLoading } = useTodayDoses();
  const [selectedId, setSelectedId] = useState<string | null>(initialElderlyId ?? null);
  const [activeDose, setActiveDose] = useState<Dose | null>(null);
  const [isSaving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);

  const selected = elderlies.find((elderly) => elderly.id === selectedId) ?? elderlies[0];
  const doses = selected ? (dosesByElderly.get(selected.id) ?? []) : [];
  const administered = doses.filter((dose) => dose.status === 'ADMINISTERED').length;
  const pending = doses.filter((dose) => dose.status === 'PENDING').length;

  function open(dose: Dose) {
    setErrorMessage(null);
    setNotice(null);
    setActiveDose(dose);
  }

  function close() {
    if (!isSaving) {
      setActiveDose(null);
    }
  }

  async function submit(outcome: DoseOutcome, reason: string) {
    if (!activeDose) {
      return;
    }
    setSaving(true);
    setErrorMessage(null);
    try {
      await recordDose({
        prescription: activeDose.prescription,
        scheduledTime: activeDose.scheduledTime,
        caregiverId,
        outcome,
        reason,
      });
      setActiveDose(null);
      setToast(SUCCESS_MESSAGES[outcome]);
      // Sin conexión falla en silencio: el registro queda pendiente y se sube más tarde.
      void runSyncSafe();
    } catch (error) {
      if (error instanceof DoseAlreadyRecordedError) {
        setActiveDose(null);
        setNotice(alreadyRecordedMessage(error.status, error.administeredAt));
      } else {
        setErrorMessage(
          error instanceof Error && error.message
            ? `No se ha podido guardar: ${error.message}`
            : 'No se ha podido guardar. Inténtalo de nuevo.',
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

        {elderlies.length > 1 ? (
          <View className="flex-row flex-wrap gap-2">
            {elderlies.map((elderly) => {
              const isSelected = elderly.id === selected?.id;
              return (
                <Pressable
                  key={elderly.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => {
                    setNotice(null);
                    setSelectedId(elderly.id);
                  }}
                  className={`min-h-12 justify-center rounded-xl border px-4 ${
                    isSelected
                      ? 'border-teal-700 bg-teal-700'
                      : 'border-slate-200 bg-white active:bg-slate-100'
                  }`}
                >
                  <Text
                    className={`text-base font-bold ${isSelected ? 'text-white' : 'text-slate-800'}`}
                  >
                    {elderly.firstName} {elderly.lastName}
                  </Text>
                </Pressable>
              );
            })}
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

        {isLoading ? (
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
