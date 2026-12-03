import test from 'node:test';
import assert from 'node:assert/strict';
import { extractDesignTokensFromNode } from '../../src/core/token-analyzer';

// Text-node variable bindings come back from Figma as arrays of {type, id}
// (verified on the button/solid label). They must all count as typography tokens.
const VARS: Record<string, string> = {
  'v-family': 'font/family/sans',
  'v-style': 'font/weight/semibold',
  'v-size': 'font/size/md',
  'v-line': 'font/line-height/md',
  'v-letter': 'font/letter-spacing/normal',
};

(globalThis as any).figma = {
  variables: {
    getVariableByIdAsync: async (id: string) => (VARS[id] ? { id, name: VARS[id] } : null),
  },
  getStyleByIdAsync: async () => null,
};

const alias = (id: string) => [{ type: 'VARIABLE_ALIAS', id }];

function labelNode(): any {
  return {
    id: '1:2',
    name: 'Label',
    type: 'TEXT',
    visible: true,
    fills: [],
    strokes: [],
    effects: [],
    characters: 'Button',
    boundVariables: {
      fontFamily: alias('v-family'),
      fontStyle: alias('v-style'),
      fontSize: alias('v-size'),
      lineHeight: alias('v-line'),
      letterSpacing: alias('v-letter'),
    },
  };
}

test('array-shaped text bindings are counted as typography tokens', async () => {
  const result: any = await extractDesignTokensFromNode(labelNode());
  const names = result.typography.filter((t: any) => t.source === 'figma-variable').map((t: any) => t.name).sort();
  assert.deepEqual(names, Object.values(VARS).sort());
});

test('a single-object binding still works', async () => {
  const node = labelNode();
  node.boundVariables = { fontSize: { type: 'VARIABLE_ALIAS', id: 'v-size' } };
  const result: any = await extractDesignTokensFromNode(node);
  assert.deepEqual(result.typography.map((t: any) => t.name), ['font/size/md']);
});
