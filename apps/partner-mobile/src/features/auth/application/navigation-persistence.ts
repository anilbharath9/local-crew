import type { NavigationState } from '@react-navigation/native';

import { deletePersistedKey, getPersistedString, setPersistedString } from '../../../shared/storage/mmkv';

const NAV_STATE_KEY = 'localcrew.partner.navigationState';

/** Persist React Navigation state so it survives forced re-login after refresh failure (Req 55.3). */
export function persistNavigationState(state: NavigationState | undefined): void {
  if (!state) {
    deletePersistedKey(NAV_STATE_KEY);
    return;
  }
  setPersistedString(NAV_STATE_KEY, JSON.stringify(state));
}

export function readPersistedNavigationState(): NavigationState | undefined {
  const raw = getPersistedString(NAV_STATE_KEY);
  if (!raw) {
    return undefined;
  }
  try {
    return JSON.parse(raw) as NavigationState;
  } catch {
    deletePersistedKey(NAV_STATE_KEY);
    return undefined;
  }
}
