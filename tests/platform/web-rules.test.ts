import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEB_RULES } from '../../src/core/platform/web-rules';
import type { PlatformContext } from '../../src/core/platform/types';
import { makeCtx, text } from './fixtures';

const rule = (id: string) => {
  const r = WEB_RULES.find(x => x.id === id);
  if (!r) throw new Error(`missing rule ${id}`);
  return r;
};
const run = (id: string, ctx: PlatformContext) => rule(id).check(ctx);
const box = (w: number, h: number, extra: object = {}) => ({ nodeId: 'b1', name: 'Box', width: w, height: h, ...extra });
const lay = (o: object = {}) => ({
  nodeId: 'L', name: 'Row', width: 200, paddingLeft: 16, paddingRight: 16, paddingTop: 8, paddingBottom: 8, itemSpacing: 8, isRoot: true, ...o,
});
const fira = (o = {}) => text({ fontFamily: 'Fira Sans', fontSize: 16, ...o });

test('WEB_RULES has 14 unique web ids', () => {
  assert.deepEqual(WEB_RULES.map(r => r.id), ['web.target-size', 'web.contrast', 'web.min-text', 'web.states', 'web.dark-mode',
    'web.font', 'web.type-scale', 'web.spacing', 'web.radius', 'web.size', 'web.color-tokens', 'web.label-case', 'web.aria-name', 'web.real-content']);
  assert.ok(WEB_RULES.every(r => r.platform === 'web' && r.guidelineUrl.startsWith('https://')));
});

test('web.target-size: 44 pass, 24 warning, 23 fail, N/A when not interactive', () => {
  const ctx = (w: number, h: number) => makeCtx({ isInteractive: true, hitArea: box(w, h) });
  assert.equal(run('web.target-size', ctx(44, 44)).status, 'pass');
  assert.equal(run('web.target-size', ctx(24, 44)).status, 'warning');
  assert.equal(run('web.target-size', ctx(23, 44)).status, 'fail');
  assert.equal(rule('web.target-size').applies(makeCtx({ hitArea: box(10, 10) })), false);
});

test('web.contrast: large text is 24px or 18.66px bold; N/A without measurements', () => {
  assert.equal(run('web.contrast', makeCtx({ texts: [fira({ contrast: 3.2, fontSize: 20 })] })).status, 'fail');
  assert.equal(run('web.contrast', makeCtx({ texts: [fira({ contrast: 3.2, fontSize: 24 })] })).status, 'pass');
  assert.equal(run('web.contrast', makeCtx({ texts: [fira({ contrast: 3.2, fontSize: 18.66, fontStyle: 'Bold' })] })).status, 'pass');
  assert.equal(rule('web.contrast').applies(makeCtx({ texts: [fira({ contrast: null })] })), true); // now warns: check manually
});

test('web.min-text: <12 fail, largest <16 warning', () => {
  assert.equal(run('web.min-text', makeCtx({ texts: [fira({ fontSize: 11 })] })).status, 'fail');
  assert.equal(run('web.min-text', makeCtx({ texts: [fira({ fontSize: 14 })] })).status, 'warning');
  assert.equal(run('web.min-text', makeCtx({ texts: [fira({ fontSize: 12 }), fira({ fontSize: 16 })] })).status, 'pass');
});

test('web.states: missing focus fails, other gaps warn', () => {
  const ctx = (states: string[]) => makeCtx({ isInteractive: true, states });
  assert.equal(run('web.states', ctx(['hover', 'focus', 'disabled'])).status, 'pass');
  assert.equal(run('web.states', ctx(['hovered', 'focused'])).status, 'warning');
  assert.equal(run('web.states', ctx(['hover', 'disabled'])).status, 'fail');
  assert.match(run('web.states', ctx(['hover', 'disabled'])).suggestion, /Focus/);
});

test('web.dark-mode', () => {
  assert.equal(run('web.dark-mode', makeCtx({ hasDarkMode: true })).status, 'pass');
  assert.equal(run('web.dark-mode', makeCtx({ hasDarkMode: false })).status, 'warning');
});

test('web.font: Fira Sans only', () => {
  assert.equal(run('web.font', makeCtx({ texts: [fira()] })).status, 'pass');
  assert.equal(run('web.font', makeCtx({ texts: [text({ fontFamily: 'Inter' })] })).status, 'warning');
});

test('web.type-scale: Ruby sizes', () => {
  assert.equal(run('web.type-scale', makeCtx({ texts: [12, 14, 16, 18, 20, 22, 24, 28, 32, 40, 56].map(s => fira({ fontSize: s })) })).status, 'pass');
  assert.equal(run('web.type-scale', makeCtx({ texts: [fira({ fontSize: 15 })] })).status, 'warning');
});

