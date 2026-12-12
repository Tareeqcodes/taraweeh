/**
 * Makes onnxruntime-react-native build on Expo SDK 58 (Gradle 9, React Native 0.88)
 * Runs on every `npm install` via the postinstall script, so it
 * also applies on EAS Build. Safe to run more than once.
 *
 * - Gradle 9 removed org.gradle.util.VersionNumber, which the library uses to
 *   check for React Native < 0.71. We are on 0.8x, so compare the minor
 *   version it already computes instead.
 * - `buildDir` is deprecated in Gradle 9; use layout.buildDirectory.
 * - The native ORT library is "latest.integration" upstream, which can pull a
 *   newer native library than the JS package was written for. Pin it to the
 *   package's own version.
 */
const fs = require('fs');
const path = require('path');

let pkgDir;
try {
  pkgDir = path.dirname(require.resolve('onnxruntime-react-native/package.json'));
} catch {
  process.exit(0); // not installed, nothing to patch
}

/*
 * Android: the package ships a leftover unimodule.json, so Expo takes it for an
 * Expo module and leaves it out of React Native autolinking. It isn't one, so
 * nothing registers it: the app builds, then closes the moment the speech
 * engine is imported. Removing the file is the upstream fix:
 * https://github.com/microsoft/onnxruntime/issues/29004 (PR 29005).
 */
const unimodule = path.join(pkgDir, 'unimodule.json');
if (fs.existsSync(unimodule)) {
  fs.unlinkSync(unimodule);
  console.log('[patch-onnxruntime] removed unimodule.json so Android links the speech engine');
}

const file = path.join(pkgDir, 'android', 'build.gradle');
if (!fs.existsSync(file)) process.exit(0);

const version = require(path.join(pkgDir, 'package.json')).version;
let src = fs.readFileSync(file, 'utf8');
const before = src;

src = src.replace(
  /VersionNumber\.parse\(REACT_NATIVE_VERSION\)\s*<\s*VersionNumber\.parse\("0\.71"\)/,
  'REACT_NATIVE_MINOR_VERSION < 71',
);
src = src.replace(/into "\$buildDir\/\$file\.name"/, 'into "${layout.buildDirectory.get().asFile}/$file.name"');
src = src.replace(
  /(com\.microsoft\.onnxruntime:onnxruntime-android(?:-qnn)?):latest\.integration@aar/g,
  `$1:${version}@aar`,
);

if (src.includes('VersionNumber')) {
  console.warn('[patch-onnxruntime] VersionNumber still present: the upstream file changed, check this patch.');
}
if (src !== before) {
  fs.writeFileSync(file, src);
  console.log(`[patch-onnxruntime] patched ${path.relative(process.cwd(), file)} (ORT ${version})`);
}

/*
 * iOS: React Native 0.88 no longer declares RCTCxxBridge, so the cast in
 * OnnxruntimeModule.mm fails to compile. Both the legacy bridge and the
 * bridgeless RCTBridgeProxy implement `- (void *)runtime`, so call it through a
 * small protocol instead.
 *
 * No respondsToSelector: check: RCTBridgeProxy is an NSProxy that forwards
 * selectors it does not implement to a handler that only logs, so that check
 * would wrongly report NO. The call sits inside the existing @try.
 */
const mm = path.join(pkgDir, 'ios', 'OnnxruntimeModule.mm');
if (fs.existsSync(mm)) {
  let m = fs.readFileSync(mm, 'utf8');
  const mBefore = m;
  if (!m.includes('@protocol ORTJSIRuntimeProvider')) m = m.replace(
    '@implementation OnnxruntimeModule',
    '@protocol ORTJSIRuntimeProvider\n- (void *)runtime;\n@end\n\n@implementation OnnxruntimeModule',
  );
  m = m.replace(
    /RCTCxxBridge\* cxxBridge = \(RCTCxxBridge\*\)_bridge;\s*if \(cxxBridge == nil\) \{\s*return @false;\s*\}\s*auto jsiRuntime = \(facebook::jsi::Runtime\*\)cxxBridge\.runtime;/,
    'if (_bridge == nil) {\n' +
      '      return @false;\n' +
      '    }\n\n' +
      '    auto jsiRuntime = (facebook::jsi::Runtime*)[(id<ORTJSIRuntimeProvider>)_bridge runtime];',
  );
  // Upgrade copies patched by the earlier version of this script.
  m = m.replace(
    'if (_bridge == nil || ![_bridge respondsToSelector:@selector(runtime)]) {',
    'if (_bridge == nil) {',
  );
  if (m.includes('RCTCxxBridge*')) {
    console.warn('[patch-onnxruntime] RCTCxxBridge still present in OnnxruntimeModule.mm: upstream changed, check this patch.');
  }
  if (m !== mBefore) {
    fs.writeFileSync(mm, m);
    console.log('[patch-onnxruntime] patched ios/OnnxruntimeModule.mm for React Native 0.88');
  }
}

/*
 * Both platforms: the Env holds a jsi::WeakObject. Destroying it after the JS
 * runtime has been torn down (app reload, module dealloc/invalidate, or a
 * second install replacing it) dereferences a dead runtime and crashes
 * (EXC_BAD_ACCESS in jsi::Pointer::~Pointer from -[OnnxruntimeModule dealloc]).
 * Leak the old Env instead: a few bytes per reload, never a crash.
 */
const LEAK = 'if (env) { (void)new std::shared_ptr<onnxruntimejsi::Env>(std::move(env)); }';
for (const rel of ['ios/OnnxruntimeModule.mm', 'android/src/main/cpp/cpp-adapter.cpp']) {
  const f = path.join(pkgDir, rel);
  if (!fs.existsSync(f)) continue;
  let c = fs.readFileSync(f, 'utf8');
  const cBefore = c;
  if (!c.includes(LEAK)) {
    // Block comment, not //: on Android the call sits on one line before the closing brace.
    c = c.replace(/\benv\.reset\(\);/g, `${LEAK} /* patched: see scripts/patch-onnxruntime.js */`);
    c = c.replace(/(\n([ \t]*))env = onnxruntimejsi::install\(/, `$1${LEAK}$1env = onnxruntimejsi::install(`);
  }
  // Repair copies patched by the first version of this step, whose // comment swallowed a brace.
  c = c.replace(/ \/\/ patched: see scripts\/patch-onnxruntime\.js/g, ' /* patched: see scripts/patch-onnxruntime.js */');
  if (/\benv\.reset\(\)/.test(c)) console.warn(`[patch-onnxruntime] env.reset() still present in ${rel}: check this patch.`);
  if (c !== cBefore) {
    fs.writeFileSync(f, c);
    console.log(`[patch-onnxruntime] patched ${rel}: never destroy the ORT Env after the JS runtime is gone`);
  }
}
