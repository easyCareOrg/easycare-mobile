import { useCallback, useEffect, useState } from 'react';
import { getHealth, isApiError } from '@/api';
import { env } from '@/config/env';

export type ConnectionState = 'idle' | 'checking' | 'online' | 'offline';

export type ApiHealthState = {
  status: ConnectionState;
  message: string;
  apiUrl: string;
  lastCheckedAt: Date | null;
  check: () => Promise<void>;
};

export function useApiHealth(options?: { autoCheck?: boolean }): ApiHealthState {
  const autoCheck = options?.autoCheck ?? true;
  const [status, setStatus] = useState<ConnectionState>('idle');
  const [message, setMessage] = useState('Sin comprobar');
  const [lastCheckedAt, setLastCheckedAt] = useState<Date | null>(null);

  const check = useCallback(async () => {
    setStatus('checking');
    setMessage('Comprobando conexión…');

    try {
      const health = await getHealth();
      const online = health.status === 'UP';

      setStatus(online ? 'online' : 'offline');
      setMessage(online ? 'Backend conectado' : `Backend respondió: ${health.status}`);
    } catch (error) {
      setStatus('offline');
      setMessage(isApiError(error) ? error.message : 'Error desconocido al conectar');
    } finally {
      setLastCheckedAt(new Date());
    }
  }, []);

  useEffect(() => {
    if (!autoCheck) {
      return;
    }

    // Defer so setState inside `check` is not synchronous with the effect body
    // (react-hooks/set-state-in-effect + React Compiler).
    const timeoutId = setTimeout(() => {
      void check();
    }, 0);

    return () => clearTimeout(timeoutId);
  }, [autoCheck, check]);

  return {
    status,
    message,
    apiUrl: env.apiUrl,
    lastCheckedAt,
    check,
  };
}
