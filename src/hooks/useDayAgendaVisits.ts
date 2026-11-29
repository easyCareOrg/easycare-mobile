import { useEffect, useMemo, useState } from 'react';
import { Q } from '@nozbe/watermelondb';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthContext';
import { database } from '@/database';
import type { Visit } from '@/database/models';
import { onDatabaseSynced } from '@/database/sync';
import { loadTableLastSyncedAt } from '@/database/tableSyncMeta';

/** Columns the elderly agenda reads; operational fields stay out of this projection. */
const AGENDA_VISIT_COLUMNS = [
  'visit_date',
  'start_time',
  'title',
  'professional',
  'updated_at',
] as const;

type Loaded = { key: string; records: Visit[] };
type KeyedError = { key: string };
type KeyedMeta = { key: string; lastSyncedAt: number | null };

export type DayAgendaVisitsQueryState =
  'idle' | 'loading' | 'never_downloaded' | 'downloading' | 'ready' | 'empty' | 'error';

export type DayAgendaVisitsState = {
  date: string;
  visits: Visit[];
  isLoading: boolean;
  error: string | null;
  /** null = never downloaded for this account/ficha (availability unknown). */
  lastSyncedAt: number | null;
  hasElderly: boolean;
  queryState: DayAgendaVisitsQueryState;
  retry: () => void;
};

/** Read-only day agenda for one authenticated elderly ficha from the official visits table. */
export function useDayAgendaVisits(
  date: string,
  elderlyId: string | null | undefined,
): DayAgendaVisitsState {
  const { t } = useTranslation('shifts');
  const { user } = useAuth();
  const userId = user?.userId ?? null;
  const resolvedElderlyId = elderlyId ?? null;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<KeyedError | null>(null);
  const [meta, setMeta] = useState<KeyedMeta | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const scopeKey = userId && resolvedElderlyId ? `${userId}|${resolvedElderlyId}` : null;
  const loadKey =
    !userId || !resolvedElderlyId || !date
      ? null
      : `${userId}|${resolvedElderlyId}|${date}|visits|${retryToken}`;

  useEffect(() => {
    if (!userId || !resolvedElderlyId || scopeKey === null) {
      return undefined;
    }
    let cancelled = false;
    const refreshMeta = () => {
      void loadTableLastSyncedAt('visits', userId, resolvedElderlyId).then((value) => {
        if (cancelled) {
          return;
        }
        setMeta({ key: scopeKey, lastSyncedAt: value });
      });
    };
    refreshMeta();
    const stop = onDatabaseSynced(() => {
      refreshMeta();
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, [userId, resolvedElderlyId, scopeKey, retryToken]);

  useEffect(() => {
    if (loadKey === null || resolvedElderlyId === null) {
      return undefined;
    }
    const subscription = database
      .get<Visit>('visits')
      .query(Q.where('elderly_id', resolvedElderlyId), Q.where('visit_date', date))
      .observeWithColumns([...AGENDA_VISIT_COLUMNS])
      .subscribe(
        (records) => setLoaded({ key: loadKey, records }),
        () => setError({ key: loadKey }),
      );
    return () => subscription.unsubscribe();
  }, [loadKey, resolvedElderlyId, date]);

  const current = loadKey !== null && loaded?.key === loadKey ? loaded : null;
  const currentError =
    loadKey !== null && error?.key === loadKey ? t('visits.errors.loadFailed') : null;
  const hasElderly = resolvedElderlyId !== null;
  const scopedLastSyncedAt = scopeKey !== null && meta?.key === scopeKey ? meta.lastSyncedAt : null;

  const visits = useMemo(() => {
    if (!hasElderly) {
      return [];
    }
    return [...(current?.records ?? [])].sort((a, b) => {
      const time = a.startTime.localeCompare(b.startTime);
      return time === 0 ? a.title.localeCompare(b.title) : time;
    });
  }, [current, hasElderly]);

  const isLoading = Boolean(userId) && hasElderly && current === null;
  let queryState: DayAgendaVisitsQueryState = 'idle';
  if (!hasElderly) {
    queryState = 'idle';
  } else if (currentError) {
    queryState = 'error';
  } else if (isLoading) {
    queryState = scopedLastSyncedAt == null ? 'downloading' : 'loading';
  } else if (scopedLastSyncedAt == null) {
    queryState = 'never_downloaded';
  } else if (visits.length === 0) {
    queryState = 'empty';
  } else {
    queryState = 'ready';
  }

  return {
    date,
    visits: hasElderly ? visits : [],
    isLoading,
    error: hasElderly ? currentError : null,
    lastSyncedAt: scopedLastSyncedAt,
    hasElderly,
    queryState,
    retry: () => setRetryToken((value) => value + 1),
  };
}
