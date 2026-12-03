import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { providerIds, providers } from '../../src/api/providers';

const manifest = JSON.parse(readFileSync('manifest.json', 'utf8'));
const ui = readFileSync('ui-enhanced.html', 'utf8');

test('Anthropic is the only AI provider', () => {
  assert.deepEqual(providerIds, ['anthropic']);
  assert.deepEqual(Object.keys(providers), ['anthropic']);
});

test('manifest only allows Anthropic and the design-systems knowledge service', () => {
  assert.deepEqual(manifest.networkAccess.allowedDomains, [
    'https://api.anthropic.com',
    'https://design-systems-mcp.southleft-llc.workers.dev',
  ]);
  assert.doesNotMatch(manifest.networkAccess.reasoning, /OpenAI|Azure|OpenRouter|Langdock|Google|fonts/i);
});

test('UI loads nothing from Google and offers no other providers', () => {
  assert.doesNotMatch(ui, /fonts\.googleapis|fonts\.gstatic/);
  assert.doesNotMatch(ui, /<option value="(openai|google|openrouter)"/);
  assert.doesNotMatch(ui, /openrouter\.ai|api\.openai\.com|aistudio\.google|platform\.openai/);
});

test('Fira Sans is embedded (400, 500, 600) as woff2 data', () => {
  for (const w of ['400', '500', '600']) {
    assert.match(ui, new RegExp(`font-weight: ${w};[^}]*src: url\\(data:font/woff2;base64,d09GMg`), w);
  }
});
