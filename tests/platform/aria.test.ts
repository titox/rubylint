import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARIA, ariaFor, ariaMarkdown, ariaPromptLine, ariaAnnotationText, ARIA_MARK } from '../../src/core/a11y/aria';
import { auditInteractiveItem } from '../../src/core/states/expected';

test('every interactive kind has element, role, keyboard and name source', () => {
  for (const [kind, spec] of Object.entries(ARIA)) {
    assert.ok(spec.element && spec.role && spec.keyboard && spec.name, kind);
  }
  assert.equal(ARIA.button.element, '<button>');
  assert.equal(ARIA.link.element, '<a href>');
  assert.match(ARIA.selection.role, /switch/);
});

test('states map to aria-* per kind', () => {
  const attr = (kind: any, state: string) => ariaFor(kind).states.find(s => s.state === state)?.attr;
  assert.match(attr('text-field', 'Error')!, /aria-invalid/);
  assert.match(attr('text-field', 'Error')!, /aria-describedby/);
  assert.match(attr('select', 'Open')!, /aria-expanded/);
  assert.match(attr('selection', 'Selected')!, /aria-checked/);
  assert.match(attr('tab', 'Selected')!, /aria-selected/);
  assert.match(attr('button', 'Disabled')!, /disabled/);
  assert.match(attr('button', 'Focus')!, /focus-visible/);
});

test('audited items carry their aria spec', () => {
  const item = auditInteractiveItem({ nodeId: 'n', name: 'Email field', kind: 'text-field', states: [] });
  assert.equal(item.aria?.element, ARIA['text-field'].element);
});

test('markdown, prompt line and annotation text', () => {
  const item = auditInteractiveItem({ nodeId: 'n', name: 'Primary button', kind: 'button', states: ['Hover'] });
  const md = ariaMarkdown([item]);
  assert.match(md, /## Accessibility · ARIA/);
  assert.match(md, /\| Primary button \| `<button>`/);
  assert.match(md, /Enter, Space/);
  assert.match(ariaPromptLine(item), /^- Primary button \(Button\): use `<button>`/);
  const note = ariaAnnotationText(item);
  assert.ok(note.startsWith(ARIA_MARK));
  assert.match(note, /Keyboard/);
  assert.equal(ariaMarkdown([]), '');
});
