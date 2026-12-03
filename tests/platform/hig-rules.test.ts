import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HIG_RULES } from '../../src/core/platform/hig-rules';
import type { PlatformContext } from '../../src/core/platform/types';
import { makeCtx, text } from './fixtures';

const rule = (id: string) => {
  const r = HIG_RULES.find(x => x.id === id);
  if (!r) throw new Error(`missing rule ${id}`);
  return r;
};
const run = (id: string, ctx: PlatformContext) => rule(id).check(ctx);
const box = (w: number, h: number, nodeId = 'b1') => ({ nodeId, name: 'Box', width: w, height: h });

test('HIG_RULES has 12 unique ids matching the spec list', () => {
  const ids = HIG_RULES.map(r => r.id);
  assert.deepEqual(ids, ['hig.touch-target', 'hig.contrast', 'hig.type-scale', 'hig.min-text', 'hig.font', 'hig.states',
    'hig.dark-mode', 'hig.margins', 'hig.icon-size', 'hig.label-case', 'hig.color-tokens', 'hig.control-height']);
  assert.ok(HIG_RULES.every(r => r.platform === 'hig' && r.guidelineUrl.startsWith('https://developer.apple.com/design/human-interface-guidelines/')));
});

test('hig.touch-target boundaries', () => {
  const ctx = (w: number, h: number) => makeCtx({ isInteractive: true, hitArea: box(w, h, 'v1') });
  assert.equal(run('hig.touch-target', ctx(44, 44)).status, 'pass');
  const warn = run('hig.touch-target', ctx(43, 43));
  assert.equal(warn.status, 'warning');
  assert.equal(warn.nodeId, 'v1');
  assert.equal(run('hig.touch-target', ctx(23, 44)).status, 'fail');
  assert.equal(rule('hig.touch-target').applies(makeCtx({ hitArea: box(10, 10) })), false);
});

test('hig.contrast uses 4.5 normal, 3 for large text', () => {
  assert.equal(run('hig.contrast', makeCtx({ texts: [text({ contrast: 4.5 })] })).status, 'pass');
  const f = run('hig.contrast', makeCtx({ texts: [text({ contrast: 4.4, nodeId: 'tx' })] }));
  assert.equal(f.status, 'fail');
  assert.equal(f.nodeId, 'tx');
  assert.equal(run('hig.contrast', makeCtx({ texts: [text({ contrast: 3.1, fontSize: 18 })] })).status, 'pass');
  assert.equal(run('hig.contrast', makeCtx({ texts: [text({ contrast: 3.1, fontSize: 14, fontStyle: 'Semibold' })] })).status, 'pass');
  assert.equal(run('hig.contrast', makeCtx({ texts: [text({ contrast: null })] })).status, 'warning'); // user ruling 2026-11-21: check manually
  assert.equal(rule('hig.contrast').applies(makeCtx()), false);
});

test('hig.type-scale flags off-scale sizes', () => {
  assert.equal(run('hig.type-scale', makeCtx({ texts: [text({ fontSize: 17 }), text({ fontSize: 34 })] })).status, 'pass');
  const w = run('hig.type-scale', makeCtx({ texts: [text({ fontSize: 17 }), text({ fontSize: 18, nodeId: 'off' })] }));
  assert.equal(w.status, 'warning');
  assert.equal(w.nodeId, 'off');
  assert.match(w.suggestion, /18pt/);
});

test('hig.min-text: <11 fail, largest <17 warning', () => {
  assert.equal(run('hig.min-text', makeCtx({ texts: [text({ fontSize: 17 }), text({ fontSize: 11 })] })).status, 'pass');
  assert.equal(run('hig.min-text', makeCtx({ texts: [text({ fontSize: 17 }), text({ fontSize: 10 })] })).status, 'fail');
  assert.equal(run('hig.min-text', makeCtx({ texts: [text({ fontSize: 15 })] })).status, 'warning');
});

test('hig.font accepts SF families only', () => {
  assert.equal(run('hig.font', makeCtx({ texts: [text({ fontFamily: 'SF Pro Display' }), text({ fontFamily: 'New York' })] })).status, 'pass');
  assert.equal(run('hig.font', makeCtx({ texts: [text({ fontFamily: 'Roboto', nodeId: 'r' })] })).nodeId, 'r');
  assert.equal(run('hig.font', makeCtx({ texts: [text({ fontFamily: 'Roboto' })] })).status, 'warning');
});

