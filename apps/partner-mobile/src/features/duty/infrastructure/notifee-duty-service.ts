import { Platform } from 'react-native';

import { GPS_STREAMING_ENABLED } from './duty-feature-flags';

const CHANNEL_ID = 'localcrew_partner_duty';
const NOTIFICATION_ID = 'localcrew-partner-on-duty';

type NotifeeModule = typeof import('@notifee/react-native');

let notifeeModule: NotifeeModule | null | undefined;
let foregroundRegistered = false;

async function loadNotifee(): Promise<NotifeeModule | null> {
  if (notifeeModule !== undefined) {
    return notifeeModule;
  }
  try {
    notifeeModule = await import('@notifee/react-native');
    return notifeeModule;
  } catch {
    notifeeModule = null;
    return null;
  }
}

function api(mod: NotifeeModule) {
  return mod.default;
}

async function ensureChannel(mod: NotifeeModule): Promise<void> {
  const { AndroidImportance } = mod;
  await api(mod).createChannel({
    id: CHANNEL_ID,
    name: 'On Duty',
    importance: AndroidImportance.DEFAULT,
    vibration: false,
  });
}

async function ensureForegroundService(mod: NotifeeModule): Promise<void> {
  if (foregroundRegistered) {
    return;
  }
  api(mod).registerForegroundService(() => {
    return new Promise(() => {
      /* intentionally unresolved until stopForegroundService */
    });
  });
  foregroundRegistered = true;
}

/** Persistent "Local Crew — On Duty" notification (Req 17.4). GPS FGS type deferred. */
export async function startDutyForegroundService(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return false;
  }

  const mod = await loadNotifee();
  if (!mod) {
    return false;
  }

  await ensureChannel(mod);
  await ensureForegroundService(mod);

  const { AndroidImportance, AndroidForegroundServiceType, AndroidVisibility } = mod;

  await api(mod).displayNotification({
    id: NOTIFICATION_ID,
    title: 'Local Crew — On Duty',
    body: GPS_STREAMING_ENABLED
      ? 'Location sharing is active while you are On Duty.'
      : 'You are On Duty and can receive new leads.',
    android: {
      channelId: CHANNEL_ID,
      asForegroundService: true,
      ongoing: true,
      pressAction: { id: 'default' },
      importance: AndroidImportance.DEFAULT,
      visibility: AndroidVisibility.PUBLIC,
      // GPS hold: do not use FOREGROUND_SERVICE_TYPE_LOCATION until Task 63 is approved.
      ...(GPS_STREAMING_ENABLED
        ? {
            foregroundServiceTypes: [
              AndroidForegroundServiceType.FOREGROUND_SERVICE_TYPE_LOCATION,
            ],
          }
        : {
            foregroundServiceTypes: [
              AndroidForegroundServiceType.FOREGROUND_SERVICE_TYPE_DATA_SYNC,
            ],
          }),
    },
  });

  return true;
}

export async function stopDutyForegroundService(): Promise<void> {
  const mod = await loadNotifee();
  if (!mod) {
    return;
  }
  try {
    await api(mod).stopForegroundService();
  } catch {
    // already stopped
  }
  try {
    await api(mod).cancelNotification(NOTIFICATION_ID);
  } catch {
    // ignore
  }
}
