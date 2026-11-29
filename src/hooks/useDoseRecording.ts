import { useCallback, useState } from 'react';
import { DoseAlreadyRecordedError, recordDose } from '@/database/repositories/medicationLogs';
import type { DoseOutcome } from '@/domain/emar';
import type { Dose } from '@/hooks/useTodayDoses';
import { cancelDoseReminders } from '@/services/reminderScheduler';
import { t } from '@/i18n/core';
import { runSyncSafe } from '@/services/syncService';
import { dateToTime } from '@/utils/time';

function successMessage(outcome: DoseOutcome): string {
  switch (outcome) {
    case 'ADMINISTERED':
      return t('medication:doseRecording.success.administered');
    case 'OMITTED':
      return t('medication:doseRecording.success.omitted');
    case 'REFUSED':
      return t('medication:doseRecording.success.refused');
  }
}

export function formatDoseAlreadyRecordedMessage(
  status: string,
  administeredAt: number | Date | null,
): string {
  if (status === 'ADMINISTERED') {
    return administeredAt
      ? t('medication:doseRecording.alreadyAdministeredAt', {
          time: dateToTime(new Date(administeredAt)),
        })
      : t('medication:doseRecording.alreadyAdministered');
  }
  return t('medication:doseRecording.alreadyNotAdministered');
}

type DoseSession = {
  scopeKey: string;
  dose: Dose;
  errorMessage: string | null;
};

type UseDoseRecordingOptions = {
  caregiverId: string | null;
  elderlyId: string | null;
  madridToday: string;
  onRecorded?: (message: string, outcome: DoseOutcome) => void;
  onAlreadyRecorded?: (message: string) => void;
};

/**
 * Reusable eMAR dose-recording state machine shared by CaregiverMedication and Homepage.
 */
export function useDoseRecording({
  caregiverId,
  elderlyId,
  madridToday,
  onRecorded,
  onAlreadyRecorded,
}: UseDoseRecordingOptions) {
  const [doseSession, setDoseSession] = useState<DoseSession | null>(null);
  const [isSaving, setSaving] = useState(false);

  const doseScopeKey = `${elderlyId ?? ''}|${madridToday}`;
  const activeDose = doseSession && doseSession.scopeKey === doseScopeKey ? doseSession.dose : null;
  const errorMessage =
    doseSession && doseSession.scopeKey === doseScopeKey ? doseSession.errorMessage : null;

  const openDoseSheet = useCallback(
    (dose: Dose) => {
      setDoseSession({ scopeKey: doseScopeKey, dose, errorMessage: null });
    },
    [doseScopeKey],
  );

  const closeDoseSheet = useCallback(() => {
    if (!isSaving) {
      setDoseSession(null);
    }
  }, [isSaving]);

  const notifyAlreadyRecorded = useCallback(
    (dose: Dose) => {
      if (dose.log) {
        onAlreadyRecorded?.(
          formatDoseAlreadyRecordedMessage(dose.log.status, dose.log.administeredAt),
        );
      }
    },
    [onAlreadyRecorded],
  );

  const submitDose = useCallback(
    async (outcome: DoseOutcome, reason: string) => {
      if (!activeDose || !caregiverId) {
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
        onRecorded?.(successMessage(outcome), outcome);
        void runSyncSafe();
      } catch (caught) {
        if (caught instanceof DoseAlreadyRecordedError) {
          setDoseSession(null);
          onAlreadyRecorded?.(
            formatDoseAlreadyRecordedMessage(caught.status, caught.administeredAt),
          );
        } else {
          setDoseSession((current) =>
            current && current.scopeKey === doseScopeKey
              ? {
                  ...current,
                  errorMessage:
                    caught instanceof Error && caught.message
                      ? t('errors:generic.saveFailedWithReason', { reason: caught.message })
                      : t('errors:generic.saveFailed'),
                }
              : current,
          );
        }
      } finally {
        setSaving(false);
      }
    },
    [activeDose, caregiverId, doseScopeKey, madridToday, onAlreadyRecorded, onRecorded],
  );

  return {
    activeDose,
    isSaving,
    errorMessage,
    openDoseSheet,
    closeDoseSheet,
    submitDose,
    notifyAlreadyRecorded,
  };
}