test('hig.states needs pressed/highlighted and disabled', () => {
  const ctx = (states: string[]) => makeCtx({ isInteractive: true, states });
  assert.equal(run('hig.states', ctx(['default', 'highlighted', 'disabled'])).status, 'pass');
  assert.equal(run('hig.states', ctx(['default', 'pressed'])).status, 'warning');
  assert.equal(run('hig.states', ctx(['default'])).status, 'fail');
  assert.equal(rule('hig.states').applies(makeCtx()), false);
});

test('hig.dark-mode warns when no dark appearance', () => {
  assert.equal(run('hig.dark-mode', makeCtx({ hasDarkMode: true })).status, 'pass');
  assert.equal(run('hig.dark-mode', makeCtx({ hasDarkMode: false })).status, 'warning');
});

test('hig.margins applies to wide root layouts only', () => {
  const lay = (w: number, pl: number, isRoot = true) => ({ nodeId: 'L', name: 'Root', width: w, paddingLeft: pl, paddingRight: 16, paddingTop: 0, paddingBottom: 0, itemSpacing: 0, isRoot });
  assert.equal(rule('hig.margins').applies(makeCtx({ layouts: [lay(200, 0)] })), false);
  assert.equal(rule('hig.margins').applies(makeCtx({ layouts: [lay(390, 0, false)] })), false);
  assert.equal(run('hig.margins', makeCtx({ layouts: [lay(390, 16)] })).status, 'pass');
  const w = run('hig.margins', makeCtx({ layouts: [lay(390, 12)] }));
  assert.equal(w.status, 'warning');
  assert.equal(w.nodeId, 'L');
});

test('hig.icon-size 17-28', () => {
  assert.equal(run('hig.icon-size', makeCtx({ icons: [box(17, 17), box(28, 28)] })).status, 'pass');
  assert.equal(run('hig.icon-size', makeCtx({ icons: [box(16, 16, 'i')] })).nodeId, 'i');
  assert.equal(run('hig.icon-size', makeCtx({ icons: [box(32, 32)] })).status, 'warning');
  assert.equal(rule('hig.icon-size').applies(makeCtx()), false);
});

test('hig.label-case flags all caps', () => {
  assert.equal(run('hig.label-case', makeCtx({ texts: [text({ characters: 'Sign In' })] })).status, 'pass');
  assert.equal(run('hig.label-case', makeCtx({ texts: [text({ characters: 'SIGN IN' })] })).status, 'warning');
  assert.equal(run('hig.label-case', makeCtx({ texts: [text({ characters: 'Sign in', textCase: 'UPPER' })] })).status, 'warning');
  assert.equal(run('hig.label-case', makeCtx({ texts: [text({ characters: '42' })] })).status, 'pass');
});

test('hig.color-tokens counts hard-coded paints', () => {
  const p = (bound: boolean, nodeId = 'p') => ({ nodeId, name: 'Fill', bound });
  assert.equal(run('hig.color-tokens', makeCtx({ paints: [p(true), p(true)] })).status, 'pass');
  const w = run('hig.color-tokens', makeCtx({ paints: [p(true), p(false, 'x'), p(false, 'y')] }));
  assert.equal(w.status, 'warning');
  assert.equal(w.nodeId, 'x');
  assert.match(w.suggestion, /^2 /);
  assert.equal(rule('hig.color-tokens').applies(makeCtx()), false);
});

test('hig.control-height by component name', () => {
  const c = (name: string, h: number) => makeCtx({ rootName: name, hitArea: box(100, h) });
  assert.equal(rule('hig.control-height').applies(c('Card', 40)), false);
  assert.equal(run('hig.control-height', c('Button/Primary', 44)).status, 'pass');
  assert.equal(run('hig.control-height', c('Button/Primary', 40)).status, 'warning');
  assert.equal(run('hig.control-height', c('Nav Bar', 44)).status, 'pass');
  assert.equal(run('hig.control-height', c('TabBar', 49)).status, 'pass');
  assert.equal(run('hig.control-height', c('Tab Bar', 44)).status, 'warning');
});
