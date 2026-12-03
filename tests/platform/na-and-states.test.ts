import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HIG_RULES } from '../../src/core/platform/hig-rules';
import { M3_RULES } from '../../src/core/platform/m3-rules';
import { WEB_RULES } from '../../src/core/platform/web-rules';
import { evaluatePlatform } from '../../src/core/platform/engine';
import { makeCtx, text } from './fixtures';

const ALL = [...HIG_RULES, ...M3_RULES, ...WEB_RULES];
const byId = (id: string) => ALL.find(r => r.id === id)!;

test('every rule that can be skipped says why', () => {
  const skippable = ALL.filter(r => !r.applies(makeCtx()) || !r.applies(makeCtx({ isInteractive: false })));
  for (const r of skippable) assert.ok(r.naReason && r.naReason.length > 3, `${r.id} has no naReason`);
});

test('N/A rows show the rule reason, e.g. No text layers', () => {
  const report = evaluatePlatform('web', WEB_RULES, makeCtx());
  const font = report.checks.find(c => c.ruleId === 'web.font')!;
  assert.equal(font.status, 'na');
  assert.equal(font.suggestion, 'No text layers');
  assert.equal(report.checks.find(c => c.ruleId === 'web.target-size')!.suggestion, 'Not interactive');
});

for (const id of ['hig.contrast', 'm3.contrast', 'web.contrast']) {
  test(`${id}: text present but unmeasurable → warning, check manually`, () => {
    const ctx = makeCtx({ texts: [text({ contrast: null })] });
    assert.equal(byId(id).applies(ctx), true);
    const r = byId(id).check(ctx);
    assert.equal(r.status, 'warning');
    assert.match(r.suggestion, /check manually/i);
  });
  test(`${id}: measured pass + some unmeasured → warning`, () => {
    const r = byId(id).check(makeCtx({ texts: [text({ contrast: 7 }), text({ nodeId: 't2', contrast: null })] }));
    assert.equal(r.status, 'warning');
    assert.equal(r.nodeId, 't2');
  });
  test(`${id}: no text → N/A`, () => {
    assert.equal(byId(id).applies(makeCtx()), false);
  });
}

test('states rules report canonical missingStates', () => {
  const ctx = makeCtx({ isInteractive: true, states: ['default'] });
  assert.deepEqual(byId('hig.states').check(ctx).missingStates, ['Pressed', 'Disabled']);
  assert.deepEqual(byId('m3.states').check(ctx).missingStates, ['Hover', 'Focus', 'Pressed', 'Disabled']);
  assert.deepEqual(byId('web.states').check(ctx).missingStates, ['Hover', 'Focus', 'Disabled']);
  assert.equal(byId('web.states').check(makeCtx({ isInteractive: true, states: ['hover', 'focus', 'disabled'] })).missingStates, undefined);
});

test('engine copies missingStates onto the check', () => {
  const report = evaluatePlatform('web', WEB_RULES, makeCtx({ isInteractive: true, states: ['hover'] }));
  assert.deepEqual(report.checks.find(c => c.ruleId === 'web.states')!.missingStates, ['Focus', 'Disabled']);
});
