import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePlatform, scoreChecks, sortChecks } from '../../src/core/platform/engine';
import type { PlatformRule } from '../../src/core/platform/types';
import { makeCtx, chk } from './fixtures';

const rule = (o: Partial<PlatformRule>): PlatformRule => ({
  id: 'hig.x', platform: 'hig', title: 'X rule', guidelineUrl: 'https://example.com/x',
  applies: () => true, check: () => ({ status: 'pass', suggestion: 'ok' }), ...o,
});

test('scoreChecks counts pass=1 warning=0.5 fail=0', () => {
  assert.deepEqual(scoreChecks([chk('pass'), chk('warning'), chk('fail')]), { passed: 1.5, total: 3 });
});

test('scoreChecks excludes na and ai', () => {
  assert.deepEqual(scoreChecks([chk('pass'), chk('na'), chk('fail', 'ai')]), { passed: 1, total: 1 });
});

test('scoreChecks of empty is 0/0', () => {
  assert.deepEqual(scoreChecks([]), { passed: 0, total: 0 });
});

test('evaluatePlatform marks na when applies() is false and does not call check()', () => {
  const r = evaluatePlatform('hig', [rule({ applies: () => false, check: () => { throw new Error('called'); } })], makeCtx());
  assert.equal(r.checks[0].status, 'na');
  assert.deepEqual(r.score, { passed: 0, total: 0 });
});

test('evaluatePlatform copies title, id, guidelineUrl, source local', () => {
  const r = evaluatePlatform('hig', [rule({ check: () => ({ status: 'fail', suggestion: 's', nodeId: 'n1' }) })], makeCtx());
  assert.deepEqual(r.checks[0], { check: 'X rule', ruleId: 'hig.x', status: 'fail', suggestion: 's', source: 'local', nodeId: 'n1', guidelineUrl: 'https://example.com/x' });
  assert.equal(r.platform, 'hig');
});

test('sortChecks orders fail, warning, pass, na, with ai after local', () => {
  const sorted = sortChecks([chk('na'), chk('pass'), chk('fail', 'ai'), chk('warning'), chk('fail')]);
  assert.deepEqual(sorted.map(c => `${c.source}:${c.status}`), ['local:fail', 'local:warning', 'local:pass', 'local:na', 'ai:fail']);
});

test('evaluatePlatform turns a throwing check into a warning', () => {
  const r = evaluatePlatform('m3', [rule({ check: () => { throw new Error('boom'); } })], makeCtx());
  assert.equal(r.checks[0].status, 'warning');
  assert.match(r.checks[0].suggestion, /^Rule could not be evaluated/);
});
