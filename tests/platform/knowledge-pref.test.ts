import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeKnowledgePref, KNOWLEDGE_PREF_KEY } from '../../src/core/platform/prefs';
import ComponentConsistencyEngine from '../../src/core/consistency-engine';

test('design-system knowledge is off unless explicitly switched on', () => {
  assert.equal(KNOWLEDGE_PREF_KEY, 'rubylint-design-knowledge');
  assert.equal(normalizeKnowledgePref(undefined), false);
  assert.equal(normalizeKnowledgePref('yes'), false);
  assert.equal(normalizeKnowledgePref(true), true);
});

test('with knowledge off the engine makes no network calls', async () => {
  let calls = 0;
  const realFetch = (globalThis as any).fetch;
  (globalThis as any).fetch = async () => { calls++; throw new Error('should not be called'); };
  try {
    const engine = new ComponentConsistencyEngine({ enableMCPIntegration: true, mcpServerUrl: 'https://example.invalid/mcp' });
    engine.setKnowledgeEnabled(false);
    await engine.loadDesignSystemsKnowledge();
    assert.equal(calls, 0);
  } finally {
    (globalThis as any).fetch = realFetch;
  }
});

test('analysis and chat respect the setting', () => {
  const handler = readFileSync('src/ui/message-handler.ts', 'utf8');
  assert.match(handler, /\.\.\.options,[\s\S]{0,400}enableMCPEnhancement: knowledgeEnabled/);
  assert.match(handler, /async function queryDesignSystemsMCP[\s\S]{0,200}if \(!knowledgeEnabled\) return \{ sources: \[\] \};/);
  assert.match(readFileSync('src/core/consistency-engine.ts', 'utf8'), /export const consistencyEngine = new ComponentConsistencyEngine\(\{[\s\S]{0,80}enableMCPIntegration: false/);
});

test('Settings has an opt-in checkbox wired to the plugin', () => {
  const ui = readFileSync('ui-enhanced.html', 'utf8');
  assert.match(ui, /<input type="checkbox" id="design-knowledge-toggle"/);
  // Lives in the Configuration panel
  assert.ok(ui.slice(ui.indexOf('id="config-content"'), ui.indexOf('id="status-container"')).includes('design-knowledge-toggle'));
  assert.match(ui, /Southleft/);
  assert.match(ui, /sendMessageToPlugin\('get-knowledge-pref'/);
  assert.match(ui, /sendMessageToPlugin\('save-knowledge-pref', \{ enabled: /);
  assert.match(ui, /case 'knowledge-pref':/);
});

test('Chat is behind a feature flag and hidden by default', () => {
  const ui = readFileSync('ui-enhanced.html', 'utf8');
  assert.match(ui, /const FEATURES = \{ chat: false \};/);
  assert.match(ui, /if \(tabName === 'chat' && !FEATURES\.chat\) tabName = 'analyze';/);
});
