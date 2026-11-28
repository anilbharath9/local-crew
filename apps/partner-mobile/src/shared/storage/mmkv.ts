import { MMKV } from 'react-native-mmkv';

/** Persistent local state store (Req 55.3). Used for navigation restore, offline queue, UI prefs. */
export const appStorage = new MMKV({
  id: 'localcrew-partner-app',
});

export function setPersistedString(key: string, value: string): void {
  appStorage.set(key, value);
}

export function getPersistedString(key: string): string | undefined {
  return appStorage.getString(key);
}

export function deletePersistedKey(key: string): void {
  appStorage.delete(key);
}
