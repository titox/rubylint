import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MEMORY_INDEX_KEY, clearAll, entryKey, fingerprintNode, loadEntry, normalizeIndex, saveEntry, touchIndex, type MemoryStorage,
} from '../../src/core/analysis-memory';

function fakeStorage(maxEntries = Infinity): MemoryStorage & { data: Map<string, any> } {
  const data = new Map<string, any>();
  return {
    data,
    getAsync: async k => data.get(k),
    setAsync: async (k, v) => {
      if (k.startsWith('rubylint-analysis:') && !data.has(k) && [...data.keys()].filter(x => x.startsWith('rubylint-analysis:')).length >= maxEntries) throw new Error('quota');
      data.set(k, v);
    },
    deleteAsync: async k => { data.delete(k); },
  };
}

test('index keeps newest first, drops junk and duplicates, caps at the limit', () => {
  assert.deepEqual(normalizeIndex(['a', 'b', 'a', '', 5, null, 'c'], 2), ['a', 'b']);
  assert.deepEqual(normalizeIndex('nope'), []);
  assert.deepEqual(touchIndex(['a', 'b', 'c'], 'c', 3), { index: ['c', 'a', 'b'], evicted: [] });
  assert.deepEqual(touchIndex(['a', 'b', 'c'], 'd', 3), { index: ['d', 'a', 'b'], evicted: ['c'] });
});

test('fingerprint is stable, and changes when a fill, text, size or child changes', () => {
  const make = (over: any = {}, kid: any = {}) => ({
    id: '1', type: 'COMPONENT', name: 'Button', width: 100, height: 40, fills: [{ type: 'SOLID', color: { r: 1, g: 0, b: 0 } }],
    children: [{ id: '2', type: 'TEXT', name: 'Label', characters: 'Go', fontSize: 14, ...kid }], ...over,
  });
  const base = fingerprintNode(make());
  assert.equal(fingerprintNode(make()), base);
  assert.notEqual(fingerprintNode(make({ fills: [{ type: 'SOLID', color: { r: 0, g: 0, b: 1 } }] })), base);
  assert.notEqual(fingerprintNode(make({ width: 101 })), base);
  assert.notEqual(fingerprintNode(make({}, { characters: 'Stop' })), base);
  assert.notEqual(fingerprintNode(make({ children: [] })), base);
});

test('fingerprint survives mixed (Symbol) values', () => {
  const node = { id: '1', type: 'TEXT', name: 't', fontSize: Symbol('mixed'), fills: Symbol('mixed') };
  assert.match(fingerprintNode(node), /^[0-9a-f]+:1$/);
});

test('save then load returns the latest entry for that component', async () => {
  const s = fakeStorage();
  await saveEntry(s, 'n1', { v: 1 });
  await saveEntry(s, 'n1', { v: 2 });
  assert.deepEqual(await loadEntry(s, 'n1'), { v: 2 });
  assert.equal(await loadEntry(s, 'other'), null);
  assert.deepEqual(s.data.get(MEMORY_INDEX_KEY), ['n1']);
});

test('only the last 50 components are remembered', async () => {
  const s = fakeStorage();
  for (let i = 0; i < 52; i++) await saveEntry(s, `n${i}`, { i });
  assert.equal(await loadEntry(s, 'n0'), null);
  assert.equal(await loadEntry(s, 'n1'), null);
  assert.deepEqual(await loadEntry(s, 'n2'), { i: 2 });
  assert.equal(s.data.get(MEMORY_INDEX_KEY).length, 50);
  assert.equal(s.data.has(entryKey('n0')), false);
});

test('a full storage drops the oldest entries instead of failing', async () => {
  const s = fakeStorage(2);
  await saveEntry(s, 'a', { v: 1 });
  await saveEntry(s, 'b', { v: 2 });
  const removed = await saveEntry(s, 'c', { v: 3 });
  assert.deepEqual(removed, ['a']);
  assert.equal(await loadEntry(s, 'a'), null);
  assert.deepEqual(await loadEntry(s, 'c'), { v: 3 });
});

test('an entry too big for an empty storage is skipped without throwing', async () => {
  const s = fakeStorage(0);
  await saveEntry(s, 'a', { v: 1 });
  assert.equal(await loadEntry(s, 'a'), null);
});

test('clear removes every entry and the index', async () => {
  const s = fakeStorage();
  await saveEntry(s, 'a', 1);
  await saveEntry(s, 'b', 2);
  assert.equal(await clearAll(s), 2);
  assert.equal(s.data.size, 0);
  assert.equal(await clearAll(s), 0);
});
