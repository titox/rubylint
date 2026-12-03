import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { auditInteractiveItem } from '../../src/core/states/expected';

const html = readFileSync(join(process.cwd(), 'ui-enhanced.html'), 'utf8');
const grab = (name: string) => {
  const m = html.match(new RegExp(`function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}\\n`));
  if (!m) throw new Error(`${name} not found`);
  return m[0];
};

const HELPERS = ['summarySections', 'summaryMarkdown', 'componentTitle', 'groupHardCoded', 'tokenValueText', 'aiNoteText',
  'ariaStateList', 'ariaMarkdownSection', 'extractFigmaFileKey', 'buildFigmaNodeUrl', 'figmaNodeLink', 'openIssueRows', 'designedStates', 'lowestContrastRatio',
  'contrastCriterion', 'tokenPropertyLabel', 'escapeHtmlDoc', 'htmlTable', 'colourSwatch', 'orderProperties', 'ariaHtmlTable',
  'embeddedFontCss'].map(grab).join('');
const build = (env: any) => new Function('env', `
  let currentAdoption = null;
  let { savedFigmaFileLink, lastFileKey, lastAnalyzedNodeId, currentAiNote, currentAnalysisData, currentAuditResults, currentAuditScore,
        lastPlatformGuidelines, selectedPlatforms, PLATFORM_TITLES, lastAnalyzedNodeName } = env;
  const exportDescription = m => m.description;
  ${HELPERS}${grab('generateHandoffSpec')}${grab('adoptionHtml')}${grab('generateHandoffHtml')}
  return { md: generateHandoffSpec(env.meta), html: generateHandoffHtml(env.meta, {}) };`)(env);

const STATES = ['enabled', 'hovered', 'pressed', 'focused', 'disabled'];
const env = {
  meta: { component: 'button/solid', description: 'A button.', variants: { State: STATES } },
  lastFileKey: 'AbC123', lastAnalyzedNodeId: '12:34', lastAnalyzedNodeName: 'button/solid', currentAiNote: '',
  currentAnalysisData: {
    properties: [],
    tokens: {
      borders: [
        { name: 'button/focus-ring/width', value: '2px', type: 'strokeTopWeight-variable', isActualToken: true },
        { name: 'button/border/width', value: '1px', type: 'strokeTopWeight-variable', isActualToken: true },
      ],
      typography: [
        { name: 'font/weight/medium', value: 'Medium (500)', type: 'fontStyle-variable', isActualToken: true },
        { name: 'font/style/italic', value: 'Italic', type: 'fontStyle-variable', isActualToken: true },
      ],
    },
  },
  currentAuditResults: {
    interactiveItems: [{ ...auditInteractiveItem({ nodeId: '12:34', name: 'button/solid', kind: 'button', states: STATES }), isRoot: true }],
    accessibility: [{ check: 'Color contrast', status: 'pass', suggestion: 'Lowest contrast ratio is 5.2:1, meets WCAG AA (4.5:1)' }],
  },
  currentAuditScore: 80,
  lastPlatformGuidelines: {
    web: { checks: [
      { check: 'Contrast', status: 'fail', suggestion: 'Too low', source: 'local' },
      { check: 'Structure', status: 'warning', suggestion: 'Nested too deep', source: 'ai' },
      { check: 'Colour alone', status: 'pass', suggestion: 'Fine', source: 'ai' },
    ] },
  },
  selectedPlatforms: ['web'],
  PLATFORM_TITLES: { web: '🌐 Web · WCAG 2.2 + Ruby DS' },
};

test('1. Open issues include AI warnings marked "(AI opinion)", never AI passes', () => {
  const { md, html: out } = build(env);
  assert.match(md, /\| Web · WCAG 2\.2 \+ Ruby DS \| Structure \(AI opinion\) \| Warning \| Nested too deep \|/);
  assert.doesNotMatch(md, /Colour alone/);
  assert.match(out, /<td>Structure \(AI opinion\)<\/td><td>Warning<\/td>/);
  assert.doesNotMatch(out, /Colour alone/);
});

