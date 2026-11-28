import { useEffect } from 'react';

import { setOnDuty } from '../../../store/slices/uiSlice';
import { useAppDispatch } from '../../../store/hooks';
import { fetchDutyStatus } from '../infrastructure/duty-api';
import {
  startDutyForegroundService,
  stopDutyForegroundService,
} from '../infrastructure/notifee-duty-service';

/** Rehydrate On Duty UI + FGS from server after app launch. */
export function useDutyBootstrap() {
  const dispatch = useAppDispatch();

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const status = await fetchDutyStatus();
        if (cancelled) return;
        dispatch(setOnDuty(status.onDuty));
        if (status.onDuty) {
          await startDutyForegroundService();
        } else {
          await stopDutyForegroundService();
        }
      } catch {
        // Offline / unauthorized — leave local state as-is.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [dispatch]);
}
