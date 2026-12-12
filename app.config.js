// app.json holds the configuration. This only adds the iOS "time-sensitive
// notifications" right (the alarm backup then gets through Sleep Focus) to EAS
// builds: Apple gives it to paid developer accounts only, so a local build
// signed with a free account would fail with it. Set in eas.json.
module.exports = ({ config }) =>
  process.env.TIME_SENSITIVE === '1'
    ? { ...config, ios: { ...config.ios, entitlements: { ...config.ios?.entitlements, 'com.apple.developer.usernotifications.time-sensitive': true } } }
    : config;
