import { Platform } from 'react-native';

import { getPersistedString, setPersistedString } from '../../../shared/storage/mmkv';

const DEVICE_FINGERPRINT_KEY = 'localcrew.customer.deviceFingerprint';

function createFingerprint(): string {
  const entropy = `${Date.now()}-${Math.random().toString(36).slice(2)}-${Platform.OS}`;
  return `customer_${entropy}`;
}

/** Stable device fingerprint persisted in MMKV for OTP verify / session binding. */
export function getOrCreateDeviceFingerprint(): string {
  const existing = getPersistedString(DEVICE_FINGERPRINT_KEY);
  if (existing) {
    return existing;
  }
  const created = createFingerprint();
  setPersistedString(DEVICE_FINGERPRINT_KEY, created);
  return created;
}

export function getDevicePlatform(): 'android' | 'ios' | 'web' {
  if (Platform.OS === 'ios') return 'ios';
  if (Platform.OS === 'android') return 'android';
  return 'web';
}
