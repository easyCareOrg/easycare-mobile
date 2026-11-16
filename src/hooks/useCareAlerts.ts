import { useEffect, useMemo, useState } from 'react';
import { Q } from '@nozbe/watermelondb';
import { database } from '@/database';
import type { AlertReadState, CareAlert } from '@/database/models';
import { useElderlyScopeKey, idsFromScopeKey } from './useElderlyIds';

export type CareAlertListItem = {
  alert: CareAlert;
  isRead: boolean;
};

type Loaded<T> = { key: string; records: T[] };

export function useCareAlerts() {
  const scopeKey = useElderlyScopeKey();
  const elderlyIds = useMemo(() => idsFromScopeKey(scopeKey), [scopeKey]);
  const loadKey = elderlyIds.length === 0 ? null : elderlyIds.join(',');
  const [alerts, setAlerts] = useState<Loaded<CareAlert> | null>(null);
  const [readStates, setReadStates] = useState<AlertReadState[]>([]);

  useEffect(() => {
    if (loadKey === null) {
      return undefined;
    }
    const ids = loadKey.split(',');
    const subscription = database
      .get<CareAlert>('care_alerts')
      .query(Q.where('elderly_id', Q.oneOf(ids)), Q.sortBy('event_at', Q.desc))
      .observe()
      .subscribe((rows) => {
        setAlerts({ key: loadKey, records: rows });
      });
    return () => subscription.unsubscribe();
  }, [loadKey]);

  useEffect(() => {
    const subscription = database
      .get<AlertReadState>('alert_read_states')
      .query()
      .observe()
      .subscribe(setReadStates);
    return () => subscription.unsubscribe();
  }, []);

  const items = useMemo<CareAlertListItem[]>(() => {
    const currentAlerts = loadKey !== null && alerts?.key === loadKey ? alerts.records : [];
    // Missing row (or is_read !== true) => unread. Marking unread deletes the row.
    const readAlertIds = new Set(
      readStates.filter((row) => row.isRead === true).map((row) => row.alertId),
    );
    return currentAlerts.map((alert) => ({
      alert,
      isRead: readAlertIds.has(alert.id),
    }));
  }, [alerts, loadKey, readStates]);

  return {
    items,
    isLoading: loadKey !== null && alerts?.key !== loadKey,
    hasScope: elderlyIds.length > 0,
  };
}
