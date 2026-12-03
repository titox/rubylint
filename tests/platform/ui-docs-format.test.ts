import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const html = readFileSync(join(process.cwd(), 'ui-enhanced.html'), 'utf8');
const grab = (name: string) => {
  const m = html.match(new RegExp(`function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}\\n`));
  if (!m) throw new Error(`${name} not found`);
  return m[0];
};
const ui = new Function(`${grab('summarySections')}${grab('summaryMarkdown')}${grab('escapeHtmlDoc')}${grab('htmlTable')}${grab('tokenValueText')}${grab('aiNoteText')}${grab('colourSwatch')}${grab('orderProperties')}
  return { summarySections, summaryMarkdown, htmlTable, colourSwatch, orderProperties };`)();

const text = 'A floating pair of actions. PURPOSE: Keeps two actions visible. BEHAVIOR: Hover tints the primary. COMPOSITION: Two buttons. USAGE: Use for a pair. CODE GENERATION NOTES: Render two <button> elements.';

test('summary splits into title-case sections', () => {
  assert.deepEqual(ui.summarySections(text).map((s: any) => s.title), ['', 'Purpose', 'Behaviour', 'Composition', 'Usage', 'Code Generation Notes']);
  assert.equal(ui.summarySections(text)[2].body, 'Hover tints the primary.');
  const md = ui.summaryMarkdown(text);
  assert.match(md, /^A floating pair of actions\.\n\n### Purpose\n\nKeeps two actions visible\.\n\n### Behaviour/);
  assert.equal(ui.summaryMarkdown('Plain text only.'), 'Plain text only.\n\n');
});

test('html table has thead, tbody rows and escapes nothing it is given', () => {
  const t = ui.htmlTable(['A', 'B'], [['<code>x</code>', '1'], ['y', '2']]);
  assert.match(t, /<table>\n<thead><tr><th>A<\/th><th>B<\/th><\/tr><\/thead>\n<tbody>\n<tr><td><code>x<\/code><\/td><td>1<\/td><\/tr>\n<tr><td>y<\/td><td>2<\/td><\/tr>\n<\/tbody>\n<\/table>/);
});

test('colour swatch only for real colour values', () => {
  assert.match(ui.colourSwatch('#e20024'), /class="swatch" style="background:#e20024"/);
  assert.match(ui.colourSwatch('rgba(0, 0, 0, 0.2)'), /background:rgba\(0, 0, 0, 0\.2\)/);
  assert.equal(ui.colourSwatch('space/sm'), '');
  assert.equal(ui.colourSwatch('red;}</style><script>'), '');
});

test('recurring properties (size, theme) go last', () => {
  const order = ui.orderProperties([{ name: 'Size' }, { name: 'label' }, { name: 'Theme' }, { name: 'state' }]).map((p: any) => p.name);
  assert.deepEqual(order, ['label', 'state', 'Size', 'Theme']);
});

import { auditInteractiveItem } from '../../src/core/states/expected';
const buildHtml = (env: any) => new Function('env', `
  let currentAdoption = null;
  let { savedFigmaFileLink, lastFileKey, lastAnalyzedNodeId, currentAiNote, currentAnalysisData, currentAuditResults, currentAuditScore, lastPlatformGuidelines, selectedPlatforms, PLATFORM_TITLES } = env;
  let lastAnalyzedNodeName = 'button/floating-double';
  const exportDescription = m => m.description;
  ${grab('summarySections')}${grab('escapeHtmlDoc')}${grab('htmlTable')}${grab('tokenValueText')}${grab('aiNoteText')}${grab('colourSwatch')}${grab('orderProperties')}
  ${grab('componentTitle')}${grab('groupHardCoded')}${grab('ariaStateList')}${grab('ariaHtmlTable')}${grab('embeddedFontCss')}${grab('extractFigmaFileKey')}${grab('buildFigmaNodeUrl')}${grab('figmaNodeLink')}${grab('openIssueRows')}${grab('designedStates')}${grab('lowestContrastRatio')}${grab('contrastCriterion')}${grab('tokenPropertyLabel')}${grab('adoptionHtml')}${grab('generateHandoffHtml')}
  return generateHandoffHtml;`)(env);

test('HTML handoff: styled tables, swatches, code, summary headings, states stacked', () => {
  const items = [auditInteractiveItem({ nodeId: '1', name: 'Save', kind: 'button', states: ['Hover'] })];
  const out = buildHtml({
    currentAnalysisData: {
      properties: [{ name: 'Size', values: ['SM', 'XS'], default: 'SM' }, { name: 'label', values: ['Label'], default: 'Label' }],
      tokens: { colors: [{ name: 'color/brand', value: '#e20024', isActualToken: true }] },
    },
    currentAuditResults: { interactiveItems: items }, currentAuditScore: 90,
    lastPlatformGuidelines: null, selectedPlatforms: ['web'], PLATFORM_TITLES: { web: 'Web' },
  })({ component: 'x', description: text, variants: { state: ['enabled', 'hovered'] } });
  assert.match(out, /^<!doctype html>/i);
  assert.match(out, /<title>button\/floating-double — Handoff<\/title>/);
  assert.match(out, /tbody tr:nth-child\(even\)/);
  assert.match(out, /<h3>Behaviour<\/h3>\s*<p>Hover tints the primary\.<\/p>/);
  assert.match(out, /<span class="swatch" style="background:#e20024"><\/span>/);
  assert.match(out, /<code>&lt;button&gt;<\/code>/);
  assert.ok(out.indexOf('<td>label</td>') < out.indexOf('<td>Size</td>'), 'recurring props last');
  assert.match(out, /<td>Hover<\/td><td>Pass<\/td>/);
  assert.match(out, /<td>Focus<\/td><td>Missing<\/td>/);
  assert.match(out, /Render two &lt;button&gt; elements/);
});

test('HTML handoff shows pictures, light/dark, anatomy and code when assets exist', () => {
  const items = [auditInteractiveItem({ nodeId: '1', name: 'Save', kind: 'button', states: ['Hover'] })];
  const img = (n: string) => `data:image/png;base64,${n}`;
  const out = buildHtml({
    currentAnalysisData: { properties: [], tokens: {} }, currentAuditResults: { interactiveItems: items }, currentAuditScore: 0,
    lastPlatformGuidelines: null, selectedPlatforms: [], PLATFORM_TITLES: {},
  })({ component: 'x', description: 'Short.' }, {
    hero: img('HERO'), states: { Hover: img('HOV') }, dark: { light: img('L'), dark: img('D') },
    anatomy: { image: img('ANA'), parts: ['icon', 'label'] }, snippets: { react: '<Save label="Save" />', html: '<button type="button">Save</button>' }, errors: [],
  });
  assert.match(out, /<figure class="hero"><img src="data:image\/png;base64,HERO"/);
  assert.match(out, /<td>Hover<\/td><td>Pass<\/td><td><\/td><td><img class="state-img" src="data:image\/png;base64,HOV"/);
  assert.match(out, /<h2>Light &amp; dark<\/h2>[\s\S]*base64,L[\s\S]*base64,D/);
  assert.match(out, /<h2>Anatomy<\/h2>[\s\S]*base64,ANA[\s\S]*<ol class="anatomy-list"><li>icon<\/li><li>label<\/li><\/ol>/);
  assert.match(out, /<summary>React<\/summary>\s*<pre><code>&lt;Save label=&quot;Save&quot; \/&gt;<\/code><\/pre>/);
  assert.match(out, /<summary>HTML<\/summary>/);
});

test('HTML handoff without assets has no picture sections', () => {
  const out = buildHtml({ currentAnalysisData: {}, currentAuditResults: {}, currentAuditScore: 0, lastPlatformGuidelines: null, selectedPlatforms: [], PLATFORM_TITLES: {} })({ component: 'x', description: 'Short.' });
  assert.doesNotMatch(out, /Anatomy|Light &amp; dark|class="hero"/);
});
