import { Linking, Platform } from 'react-native';

import { getPersistedString, setPersistedString } from '../../../shared/storage/mmkv';
import {
  hasPromptedOemBattery,
  markOemBatteryPrompted,
  openOemBatterySettings,
} from './oem-battery';
import { GPS_STREAMING_ENABLED } from './duty-feature-flags';

const FIRST_ON_DUTY_PERMS_KEY = 'localcrew.partner.dutyPermsRequested';

export type DutyPermissionResult = {
  foregroundGranted: boolean;
  backgroundGranted: boolean;
  batteryPromptOpened: boolean;
  oemPromptOpened: boolean;
};

/**
 * First On Duty prompts. Location / background GPS permissions are skipped while
 * GPS streaming is deferred (cost hold). Battery + OEM prompts remain for reliable On Duty notification.
 */
export async function requestOnDutyPermissions(): Promise<DutyPermissionResult> {
  // GPS hold: do not request ACCESS_FINE/BACKGROUND_LOCATION until streaming is re-enabled.
  const foregroundGranted = true;
  const backgroundGranted = false;

  if (GPS_STREAMING_ENABLED) {
    // Intentionally unused while held — Task 63 will restore expo-location requests here.
  }

  let batteryPromptOpened = false;
  if (Platform.OS === 'android') {
    try {
      await Linking.openURL(
        'intent:#Intent;action=android.settings.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS;end',
      );
      batteryPromptOpened = true;
    } catch {
      try {
        await Linking.openURL(
          'intent:#Intent;action=android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS;end',
        );
        batteryPromptOpened = true;
      } catch {
        batteryPromptOpened = false;
      }
    }
  }

  let oemPromptOpened = false;
  if (!hasPromptedOemBattery()) {
    const oem = await openOemBatterySettings();
    oemPromptOpened = oem.opened;
    markOemBatteryPrompted();
  }

  setPersistedString(FIRST_ON_DUTY_PERMS_KEY, '1');

  return {
    foregroundGranted,
    backgroundGranted,
    batteryPromptOpened,
    oemPromptOpened,
  };
}

export function hasRequestedOnDutyPermissions(): boolean {
  return getPersistedString(FIRST_ON_DUTY_PERMS_KEY) === '1';
}
