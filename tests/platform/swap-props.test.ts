import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readableSwapProperties } from '../../src/core/properties/swap';

const KEY = 'c7c7eada5e40b5c7b0be956c24f9e4b1e43f03d1';

test('instance-swap props show a short summary and the default icon name, not component keys', async () => {
  const props = [
    { name: 'icon', values: Array(400).fill(KEY), default: KEY },
    { name: 'show-icon', values: ['true', 'false'], default: 'true' },
  ];
  const defs = {
    'icon#12:3': { type: 'INSTANCE_SWAP', defaultValue: '5:6', preferredValues: Array(400).fill({ type: 'COMPONENT', key: KEY }) },
    'show-icon#1:2': { type: 'BOOLEAN', defaultValue: true },
  };
  const out = await readableSwapProperties(props, defs, async id => (id === '5:6' ? 'icon/arrow-right' : null));
  assert.deepEqual(out[0], { name: 'icon', values: ['Instance swap · 400 preferred icons'], default: 'icon/arrow-right' });
  assert.deepEqual(out[1], props[1]);
});

test('no preferred values and unknown default still read cleanly', async () => {
  const out = await readableSwapProperties([{ name: 'Badge', values: ['Component instance'], default: 'Component instance' }],
    { 'Badge#9:9': { type: 'INSTANCE_SWAP', defaultValue: 'x' } }, async () => null);
  assert.deepEqual(out[0], { name: 'Badge', values: ['Instance swap · any component'], default: 'Component instance' });
});
