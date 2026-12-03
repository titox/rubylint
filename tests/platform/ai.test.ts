import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AI_RULES, platformPromptSection, parsePlatformAI, mergeAI } from '../../src/core/platform/ai';
import { evaluatePlatform } from '../../src/core/platform/engine';
import { HIG_RULES } from '../../src/core/platform/hig-rules';
import { makeCtx } from './fixtures';

test('parsePlatformAI drops unknown ruleIds, invalid statuses, non-arrays', () => {
  const out = parsePlatformAI({
    hig: [
      { ruleId: 'hig.ai.hierarchy', status: 'warning', suggestion: 'Title competes with label' },
      { ruleId: 'hig.ai.made-up', status: 'pass', suggestion: 'x' },
      { ruleId: 'hig.ai.deference', status: 'great', suggestion: 'x' },
      { ruleId: 'm3.ai.emphasis', status: 'pass', suggestion: 'wrong platform' },
      'nonsense',
    ],
    m3: { not: 'an array' },
  });
  assert.equal(out.hig.length, 1);
  assert.equal(out.m3.length, 0);
  assert.deepEqual(out.hig[0], { check: 'Clear visual hierarchy', ruleId: 'hig.ai.hierarchy', status: 'warning', suggestion: 'Title competes with label', source: 'ai' });
});

test('parsePlatformAI(undefined) is empty', () => {
  assert.deepEqual(parsePlatformAI(undefined), { hig: [], m3: [], web: [] });
  assert.deepEqual(parsePlatformAI('text'), { hig: [], m3: [], web: [] });
});

test('parsePlatformAI keeps one row per ruleId and tolerates missing suggestion', () => {
  const out = parsePlatformAI({ m3: [
    { ruleId: 'm3.ai.emphasis', status: 'fail' },
    { ruleId: 'm3.ai.emphasis', status: 'pass', suggestion: 'dup' },
  ] });
  assert.equal(out.m3.length, 1);
  assert.equal(out.m3[0].suggestion, '');
  assert.equal(out.m3[0].check, 'Button emphasis hierarchy');
});

test('mergeAI leaves score unchanged and puts AI rows last', () => {
  const report = evaluatePlatform('hig', HIG_RULES, makeCtx({ hasDarkMode: false }));
  const merged = mergeAI(report, parsePlatformAI({ hig: [{ ruleId: 'hig.ai.hierarchy', status: 'fail', suggestion: 'x' }] }).hig);
  assert.deepEqual(merged.score, report.score);
  assert.equal(merged.checks.length, report.checks.length + 1);
  assert.equal(merged.checks[merged.checks.length - 1].source, 'ai');
});

test('platformPromptSection lists all 8 ruleIds and tells the model not to judge measured items', () => {
  const s = platformPromptSection();
  for (const r of [...AI_RULES.hig, ...AI_RULES.m3]) assert.ok(s.includes(r.ruleId), r.ruleId);
  assert.equal(AI_RULES.hig.length + AI_RULES.m3.length, 8);
  assert.match(s, /"platformGuidelines"/);
  assert.match(s, /do not judge/i);
});
