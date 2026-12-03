import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { auditInteractiveItem } from '../../src/core/states/expected';
import { ariaMarkdown, ariaPromptLine } from '../../src/core/a11y/aria';

const html = readFileSync(join(process.cwd(), 'ui-enhanced.html'), 'utf8');
const grab = (name: string) => {
  const m = html.match(new RegExp(`function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}\\n`));
  if (!m) throw new Error(`${name} not found`);
  return m[0];
};
const esc = (s: string) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ui = new Function('escapeHtml', `${grab('ariaStateList')}${grab('ariaMarkdownSection')}${grab('ariaPromptSection')}${grab('ariaCardLine')}
  return { ariaMarkdownSection, ariaPromptSection, ariaCardLine };`)(esc);

const items = [
  auditInteractiveItem({ nodeId: '1', name: 'Save button', kind: 'button', states: [] }),
  auditInteractiveItem({ nodeId: '2', name: 'Email | field', kind: 'text-field', states: [] }),
];

test('UI markdown matches the core ARIA section', () => {
  assert.equal(ui.ariaMarkdownSection(items), ariaMarkdown(items as any));
  assert.equal(ui.ariaMarkdownSection([]), '');
});

test('UI prompt lists one core line per item', () => {
  const out = ui.ariaPromptSection(items);
  assert.match(out, /## ARIA & keyboard/);
  for (const i of items) assert.ok(out.includes(ariaPromptLine(i as any)), i.name);
  assert.equal(ui.ariaPromptSection([]), '');
});

test('card line shows element and keyboard, escaped', () => {
  const out = ui.ariaCardLine(items[0]);
  assert.match(out, /&lt;button&gt;/);
  assert.match(out, /Enter, Space/);
  assert.equal(ui.ariaCardLine({ name: 'x' }), '');
});
