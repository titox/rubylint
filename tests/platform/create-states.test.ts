import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMissingStates, type StateDeps } from '../../src/core/states/create-states';

let nextId = 100;
function comp(name: string, x = 0, extra: any = {}): any {
  const n: any = { id: `c${nextId++}`, type: 'COMPONENT', name, x, y: 0, width: 100, height: 40, opacity: 1, children: [], ...extra };
  n.clone = () => {
    const c = comp(n.name, n.x, { fills: n.fills && n.fills.map((p: any) => ({ ...p })), parent: n.parent });
    return c;
  };
  return n;
}
function set(children: any[], props: any): any {
  const s: any = { id: 'set', type: 'COMPONENT_SET', name: 'Button', children, width: 300, height: 100, layoutMode: 'NONE',
    variantGroupProperties: props };
  s.appendChild = (c: any) => { c.parent = s; if (!s.children.includes(c)) s.children.push(c); };
  s.resizeWithoutConstraints = (w: number, h: number) => { s.width = w; s.height = h; };
  children.forEach(c => (c.parent = s));
  return s;
}
const VARS = [
  { id: 'v1', name: 'color/interactive/default', variableCollectionId: 'col' },
  { id: 'v2', name: 'color/interactive/hover', variableCollectionId: 'col' },
  { id: 'v3', name: 'color/border/focus', variableCollectionId: 'col' },
];
const deps: StateDeps = {
  getVariable: async id => VARS.find(v => v.id === id) ?? null,
  localColorVariables: async () => VARS,
  bindColor: (p, v) => ({ ...p, boundVariables: { color: { type: 'VARIABLE_ALIAS', id: v.id } } }),
  combineAsVariants: (c: any) => set([c], { State: { values: ['Default'] } }),
};
const redFill = () => [{ type: 'SOLID', boundVariables: { color: { id: 'v1' } } }];

test('styled Hover swaps default tokens to hover tokens; Disabled dims; Focus rings', async () => {
  const s = set([comp('State=Default', 0, { fills: redFill() })], { State: { values: ['Default'] } });
  const out = await createMissingStates(s, [
    { state: 'Hover', mode: 'styled' }, { state: 'Focus', mode: 'styled' }, { state: 'Disabled', mode: 'styled' },
  ], deps);
  assert.deepEqual(s.children.map((c: any) => c.name), ['State=Default', 'State=Hover', 'State=Focus', 'State=Disabled']);
  assert.equal(s.children[1].fills[0].boundVariables.color.id, 'v2');
  assert.equal(s.children[2].strokes[0].boundVariables.color.id, 'v3');
  assert.equal(s.children[3].opacity, 0.4);
  assert.ok(out.every(r => r.success));
  assert.ok(s.children[3].x > s.children[2].x, 'placed to the right');
  assert.ok(s.width >= s.children[3].x + 100);
});

test('plain copies are unchanged; existing state is skipped', async () => {
  const s = set([comp('State=Default', 0, { fills: redFill() }), comp('State=Hover', 120)], { State: { values: ['Default', 'Hover'] } });
  const out = await createMissingStates(s, [{ state: 'Hover', mode: 'styled' }, { state: 'Disabled', mode: 'plain' }], deps);
  assert.equal(s.children.length, 3);
  assert.equal(s.children[2].opacity, 1);
  assert.match(out[0].message, /already exists/);
  assert.match(out[1].message, /plain copy/);
});

test('set without a State property gets one; other props are kept', async () => {
  const s = set([comp('Size=M'), comp('Size=S', 120)], { Size: { values: ['M', 'S'] } });
  await createMissingStates(s, [{ state: 'Disabled', mode: 'plain' }], deps);
  assert.deepEqual(s.children.map((c: any) => c.name), ['Size=M, State=Default', 'Size=S, State=Default', 'Size=M, State=Disabled', 'Size=S, State=Disabled']);
});

test('lone component is converted into a set named after it', async () => {
  const c = comp('Primary button', 0, { parent: { type: 'PAGE' } });
  const out = await createMissingStates(c, [{ state: 'Hover', mode: 'styled' }], deps);
  assert.equal(c.parent.type, 'COMPONENT_SET');
  assert.equal(c.parent.name, 'Primary button');
  assert.deepEqual(c.parent.children.map((x: any) => x.name), ['State=Default', 'State=Hover']);
  assert.match(out[0].message, /no hover tokens found/);
});

test('frames and instances are refused with a reason', async () => {
  assert.match((await createMissingStates({ type: 'FRAME' }, [{ state: 'Hover', mode: 'plain' }], deps))[0].message, /component/);
  assert.match((await createMissingStates({ type: 'INSTANCE' }, [{ state: 'Hover', mode: 'plain' }], deps))[0].message, /main component/);
});

test('a new state is built for every Type × Size combination, each in its own row', async () => {
  const names = [['Primary', 'SM'], ['Primary', 'XS'], ['Secondary', 'SM'], ['Secondary', 'XS']];
  const kids = names.map(([t, s], i) => {
    const c = comp(`Type=${t}, Size=${s}, State=Default`, 0, { fills: redFill() });
    c.y = i * 60;
    return c;
  });
  const s = set(kids, { Type: { values: ['Primary', 'Secondary'] }, Size: { values: ['SM', 'XS'] }, State: { values: ['Default'] } });
  s.height = 240;
  const out = await createMissingStates(s, [{ state: 'Disabled', mode: 'styled' }], deps);
  const added = s.children.slice(4);
  assert.deepEqual(added.map((c: any) => c.name), names.map(([t, z]) => `Type=${t}, Size=${z}, State=Disabled`));
  assert.ok(added.every((c: any) => c.opacity === 0.4));
  added.forEach((c: any, i: number) => { assert.equal(c.y, kids[i].y); assert.ok(c.x > kids[i].x); });
  assert.match(out[0].message, /4 variants/);
  assert.ok(s.width >= Math.max(...added.map((c: any) => c.x + c.width)));
});

test('only the missing combinations are added', async () => {
  const s = set([
    comp('Type=Primary, State=Default'), comp('Type=Secondary, State=Default'), comp('Type=Primary, State=Disabled', 120),
  ], { Type: { values: ['Primary', 'Secondary'] }, State: { values: ['Default', 'Disabled'] } });
  const out = await createMissingStates(s, [{ state: 'Disabled', mode: 'plain' }], deps);
  assert.deepEqual(s.children.slice(3).map((c: any) => c.name), ['Type=Secondary, State=Disabled']);
  assert.match(out[0].message, /1 variant\b/);
});
