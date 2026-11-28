const {
  AndroidConfig,
  withAndroidManifest,
} = require('expo/config-plugins');

/**
 * GPS streaming is deferred (cost hold). Keep a lightweight FGS for the On Duty
 * notification without FOREGROUND_SERVICE_LOCATION until Task 63 is approved.
 */
const PERMISSIONS = [
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_DATA_SYNC',
  'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
  'android.permission.POST_NOTIFICATIONS',
];

function withNotifeeDutyForeground(config) {
  return withAndroidManifest(config, (config) => {
    for (const permission of PERMISSIONS) {
      AndroidConfig.Permissions.ensurePermission(config.modResults, permission);
    }

    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(config.modResults);
    const services = application.service ?? [];
    const notifeeService = services.find(
      (service) =>
        service.$?.['android:name'] === 'app.notifee.core.ForegroundService',
    );

    if (notifeeService) {
      notifeeService.$['android:foregroundServiceType'] = 'dataSync';
    }

    return config;
  });
}

module.exports = withNotifeeDutyForeground;
