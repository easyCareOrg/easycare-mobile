import { useEffect, useMemo, useState } from 'react';
import { Q } from '@nozbe/watermelondb';
import { useTranslation } from 'react-i18next';
import { VITAL_SIGN_TYPES, type VitalSignTypeKey } from '@/components/screens/logbook/types';
import { database } from '@/database';
import type { VitalSign } from '@/database/models';
import { selectLatestVitalSignsByType } from '@/domain/caregiverHome';
import { formatVitalUnit, formatVitalValueWithUnit } from '@/domain/logbook';
import { getDateBcp47Tag } from '@/i18n/dateLocale';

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

function formatVitalTime(date: Date, language: string): string {
  try {
    return new Intl.DateTimeFormat(getDateBcp47Tag(language), {
      timeZone: 'Europe/Madrid',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }
}

function mapVitalRecord(record: VitalSign, language: string): LatestVitalSignCardItem {
  const typeDef = VITAL_SIGN_TYPES.find((item) => item.key === record.type);
  const isDual = typeDef?.isDual ?? false;
  const valueDisplay =
    isDual && record.valueSecondary != null
      ? `${record.valuePrimary}/${record.valueSecondary}`
      : `${record.valuePrimary}`;
  const unit = formatVitalUnit(record.unit || typeDef?.unit || '');
  const measuredAt = record.measuredAt ? new Date(record.measuredAt) : new Date();

  return {
    id: record.id,
    elderlyId: record.elderlyId,
    type: (record.type as VitalSignTypeKey) || 'BLOOD_PRESSURE',
    label: typeDef?.label ?? record.type,
    valueDisplay,
    unit,
    formattedValue: formatVitalValueWithUnit(valueDisplay, unit),
    time: formatVitalTime(measuredAt, language),
    measuredAt,
  };
}

/**
 * Observes WatermelonDB `vital_signs` for the active elderly person and returns
 * the latest measurement per vital sign type, sorted newest first.
 */
export function useLatestVitalSigns(elderlyId: string | null) {
  const { i18n } = useTranslation();
  const language = i18n.language;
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
    return latestRecords.map((record) => mapVitalRecord(record, language));
  }, [elderlyId, loaded, language]);

  return {
    items,
    isLoading: Boolean(elderlyId && loaded?.elderlyId !== elderlyId),
  };
}
