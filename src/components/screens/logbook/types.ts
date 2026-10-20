export type VitalSignTypeKey =
  'BLOOD_PRESSURE' | 'OXYGEN_SATURATION' | 'HEART_RATE' | 'GLUCOSE' | 'TEMPERATURE';

export interface VitalSignTypeDef {
  key: VitalSignTypeKey;
  label: string;
  unit: string;
  isDual: boolean;
  primaryLabel: string;
  primaryPlaceholder: string;
  secondaryLabel?: string;
  secondaryPlaceholder?: string;
}

export const VITAL_SIGN_TYPES: VitalSignTypeDef[] = [
  {
    key: 'BLOOD_PRESSURE',
    label: 'Tensión arterial',
    unit: 'mmHg',
    isDual: true,
    primaryLabel: 'Sistólica',
    primaryPlaceholder: 'Ej: 120',
    secondaryLabel: 'Diastólica',
    secondaryPlaceholder: 'Ej: 80',
  },
  {
    key: 'OXYGEN_SATURATION',
    label: 'Saturación O₂',
    unit: '%',
    isDual: false,
    primaryLabel: 'Saturación (%)',
    primaryPlaceholder: 'Ej: 97',
  },
  {
    key: 'HEART_RATE',
    label: 'Pulso',
    unit: 'lpm',
    isDual: false,
    primaryLabel: 'Frecuencia cardíaca (lpm)',
    primaryPlaceholder: 'Ej: 74',
  },
  {
    key: 'GLUCOSE',
    label: 'Glucosa',
    unit: 'mg/dL',
    isDual: false,
    primaryLabel: 'Nivel de glucosa (mg/dL)',
    primaryPlaceholder: 'Ej: 105',
  },
  {
    key: 'TEMPERATURE',
    label: 'Temperatura',
    unit: 'ºC',
    isDual: false,
    primaryLabel: 'Temperatura (ºC)',
    primaryPlaceholder: 'Ej: 36.5',
  },
];

export interface VitalSignItem {
  id: string;
  type: VitalSignTypeKey;
  label: string;
  valueDisplay: string;
  unit: string;
  userName: string;
  time: string;
  dateStr?: string;
}

export interface TurnoverItem {
  id: string;
  userName: string;
  dateStr: string;
  time: string;
  tags: string[];
  excerpt: string;
}

export interface IncidentItem {
  id: string;
  type: string;
  severity: 'LEVE' | 'MODERADA' | 'GRAVE';
  userName: string;
  dateStr: string;
  description: string;
}
