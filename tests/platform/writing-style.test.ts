import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WRITING_STYLE } from '../../src/core/writing-style';
import { createEnhancedMetadataPrompt } from '../../src/api/claude';

test('writing style carries the humanise rules', () => {
  for (const rule of [/British English/, /short sentences/i, /em dash/i, /emoji/i, /delve/, /crucial/, /Not X, but Y/i, /groups of three/i]) {
    assert.match(WRITING_STYLE, rule);
  }
});

test('every AI prompt starts with the writing style', () => {
  const p = createEnhancedMetadataPrompt({ name: 'Button', type: 'COMPONENT', hierarchy: [], textContent: [], frameStructure: {}, detectedStyles: {}, detectedSlots: [], isComponentSet: false, potentialVariants: [], nestedLayers: [] } as any);
  assert.ok(p.startsWith(WRITING_STYLE));
  for (const f of ['src/core/component-analyzer.ts', 'src/ui/message-handler.ts', 'src/core/consistency-engine.ts']) {
    assert.match(readFileSync(f, 'utf8'), /return WRITING_STYLE \+ `/, f);
  }
});
