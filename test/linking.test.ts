import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

describe('native parts', () => {
  // A library that isn't linked still builds, then the app closes when prayer begins.
  it('are all linked into the Android and iOS apps', () => {
    expect(execFileSync(process.execPath, ['scripts/check-linking.js'], { encoding: 'utf8' })).toContain('all native parts are linked');
  }, 60_000);
});
