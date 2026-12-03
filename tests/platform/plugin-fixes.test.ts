import test from 'node:test';
import assert from 'node:assert/strict';

// Minimal Figma global; individual tests replace the variable lookups they need.
(globalThis as any).figma = {
  variables: {
    getVariableByIdAsync: async () => null,
    getVariableCollectionByIdAsync: async () => null,
  },
  getStyleByIdAsync: async () => null,
  ui: { postMessage: () => {} },
};

const { extractActualComponentStates, textContrast, runAccessibilityChecks } = await import('../../src/core/component-analyzer');
const { detectDarkMode } = await import('../../src/core/platform/index');
const { contrastResult } = await import('../../src/core/platform/text-utils');
const { realTokenNames, realTokenPromptSection, createEnhancedMetadataPrompt, TOKEN_LIST_RULE, DESCRIPTION_RULE } = await import('../../src/api/claude');
const { AnthropicProvider } = await import('../../src/api/providers/anthropic');

// ---------------------------------------------------------------------------
// 1. Duplicate states
// ---------------------------------------------------------------------------
const STATES = ['enabled', 'hovered', 'pressed', 'focused', 'disabled'];

test('1. a State property is the only source of states (no "hover" from "hovered")', async () => {
  const set: any = {
    type: 'COMPONENT_SET',
    variantGroupProperties: { Type: { values: ['Solid'] }, State: { values: STATES } },
    children: STATES.map(s => ({ name: `Type=Solid, State=${s}` })),
  };
  assert.deepEqual(await extractActualComponentStates(set), STATES);
});

test('1. without a State property, variant names are matched by canonical state, once each', async () => {
  const set: any = {
    type: 'COMPONENT_SET',
    variantGroupProperties: { Look: { values: ['Hovered', 'Hover', 'Default'] } },
    children: [{ name: 'Look=Hovered' }, { name: 'Look=Hover' }, { name: 'Look=Default' }, { name: 'Look=Hoverboard' }],
  };
  assert.deepEqual(await extractActualComponentStates(set), ['Hovered', 'Default']);
});

// ---------------------------------------------------------------------------
// 2. Contrast with variable-bound fills
// ---------------------------------------------------------------------------
const bound = (r: number, g: number, b: number) => ({
  type: 'SOLID', visible: true, color: { r, g, b }, boundVariables: { color: { type: 'VARIABLE_ALIAS', id: 'v' } },
});
const label = (parentFills: any[]) => ({
  type: 'TEXT', name: 'Label', fills: [bound(1, 1, 1)],
  parent: { type: 'COMPONENT', fills: parentFills, parent: null },
});

test('2. variable-bound text and background fills are measured from paint.color', () => {
  const ratio = textContrast(label([bound(0, 0, 0)]) as any);
  assert.equal(typeof ratio, 'number');
  assert.equal(Math.round((ratio as number) * 10) / 10, 21);
});

test('2. image or gradient backgrounds are not measurable and say why', () => {
  assert.deepEqual(textContrast(label([{ type: 'IMAGE', visible: true }]) as any), { reason: 'background is an image' });
  assert.deepEqual(textContrast(label([{ type: 'GRADIENT_LINEAR', visible: true }]) as any), { reason: 'background is a gradient' });
  const r = contrastResult([{ nodeId: 't', name: 'Label', fontFamily: 'Fira Sans', fontStyle: 'Regular', fontSize: 14, characters: 'Go', textCase: 'ORIGINAL', contrast: null, contrastReason: 'background is a gradient' }], 24, 18.66);
  assert.equal(r.status, 'warning');
  assert.match(r.suggestion, /background is a gradient/);
});

function card(texts: any[]): any {
  const node: any = { type: 'FRAME', name: 'card', width: 200, height: 100, fills: [bound(0, 0, 0)], parent: null };
  texts.forEach(t => { t.parent = node; });
  node.findAll = (pred: (n: any) => boolean) => texts.filter(pred);
  return node;
}
const text = (name: string, fills: any[]) => ({ type: 'TEXT', name, fontSize: 16, fills });
const contrastCheck = (node: any) => runAccessibilityChecks(node, []).find((c: any) => c.check === 'Color contrast');

test('2b. the audit contrast check measures variable-bound fills', () => {
  const c = contrastCheck(card([text('Label', [bound(1, 1, 1)])]));
  assert.equal(c?.status, 'pass');
  assert.match(c!.suggestion, /21\.0:1/);
});

test('2b. unmeasurable layers turn a pass into a warning with the reason', () => {
  const c = contrastCheck(card([text('Label', [bound(1, 1, 1)]), text('Promo', [{ type: 'GRADIENT_LINEAR', visible: true }])]));
  assert.equal(c?.status, 'warning');
  assert.match(c!.suggestion, /Lowest contrast ratio is 21\.0:1/);
  assert.match(c!.suggestion, /1 text layer not measurable: "Promo" \(text fill is a gradient\)/);
});

