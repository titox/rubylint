import { test } from 'node:test';
import assert from 'node:assert/strict';
import { consistencyEngine } from '../../src/core/consistency-engine';

// Finding 2: batch analysis uses the deterministic prompt; it must ask for AI platform rows too
test('deterministic (batch) prompt includes the platform guideline section', () => {
  const ctx: any = { name: 'Button', type: 'COMPONENT', hierarchy: [], frameStructure: {}, detectedStyles: {}, additionalContext: {} };
  const prompt = consistencyEngine.createDeterministicPrompt(ctx);
  assert.match(prompt, /"platformGuidelines"/);
  assert.match(prompt, /hig\.ai\.hierarchy/);
});
