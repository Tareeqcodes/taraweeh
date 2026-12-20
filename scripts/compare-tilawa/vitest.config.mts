import { defineConfig } from 'vitest/config';

// Root is the app, so the test imports the app's own engine and packages; only this folder's test runs.
export default defineConfig({
  root: new URL('../..', import.meta.url).pathname,
  server: { fs: { strict: false } },
  resolve: { alias: { 'onnxruntime-react-native': new URL('./ort-node-shim.mjs', import.meta.url).pathname } },
  // @tilawa/core/react-native imports onnxruntime-react-native: run it through Vite so the alias above applies.
  test: { server: { deps: { inline: ['@tilawa/core'] } }, include: ['scripts/compare-tilawa/*.test.ts'], testTimeout: 60 * 60 * 1000, env: { TILAWA_TELEMETRY: '0' } },
});
