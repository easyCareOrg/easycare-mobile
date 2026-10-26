export type MedicationFormat = 'PILL' | 'LIQUID' | 'INJECTION' | 'DROPS';

export const FORMAT_LABELS: Record<MedicationFormat, string> = {
  PILL: 'Pastilla',
  LIQUID: 'Líquido',
  INJECTION: 'Inyección',
  DROPS: 'Gotas',
};

export const FORMAT_OPTIONS: MedicationFormat[] = ['PILL', 'LIQUID', 'INJECTION', 'DROPS'];

export const FREQUENCY_OPTIONS = [1, 2, 3, 4, 6, 8, 12, 24, 48];

export function frequencyLabel(hours: number | string): string {
  return `c/${hours}h`;
}

export const DEFAULT_INTAKE_TIME = '08:00';
