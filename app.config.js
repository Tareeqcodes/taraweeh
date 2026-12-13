// app.json holds the configuration. This adds what depends on where it's built:
//
//  - iOS, with a paid Apple developer account (EAS builds; TIME_SENSITIVE in
//    eas.json): notifications that get through Sleep Focus, and notifications
//    from circles. A local build signed with a free account would fail with them.
//  - Android: Firebase's google-services.json, once it's in this folder.
//    Without it the app works, but can't receive notifications from circles.
/* global __dirname */
const fs = require('fs');

const FIREBASE = './google-services.json';

module.exports = ({ config }) => {
  const out = { ...config, android: { ...config.android, ...(fs.existsSync(`${__dirname}/google-services.json`) && { googleServicesFile: FIREBASE }) } };
  if (process.env.TIME_SENSITIVE !== '1') return out;
  return {
    ...out,
    ios: { ...out.ios, entitlements: { ...out.ios?.entitlements, 'com.apple.developer.usernotifications.time-sensitive': true } },
    plugins: out.plugins.map((p) => (Array.isArray(p) && p[0] === 'expo-notifications' ? [p[0], { ...p[1], enableRemoteNotifications: true }] : p)),
  };
};
