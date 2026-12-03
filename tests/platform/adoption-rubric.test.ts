import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  decide, normalizeScores, resolveAssessment, suggestScores, similarComponents, assessmentMarkdown, toScore,
  type RubricSignals,
} from '../../src/core/adoption/rubric';

const sig = (o: Partial<RubricSignals> = {}): RubricSignals => ({
  instanceCount: 0, variantAxes: 0, componentProps: 0, otherNames: [], name: 'Button', ...o,
});

test('decision bands match the rubric at every boundary', () => {
  assert.equal(decide(15).id, 'add');
  assert.equal(decide(13).id, 'add');
  assert.equal(decide(12).id, 'refine');
  assert.equal(decide(10).id, 'refine');
  assert.equal(decide(9).id, 'incubate');
  assert.equal(decide(7).id, 'incubate');
  assert.equal(decide(6).id, 'reject');
  assert.equal(decide(5).id, 'reject');
});

test('scores are only 1, 2 or 3; junk is dropped', () => {
  assert.equal(toScore('2'), 2);
  assert.equal(toScore(0), null);
  assert.equal(toScore(4), null);
  assert.equal(toScore(2.5), null);
  assert.deepEqual(normalizeScores({ reuse: 3, value: 9, evidence: '1', bogus: 2 }), { reuse: 3, evidence: 1 });
  assert.deepEqual(normalizeScores(null), {});
  assert.deepEqual(normalizeScores('x'), {});
});

test('reuse follows instance count and never auto-suggests 3', () => {
  assert.equal(suggestScores(sig({ instanceCount: 0 })).reuse!.score, 1);
  assert.equal(suggestScores(sig({ instanceCount: 1 })).reuse!.score, 1);
  assert.equal(suggestScores(sig({ instanceCount: 2 })).reuse!.score, 2);
  assert.equal(suggestScores(sig({ instanceCount: 500 })).reuse!.score, 2);
});

test('pattern strength follows variant axes and properties', () => {
  assert.equal(suggestScores(sig()).patternStrength!.score, 1);
  assert.equal(suggestScores(sig({ componentProps: 1 })).patternStrength!.score, 2);
  assert.equal(suggestScores(sig({ variantAxes: 1 })).patternStrength!.score, 2);
  assert.equal(suggestScores(sig({ variantAxes: 2 })).patternStrength!.score, 3);
  assert.equal(suggestScores(sig({ variantAxes: 1, componentProps: 2 })).patternStrength!.score, 3);
});

test('system fit: duplicate 1, similar 2, no overlap 3, nothing to compare 2', () => {
  assert.equal(suggestScores(sig({ otherNames: ['button', 'Card'] })).systemFit!.score, 1);
  assert.equal(suggestScores(sig({ name: 'Primary Button', otherNames: ['Button Primary Large', 'Card'] })).systemFit!.score, 2);
  assert.equal(suggestScores(sig({ otherNames: ['Card', 'Tooltip'] })).systemFit!.score, 3);
  assert.equal(suggestScores(sig({ otherNames: [] })).systemFit!.score, 2);
});

test('name matching splits camelCase and punctuation', () => {
  assert.deepEqual(similarComponents('PrimaryButton', ['primary-button']), [{ name: 'primary-button', kind: 'duplicate' }]);
  assert.deepEqual(similarComponents('Button', ['Card']), []);
  assert.deepEqual(similarComponents('', ['Card']), []);
});

test('value and evidence are never suggested, so the total waits for them', () => {
  const sug = suggestScores(sig({ instanceCount: 3, variantAxes: 2, otherNames: ['Card'] }));
  assert.equal(sug.value, undefined);
  assert.equal(sug.evidence, undefined);
  const a = resolveAssessment(sug, {});
  assert.equal(a.total, null);
  assert.equal(a.decision, null);
  assert.deepEqual(a.missing, ['value', 'evidence']);
});

test('manual scores override suggestions and complete the total', () => {
  const sug = suggestScores(sig({ instanceCount: 3, variantAxes: 2, otherNames: ['Card'] })); // 2 + 3 + 3
  const a = resolveAssessment(sug, { value: 3, evidence: 2, reuse: 3 });
  assert.equal(a.sources.reuse, 'manual');
  assert.equal(a.sources.patternStrength, 'suggested');
  assert.equal(a.total, 3 + 3 + 3 + 3 + 2);
  assert.equal(a.decision!.id, 'add');
});

test('markdown shows total only when complete and names missing criteria otherwise', () => {
  const sug = suggestScores(sig({ instanceCount: 2 }));
  const partial = resolveAssessment(sug, {});
  assert.match(assessmentMarkdown(partial, sug), /Total: incomplete.*Value, Evidence/);
  const full = resolveAssessment(sug, { value: 1, evidence: 1 });
  assert.match(assessmentMarkdown(full, sug), /\*\*Total: \d+\/15\*\* \(.+\) — /);
  assert.equal(assessmentMarkdown(resolveAssessment({}, {})), '');
});

test('UI export helpers render the plugin state and escape it', () => {
  const html = readFileSync(join(process.cwd(), 'ui-enhanced.html'), 'utf8');
  const grab = (name: string) => {
    const m = html.match(new RegExp(`function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}\\n`));
    if (!m) throw new Error(`${name} not found`);
    return m[0];
  };
  const ui = new Function(`let currentAdoption = null;${grab('escapeHtmlDoc')}${grab('htmlTable')}${grab('adoptionMarkdown')}${grab('adoptionHtml')}
    return { set(v) { currentAdoption = v; }, adoptionMarkdown, adoptionHtml };`)();
  assert.equal(ui.adoptionMarkdown(), '');
  assert.equal(ui.adoptionHtml(), '');
  const sug = suggestScores(sig({ instanceCount: 2 }));
  const a = resolveAssessment(sug, { value: 3, evidence: 3 });
  ui.set({ rubric: [], assessment: a, suggested: sug, markdown: assessmentMarkdown(a, sug) });
  assert.match(ui.adoptionMarkdown(), /Design System Adoption/);
  const rubric = [{ id: 'value', label: '<b>Value</b>', levels: ['x', 'y', 'z'] }];
  ui.set({ rubric, assessment: a, suggested: sug, markdown: '' });
  assert.match(ui.adoptionHtml(), /&lt;b&gt;Value&lt;\/b&gt;/);
  ui.set({ error: 'nope' });
  assert.equal(ui.adoptionHtml(), '');
  assert.equal(ui.adoptionMarkdown(), '');
});
