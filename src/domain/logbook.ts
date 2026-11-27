import type {
  IncidentItem,
  LogbookCategoryTab,
  TurnoverItem,
  VitalSignItem,
  VitalSignTypeKey,
} from '@/components/screens/logbook/types';

export type LogbookFeedEntry =
  | { kind: 'vital_sign'; id: string; timestamp: number; data: VitalSignItem }
  | { kind: 'incident'; id: string; timestamp: number; data: IncidentItem }
  | { kind: 'turnover'; id: string; timestamp: number; data: TurnoverItem };

export type LogbookWeekDay = {
  id: string;
  weekdayLabel: string;
  dayNumber: number;
  date: Date;
  highlighted: boolean;
  hasSoftHighlight: boolean;
  selected: boolean;
  disabled: boolean;
};

const WEEKDAYS_MON_FIRST = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;
const WEEKDAYS_SUN_FIRST = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] as const;
const MONTHS_SHORT_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
] as const;

/**
 * Figma-aligned labels for vital sign cards and filter chips in Bitácora.
 * Kept separate from `VITAL_SIGN_TYPES` labels so existing emergency-card and
 * weekly-report contracts/tests remain unchanged.
 */
export const VITAL_SIGN_FIGMA_LABELS: Record<VitalSignTypeKey, string> = {
  BLOOD_PRESSURE: 'Presión arterial',
  OXYGEN_SATURATION: 'Saturación O₂',
  HEART_RATE: 'Frecuencia cardíaca',
  GLUCOSE: 'Glucosa',
  TEMPERATURE: 'Temperatura',
};

export function getVitalSignDisplayLabel(type: VitalSignTypeKey, fallback?: string): string {
  return VITAL_SIGN_FIGMA_LABELS[type] ?? fallback ?? type;
}

export function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isSameLocalCalendarDay(d1?: Date | null, d2?: Date | null): boolean {
  if (!d1 || !d2) return false;
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
}

/**
 * Compact centered date pill label matching Figma `< Hoy >`.
 */
export function formatLogbookDatePillLabel(selectedDate: Date, referenceToday: Date): string {
  if (isSameLocalCalendarDay(selectedDate, referenceToday)) {
    return 'Hoy';
  }

  const yesterday = new Date(
    referenceToday.getFullYear(),
    referenceToday.getMonth(),
    referenceToday.getDate() - 1,
  );
  if (isSameLocalCalendarDay(selectedDate, yesterday)) {
    return 'Ayer';
  }

  const weekday = WEEKDAYS_SUN_FIRST[selectedDate.getDay()] ?? '';
  const month = MONTHS_SHORT_ES[selectedDate.getMonth()] ?? '';
  const sameYear = selectedDate.getFullYear() === referenceToday.getFullYear();
  if (sameYear) {
    return `${weekday} ${selectedDate.getDate()} ${month}`;
  }
  return `${selectedDate.getDate()} ${month} ${selectedDate.getFullYear()}`;
}

/**
 * Formats value + unit matching Figma (`37.5ºC`, `97%`, `110/70 mmHg`, `74 lpm`).
 */
export function formatVitalValueWithUnit(valueDisplay: string, unit: string): string {
  const trimmedUnit = unit.trim();
  if (!trimmedUnit) {
    return valueDisplay;
  }
  if (trimmedUnit.startsWith('º') || trimmedUnit.startsWith('°') || trimmedUnit === '%') {
    return `${valueDisplay}${trimmedUnit}`;
  }
  return `${valueDisplay} ${trimmedUnit}`;
}

/**
 * Formats card author + time footer matching Figma (`Carlos 9:00`).
 */
export function formatLogbookEntryMeta(userName: string, time: string): string {
  const trimmedUser = userName.trim();
  const trimmedTime = time.trim();
  if (trimmedUser && trimmedTime) {
    return `${trimmedUser} ${trimmedTime}`;
  }
  return trimmedUser || trimmedTime;
}

