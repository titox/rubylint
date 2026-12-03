import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HIG_RULES } from '../../src/core/platform/hig-rules';
import { M3_RULES } from '../../src/core/platform/m3-rules';
import { buildPlatformContext, type ContextDeps } from '../../src/core/platform/context';
import { makeCtx, text } from './fixtures';

const hig = (id: string) => HIG_RULES.find(r => r.id === id)!;
const m3 = (id: string) => M3_RULES.find(r => r.id === id)!;

// Finding 1: unmeasured contrast must not score a pass
test('unmeasured contrast is a warning, never a pass', () => {
  const ctx = makeCtx({ texts: [text({ contrast: null }), text({ contrast: null })] });
  // User ruling 2026-11-21: unmeasurable text is a warning (check manually), not N/A
  assert.equal(hig('hig.contrast').check(ctx).status, 'warning');
  assert.equal(m3('m3.contrast').check(ctx).status, 'warning');
  assert.equal(hig('hig.contrast').applies(makeCtx({ texts: [text({ contrast: null }), text({ contrast: 5 })] })), true);
});

// Finding 3: acronyms and paragraphs are not label-case violations
test('short acronyms are not ALL CAPS labels', () => {
  for (const c of ['OK', 'FAQ', 'USA']) {
    assert.equal(hig('hig.label-case').check(makeCtx({ texts: [text({ characters: c })] })).status, 'pass', c);
    assert.equal(m3('m3.label-case').check(makeCtx({ texts: [text({ characters: c })] })).status, 'pass', c);
  }
  assert.equal(hig('hig.label-case').check(makeCtx({ texts: [text({ characters: 'SAVE' })] })).status, 'warning');
  assert.equal(hig('hig.label-case').check(makeCtx({ texts: [text({ characters: 'GO NOW' })] })).status, 'warning');
});

test('m3 sentence case only applies to short single-sentence labels', () => {
  const run = (c: string) => m3('m3.label-case').check(makeCtx({ texts: [text({ characters: c })] })).status;
  assert.equal(run('Done. Next Step'), 'pass');
  assert.equal(run('Your Order Has Been Placed And Will Arrive Soon'), 'pass');
  assert.equal(run('Add To Cart'), 'warning');
});

// Finding 7: hug/fill sizes are not checked against the 4dp grid
test('grid ignores hug and fill axes', async () => {
  const deps: ContextDeps = { isInteractive: () => false, contrastFor: () => null, hasDarkMode: async () => false, brandFonts: async () => [] };
  const child = { id: 'hug', name: 'Chip', type: 'FRAME', visible: true, width: 73.5, height: 32, layoutSizingHorizontal: 'HUG', layoutSizingVertical: 'FIXED', children: [] };
  const root: any = { id: 'root', name: 'Row', type: 'COMPONENT', visible: true, width: 200, height: 40, layoutMode: 'HORIZONTAL',
    paddingLeft: 8, paddingRight: 8, paddingTop: 4, paddingBottom: 4, itemSpacing: 8, children: [child] };
  (child as any).parent = root;
  const ctx = await buildPlatformContext(root, [], deps);
  assert.equal(m3('m3.spacing-grid').check(ctx).status, 'pass');
  const box = ctx.sizedBoxes.find(b => b.nodeId === 'hug')!;
  assert.equal(box.gridWidth, false);
  assert.equal(box.gridHeight, true);
});

test('grid skips itemSpacing when distribution is space-between', () => {
  const ctx = makeCtx({ layouts: [{ nodeId: 'L', name: 'Row', width: 200, paddingLeft: 8, paddingRight: 8, paddingTop: 8, paddingBottom: 8, itemSpacing: 37, isRoot: true, spaceBetween: true }] });
  assert.equal(m3('m3.spacing-grid').check(ctx).status, 'pass');
});
