import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Figma global; variable lookups are swapped per test.
(globalThis as any).figma = {
  variables: { getVariableByIdAsync: async () => null, getVariableCollectionByIdAsync: async () => null },
  getStyleByIdAsync: async () => null,
  ui: { postMessage: () => {} },
};

const { resolveVariableDisplayValue, clearVariableLookupCache } = await import('../../src/utils/figma-helpers');
const { extractDesignTokensFromNode } = await import('../../src/core/token-analyzer');
const { runAIExtraction, buildMetadataProps, variantsFromDefinitions } = await import('../../src/core/component-analyzer');
const { createEnhancedMetadataPrompt } = await import('../../src/api/claude');

const html = readFileSync(join(process.cwd(), 'ui-enhanced.html'), 'utf8');
const grab = (name: string) => {
  const m = html.match(new RegExp(`function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}\\n`));
  if (!m) throw new Error(`${name} not found`);
  return m[0];
};

const alias = (id: string) => ({ type: 'VARIABLE_ALIAS', id });
function mockVariables(vars: Record<string, any>) {
  clearVariableLookupCache();
  (globalThis as any).figma.variables = {
    getVariableByIdAsync: async (id: string) => vars[id] ?? null,
    getVariableCollectionByIdAsync: async () => ({ defaultModeId: 'm1' }),
  };
}
const v = (name: string, value: any, resolvedType = 'FLOAT') => ({ name, variableCollectionId: 'c', resolvedType, valuesByMode: { m1: value } });

// ---------------------------------------------------------------------------
// 1. Token values are resolved, with units, never the name
// ---------------------------------------------------------------------------
test('1. FLOAT variables resolve through aliases (max 4) and get units', async () => {
  mockVariables({
    'button/padding-y': v('button/padding-y', alias('space/200')),
    'space/200': v('space/200', alias('base/16')),
    'base/16': v('base/16', 16),
    'opacity/disabled': v('opacity/disabled', 0.4),
    'font/family': v('font/family', 'Fira Sans', 'STRING'),
  });
  assert.equal(await resolveVariableDisplayValue('button/padding-y', 'paddingTop'), '16px');
  assert.equal(await resolveVariableDisplayValue('base/16', 'topLeftRadius'), '16px');
  assert.equal(await resolveVariableDisplayValue('base/16', 'strokeWeight'), '16px');
  assert.equal(await resolveVariableDisplayValue('opacity/disabled', 'opacity'), '40%');
  assert.equal(await resolveVariableDisplayValue('font/family', 'fontFamily'), 'Fira Sans');
  const pct: any = { letterSpacing: { unit: 'PERCENT', value: 2 }, lineHeight: { unit: 'AUTO' } };
  assert.equal(await resolveVariableDisplayValue('base/16', 'letterSpacing', pct), '16%');
  assert.equal(await resolveVariableDisplayValue('base/16', 'lineHeight', pct), '16');
});

test('1. loops, chains deeper than 4 and missing variables resolve to null, not the name', async () => {
  const vars: Record<string, any> = {
    loopA: v('loopA', alias('loopB')),
    loopB: v('loopB', alias('loopA')),
  };
  for (let i = 0; i < 5; i++) vars[`d${i}`] = v(`d${i}`, alias(`d${i + 1}`));
  vars.d5 = v('d5', 8);
  mockVariables(vars);
  assert.equal(await resolveVariableDisplayValue('loopA', 'paddingTop'), null);
  assert.equal(await resolveVariableDisplayValue('d0', 'paddingTop'), null); // 5 aliases
  assert.equal(await resolveVariableDisplayValue('d1', 'paddingTop'), '8px'); // 4 aliases
  assert.equal(await resolveVariableDisplayValue('nope', 'paddingTop'), null);
});

test('1. extracted spacing tokens carry the value, the name stays in name', async () => {
  mockVariables({ 'button/padding-y': v('button/padding-y', 12) });
  const frame: any = {
    id: '1:1', name: 'button', type: 'FRAME', visible: true, fills: [], strokes: [], effects: [],
    boundVariables: { paddingTop: alias('button/padding-y') }, children: [],
  };
  const result: any = await extractDesignTokensFromNode(frame);
  const t = result.spacing.find((x: any) => x.name === 'button/padding-y');
  assert.equal(t.value, '12px');
});

test('1. exports print the value, or "unresolved" instead of null or the name', () => {
  const tokenValueText = new Function(`${grab('tokenValueText')} return tokenValueText;`)();
  assert.equal(tokenValueText({ name: 'space/200', value: '16px' }), '16px');
  assert.equal(tokenValueText({ name: 'space/200', value: null }), 'unresolved');
  assert.equal(tokenValueText({ name: 'space/200', value: 'space/200' }), 'unresolved');
  // all four exports go through it (json carries the raw token objects)
  for (const fn of ['generateMarkdownDocumentation', 'generateAIPrompt', 'generateHandoffHtml', 'generateHandoffSpec']) {
    assert.match(grab(fn), /tokenValueText\(t\)/, fn);
  }
});

// ---------------------------------------------------------------------------
// 2. Component name is the node name
// ---------------------------------------------------------------------------
test('2. the prompt asks for the node name as-is', () => {
  const ctx: any = { name: 'button/solid', type: 'COMPONENT_SET', hierarchy: [], frameStructure: { width: 0, height: 0, layoutMode: 'NONE' }, detectedStyles: {}, detectedSlots: [] };
  const prompt = createEnhancedMetadataPrompt(ctx);
  assert.match(prompt, /"component": "button\/solid"/);
  assert.match(prompt, /Set "component" to the Figma node name exactly as given \(button\/solid\)/);
  assert.doesNotMatch(prompt, /Component name and purpose/);
  const analyzer = readFileSync(join(process.cwd(), 'src/core/component-analyzer.ts'), 'utf8');
  assert.match(analyzer, /component: context\.name \|\| filteredData\.component/);
});

