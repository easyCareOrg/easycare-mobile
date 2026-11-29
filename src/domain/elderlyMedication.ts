import type { DoseStatus } from '@/domain/emar';
import { t } from '@/i18n/core';

/** Labels for the adult-mayor medication screen (state not color-only). */
export const ELDERLY_DOSE_STATUS_LABELS: Record<DoseStatus, string> = {
  get PENDING() {
    return t('medication:elderlyDoseStatus.pending');
  },
  get ADMINISTERED() {
    return t('medication:elderlyDoseStatus.administered');
  },
  get OMITTED() {
    return t('medication:elderlyDoseStatus.notAdministered');
  },
  get REFUSED() {
    return t('medication:elderlyDoseStatus.notAdministered');
  },
};

export function elderlyDoseStatusLabel(status: DoseStatus): string {
  return ELDERLY_DOSE_STATUS_LABELS[status];
}

export function isActionableElderlyDose(status: DoseStatus): boolean {
  return status === 'PENDING';
}
