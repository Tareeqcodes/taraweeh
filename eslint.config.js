// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'ios/*', 'android/*', 'supabase/functions/*', '.expo/*', 'docs/*', 'Home A*/**', 'scripts/compare-tilawa/**'],  // design exports dropped in the repo root
  },
]);
