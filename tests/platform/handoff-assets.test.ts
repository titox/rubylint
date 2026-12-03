import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSnippets, componentIdentifier } from '../../src/core/handoff/snippets';
import { layoutCallouts } from '../../src/core/handoff/anatomy';
import { pickStateVariants, darkModeTargets } from '../../src/core/handoff/examples';

test('component identifier is PascalCase from the layer path', () => {
  assert.equal(componentIdentifier('button/floating-double'), 'ButtonFloatingDouble');
  assert.equal(componentIdentifier('Primary button'), 'PrimaryButton');
});

test('snippets: React props from Figma properties, HTML from the ARIA element', () => {
  const props = [
    { name: 'label', values: ['Save'], default: 'Save' },
    { name: 'icon', values: ['Instance swap · 400 preferred icons'], default: 'icon/arrow-right' },
    { name: 'show-badge', values: ['true', 'false'], default: 'true' },
    { name: 'show-icon', values: ['true', 'false'], default: 'false' },
    { name: 'Size', values: ['SM', 'XS'], default: 'SM' },
    { name: 'state', values: ['enabled', 'hovered', 'disabled'], default: 'enabled' },
  ];
  const s = buildSnippets({ componentName: 'button/floating-double', kind: 'button', properties: props });
  assert.equal(s.react, '<ButtonFloatingDouble\n  label="Save"\n  icon={<Icon name="arrow-right" />}\n  showBadge\n  size="SM"\n/>');
  assert.equal(s.html, '<button type="button" class="button-floating-double">Save</button>');
  assert.match(buildSnippets({ componentName: 'Email field', kind: 'text-field', properties: [] }).html, /<label for="email-field">Label<\/label>\n<input id="email-field" type="text">/);
  assert.match(buildSnippets({ componentName: 'Help', kind: 'link', properties: [] }).html, /^<a href="#">Link text<\/a>$/);
});

test('state variants: one per found state, matching the default combination', () => {
  const names = ['Size=SM, State=Default', 'Size=SM, State=Hovered', 'Size=XS, State=Hovered', 'Size=SM, State=Disabled', 'Size=XS, State=Default'];
  assert.deepEqual(pickStateVariants(names), { base: 'Size=SM, State=Default', states: { Hover: 'Size=SM, State=Hovered', Disabled: 'Size=SM, State=Disabled' } });
  assert.deepEqual(pickStateVariants(['Primary']), { base: 'Primary', states: {} });
});

test('dark mode targets: collections with a dark mode used by the component', () => {
  const cols = [
    { id: 'c1', modes: [{ modeId: 'l', name: 'Light' }, { modeId: 'd', name: 'Dark' }] },
    { id: 'c2', modes: [{ modeId: 'x', name: 'Default' }] },
  ];
  assert.deepEqual(darkModeTargets(cols, ['c1', 'c2']), [{ collectionId: 'c1', modeId: 'd' }]);
  assert.deepEqual(darkModeTargets(cols, ['c2']), []);
});

test('anatomy callouts alternate sides and never overlap', () => {
  const parts = [
    { name: 'icon', x: 10, y: 10, width: 20, height: 20 },
    { name: 'label', x: 40, y: 12, width: 80, height: 16 },
    { name: 'badge', x: 130, y: 8, width: 20, height: 20 },
    { name: 'secondary', x: 170, y: 10, width: 60, height: 20 },
  ];
  const out = layoutCallouts(parts, { width: 240, height: 40 }, { gap: 24, labelHeight: 20 });
  assert.deepEqual(out.map(c => c.side), ['left', 'right', 'left', 'right']);
  assert.deepEqual(out.map(c => c.number), [1, 2, 3, 4]);
  const left = out.filter(c => c.side === 'left').map(c => c.labelY).sort((a, b) => a - b);
  for (let i = 1; i < left.length; i++) assert.ok(left[i] - left[i - 1] >= 20);
  // lines meet each part on the edge facing its label, so they never cross the part
  assert.equal(out[0].anchorX, 10);
  assert.equal(out[1].anchorX, 120);
  assert.equal(out[0].anchorY, 20);
});
