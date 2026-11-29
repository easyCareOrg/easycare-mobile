import { useEffect, useMemo, useState } from 'react';
import { Q } from '@nozbe/watermelondb';
import { VITAL_SIGN_TYPES, type VitalSignTypeKey } from '@/components/screens/logbook/types';
import { database } from '@/database';
import type { VitalSign } from '@/database/models';
import { selectLatestVitalSignsByType } from '@/domain/caregiverHome';

export type LatestVitalSignCardItem = {
  id: string;
  elderlyId: string;
  type: VitalSignTypeKey;
  label: string;
  valueDisplay: string;
  unit: string;
  formattedValue: string;
  time: string;
  measuredAt: Date;
};

function formatVitalTime(date: Date): string {
  try {
    return new Intl.DateTimeFormat('es-ES', {
      timeZone: 'Europe/Madrid',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }
}

function formatVitalValueWithUnit(valueDisplay: string, unit: string): string {
  const trimmedUnit = unit.trim();
  if (!trimmedUnit) {
    return valueDisplay;
  }
  if (trimmedUnit.startsWith('º') || trimmedUnit.startsWith('°') || trimmedUnit === '%') {
    return `${valueDisplay}${trimmedUnit}`;
  }
  return `${valueDisplay} ${trimmedUnit}`;
}

function mapVitalRecord(record: VitalSign): LatestVitalSignCardItem {
  const typeDef = VITAL_SIGN_TYPES.find((item) => item.key === record.type);
  const isDual = typeDef?.isDual ?? false;
  const valueDisplay =
    isDual && record.valueSecondary != null
      ? `${record.valuePrimary}/${record.valueSecondary}`
      : `${record.valuePrimary}`;
  const unit = record.unit || typeDef?.unit || '';
  const measuredAt = record.measuredAt ? new Date(record.measuredAt) : new Date();

  return {
    id: record.id,
    elderlyId: record.elderlyId,
    type: (record.type as VitalSignTypeKey) || 'BLOOD_PRESSURE',
    label: typeDef?.label ?? record.type,
    valueDisplay,
    unit,
    formattedValue: formatVitalValueWithUnit(valueDisplay, unit),
    time: formatVitalTime(measuredAt),
    measuredAt,
  };
}

/**
 * Observes WatermelonDB `vital_signs` for the active elderly person and returns
 * the latest measurement per vital sign type, sorted newest first.
 */
export function useLatestVitalSigns(elderlyId: string | null) {
  const [loaded, setLoaded] = useState<{
    elderlyId: string;
    records: VitalSign[];
  } | null>(null);

  useEffect(() => {
    if (!elderlyId) {
      return undefined;
    }
    const subscription = database
      .get<VitalSign>('vital_signs')
      .query(Q.where('elderly_id', elderlyId), Q.sortBy('measured_at', Q.desc))
      .observeWithColumns(['type', 'value_primary', 'value_secondary', 'unit', 'measured_at'])
      .subscribe({
        next: (records) => {
          setLoaded({ elderlyId, records });
        },
        error: (err) => {
          console.warn('[home] Error observing vital signs:', err);
          setLoaded({ elderlyId, records: [] });
        },
      });
    return () => subscription.unsubscribe();
  }, [elderlyId]);

  const items = useMemo<LatestVitalSignCardItem[]>(() => {
    if (!elderlyId || loaded?.elderlyId !== elderlyId) {
      return [];
    }
    const latestRecords = selectLatestVitalSignsByType(elderlyId, loaded.records);
    return latestRecords.map(mapVitalRecord);
  }, [elderlyId, loaded]);

  return {
    items,
    isLoading: Boolean(elderlyId && loaded?.elderlyId !== elderlyId),
  };
}
