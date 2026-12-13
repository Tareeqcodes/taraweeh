/**
 * Stops a build that would come out without one of the native parts prayer
 * needs. A library left out of autolinking still compiles fine, and the app
 * then closes when that part is first used (it happened with the speech engine
 * on Android). Runs on EAS after install, and in the test suite.
 */
/* global __dirname */
const { execFileSync } = require('child_process');
const path = require('path');

const root = path.join(__dirname, '..');
const cli = path.join(path.dirname(require.resolve('expo-modules-autolinking/package.json', { paths: [root, path.dirname(require.resolve('expo/package.json', { paths: [root] }))] })), 'bin', 'expo-modules-autolinking.js');

const run = (command, platform) =>
  JSON.parse(execFileSync(process.execPath, [cli, command, '--platform', platform, '--json'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));

/** React Native libraries, then Expo modules. */
const REACT_NATIVE = ['onnxruntime-react-native', '@react-native-async-storage/async-storage', 'react-native-svg'];
const EXPO = ['@siteed/audio-studio', 'expo-audio', 'expo-file-system', 'expo-network', 'expo-secure-store', 'react-native-alarm-scheduler', 'expo-notifications'];

const missing = [];
for (const platform of ['android', 'ios']) {
  const rn = run('react-native-config', platform).dependencies;
  for (const name of REACT_NATIVE) {
    const linked = rn[name]?.platforms?.[platform];
    // On Android it must also be registered with the app, not only compiled.
    if (!linked || (platform === 'android' && !linked.packageInstance)) missing.push(`${name} (${platform})`);
  }
  const expo = new Set(run('resolve', platform).modules.map((m) => m.packageName));
  for (const name of EXPO) if (!expo.has(name)) missing.push(`${name} (${platform})`);
}

if (missing.length) {
  console.error(`[check-linking] Not linked into the app: ${missing.join(', ')}`);
  process.exit(1);
}
console.log('[check-linking] all native parts are linked on Android and iOS');