test('2. acceptance criteria state the lowest measured contrast', () => {
  const { md, html: out } = build(env);
  assert.match(md, /- \[ \] Lowest contrast 5\.2:1, WCAG 2\.2 AA needs 4\.5:1/);
  assert.match(out, /<li>Lowest contrast 5\.2:1, WCAG 2\.2 AA needs 4\.5:1<\/li>/);
  const none = build({ ...env, currentAuditResults: { ...env.currentAuditResults, accessibility: [] } });
  assert.doesNotMatch(none.md, /Lowest contrast/);
});

test('3. States use the component\'s own values, not Hover/Focus/Pressed/Disabled', () => {
  const { md, html: out } = build(env);
  assert.match(md, /- \[ \] button\/solid: states enabled, hovered, pressed, focused, disabled\n/);
  assert.match(md, /- Pass: hovered\n/);
  assert.doesNotMatch(md, /- Pass: Hover\n/);
  assert.match(out, /<td>focused<\/td><td>Pass<\/td>/);
  const item = auditInteractiveItem({ nodeId: '1', name: 'b', kind: 'button', states: STATES });
  assert.equal(item.canonical.hovered, 'Hover'); // state pictures are still found
});

test('4. Property column: border vs focus ring width, font weight for weight values', () => {
  const { md } = build(env);
  assert.match(md, /`button\/focus-ring\/width` \| 2px \| focus ring width \|/);
  assert.match(md, /`button\/border\/width` \| 1px \| border width \|/);
  assert.match(md, /`font\/weight\/medium` \| Medium \(500\) \| font weight \|/);
  assert.match(md, /`font\/style\/italic` \| Italic \| font style \|/);
});

test('5. "Open in Figma" link at the top when file key and node id are known', () => {
  const { md, html: out } = build(env);
  assert.match(md, /^# button\/solid — Handoff\n\nOpen in Figma: https:\/\/www\.figma\.com\/design\/AbC123\/\?node-id=12-34\n/);
  assert.match(out, /<a href="https:\/\/www\.figma\.com\/design\/AbC123\/\?node-id=12-34">Open in Figma<\/a>/);
  const noKey = build({ ...env, lastFileKey: '' });
  assert.doesNotMatch(noKey.md + noKey.html, /Open in Figma/);
});

test('6. no emoji in Open issues or States', () => {
  const { md, html: out } = build(env);
  const issues = md.slice(md.indexOf('## Open issues'));
  const states = md.slice(md.indexOf('## States'), md.indexOf('## Tokens'));
  const emoji = /[\u2600-\u27BF\u{1F300}-\u{1FAFF}]/u;
  assert.doesNotMatch(issues, emoji);
  assert.doesNotMatch(states, emoji);
  assert.doesNotMatch(out.slice(out.indexOf('<h2>States</h2>')), emoji);
});

test('7. AI prompt opacity line is "0.4 (40%)" after the token name', () => {
  const gen = grab('generateAIPrompt');
  assert.match(gen, /`- \\`\$\{t\.name\}\\`: \$\{t\.valueCss\} \(\$\{tokenValueText\(t\)\}\)\\n`/);
  assert.doesNotMatch(gen, /cssProp/);
});

test('Figma Spec button is gone; export buttons say they are for Jira & Specs', () => {
  assert.doesNotMatch(html, /create-figma-spec|createFigmaSpec|Create Figma Spec|Export for Developers/);
  assert.match(html, /id="copy-for-jira"[^>]*>Copy for Jira &amp; Specs<\/button>/);
  assert.equal((html.match(/Export for Jira &amp; Specs/g) || []).length, 3);
  const handler = readFileSync(join(process.cwd(), 'src/ui/message-handler.ts'), 'utf8');
  assert.doesNotMatch(handler, /create-figma-spec|spec-writer/);
});
