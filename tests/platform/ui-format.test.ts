import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Pull the real function out of the UI file so we test what ships.
const html = readFileSync(join(process.cwd(), 'ui-enhanced.html'), 'utf8');
const src = html.match(/function formatPlatformScore\(score\) \{[\s\S]*?\n    \}\n/);
const formatPlatformScore = src
  ? (new Function(`${src[0]}; return formatPlatformScore;`)() as (s: { passed: number; total: number }) => string)
  : () => { throw new Error('formatPlatformScore not found in ui-enhanced.html'); };

test('formatPlatformScore keeps half points and rounds percent', () => {
  assert.equal(formatPlatformScore({ passed: 9.5, total: 12 }), '9.5/12 (79%)');
});

test('formatPlatformScore shows a dash when nothing applies', () => {
  assert.equal(formatPlatformScore({ passed: 0, total: 0 }), '—');
});

test('formatPlatformScore full marks', () => {
  assert.equal(formatPlatformScore({ passed: 12, total: 12 }), '12/12 (100%)');
});