/**
 * True when a prescription with civil ISO `startDate` / optional `endDate` is active on `isoDate`.
 */
export function isPrescriptionActiveOnIsoDate(
  startDate: string,
  endDate: string | null | undefined,
  isoDate: string,
): boolean {
  if (!startDate || isoDate < startDate) {
    return false;
  }
  if (endDate && isoDate > endDate) {
    return false;
  }
  return true;
}

/**
 * Builds the 7 days (Mon–Sun) of the current week for `WeekStripCard` ("Esta semana"):
 * - `highlighted`: day has at least one medical visit (`Citas médicas` legend).
 * - `hasSoftHighlight`: day has active medication (`Medicación` legend).
 * - `selected`: matches the currently selected logbook day.
 * - `disabled`: strictly after `referenceToday` (future days have no logbook history).
 */
export function buildLogbookWeekStripDays(
  referenceToday: Date,
  selectedDate: Date,
  visitDateKeys: ReadonlySet<string>,
  medicationDateKeys: ReadonlySet<string>,
): LogbookWeekDay[] {
  const todayStart = new Date(
    referenceToday.getFullYear(),
    referenceToday.getMonth(),
    referenceToday.getDate(),
  );
  const mondayOffset = (todayStart.getDay() + 6) % 7;
  const monday = new Date(
    todayStart.getFullYear(),
    todayStart.getMonth(),
    todayStart.getDate() - mondayOffset,
  );
  const todayKey = toLocalDateKey(todayStart);
  const selectedKey = toLocalDateKey(selectedDate);

  return WEEKDAYS_MON_FIRST.map((weekdayLabel, index) => {
    const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index);
    const id = toLocalDateKey(date);
    return {
      id,
      weekdayLabel,
      dayNumber: date.getDate(),
      date,
      highlighted: visitDateKeys.has(id),
      hasSoftHighlight: medicationDateKeys.has(id),
      selected: id === selectedKey,
      disabled: id > todayKey,
    };
  });
}

/**
 * Builds the chronologically sorted (newest first) logbook feed for the active tab.
 * Vital type filter chips apply exclusively when `activeTab === 'VITALS'`.
 */
export function buildLogbookFeed(params: {
  activeTab: LogbookCategoryTab;
  dayVitalSigns: readonly VitalSignItem[];
  dayIncidents: readonly IncidentItem[];
  dayTurnovers: readonly TurnoverItem[];
  selectedVitalTypes: readonly VitalSignTypeKey[];
}): LogbookFeedEntry[] {
  const { activeTab, dayVitalSigns, dayIncidents, dayTurnovers, selectedVitalTypes } = params;
  const list: LogbookFeedEntry[] = [];

  if (activeTab === 'ALL' || activeTab === 'VITALS') {
    const vitals =
      activeTab === 'VITALS' && selectedVitalTypes.length > 0
        ? dayVitalSigns.filter((item) => selectedVitalTypes.includes(item.type))
        : dayVitalSigns;

    for (const item of vitals) {
      list.push({
        kind: 'vital_sign',
        id: `vital-${item.id}`,
        timestamp: item.measuredAt ? item.measuredAt.getTime() : 0,
        data: item,
      });
    }
  }

  if (activeTab === 'ALL' || activeTab === 'INCIDENTS') {
    for (const item of dayIncidents) {
      list.push({
        kind: 'incident',
        id: `incident-${item.id}`,
        timestamp: item.occurredAt ? item.occurredAt.getTime() : 0,
        data: item,
      });
    }
  }

  if (activeTab === 'ALL' || activeTab === 'TURNOVERS') {
    for (const item of dayTurnovers) {
      list.push({
        kind: 'turnover',
        id: `turnover-${item.id}`,
        timestamp: item.recordedAt ? item.recordedAt.getTime() : 0,
        data: item,
      });
    }
  }

  return list.sort((a, b) => b.timestamp - a.timestamp);
}
