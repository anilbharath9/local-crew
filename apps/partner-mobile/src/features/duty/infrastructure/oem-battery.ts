import { Linking, Platform } from 'react-native';

import { getPersistedString, setPersistedString } from '../../../shared/storage/mmkv';

const OEM_PROMPTED_KEY = 'localcrew.partner.oemBatteryPrompted';

type OemKind = 'xiaomi' | 'vivo' | 'samsung' | 'other';

function detectOem(): OemKind {
  if (Platform.OS !== 'android') {
    return 'other';
  }
  const brand = String(
    (Platform.constants as { Brand?: string; Manufacturer?: string }).Brand ??
      (Platform.constants as { Manufacturer?: string }).Manufacturer ??
      '',
  ).toLowerCase();

  if (
    brand.includes('xiaomi') ||
    brand.includes('redmi') ||
    brand.includes('poco') ||
    brand.includes('mi ')
  ) {
    return 'xiaomi';
  }
  if (brand.includes('vivo') || brand.includes('iqoo')) {
    return 'vivo';
  }
  if (brand.includes('samsung')) {
    return 'samsung';
  }
  return 'other';
}

/** Deep-link to OEM-specific battery / auto-start settings for Indian-market devices (Req 17.5). */
export async function openOemBatterySettings(): Promise<{ oem: OemKind; opened: boolean }> {
  const oem = detectOem();
  if (Platform.OS !== 'android') {
    return { oem, opened: false };
  }

  const candidates: string[] = [];
  switch (oem) {
    case 'xiaomi':
      candidates.push(
        'intent:#Intent;component=com.miui.securitycenter/com.miui.permcenter.autostart.AutoStartManagementActivity;end',
        'intent:#Intent;component=com.miui.securitycenter/com.miui.powercenter.PowerSettings;end',
      );
      break;
    case 'vivo':
      candidates.push(
        'intent:#Intent;component=com.vivo.permissionmanager/.activity.BgStartUpManagerActivity;end',
        'intent:#Intent;component=com.iqoo.secure/.ui.phoneoptimize.BgStartUpManager;end',
        'intent:#Intent;component=com.vivo.abe/.activity.StartBgActivity;end',
      );
      break;
    case 'samsung':
      candidates.push(
        'intent:#Intent;action=com.samsung.android.sm.ACTION_BATTERY;end',
        'intent:#Intent;component=com.samsung.android.lool/com.samsung.android.sm.battery.ui.BatteryActivity;end',
        'intent:#Intent;action=android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS;end',
      );
      break;
    default:
      candidates.push('intent:#Intent;action=android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS;end');
      break;
  }

  for (const url of candidates) {
    try {
      const can = await Linking.canOpenURL(url);
      if (can) {
        await Linking.openURL(url);
        return { oem, opened: true };
      }
    } catch {
      // try next candidate
    }
  }

  try {
    await Linking.openSettings();
    return { oem, opened: true };
  } catch {
    return { oem, opened: false };
  }
}

export function hasPromptedOemBattery(): boolean {
  return getPersistedString(OEM_PROMPTED_KEY) === '1';
}

export function markOemBatteryPrompted(): void {
  setPersistedString(OEM_PROMPTED_KEY, '1');
}
