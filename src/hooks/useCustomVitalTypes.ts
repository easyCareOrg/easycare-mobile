import { useEffect, useMemo, useState } from 'react';
import type { CustomVitalType } from '@/database/models/CustomVitalType';
import { observeCustomVitalTypes } from '@/database/repositories/customVitalTypes';

type LoadedCustomVitals = {
  elderlyId: string;
  records: CustomVitalType[];
};

/**
 * Observes `custom_vital_types` for the active elderly person, returning a sorted list
 * without flashing stale records when switching between elderly profiles.
 */
export function useCustomVitalTypes(elderlyId: string | null) {
  const [loaded, setLoaded] = useState<LoadedCustomVitals | null>(null);

  useEffect(() => {
    if (!elderlyId) {
      return undefined;
    }
    const subscription = observeCustomVitalTypes(elderlyId).subscribe({
      next: (records) => {
        setLoaded({ elderlyId, records: [...records] });
      },
      error: (err) => {
        console.warn('[customVitals] Error observing custom_vital_types:', err);
        setLoaded({ elderlyId, records: [] });
      },
    });
    return () => subscription.unsubscribe();
  }, [elderlyId]);

  const customVitalTypes = useMemo(() => {
    if (!elderlyId || loaded?.elderlyId !== elderlyId) {
      return [];
    }
    return [...loaded.records].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
    );
  }, [elderlyId, loaded]);

  return {
    customVitalTypes,
    isLoading: elderlyId !== null && (loaded === null || loaded.elderlyId !== elderlyId),
  };
}
