import { useCallback, useState } from 'react';

import { setOnDuty } from '../../../store/slices/uiSlice';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { DutyApiError, updateDuty } from '../infrastructure/duty-api';
import {
  hasRequestedOnDutyPermissions,
  requestOnDutyPermissions,
} from '../infrastructure/duty-permissions';
import {
  startDutyForegroundService,
  stopDutyForegroundService,
} from '../infrastructure/notifee-duty-service';

export function useDutyToggle() {
  const dispatch = useAppDispatch();
  const isOnDuty = useAppSelector((state) => state.ui.isOnDuty);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleDuty = useCallback(async () => {
    setError(null);
    setLoading(true);
    const next = !isOnDuty;

    try {
      if (next) {
        if (!hasRequestedOnDutyPermissions()) {
          await requestOnDutyPermissions();
        }

        const status = await updateDuty(true);
        await startDutyForegroundService();
        dispatch(setOnDuty(status.onDuty));
      } else {
        const status = await updateDuty(false);
        await stopDutyForegroundService();
        dispatch(setOnDuty(status.onDuty));
      }
    } catch (err) {
      const message =
        err instanceof DutyApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to update duty status';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [dispatch, isOnDuty]);

  return { isOnDuty, loading, error, toggleDuty };
}
