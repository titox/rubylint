import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { formatVariableValue, fontWeightLabel } from '../../src/utils/figma-helpers';
import { analyzeTokensConsistently } from '../../src/core/token-analyzer';

const html = readFileSync(join(process.cwd(), 'ui-enhanced.html'), 'utf8');
const grab = (name: string) => {
  const m = html.match(new RegExp(`function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}\\n`));
  if (!m) throw new Error(`${name} not found`);
  return m[0];
};
const empty = () => ({ colors: [], spacing: [], typography: [], effects: [], borders: [] } as any);

// ---------------------------------------------------------------------------
// 1. Units
// ---------------------------------------------------------------------------
test('1. borders get px: radius, focus ring width and per-side border width', () => {
  assert.deepEqual(formatVariableValue(999, 'topLeftRadius'), { value: '999px', unit: 'px' });
  assert.deepEqual(formatVariableValue(2, 'strokeWeight'), { value: '2px', unit: 'px' });
  assert.deepEqual(formatVariableValue(1, 'strokeTopWeight'), { value: '1px', unit: 'px' });
});

test('1. opacity is a percentage with the CSS decimal kept apart', () => {
  assert.deepEqual(formatVariableValue(0.4, 'opacity'), { value: '40%', unit: '%', valueCss: 0.4 });
  assert.deepEqual(formatVariableValue(40, 'opacity'), { value: '40%', unit: '%', valueCss: 0.4 });
  assert.match(grab('generateAIPrompt'), /`- \\`\$\{t\.name\}\\`: \$\{t\.valueCss\} \(\$\{tokenValueText\(t\)\}\)/); // "0.4 (40%)"
});

test('1. every token has a unit, hard-coded ones included', () => {
  assert.equal(formatVariableValue({ r: 1, g: 0, b: 0 }, 'fills')!.unit, 'hex');
  const tokens = empty();
  tokens.borders.push({ name: 'hard-coded-stroke-weight-2', value: '2px', type: 'stroke-weight', isToken: false, source: 'hard-coded' });
  tokens.colors.push({ name: 'hard-coded-color', value: '#123456', type: 'fill', isToken: false, source: 'hard-coded' });
  tokens.spacing.push({ name: 'space/200', value: '16px', unit: 'px', type: 'paddingTop-variable', isToken: true, source: 'figma-variable' });
  tokens.typography.push({ name: 'Body', value: 'Body', type: 'text-style', isToken: true, source: 'figma-style' });
  const r: any = analyzeTokensConsistently(tokens);
  assert.equal(r.borders[0].unit, 'px');
  assert.equal(r.colors[0].unit, 'hex');
  assert.equal(r.spacing[0].unit, 'px');
  assert.equal(r.typography[0].unit, '');
});

// ---------------------------------------------------------------------------
// 2. Font weight
// ---------------------------------------------------------------------------
test('2. font weight names show their number', () => {
  assert.equal(fontWeightLabel('Medium'), 'Medium (500)');
  assert.equal(fontWeightLabel('SemiBold'), 'SemiBold (600)');
  assert.equal(fontWeightLabel('Semi Bold'), 'Semi Bold (600)');
  assert.equal(fontWeightLabel('ExtraLight'), 'ExtraLight (200)');
  assert.equal(fontWeightLabel('Black'), 'Black (900)');
  assert.equal(fontWeightLabel('Bold Italic'), 'Bold Italic (700)');
  assert.equal(fontWeightLabel('Condensed'), 'Condensed');
  assert.deepEqual(formatVariableValue('Regular', 'fontStyle'), { value: 'Regular (400)', unit: '' });
  assert.deepEqual(formatVariableValue('Fira Sans', 'fontFamily'), { value: 'Fira Sans', unit: '' });
});

// ---------------------------------------------------------------------------
// 3. Suggestions
// ---------------------------------------------------------------------------
test('3. real tokens have no suggestion; loose values get one for their kind', () => {
  const tokens = empty();
  tokens.effects.push(
    { name: 'opacity/disabled', value: '40%', type: 'opacity-variable', isToken: true, source: 'figma-variable', suggestion: 'old' },
    { name: 'hard-coded-opacity', value: '40%', type: 'opacity', isToken: false, source: 'hard-coded' },
    { name: 'hard-coded-shadow', value: '0 2px 4px', type: 'drop-shadow', isToken: false, source: 'hard-coded' },
  );
  tokens.borders.push(
    { name: 'hard-coded-stroke-weight-1', value: '1px', type: 'stroke-weight', isToken: false, source: 'hard-coded', context: { nodeName: 'border' } },
    { name: 'hard-coded-stroke-weight-2', value: '2px', type: 'stroke-weight', isToken: false, source: 'hard-coded', context: { nodeName: 'focus-ring' } },
    { name: 'hard-coded-corner-radius-8', value: '8px', type: 'corner-radius', isToken: false, source: 'hard-coded' },
  );
  const r: any = analyzeTokensConsistently(tokens);
  assert.equal('suggestion' in r.effects[0], false);
  assert.match(r.effects[1].suggestion, /opacity token/);
  assert.match(r.effects[2].suggestion, /shadow token/);
  assert.match(r.borders[0].suggestion, /border width token/);
  assert.match(r.borders[1].suggestion, /focus ring width token/);
  assert.match(r.borders[2].suggestion, /radius token/);
});

// ---------------------------------------------------------------------------
// 4 + 5b. JSON export: no empty strings, two named scores
// ---------------------------------------------------------------------------
const buildJson = (env: any) => new Function('env', `
  let currentAdoption = null;
  let { savedFigmaFileLink, lastFileKey, lastAnalyzedNodeId, currentMetadata, currentAuditScore, currentAnalysisData, currentAuditResults, currentNamingIssues, currentExistingDescription, currentAiNote } = env;
  ${grab('extractFigmaFileKey')}${grab('buildFigmaNodeUrl')}${grab('figmaNodeLink')}${grab('withoutEmptyStrings')}${grab('buildJsonExport')}
  return buildJsonExport();`)(env);
const env = {
  currentMetadata: {
    component: 'button/solid', description: 'A button.', usage: '', props: [{ name: 'Style', description: '' }],
    mcpReadiness: { score: 72, strengths: ['Has properties'], gaps: [], implementationNotes: '' },
  },
  currentAuditScore: 85, currentAnalysisData: null, currentAuditResults: {}, currentNamingIssues: [], currentExistingDescription: '', currentAiNote: '',
};

test('4. JSON leaves out usage, implementationNotes and any empty string', () => {
  const json = buildJson(env);
  assert.equal('usage' in json.metadata, false);
  assert.equal('implementationNotes' in json.metadata.mcpReadiness, false);
  assert.equal('description' in json.metadata.props[0], false);
  assert.doesNotMatch(JSON.stringify(json), /""/);
});

test('5b. JSON names the two scores apart and README explains both', () => {
  const json = buildJson(env);
  assert.equal(json.readinessScore, 85);
  assert.equal(json.mcpScore, 72);
  assert.equal('score' in json, false);
  assert.equal('score' in json.metadata.mcpReadiness, false);
  const readme = readFileSync(join(process.cwd(), 'README.md'), 'utf8');
  assert.match(readme, /## Scores[\s\S]*`readinessScore`[\s\S]*`mcpScore`/);
});

// ---------------------------------------------------------------------------
// 5a. No fixed filler in AI Interpretation
// ---------------------------------------------------------------------------
test('5a. the fixed phrases are gone, so empty gaps hide "Where AI Gets Confused"', () => {
  const analyzer = readFileSync(join(process.cwd(), 'src/core/component-analyzer.ts'), 'utf8');
  assert.doesNotMatch(analyzer, /Well-structured component - consider minor enhancements|Component is well-configured - ready for code generation/);
  // both renderers only print the section when there are gaps
  assert.match(html, /mcpReadiness\.gaps && metadata\.mcpReadiness\.gaps\.length > 0\) \{\n\s+content \+= `\*\*Where AI Gets Confused/);
  assert.match(html, /mcpData\.gaps && mcpData\.gaps\.length > 0\) \{\n\s+html \+= '<div class="mb-md">';\n\s+html \+= '<h4[^']*>Where AI Gets Confused/);
});
