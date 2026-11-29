import { t } from '@/i18n/core';

export type MedicationFormat = 'PILL' | 'LIQUID' | 'INJECTION' | 'DROPS';

export const FORMAT_LABELS: Record<MedicationFormat, string> = {
  get PILL() {
    return t('medication:format.pill');
  },
  get LIQUID() {
    return t('medication:format.liquid');
  },
  get INJECTION() {
    return t('medication:format.injection');
  },
  get DROPS() {
    return t('medication:format.drops');
  },
};

export const FORMAT_OPTIONS: MedicationFormat[] = ['PILL', 'LIQUID', 'INJECTION', 'DROPS'];

export const FREQUENCY_OPTIONS = [1, 2, 3, 4, 6, 8, 12, 24, 48];

export function frequencyLabel(hours: number | string): string {
  return t('medication:frequency.short', { hours });
}

export const DEFAULT_INTAKE_TIME = '08:00';