test('2b. a contrast failure stays a failure when other layers are unmeasurable', () => {
  const c = contrastCheck(card([text('Faint', [bound(0.1, 0.1, 0.1)]), text('Promo', [{ type: 'IMAGE', visible: true }])]));
  assert.equal(c?.status, 'fail');
  assert.match(c!.suggestion, /"Faint" has 1\.\d:1 contrast[\s\S]*not measurable: "Promo" \(text fill is an image\)/);
});

// ---------------------------------------------------------------------------
// 3. Dark mode through variable aliases
// ---------------------------------------------------------------------------
function mockVariables(vars: Record<string, any>, collections: Record<string, string[]>) {
  (globalThis as any).figma.variables = {
    getVariableByIdAsync: async (id: string) => vars[id] ?? null,
    getVariableCollectionByIdAsync: async (id: string) => (collections[id] ? { modes: collections[id].map(name => ({ name })) } : null),
  };
}
const alias = (id: string) => ({ type: 'VARIABLE_ALIAS', id });
const node: any = { type: 'COMPONENT', name: 'button/solid' };

test('3. a one-mode collection aliasing semantics (Light/Dark) counts as dark mode', async () => {
  mockVariables({
    'btn/fill': { variableCollectionId: 'button', valuesByMode: { m1: alias('sem/primary') } },
    'sem/primary': { variableCollectionId: 'semantics', valuesByMode: { light: { r: 1, g: 0, b: 0 }, dark: { r: 0.5, g: 0, b: 0 } } },
  }, { button: ['Mode 1'], semantics: ['Light', 'Dark'] });
  assert.equal(await detectDarkMode(node, ['btn/fill']), true);
});

test('3. alias loops stop, and chains deeper than 4 levels are not followed', async () => {
  mockVariables({
    a: { variableCollectionId: 'c1', valuesByMode: { m: alias('b') } },
    b: { variableCollectionId: 'c1', valuesByMode: { m: alias('a') } },
  }, { c1: ['Mode 1'] });
  assert.equal(await detectDarkMode(node, ['a']), false);

  const vars: Record<string, any> = {};
  for (let i = 0; i < 5; i++) vars[`v${i}`] = { variableCollectionId: `c${i}`, valuesByMode: { m: alias(`v${i + 1}`) } };
  vars.v5 = { variableCollectionId: 'dark', valuesByMode: { m: 1 } };
  const cols: Record<string, string[]> = { dark: ['Light', 'Dark'] };
  for (let i = 0; i < 5; i++) cols[`c${i}`] = ['Mode 1'];
  mockVariables(vars, cols);
  assert.equal(await detectDarkMode(node, ['v0']), false); // dark is 5 levels away
  assert.equal(await detectDarkMode(node, ['v1']), true);  // dark is 4 levels away
});

// ---------------------------------------------------------------------------
// 4. AI token names come only from the real list
// ---------------------------------------------------------------------------
const tok = (name: string) => ({ name, value: name, type: 'x-variable', isToken: true, isActualToken: true, source: 'figma-variable' });
const realTokens: any = {
  colors: [tok('color/bg/primary'), tok('color/text/on-primary')],
  spacing: [tok('space/200')],
  typography: [tok('font/size/md')],
  effects: [tok('opacity/disabled')],
  borders: [tok('radius/pill')],
  summary: { totalTokens: 6, actualTokens: 6, hardCodedValues: 0, aiSuggestions: 0 },
};

test('4. metadata tokens are the real list by type: invented or misfiled names cannot appear', () => {
  assert.deepEqual(realTokenNames(realTokens), {
    colors: ['color/bg/primary', 'color/text/on-primary'],
    spacing: ['space/200'],
    typography: ['font/size/md'],
    effects: ['opacity/disabled'],
    borders: ['radius/pill'],
  });
});

test('4. the prompt lists the real tokens by type with the rules, and no invented examples', () => {
  const section = realTokenPromptSection(realTokens);
  assert.match(section, /- colors: color\/bg\/primary, color\/text\/on-primary/);
  assert.match(section, /- borders: radius\/pill/);
  const ctx: any = { name: 'button/solid', type: 'COMPONENT_SET', hierarchy: [], frameStructure: { width: 0, height: 0, layoutMode: 'NONE' }, detectedStyles: {}, detectedSlots: [] };
  const prompt = createEnhancedMetadataPrompt(ctx, realTokens);
  assert.ok(prompt.includes(TOKEN_LIST_RULE));
  assert.ok(prompt.includes(DESCRIPTION_RULE));
  assert.ok(prompt.includes('color/text/on-primary'));
  assert.doesNotMatch(prompt, /semantic-color-primary|spacing-md-16px|radius-md-8px/);
});

test('4. temperature 0 is sent only to models that accept it', () => {
  const p = new AnthropicProvider();
  const base = { prompt: 'x', maxTokens: 100, temperature: 0 };
  assert.equal(p.formatRequest({ ...base, model: 'claude-haiku-4-5' } as any).temperature, 0);
  assert.equal('temperature' in p.formatRequest({ ...base, model: 'claude-sonnet-5' } as any), false);
  assert.equal('temperature' in p.formatRequest({ ...base, model: 'claude-opus-5' } as any), false);
});
