import type { SyncSnapshot } from './SyncManager';

export type SyncBadgeKind =
  'connected' | 'offline' | 'unavailable' | 'pending' | 'syncing' | 'checking' | 'error';

export function getSyncPresentation(snapshot: SyncSnapshot) {
  const { connection, status, pendingCount, lastSyncedAt } = snapshot;
  let kind: SyncBadgeKind = 'checking';
  let label = 'Comprobando';
  if (status === 'error' && pendingCount === null) {
    kind = 'error';
    label = 'Revisar';
  } else if (connection === 'offline') {
    kind = 'offline';
    label = 'Sin conexión';
  } else if (connection === 'unavailable') {
    kind = 'unavailable';
    label = 'Sin servidor';
  } else if (status === 'error') {
    kind = 'error';
    label = 'Revisar';
  } else if (status === 'syncing' && connection === 'online') {
    kind = 'syncing';
    label = 'Sincronizando';
  } else if (
    connection === 'online' &&
    status === 'synced' &&
    pendingCount === 0 &&
    lastSyncedAt !== null
  ) {
    kind = 'connected';
    label = 'En línea';
  } else if (connection === 'online' && pendingCount !== null && pendingCount > 0) {
    kind = 'pending';
    label = `${pendingCount} ${pendingCount === 1 ? 'pendiente' : 'pendientes'}`;
  }

  const pendingLabel =
    pendingCount === null
      ? 'Comprobando datos locales'
      : pendingCount === 0
        ? 'Sin cambios locales pendientes'
        : `${pendingCount} ${pendingCount === 1 ? 'cambio pendiente' : 'cambios pendientes'}, guardado${pendingCount === 1 ? '' : 's'} en el dispositivo`;

  return {
    kind,
    label,
    pendingLabel,
    pendingCount,
    deviceLabel:
      connection === 'offline'
        ? 'Sin conexión'
        : connection === 'checking'
          ? 'Comprobando conexión'
          : 'Conectado a una red',
    serverLabel:
      connection === 'online'
        ? 'Disponible'
        : connection === 'unavailable'
          ? 'No disponible'
          : connection === 'offline'
            ? 'Sin comprobar: no hay red'
            : 'Comprobando disponibilidad',
    phaseLabel:
      status === 'error'
        ? 'Requiere revisión'
        : status === 'syncing'
          ? 'Sincronizando'
          : pendingCount !== null && pendingCount > 0
            ? 'Pendiente de sincronizar'
            : status === 'synced' && pendingCount === 0 && lastSyncedAt !== null
              ? 'Sincronizado'
              : 'En espera de confirmación',
  };
}
