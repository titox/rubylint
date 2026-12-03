import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const html = readFileSync(join(process.cwd(), 'ui-enhanced.html'), 'utf8');
const fn = html.match(/function renderInteractiveItems\(items\) \{[\s\S]*?\n    \}\n/);
const esc = (s: string) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ariaLine = html.match(/function ariaCardLine\(item\) \{[\s\S]*?\n    \}\n/);
const render = new Function('escapeHtml', 'jsAttr', 'KIND_ICON', 'FIXABLE_STATES',
  `${ariaLine ? ariaLine[0] : ''}${fn ? fn[0] : 'throw new Error("renderInteractiveItems not found")'}; return renderInteractiveItems;`)(
  esc, esc, { button: 'B', link: 'L' }, ['Hover', 'Focus', 'Pressed', 'Disabled']);

const root = { nodeId: '1:2', name: 'Primary <button>', kind: 'button', kindLabel: 'Button', isRoot: true,
  found: ['Hover'], missing: [{ state: 'Focus', why: 'needs ring (WCAG 2.4.7)' }, { state: 'Disabled', why: 'dimmed' }] };
const nested = { nodeId: '3:4', name: 'Help link', kind: 'link', kindLabel: 'Link', isRoot: false,
  found: ['Hover', 'Focus', 'Pressed', 'Visited'], missing: [] };

test('lists missing states with reasons and escapes names', () => {
  const out = render([root]);
  assert.match(out, /<strong>Focus<\/strong> missing — needs ring \(WCAG 2\.4\.7\)/);
  assert.match(out, /1\/3 states/);
  assert.match(out, /Primary &lt;button&gt;/);
  assert.match(out, /Fix all &amp; recheck/);
});

test('nested complete items say so and get no fix hint', () => {
  const out = render([nested]);
  assert.match(out, /Nested · 4\/4 states/);
  assert.match(out, /All expected states are defined/);
  assert.doesNotMatch(out, /Fix all/);
});

test('no items renders nothing', () => {
  assert.equal(render([]), '');
  assert.equal(render(undefined), '');
});
