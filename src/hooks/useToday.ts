import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { todayIso } from '@/domain/recurrence';

export type UseTodayOptions = {
  /**
   * Stable civil-day calculator (e.g. Europe/Madrid). Invoked in the state
   * initializer and again on foreground / day checks — never during render.
   */
  computeCivilDay?: (epochMs: number) => string;
};

/**
 * Today's local civil date ("yyyy-MM-dd") and a counter that increases every time
 * the app comes back to the foreground. Optional `computeCivilDay` exposes a
 * second calendar label (e.g. Madrid) kept in sync with the same lifecycle.
 */
export function useToday(options?: UseTodayOptions): {
  today: string;
  civilDay: string;
  openCount: number;
} {
  const computeCivilDay = options?.computeCivilDay;
  const [state, setState] = useState(() => {
    const now = Date.now();
    const today = todayIso();
    return {
      today,
      civilDay: computeCivilDay ? computeCivilDay(now) : today,
      openCount: 0,
    };
  });

  useEffect(() => {
    const refresh = () => {
      const now = Date.now();
      const today = todayIso();
      setState((current) => ({
        today,
        civilDay: computeCivilDay ? computeCivilDay(now) : today,
        openCount: current.openCount + 1,
      }));
    };
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') {
        refresh();
      }
    });
    return () => subscription.remove();
  }, [computeCivilDay]);

  return state;
}
