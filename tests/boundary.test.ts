// Studio M1: the editor must not import wrapper code. `npm run boundary` is
// the same check; this test keeps it inside `npm test`.
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

describe('editor boundary', () => {
  it('[SM1-050] no editor file imports a wrapper folder (the baseline is empty)', () => {
    const out = execFileSync(
      process.execPath,
      ['scripts/assert-editor-boundary.mjs', '--strict'],
      { encoding: 'utf8' },
    );
    expect(out).toMatch(/editor-boundary: 0 import\(s\)/);
  });
});