test('web.spacing: Ruby spacing scale, space-between gap skipped', () => {
  assert.equal(run('web.spacing', makeCtx({ layouts: [lay()] })).status, 'pass');
  assert.equal(run('web.spacing', makeCtx({ layouts: [lay({ paddingLeft: 10 })] })).status, 'warning');
  assert.equal(run('web.spacing', makeCtx({ layouts: [lay({ itemSpacing: 36 })] })).status, 'warning');
  assert.equal(run('web.spacing', makeCtx({ layouts: [lay({ itemSpacing: 37, spaceBetween: true })] })).status, 'pass');
});

test('web.radius: Ruby radii or fully rounded', () => {
  const r = (radius: number, height = 40) => makeCtx({ radii: [{ nodeId: 'r', name: 'R', radius, height }] });
  assert.equal(run('web.radius', r(6)).status, 'pass');
  assert.equal(run('web.radius', r(10)).status, 'warning');
  assert.equal(run('web.radius', r(20, 40)).status, 'pass');
});

test('web.size: icons and fixed control heights on Ruby size steps', () => {
  assert.equal(run('web.size', makeCtx({ icons: [box(24, 24)], sizedBoxes: [box(120, 40)] })).status, 'pass');
  assert.equal(run('web.size', makeCtx({ icons: [box(18, 18)] })).status, 'warning');
  assert.equal(run('web.size', makeCtx({ sizedBoxes: [box(120, 38)] })).status, 'warning');
  assert.equal(run('web.size', makeCtx({ sizedBoxes: [box(120, 38, { gridHeight: false })] })).status, 'pass');
  assert.equal(run('web.size', makeCtx({ sizedBoxes: [box(343, 210)] })).status, 'pass');
  assert.equal(rule('web.size').applies(makeCtx()), false);
});

test('web.color-tokens', () => {
  assert.equal(run('web.color-tokens', makeCtx({ paints: [{ nodeId: 'p', name: 'P', bound: true }] })).status, 'pass');
  assert.equal(run('web.color-tokens', makeCtx({ paints: [{ nodeId: 'p', name: 'P', bound: false }] })).status, 'warning');
});

test('web.label-case: sentence case, no ALL CAPS', () => {
  assert.equal(run('web.label-case', makeCtx({ texts: [fira({ characters: 'Save changes' })] })).status, 'pass');
  assert.equal(run('web.label-case', makeCtx({ texts: [fira({ characters: 'Save Changes' })] })).status, 'warning');
  assert.equal(run('web.label-case', makeCtx({ texts: [fira({ characters: 'SUBMIT' })] })).status, 'warning');
});

test('web.aria-name: icon-only or unlabeled field warns unless documented', () => {
  const r = rule('web.aria-name');
  assert.equal(r.applies(makeCtx()), false);
  const icon = { nodeId: 'i', name: 'Icon', width: 24, height: 24 };
  assert.equal(run('web.aria-name', makeCtx({ isInteractive: true, icons: [icon] })).status, 'warning');
  assert.match(run('web.aria-name', makeCtx({ isInteractive: true, icons: [icon] })).suggestion, /aria-label/);
  assert.equal(run('web.aria-name', makeCtx({ isInteractive: true, icons: [icon], ariaNotes: 'aria-label="Close"' })).status, 'pass');
  assert.equal(run('web.aria-name', makeCtx({ isInteractive: true, texts: [fira({ characters: 'Save' })] })).status, 'pass');
  const field = (texts: any[]) => makeCtx({ isInteractive: true, rootKind: 'text-field', texts });
  assert.equal(run('web.aria-name', field([fira({ name: 'Placeholder', characters: 'you@mail.com' })])).status, 'warning');
  assert.equal(run('web.aria-name', field([fira({ name: 'Label', characters: 'Email' }), fira({ name: 'Placeholder' })])).status, 'pass');
});

test('web.real-content: placeholder copy warns, real copy passes', () => {
  assert.equal(rule('web.real-content').applies(makeCtx()), false);
  const r = run('web.real-content', makeCtx({ texts: [fira({ characters: 'Label' }), fira({ characters: 'Lorem ipsum dolor' }), fira({ characters: 'Hovered' })] }));
  assert.equal(r.status, 'warning');
  assert.match(r.suggestion, /3 text layers use placeholder copy/);
  assert.match(r.suggestion, /Save profile/);
  assert.equal(run('web.real-content', makeCtx({ texts: [fira({ characters: 'Save changes' })] })).status, 'pass');
});
