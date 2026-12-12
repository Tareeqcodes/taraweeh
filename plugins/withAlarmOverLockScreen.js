/**
 * Lets the tahajjud alarm screen appear over the lock screen on Android:
 * react-native-alarm-scheduler's `fullScreenTarget: 'app'` opens our own
 * activity, which only shows above the keyguard with these two attributes.
 * (iOS has no equivalent: AlarmKit owns the lock-screen alert there.)
 */
const { withAndroidManifest, AndroidConfig } = require('expo/config-plugins');

module.exports = function withAlarmOverLockScreen(config) {
  return withAndroidManifest(config, (cfg) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(cfg.modResults);
    activity.$['android:showWhenLocked'] = 'true';
    activity.$['android:turnScreenOn'] = 'true';
    return cfg;
  });
};
