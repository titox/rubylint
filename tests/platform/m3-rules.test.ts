import { test } from 'node:test';
import assert from 'node:assert/strict';
import { M3_RULES } from '../../src/core/platform/m3-rules';
import type { PlatformContext } from '../../src/core/platform/types';
import { makeCtx, text } from './fixtures';

const rule = (id: string) => {
  const r = M3_RULES.find(x => x.id === id);
  if (!r) throw new Error(`missing rule ${id}`);
  return r;
};
const run = (id: string, ctx: PlatformContext) => rule(id).check(ctx);
const box = (w: number, h: number, nodeId = 'b1') => ({ nodeId, name: 'Box', width: w, height: h });
const lay = (o: Partial<{ paddingLeft: number; itemSpacing: number }> = {}) => ({
  nodeId: 'L', name: 'Row', width: 200, paddingLeft: 16, paddingRight: 16, paddingTop: 8, paddingBottom: 8, itemSpacing: 8, isRoot: true, ...o,
});

test('M3_RULES has 12 unique ids matching the spec list', () => {
  assert.deepEqual(M3_RULES.map(r => r.id), ['m3.touch-target', 'm3.contrast', 'm3.type-scale', 'm3.min-text', 'm3.font', 'm3.states',
    'm3.dark-theme', 'm3.spacing-grid', 'm3.icon-size', 'm3.label-case', 'm3.color-tokens', 'm3.shape-scale']);
  assert.ok(M3_RULES.every(r => r.platform === 'm3' && r.guidelineUrl.startsWith('https://m3.material.io/')));
});

test('m3.touch-target boundaries', () => {
  const ctx = (w: number, h: number) => makeCtx({ isInteractive: true, hitArea: box(w, h, 'v') });
  assert.equal(run('m3.touch-target', ctx(48, 48)).status, 'pass');
  assert.equal(run('m3.touch-target', ctx(47, 48)).status, 'warning');
  assert.equal(run('m3.touch-target', ctx(47, 48)).nodeId, 'v');
  assert.equal(run('m3.touch-target', ctx(23, 48)).status, 'fail');
  assert.equal(rule('m3.touch-target').applies(makeCtx()), false);
});

test('m3.contrast large text is 24sp or 18.66sp bold', () => {
  assert.equal(run('m3.contrast', makeCtx({ texts: [text({ contrast: 3.2, fontSize: 18 })] })).status, 'fail');
  assert.equal(run('m3.contrast', makeCtx({ texts: [text({ contrast: 3.2, fontSize: 24 })] })).status, 'pass');
  assert.equal(run('m3.contrast', makeCtx({ texts: [text({ contrast: 3.2, fontSize: 18.66, fontStyle: 'Bold' })] })).status, 'pass');
  assert.equal(run('m3.contrast', makeCtx({ texts: [text({ contrast: 4.5 })] })).status, 'pass');
});

test('m3.type-scale', () => {
  assert.equal(run('m3.type-scale', makeCtx({ texts: [text({ fontSize: 14 }), text({ fontSize: 57 })] })).status, 'pass');
  assert.equal(run('m3.type-scale', makeCtx({ texts: [text({ fontSize: 17, nodeId: 'o' })] })).nodeId, 'o');
});

test('m3.min-text: <11 fail, largest <14 warning', () => {
  assert.equal(run('m3.min-text', makeCtx({ texts: [text({ fontSize: 14 })] })).status, 'pass');
  assert.equal(run('m3.min-text', makeCtx({ texts: [text({ fontSize: 12 })] })).status, 'warning');
  assert.equal(run('m3.min-text', makeCtx({ texts: [text({ fontSize: 14 }), text({ fontSize: 10 })] })).status, 'fail');
});

