import type { DoseStatus } from '@/domain/emar';

/** Labels for the adult-mayor medication screen (state not color-only). */
export const ELDERLY_DOSE_STATUS_LABELS: Record<DoseStatus, string> = {
  PENDING: 'Pendiente',
  ADMINISTERED: 'Registrada',
  OMITTED: 'No administrada',
  REFUSED: 'No administrada',
};

export function elderlyDoseStatusLabel(status: DoseStatus): string {
  return ELDERLY_DOSE_STATUS_LABELS[status];
}

export function isActionableElderlyDose(status: DoseStatus): boolean {
  return status === 'PENDING';
}
