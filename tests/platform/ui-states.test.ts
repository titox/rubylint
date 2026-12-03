import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const html = readFileSync(join(process.cwd(), 'ui-enhanced.html'), 'utf8');
const fn = html.match(/function missingStatesFor\(pg\) \{[\s\S]*?\n    \}\n/);
const make = (selected: string[]) => new Function('selectedPlatforms', 'STATE_ORDER',
  `${fn ? fn[0] : 'throw new Error("missingStatesFor not found")'}; return missingStatesFor;`)(selected, ['Hover', 'Focus', 'Pressed', 'Disabled']);
const pg = {
  hig: { checks: [{ ruleId: 'hig.states', missingStates: ['Pressed', 'Disabled'] }] },
  web: { checks: [{ ruleId: 'web.states', missingStates: ['Hover', 'Disabled'] }, { ruleId: 'web.font' }] },
};

test('missing states come only from ticked platforms, merged in order', () => {
  assert.deepEqual(make(['web'])(pg), ['Hover', 'Disabled']);
  assert.deepEqual(make(['hig', 'web'])(pg), ['Hover', 'Pressed', 'Disabled']);
  assert.deepEqual(make(['m3'])(pg), []);
  assert.deepEqual(make(['web'])(null), []);
});
