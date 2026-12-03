import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AI_RULES, parsePlatformAI, platformPromptSection } from '../../src/core/platform/ai';

test('AI_RULES has 4 web rules and the prompt asks for them', () => {
  assert.deepEqual(AI_RULES.web.map(r => r.ruleId), ['web.ai.structure', 'web.ai.link-vs-button', 'web.ai.responsive', 'web.ai.color-only']);
  const p = platformPromptSection();
  assert.match(p, /"web":/);
  assert.match(p, /web\.ai\.color-only/);
});

test('parsePlatformAI returns web rows and ignores other platforms ids', () => {
  const out = parsePlatformAI({ web: [
    { ruleId: 'web.ai.structure', status: 'warning', suggestion: 'No heading' },
    { ruleId: 'hig.ai.hierarchy', status: 'pass' },
  ] });
  assert.equal(out.web.length, 1);
  assert.equal(out.web[0].source, 'ai');
  assert.deepEqual(parsePlatformAI(undefined), { hig: [], m3: [], web: [] });
});
