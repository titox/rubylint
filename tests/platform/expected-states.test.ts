import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyInteractive, auditInteractiveItem, STATE_INFO } from '../../src/core/states/expected';

test('classifyInteractive recognises common controls by name', () => {
  assert.equal(classifyInteractive('Button/Primary'), 'button');
  assert.equal(classifyInteractive('icon-btn'), 'button');
  assert.equal(classifyInteractive('Link'), 'link');
  assert.equal(classifyInteractive('Text field'), 'text-field');
  assert.equal(classifyInteractive('Input / Email'), 'text-field');
  assert.equal(classifyInteractive('Checkbox'), 'selection');
  assert.equal(classifyInteractive('Switch'), 'selection');
  assert.equal(classifyInteractive('Dropdown'), 'select');
  assert.equal(classifyInteractive('Tab'), 'tab');
  assert.equal(classifyInteractive('Card'), null);
  assert.equal(classifyInteractive('Table row'), null, 'tab inside another word is not a tab');
});

test('button: found states via aliases, missing listed with reasons', () => {
  const r = auditInteractiveItem({ nodeId: 'n', name: 'Button', kind: 'button', states: ['Default', 'hovered', 'Active'] });
  assert.deepEqual(r.found, ['Hover', 'Pressed']);
  assert.deepEqual(r.missing.map(m => m.state), ['Focus', 'Disabled']);
  assert.match(r.missing[0].why, /2\.4\.7/);
});

test('text field expects Hover, Focus, Disabled, Error, Filled', () => {
  const r = auditInteractiveItem({ nodeId: 'n', name: 'Input', kind: 'text-field', states: ['default', 'focus', 'invalid'] });
  assert.deepEqual(r.found, ['Focus', 'Error']);
  assert.deepEqual(r.missing.map(m => m.state), ['Hover', 'Disabled', 'Filled']);
});

test('link expects Visited, not Disabled', () => {
  const r = auditInteractiveItem({ nodeId: 'n', name: 'Link', kind: 'link', states: [] });
  assert.deepEqual(r.missing.map(m => m.state), ['Hover', 'Focus', 'Pressed', 'Visited']);
});

test('every state has an explanation', () => {
  for (const [k, v] of Object.entries(STATE_INFO)) assert.ok(v.length > 10, k);
});
