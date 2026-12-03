import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeAriaAnnotations, type AnnotateDeps } from '../../src/core/a11y/annotate';
import { ARIA_MARK } from '../../src/core/a11y/aria';
import { auditInteractiveItem } from '../../src/core/states/expected';

const item = (nodeId: string, kind: any = 'button') => auditInteractiveItem({ nodeId, name: 'Btn', kind, states: [] });

test('writes one ARIA annotation per item, keeps others, replaces its own', async () => {
  const nodes: Record<string, any> = {
    a: { annotations: [{ labelMarkdown: 'Designer note' }, { labelMarkdown: ARIA_MARK + '\nold' }] },
    b: { annotations: [] },
  };
  const deps: AnnotateDeps = { getNode: async id => nodes[id] ?? null, categoryId: async () => 'cat' };
  const out = await writeAriaAnnotations([item('a'), item('b', 'link'), item('missing')], deps);
  assert.equal(nodes.a.annotations.length, 2);
  assert.equal(nodes.a.annotations[0].labelMarkdown, 'Designer note');
  assert.match(nodes.a.annotations[1].labelMarkdown, /<button>/);
  assert.equal(nodes.a.annotations[1].categoryId, 'cat');
  assert.match(nodes.b.annotations[0].labelMarkdown, /<a href>/);
  assert.deepEqual([out.written, out.failed.length], [2, 1]);
});

test('a node that refuses annotations is reported, not thrown', async () => {
  const bad = { get annotations() { return []; }, set annotations(_v) { throw new Error('nope'); } };
  const out = await writeAriaAnnotations([item('x')], { getNode: async () => bad, categoryId: async () => null });
  assert.equal(out.written, 0);
  assert.match(out.failed[0], /nope/);
});