test('m3.font accepts Roboto family or brand fonts', () => {
  assert.equal(run('m3.font', makeCtx({ texts: [text({ fontFamily: 'Roboto Flex' })] })).status, 'pass');
  assert.equal(run('m3.font', makeCtx({ texts: [text({ fontFamily: 'Inter' })], brandFonts: ['Inter'] })).status, 'pass');
  assert.equal(run('m3.font', makeCtx({ texts: [text({ fontFamily: 'SF Pro' })] })).status, 'warning');
});

test('m3.states: hover, focused, pressed, disabled', () => {
  const ctx = (states: string[]) => makeCtx({ isInteractive: true, states });
  assert.equal(run('m3.states', ctx(['hover', 'focus', 'pressed', 'disabled'])).status, 'pass');
  assert.equal(run('m3.states', ctx(['hover', 'pressed'])).status, 'warning');
  assert.equal(run('m3.states', ctx(['hover'])).status, 'fail');
  assert.match(run('m3.states', ctx(['hover'])).suggestion, /Focused/);
});

test('m3.dark-theme', () => {
  assert.equal(run('m3.dark-theme', makeCtx({ hasDarkMode: false })).status, 'warning');
  assert.equal(run('m3.dark-theme', makeCtx({ hasDarkMode: true })).status, 'pass');
});

test('m3.spacing-grid on 4dp', () => {
  assert.equal(rule('m3.spacing-grid').applies(makeCtx()), false);
  assert.equal(run('m3.spacing-grid', makeCtx({ layouts: [lay()], sizedBoxes: [box(48, 40)] })).status, 'pass');
  const w = run('m3.spacing-grid', makeCtx({ layouts: [lay({ paddingLeft: 10 })] }));
  assert.equal(w.status, 'warning');
  assert.equal(w.nodeId, 'L');
  assert.equal(run('m3.spacing-grid', makeCtx({ layouts: [lay()], sizedBoxes: [box(50, 40, 'z')] })).nodeId, 'z');
});

test('m3.icon-size 24, small allowed in compact components', () => {
  assert.equal(run('m3.icon-size', makeCtx({ icons: [box(24, 24)] })).status, 'pass');
  assert.equal(run('m3.icon-size', makeCtx({ icons: [box(18, 18)], hitArea: box(100, 32) })).status, 'pass');
  assert.equal(run('m3.icon-size', makeCtx({ icons: [box(18, 18)], hitArea: box(100, 56) })).status, 'warning');
  assert.equal(run('m3.icon-size', makeCtx({ icons: [box(32, 32)] })).status, 'warning');
});

test('m3.label-case wants sentence case', () => {
  assert.equal(run('m3.label-case', makeCtx({ texts: [text({ characters: 'Sign in' })] })).status, 'pass');
  assert.equal(run('m3.label-case', makeCtx({ texts: [text({ characters: 'Sign In' })] })).status, 'warning');
  assert.equal(run('m3.label-case', makeCtx({ texts: [text({ characters: 'SIGN IN' })] })).status, 'warning');
  assert.equal(run('m3.label-case', makeCtx({ texts: [text({ characters: 'Open PDF' })] })).status, 'pass');
  assert.equal(run('m3.label-case', makeCtx({ texts: [text({ characters: 'Save' })] })).status, 'pass');
});

test('m3.color-tokens', () => {
  assert.equal(run('m3.color-tokens', makeCtx({ paints: [{ nodeId: 'p', name: 'F', bound: true }] })).status, 'pass');
  assert.equal(run('m3.color-tokens', makeCtx({ paints: [{ nodeId: 'p', name: 'F', bound: false }] })).status, 'warning');
});

test('m3.shape-scale', () => {
  const r = (radius: number, height: number) => makeCtx({ radii: [{ nodeId: 'r', name: 'Shape', radius, height }] });
  assert.equal(rule('m3.shape-scale').applies(makeCtx()), false);
  assert.equal(run('m3.shape-scale', r(12, 40)).status, 'pass');
  assert.equal(run('m3.shape-scale', r(6, 40)).status, 'warning');
  assert.equal(run('m3.shape-scale', r(20, 40)).status, 'pass');
});
