import { useEffect } from 'react';

import { flushOfflineMutationQueue } from './offline-mutations';
import { subscribeToNetworkRestore } from '../infrastructure/network';

/**
 * On mount and whenever connectivity returns, replay the MMKV offline queue FIFO.
 */
export function useOfflineQueueSync(): void {
  useEffect(() => {
    void flushOfflineMutationQueue();
    const unsubscribe = subscribeToNetworkRestore(() => {
      void flushOfflineMutationQueue();
    });
    return unsubscribe;
  }, []);
}
