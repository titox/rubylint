import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mergeMissingStates, findStateProperty, withState, pickBaseIndex, stateTokenCandidates,
} from '../../src/core/states/plan';

test('mergeMissingStates dedupes across platforms in canonical order', () => {
  assert.deepEqual(mergeMissingStates([['Disabled', 'Pressed'], ['Hover', 'Focus', 'Disabled'], undefined]), ['Hover', 'Focus', 'Pressed', 'Disabled']);
  assert.deepEqual(mergeMissingStates([['Focused']]), ['Focus']);
  assert.deepEqual(mergeMissingStates([]), []);
});

test('findStateProperty finds State/States/Status/Interaction, case-insensitive', () => {
  assert.equal(findStateProperty({ Size: { values: ['S'] }, state: { values: ['Default'] } }), 'state');
  assert.equal(findStateProperty({ Interaction: { values: ['Rest'] } }), 'Interaction');
  assert.equal(findStateProperty({ Size: { values: ['S'] } }), null);
  assert.equal(findStateProperty(undefined), null);
});

test('withState replaces or appends the state value, keeping other props', () => {
  assert.equal(withState('Size=M, State=Default', 'State', 'Hover'), 'Size=M, State=Hover');
  assert.equal(withState('Size=M', 'State', 'Hover'), 'Size=M, State=Hover');
  assert.equal(withState('Button', 'State', 'Default'), 'State=Default');
});

test('pickBaseIndex prefers the default/enabled/rest variant', () => {
  assert.equal(pickBaseIndex(['State=Hover', 'State=Default'], 'State'), 1);
  assert.equal(pickBaseIndex(['Size=S, State=Enabled', 'Size=M, State=Rest'], 'State'), 0);
  assert.equal(pickBaseIndex(['State=Hover', 'State=Pressed'], 'State'), 0);
  assert.equal(pickBaseIndex(['Size=S'], null), 0);
});

test('stateTokenCandidates swaps the default segment, else appends', () => {
  assert.deepEqual(stateTokenCandidates('color/background/interactive/default', 'Hover'),
    ['color/background/interactive/hover', 'color/background/interactive/hovered']);
  assert.deepEqual(stateTokenCandidates('color/border/brand/enabled', 'Pressed'),
    ['color/border/brand/pressed', 'color/border/brand/active']);
  assert.deepEqual(stateTokenCandidates('brand-primary', 'Hover'), ['brand-primary/hover', 'brand-primary-hover', 'brand-primary/hovered', 'brand-primary-hovered']);
  assert.deepEqual(stateTokenCandidates('x/default', 'Disabled'), ['x/disabled']);
});