// ---------------------------------------------------------------------------
// 3. Fallback metadata: real Figma data, and a visible reason when AI is missing
// ---------------------------------------------------------------------------
const KEY = 'sk-ant-api03-' + 'x'.repeat(40);
function mockFetch(body: any, ok = true, status = 200) {
  (globalThis as any).fetch = async () => ({ ok, status, json: async () => body, text: async () => JSON.stringify(body) });
}

test('3. a reply cut off at the token limit is reported, placeholders are dropped', async () => {
  mockFetch({ id: 'm', model: 'claude-sonnet-5', stop_reason: 'max_tokens', content: [{ type: 'text', text: '{"component": "button/solid", "description": "A button.", "props": [{"name": "Si' }] });
  const r = await runAIExtraction('anthropic', KEY, 'p', 'claude-sonnet-5');
  assert.equal(r.error, 'the AI response was cut off at the token limit');
  assert.deepEqual(r.data, { description: 'A button.' });
});

test('3. a failed request and missing platform opinions are reported', async () => {
  mockFetch({ error: { type: 'overloaded_error', message: 'Overloaded' } }, false, 529);
  const failed = await runAIExtraction('anthropic', KEY, 'p', 'claude-sonnet-5');
  assert.match(failed.error!, /^the AI request failed/);
  mockFetch({ id: 'm', model: 'claude-sonnet-5', stop_reason: 'end_turn', content: [{ type: 'text', text: '{"component": "x", "description": "y"}' }] });
  const noOpinions = await runAIExtraction('anthropic', KEY, 'p', 'claude-sonnet-5');
  assert.equal(noOpinions.error, 'the AI response had no platform opinions');
});

test('3. props use the real Figma type and default; variants come from the component set', () => {
  const defs: any = {
    Style: { type: 'VARIANT', defaultValue: 'Solid', variantOptions: ['Solid', 'Outline'] },
    State: { type: 'VARIANT', defaultValue: 'Enabled', variantOptions: ['Enabled', 'Hovered'] },
    'Show icon': { type: 'BOOLEAN', defaultValue: false },
    Label: { type: 'TEXT', defaultValue: 'Button' },
  };
  const actual = [
    { name: 'Style', values: ['Solid', 'Outline'], default: 'Solid' },
    { name: 'Show icon', values: ['true', 'false'], default: 'false' },
    { name: 'Label', values: ['Button'], default: 'Button' },
  ];
  const props = buildMetadataProps(actual, defs, [{ name: 'label', description: 'Text on the button' }, { name: 'Style', description: 'Controls Style' }]);
  assert.deepEqual(props.map(p => [p.name, p.type, p.default, p.description]), [
    ['Style', 'VARIANT', 'Solid', undefined],
    ['Show icon', 'BOOLEAN', 'false', undefined],
    ['Label', 'TEXT', 'Button', 'Text on the button'],
  ]);
  assert.deepEqual(variantsFromDefinitions(defs), { Style: ['Solid', 'Outline'], State: ['Enabled', 'Hovered'] });
});

test('3. exports say why AI opinions are missing', () => {
  const md = new Function('currentAiNote', `${grab('aiNoteText')}${grab('formatPlatformScore')}${grab('platformMarkdown')} return platformMarkdown;`)('the AI response was cut off at the token limit')(
    { score: 1, checks: [] }, 'Web');
  assert.match(md, /> AI opinions not available: the AI response was cut off at the token limit/);
  for (const fn of ['generateAIPrompt', 'generateHandoffHtml', 'generateHandoffSpec']) assert.match(grab(fn), /aiNoteText\(\)/, fn);
  assert.match(grab('buildJsonExport'), /aiOpinions: currentAiNote \?/);
  assert.equal((html.match(/JSON\.stringify\(buildJsonExport\(\), null, 2\)/g) || []).length, 2); // both JSON exports
});

// ---------------------------------------------------------------------------
// 4. AI prompt format
// ---------------------------------------------------------------------------
test('4. description is one paragraph per section', () => {
  const fn = new Function(`${grab('summarySections')}${grab('aiPromptDescription')} return aiPromptDescription;`)();
  const out = fn('A button. PURPOSE: Starts an action. BEHAVIOUR: Shows a ripple. USAGE: Primary actions.');
  assert.equal(out, '**Description:**\n\nA button.\n\n**Purpose:** Starts an action.\n\n**Behaviour:** Shows a ripple.\n\n**Usage:** Primary actions.\n\n');
});

test('4. WCAG 2.2, measured contrast ratio, Variants section and no filler', () => {
  const lowest = new Function(`${grab('lowestContrastRatio')} return lowestContrastRatio;`)();
  assert.equal(lowest([{ check: 'Color contrast', status: 'pass', suggestion: 'Lowest contrast ratio is 5.2:1, meets WCAG AA (4.5:1)' }]), '5.2');
  assert.equal(lowest([{ check: 'Color contrast', status: 'warning', suggestion: '1 text layer not measurable: "A" (background is an image). Check manually' }]), null);
  const gen = grab('generateAIPrompt');
  assert.match(gen, /WCAG 2\.2 AA/);
  assert.doesNotMatch(gen, /WCAG 2\.1/);
  assert.match(gen, /## Variants/);
  const analyzer = readFileSync(join(process.cwd(), 'src/core/component-analyzer.ts'), 'utf8');
  assert.doesNotMatch(analyzer, /General purpose component for design systems|well-structured for code generation with minor improvements needed|WCAG compliant contrast ratios'/);
});
