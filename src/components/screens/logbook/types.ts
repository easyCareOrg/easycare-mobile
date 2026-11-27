import type { AudioProcessingStatus, AudioUrlType } from '@/database/models/HandoverAudio';
import { palette } from '@/theme/tokens';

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
  measuredAt?: Date;
}

export type LogbookCategoryTab = 'ALL' | 'VITALS' | 'INCIDENTS' | 'TURNOVERS';

export interface TurnoverItem {
  id: string;
  userName: string;
  dateStr: string;
  time: string;
  audioUrl: string;
  /** Device file cache for offline playback after upload (this phone only). */
  localAudioPath: string | null;
  urlType: AudioUrlType;
  processingStatus: AudioProcessingStatus;
  tags: string[];
  summary?: string | null;
  excerpt: string | null;
  recordedAt?: Date;
}

export type IncidentSeverityKey = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type IncidentTypeKey = 'FALL' | 'BEHAVIORAL_CHANGE' | 'MEDICAL_SITUATION' | 'OTHER';

export interface IncidentTypeDef {
  key: IncidentTypeKey;
  label: string;
}

export const INCIDENT_TYPES: IncidentTypeDef[] = [
  { key: 'FALL', label: 'Caída' },
  { key: 'BEHAVIORAL_CHANGE', label: 'Cambio de conducta' },
  { key: 'MEDICAL_SITUATION', label: 'Situación médica' },
  { key: 'OTHER', label: 'Otra' },
];

export interface IncidentSeverityDef {
  key: IncidentSeverityKey;
  label: string;
}

export const INCIDENT_SEVERITIES: IncidentSeverityDef[] = [
  { key: 'LOW', label: 'Leve' },
  { key: 'MEDIUM', label: 'Moderada' },
  { key: 'HIGH', label: 'Grave' },
  { key: 'CRITICAL', label: 'Urgente' },
];

export const SEVERITY_SELECTED_STYLES: Record<
  IncidentSeverityKey,
  { borderColor: string; backgroundColor: string; textColor: string }
> = {
  LOW: {
    borderColor: palette.status.success,
    backgroundColor: palette.status.successSoft,
    textColor: palette.status.success,
  },
  MEDIUM: {
    borderColor: palette.accent.yellow,
    backgroundColor: palette.accent.yellowSoft,
    textColor: palette.neutral.ink,
  },
  HIGH: {
    borderColor: palette.status.warningHigh,
    backgroundColor: palette.status.warningHighSoft,
    textColor: palette.status.warningHighText,
  },
  CRITICAL: {
    borderColor: palette.status.danger,
    backgroundColor: palette.status.dangerSoft,
    textColor: palette.status.danger,
  },
};

export interface IncidentItem {
  id: string;
  type: IncidentTypeKey;
  typeLabel: string;
  severity: IncidentSeverityKey;
  severityLabel: string;
  userName: string;
  time: string;
  dateStr?: string;
  description: string;
  requiresMedicalAttention: boolean;
  occurredAt?: Date;
}
