import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPlatformContext, type ContextDeps } from '../../src/core/platform/context';

const deps: ContextDeps = {
  isInteractive: () => true,
  contrastFor: () => 7,
  hasDarkMode: async (_n, ids) => ids.length > 0,
  brandFonts: async () => ['Inter'],
};

let id = 0;
const n = (o: any): any => {
  const node = { id: `n${++id}`, name: 'Node', visible: true, width: 40, height: 40, children: [], ...o };
  for (const c of node.children) c.parent = node;
  return node;
};
const textNode = (o: any = {}) => n({
  type: 'TEXT', name: 'Label', characters: 'Hi', fontSize: 16, fontName: { family: 'Roboto', style: 'Regular' }, textCase: 'ORIGINAL', fills: [], ...o,
});

test('skips hidden subtrees', async () => {
  const root = n({ type: 'COMPONENT', children: [n({ type: 'FRAME', visible: false, children: [textNode()] })] });
  const ctx = await buildPlatformContext(root, [], deps);
  assert.equal(ctx.texts.length, 0);
  assert.equal(ctx.sizedBoxes.length, 1); // root only
});

test('hidden text is excluded even when parent visible', async () => {
  const root = n({ type: 'COMPONENT', children: [textNode({ visible: false }), textNode({ id: 'shown' })] });
  const ctx = await buildPlatformContext(root, [], deps);
  assert.deepEqual(ctx.texts.map(t => t.nodeId), ['shown']);
});

test('component set hitArea is smallest variant and set is not a box', async () => {
  const big = n({ type: 'COMPONENT', id: 'big', width: 48, height: 48 });
  const small = n({ type: 'COMPONENT', id: 'small', width: 32, height: 32 });
  const set = n({ type: 'COMPONENT_SET', id: 'set', width: 200, height: 100, fills: [{ type: 'SOLID', visible: true, color: { r: 1, g: 1, b: 1 } }], children: [big, small] });
  const ctx = await buildPlatformContext(set, ['Hover'], deps);
  assert.equal(ctx.hitArea?.nodeId, 'small');
  assert.ok(!ctx.sizedBoxes.some(b => b.nodeId === 'set'));
  assert.equal(ctx.paints.length, 0); // set canvas fill ignored
  assert.deepEqual(ctx.states, ['hover']);
  assert.equal(ctx.rootNodeId, 'set');
});

test('variant auto-layout counts as root layout', async () => {
  const v = n({ type: 'COMPONENT', id: 'v', layoutMode: 'HORIZONTAL', width: 390, paddingLeft: 12, paddingRight: 12, paddingTop: 0, paddingBottom: 0, itemSpacing: 8 });
  const ctx = await buildPlatformContext(n({ type: 'COMPONENT_SET', children: [v] }), [], deps);
  assert.equal(ctx.layouts[0].isRoot, true);
  assert.equal(ctx.layouts[0].paddingLeft, 12);
});

test('mixed text segments produce one TextInfo each', async () => {
  const t = textNode({
    id: 'mx', fontSize: Symbol('mixed'), fontName: Symbol('mixed'),
    getStyledTextSegments: () => [
      { characters: 'Big ', fontSize: 17, fontName: { family: 'SF Pro', style: 'Bold' }, textCase: 'ORIGINAL' },
      { characters: 'small', fontSize: 12, fontName: { family: 'SF Pro', style: 'Regular' }, textCase: 'UPPER' },
    ],
  });
  const ctx = await buildPlatformContext(n({ type: 'COMPONENT', children: [t] }), [], deps);
  assert.deepEqual(ctx.texts.map(x => [x.nodeId, x.fontSize, x.fontStyle, x.textCase]), [['mx', 17, 'Bold', 'ORIGINAL'], ['mx', 12, 'Regular', 'UPPER']]);
  assert.equal(ctx.texts[0].contrast, 7);
});

test('paint bound via style id or variable counts as bound', async () => {
  const solid = (extra: any = {}) => ({ type: 'SOLID', visible: true, color: { r: 0, g: 0, b: 0 }, ...extra });
  const root = n({ type: 'COMPONENT', fills: [solid()], fillStyleId: 'S:abc', children: [
    n({ type: 'RECTANGLE', id: 'raw', fills: [solid()], fillStyleId: '' }),
    n({ type: 'RECTANGLE', id: 'var', fills: [solid({ boundVariables: { color: { id: 'VariableID:1' } } })] }),
    n({ type: 'RECTANGLE', id: 'img', fills: [{ type: 'IMAGE', visible: true }] }),
  ] });
  const ctx = await buildPlatformContext(root, [], deps);
  assert.deepEqual(ctx.paints.map(p => [p.nodeId === root.id ? 'root' : p.nodeId, p.bound]), [['root', true], ['raw', false], ['var', true]]);
  assert.equal(ctx.hasDarkMode, true); // deps got the variable id
  assert.deepEqual(ctx.brandFonts, ['Inter']);
});

test('icons detected by name or small square, not descended into', async () => {
  const icon = n({ type: 'INSTANCE', id: 'ic', name: 'Icon/Chevron', width: 24, height: 24, children: [n({ type: 'VECTOR', width: 10, height: 16 })] });
  const glyph = n({ type: 'VECTOR', id: 'g', width: 20, height: 20 });
  const ctx = await buildPlatformContext(n({ type: 'COMPONENT', children: [icon, glyph] }), [], deps);
  assert.deepEqual(ctx.icons.map(i => i.nodeId), ['ic', 'g']);
  assert.ok(!ctx.sizedBoxes.some(b => b.nodeId === 'ic'));
});

test('radii use cornerRadius, or topLeftRadius when mixed', async () => {
  const ctx = await buildPlatformContext(n({ type: 'COMPONENT', cornerRadius: 8, height: 40, children: [
    n({ type: 'RECTANGLE', id: 'mixed', cornerRadius: Symbol('mixed'), topLeftRadius: 6 }),
    n({ type: 'RECTANGLE', cornerRadius: 0 }),
  ] }), [], deps);
  assert.deepEqual(ctx.radii.map(r => r.radius), [8, 6]);
});

test('walks a 50-variant set with 20 children each in < 200 ms', async () => {
  const variants = Array.from({ length: 50 }, () => n({ type: 'COMPONENT', layoutMode: 'HORIZONTAL', paddingLeft: 8, paddingRight: 8, paddingTop: 8, paddingBottom: 8, itemSpacing: 4,
    children: Array.from({ length: 20 }, (_, i) => (i % 2 ? textNode() : n({ type: 'RECTANGLE', fills: [{ type: 'SOLID', visible: true, color: { r: 0, g: 0, b: 0 } }] }))) }));
  const t0 = performance.now();
  await buildPlatformContext(n({ type: 'COMPONENT_SET', children: variants }), [], deps);
  assert.ok(performance.now() - t0 < 200);
});

test('rootKind from set name; ariaNotes from description and annotations', async () => {
  const variant = n({ type: 'COMPONENT', name: 'State=Default', annotations: [{ labelMarkdown: 'aria-label="Close"' }] });
  const set = n({ type: 'COMPONENT_SET', name: 'Icon button', description: 'Closes the dialog', children: [variant] });
  const ctx = await buildPlatformContext(set, [], deps);
  assert.equal(ctx.rootKind, 'button');
  assert.match(ctx.ariaNotes!, /Closes the dialog/);
  assert.match(ctx.ariaNotes!, /aria-label="Close"/);
  const lone = await buildPlatformContext(n({ type: 'COMPONENT', name: 'Card', parent: set }), [], deps);
  assert.equal(lone.rootKind, 'button'); // variant analysed alone → owner set name
});
