import { test } from 'node:test';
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
const build = (env: any) => new Function('env', `
  let { savedFigmaFileLink, lastFileKey, lastAnalyzedNodeId, currentAiNote, currentAnalysisData, currentAuditResults, currentAuditScore, lastPlatformGuidelines, selectedPlatforms, PLATFORM_TITLES } = env;
  let lastAnalyzedNodeName = '';
  const exportDescription = m => m.description;
  ${grab('summarySections')}${grab('summaryMarkdown')}${grab('componentTitle')}${grab('groupHardCoded')}${grab('tokenValueText')}${grab('aiNoteText')}${grab('ariaStateList')}${grab('ariaMarkdownSection')}${grab('extractFigmaFileKey')}${grab('buildFigmaNodeUrl')}${grab('figmaNodeLink')}${grab('openIssueRows')}${grab('designedStates')}${grab('lowestContrastRatio')}${grab('contrastCriterion')}${grab('tokenPropertyLabel')}${grab('generateHandoffSpec')}
  return generateHandoffSpec;`)(env);

const items = [auditInteractiveItem({ nodeId: '1', name: 'Button', kind: 'button', states: ['Hover', 'Focus'] })];
const env = {
  currentAnalysisData: {
    properties: [{ name: 'Size', values: ['SM', 'XS'], default: 'SM' }],
    tokens: { colors: [{ name: 'color/primary', value: '#F00', isActualToken: true }, { value: '#123456', isActualToken: false, source: 'hard-coded' }] },
  },
  currentAuditResults: { interactiveItems: items },
  currentAuditScore: 0,
  lastPlatformGuidelines: { web: { checks: [{ check: 'Contrast', status: 'fail', suggestion: 'Too low', source: 'local' }, { check: 'Font', status: 'pass', source: 'local' }] } },
  selectedPlatforms: ['web'],
  PLATFORM_TITLES: { web: 'Web' },
};
const meta = { component: 'Button', description: 'Triggers an action.', variants: { Type: ['Primary', 'Secondary'], Size: ['SM', 'XS'] } };

test('handoff spec has summary, acceptance criteria and sections', () => {
  const md = build(env)(meta);
  assert.match(md, /^# Button — Handoff\n/);
  assert.match(md, /## Summary\n\nTriggers an action\./);
  assert.match(md, /## Acceptance criteria/);
  assert.match(md, /- \[ \] Variants: Type \(Primary, Secondary\) × Size \(SM, XS\)/);
  assert.match(md, /- \[ \] Button: states Hover, Focus, Pressed, Disabled \(design missing: Pressed, Disabled\)/);
  assert.match(md, /- \[ \] Button uses `<button>`; keyboard Enter, Space/);
  assert.match(md, /- \[ \] No hard-coded values: map 1 value to tokens/);
  assert.match(md, /\| Size \| SM, XS \| SM \|/);
  assert.match(md, /## Accessibility · ARIA/);
  assert.match(md, /`color\/primary`/);
  assert.match(md, /## Tokens\n\n\*\*1 token in use · 1 hard-coded value to map\*\*/);
  assert.match(md, /### Tokens in use\n\n\| Category \| Token \| Value \| Property \| Source \|\n\|---\|---\|---\|---\|---\|\n\| Colors \| `color\/primary` \| #F00 \|/);
  assert.match(md, /### Hard-coded values to map\n\n\| Category \| Value \| Uses \| Property \| Suggested token \|\n\|---\|---\|---\|---\|---\|\n\| Colors \| #123456 \| 1 \| - \| - \|/);
  assert.match(md, /## Open issues\n\n\| Platform \| Check \| Status \| Details \|[\s\S]*\| Web \| Contrast \| Fail \| Too low \|/);
  assert.doesNotMatch(md, /Font/);
});

test('without checks run there is no Open issues section', () => {
  const md = build({ ...env, lastPlatformGuidelines: null })(meta);
  assert.doesNotMatch(md, /Open issues/);
});

const build2 = (env: any) => new Function('env', `
  let { savedFigmaFileLink, lastFileKey, lastAnalyzedNodeId, currentAiNote, currentAnalysisData, currentAuditResults, currentAuditScore, lastPlatformGuidelines, selectedPlatforms, PLATFORM_TITLES, lastAnalyzedNodeName } = env;
  const exportDescription = m => m.description;
  ${grab('summarySections')}${grab('summaryMarkdown')}${grab('componentTitle')}${grab('groupHardCoded')}${grab('tokenValueText')}${grab('aiNoteText')}${grab('ariaStateList')}${grab('ariaMarkdownSection')}${grab('extractFigmaFileKey')}${grab('buildFigmaNodeUrl')}${grab('figmaNodeLink')}${grab('openIssueRows')}${grab('designedStates')}${grab('lowestContrastRatio')}${grab('contrastCriterion')}${grab('tokenPropertyLabel')}${grab('generateHandoffSpec')}
  return { generateHandoffSpec, componentTitle, groupHardCoded };`)(env);

test('title uses the real layer name, not the AI label', () => {
  const ui = build2({ ...env, lastAnalyzedNodeName: 'button/floating-double' });
  const md = ui.generateHandoffSpec({ ...meta, component: 'button/floating-double — COMPONENT_SET (Figma variant set, 5 state variants)' });
  assert.match(md, /^# button\/floating-double — Handoff\n/);
  const noName = build2({ ...env, lastAnalyzedNodeName: '' });
  assert.equal(noName.componentTitle({ component: 'Chip — COMPONENT (thing)' }), 'Chip');
});

test('hard-coded values are grouped and a pill radius points at the pill token', () => {
  const tokens = {
    borders: [
      { name: 'radius/pill', value: '9999px', isActualToken: true },
      ...Array(5).fill({ value: '999px', isActualToken: false, source: 'hard-coded', context: { property: 'cornerRadius' }, suggestion: 'Use appropriate radius token (e.g., radius.small, radius.medium)' }),
    ],
    colors: [{ value: '#123456', isActualToken: false, source: 'hard-coded', suggestion: 'color/brand' }],
  };
  const ui = build2({ ...env, lastAnalyzedNodeName: 'x' });
  assert.deepEqual(ui.groupHardCoded(tokens), [
    { value: '999px', count: 5, property: 'cornerRadius', suggestion: 'radius/pill' },
    { value: '#123456', count: 1, property: '', suggestion: 'color/brand' },
  ]);
  const md = build2({ ...env, lastAnalyzedNodeName: 'x', currentAnalysisData: { ...env.currentAnalysisData, tokens } }).generateHandoffSpec(meta);
  assert.match(md, /\| Borders \| 999px \| 5 \| cornerRadius \| `radius\/pill` \|/);
  assert.match(md, /map 2 values to tokens/);
  assert.doesNotMatch(md, /Use appropriate/);
});

test('groupHardCoded can be limited to one category but still finds the pill token elsewhere', () => {
  const tokens = {
    borders: [{ name: 'radius/pill', value: '9999px', isActualToken: true }],
    spacing: [{ value: '999px', isActualToken: false, source: 'hard-coded', context: { property: 'cornerRadius' } }],
    colors: [{ value: '#123456', isActualToken: false, source: 'hard-coded' }],
  };
  const ui = build2({ ...env, lastAnalyzedNodeName: 'x' });
  assert.deepEqual(ui.groupHardCoded(tokens, ['spacing']), [{ value: '999px', count: 1, property: 'cornerRadius', suggestion: 'radius/pill' }]);
});
