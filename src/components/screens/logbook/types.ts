import type { AudioProcessingStatus, AudioUrlType } from '@/database/models/HandoverAudio';
import type {
  LogbookAttachmentEntryType,
  LogbookAttachmentUploadStatus,
  LogbookAttachmentUrlType,
} from '@/database/models/LogbookAttachment';
import { t } from '@/i18n/core';
import { palette } from '@/theme/tokens';

export type PredefinedVitalSignTypeKey =
  'BLOOD_PRESSURE' | 'OXYGEN_SATURATION' | 'HEART_RATE' | 'GLUCOSE' | 'TEMPERATURE';

export type VitalSignTypeKey = PredefinedVitalSignTypeKey | 'CUSTOM';

export interface CustomVitalTypeOption {
  id: string;
  name: string;
  unit: string;
}

export interface VitalSignTypeDef {
  key: PredefinedVitalSignTypeKey;
  label: string;
  unit: string;
  isDual: boolean;
  primaryLabel: string;
  primaryPlaceholder: string;
  secondaryLabel?: string;
  secondaryPlaceholder?: string;
}

function examplePlaceholder(value: string): string {
  return t('logbook:vitalTypes.examplePlaceholder', { value });
}

export const VITAL_SIGN_TYPES: VitalSignTypeDef[] = [
  {
    key: 'BLOOD_PRESSURE',
    get label() {
      return t('logbook:vitalTypes.bloodPressure.label');
    },
    unit: 'mmHg',
    isDual: true,
    get primaryLabel() {
      return t('logbook:vitalTypes.bloodPressure.primaryLabel');
    },
    get primaryPlaceholder() {
      return examplePlaceholder('120');
    },
    get secondaryLabel() {
      return t('logbook:vitalTypes.bloodPressure.secondaryLabel');
    },
    get secondaryPlaceholder() {
      return examplePlaceholder('80');
    },
  },
  {
    key: 'OXYGEN_SATURATION',
    get label() {
      return t('logbook:vitalTypes.oxygenSaturation.label');
    },
    unit: '%',
    isDual: false,
    get primaryLabel() {
      return t('logbook:vitalTypes.oxygenSaturation.primaryLabel');
    },
    get primaryPlaceholder() {
      return examplePlaceholder('97');
    },
  },
  {
    key: 'HEART_RATE',
    get label() {
      return t('logbook:vitalTypes.heartRate.label');
    },
    unit: 'lpm',
    isDual: false,
    get primaryLabel() {
      return t('logbook:vitalTypes.heartRate.primaryLabel');
    },
    get primaryPlaceholder() {
      return examplePlaceholder('74');
    },
  },
  {
    key: 'GLUCOSE',
    get label() {
      return t('logbook:vitalTypes.glucose.label');
    },
    unit: 'mg/dL',
    isDual: false,
    get primaryLabel() {
      return t('logbook:vitalTypes.glucose.primaryLabel');
    },
    get primaryPlaceholder() {
      return examplePlaceholder('105');
    },
  },
  {
    key: 'TEMPERATURE',
    get label() {
      return t('logbook:vitalTypes.temperature.label');
    },
    unit: 'ºC',
    isDual: false,
    get primaryLabel() {
      return t('logbook:vitalTypes.temperature.primaryLabel');
    },
    get primaryPlaceholder() {
      return examplePlaceholder('36.5');
    },
  },
];

export interface LogbookAttachmentItem {
  id: string;
  entryType: LogbookAttachmentEntryType;
  entryId: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  fileUrl: string;
  localFilePath: string | null;
  urlType: LogbookAttachmentUrlType;
  uploadStatus: LogbookAttachmentUploadStatus;
}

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
  customVitalTypeId?: string | null;
  isCustom?: boolean;
  attachments?: LogbookAttachmentItem[];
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
  {
    key: 'FALL',
    get label() {
      return t('logbook:incidentTypes.fall');
    },
  },
  {
    key: 'BEHAVIORAL_CHANGE',
    get label() {
      return t('logbook:incidentTypes.behavioralChange');
    },
  },
  {
    key: 'MEDICAL_SITUATION',
    get label() {
      return t('logbook:incidentTypes.medicalSituation');
    },
  },
  {
    key: 'OTHER',
    get label() {
      return t('logbook:incidentTypes.other');
    },
  },
];

export interface IncidentSeverityDef {
  key: IncidentSeverityKey;
  label: string;
}

export const INCIDENT_SEVERITIES: IncidentSeverityDef[] = [
  {
    key: 'LOW',
    get label() {
      return t('logbook:severities.low');
    },
  },
  {
    key: 'MEDIUM',
    get label() {
      return t('logbook:severities.medium');
    },
  },
  {
    key: 'HIGH',
    get label() {
      return t('logbook:severities.high');
    },
  },
  {
    key: 'CRITICAL',
    get label() {
      return t('logbook:severities.critical');
    },
  },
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
  attachments?: LogbookAttachmentItem[];
}
