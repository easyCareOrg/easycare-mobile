import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { todayIso } from '@/domain/recurrence';

/**
 * Today's date ("yyyy-MM-dd") and a counter that increases every time the app
 * comes back to the foreground, so screens can regenerate the day's tasks
 * "on every opening" (including after midnight).
 */
export function useToday(): { today: string; openCount: number } {
  const [state, setState] = useState({ today: todayIso(), openCount: 0 });

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') {
        setState((current) => ({ today: todayIso(), openCount: current.openCount + 1 }));
      }
    });
    return () => subscription.remove();
  }, []);

  return state;
}
