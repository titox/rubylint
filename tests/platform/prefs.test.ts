import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizePlatformPrefs, DEFAULT_PLATFORMS } from '../../src/core/platform/prefs';

test('default selection is Web only', () => {
  assert.deepEqual(DEFAULT_PLATFORMS, ['web']);
  assert.deepEqual(normalizePlatformPrefs(undefined), ['web']);
  assert.deepEqual(normalizePlatformPrefs('hig'), ['web']);
});

test('keeps valid ids in canonical order, drops junk and duplicates, allows empty', () => {
  assert.deepEqual(normalizePlatformPrefs(['web', 'hig', 'nope', 'hig']), ['hig', 'web']);
  assert.deepEqual(normalizePlatformPrefs([]), []);
});
