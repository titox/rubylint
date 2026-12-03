import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Test the shipped renderPlatformResults with stubbed card renderer.
const html = readFileSync(join(process.cwd(), 'ui-enhanced.html'), 'utf8');
const fn = html.match(/function renderPlatformResults\(pg\) \{[\s\S]*?\n    \}\n/);
const make = (selected: string[]) => new Function('selectedPlatforms', 'PLATFORM_TITLES', 'renderPlatformCard',
  `${fn ? fn[0] : 'throw new Error("renderPlatformResults not found")'}; return renderPlatformResults;`)(
  selected, { hig: 'iOS', m3: 'Android', web: 'Web' }, (r: unknown, t: string) => (r ? `[${t}]` : ''));

const pg = { hig: {}, m3: {}, web: {} };

test('shows only the ticked platforms, in picker order', () => {
  assert.match(make(['hig', 'web'])(pg), /\[iOS\]\[Web\]/);
  assert.doesNotMatch(make(['web'])(pg), /iOS|Android/);
});

test('nothing ticked or no data renders nothing', () => {
  assert.equal(make([])(pg), '');
  assert.equal(make(['web'])(null), '');
});

test('old cached analysis without web shows nothing for Web', () => {
  assert.equal(make(['web'])({ hig: {}, m3: {} }), '');
});
