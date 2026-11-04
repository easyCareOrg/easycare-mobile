import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';

let cachedOnline = true;

function evaluateOnline(state: Pick<NetInfoState, 'isConnected' | 'isInternetReachable'>): boolean {
  return Boolean(state.isConnected && state.isInternetReachable !== false);
}

try {
  NetInfo.addEventListener((state) => {
    cachedOnline = evaluateOnline(state);
  });
} catch {
  // NetInfo native listener may be unavailable in non-RN test environments.
}

/** Synchronous last-known connectivity status for background workers. */
export function isOnline(): boolean {
  return cachedOnline;
}

/**
 * Evaluates active connectivity at call time.
 * Uses `isConnected && isInternetReachable !== false` so initial `null` reachability
 * probes or LAN/corporate firewalls do not trigger false offline positives.
 */
export async function checkIsOnline(): Promise<boolean> {
  try {
    const state = await NetInfo.fetch();
    cachedOnline = evaluateOnline(state);
    return cachedOnline;
  } catch {
    return false;
  }
}
