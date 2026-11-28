import NetInfo from '@react-native-community/netinfo';

/** True when the device reports connectivity (Req 55.3 offline queue). */
export async function isNetworkOnline(): Promise<boolean> {
  const state = await NetInfo.fetch();
  if (state.isConnected === false) return false;
  // null isReachable means unknown — treat as online and let fetch fail into queue if needed
  if (state.isInternetReachable === false) return false;
  return true;
}

export function isLikelyNetworkError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes('network') ||
    msg.includes('failed to fetch') ||
    msg.includes('network request failed') ||
    msg.includes('offline') ||
    error.name === 'TypeError'
  );
}

export function subscribeToNetworkRestore(onOnline: () => void): () => void {
  return NetInfo.addEventListener((state) => {
    const online =
      state.isConnected !== false && state.isInternetReachable !== false;
    if (online) onOnline();
  });
}
