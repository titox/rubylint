/** Pure helpers for adding missing interaction states to a component set. */

export const STATE_ORDER = ['Hover', 'Focus', 'Pressed', 'Disabled'] as const;
export type StateName = typeof STATE_ORDER[number];

const ALIASES: Record<string, StateName> = {
  hover: 'Hover', hovered: 'Hover',
  focus: 'Focus', focused: 'Focus', 'focus-visible': 'Focus',
  pressed: 'Pressed', active: 'Pressed', highlighted: 'Pressed',
  disabled: 'Disabled',
};

/** Union of missing states from several platform checks, canonical names and order */
export function mergeMissingStates(lists: Array<string[] | undefined>): StateName[] {
  const want = new Set<StateName>();
  for (const list of lists) for (const s of list || []) {
    const c = ALIASES[s.toLowerCase()];
    if (c) want.add(c);
  }
  return STATE_ORDER.filter(s => want.has(s));
}

const STATE_PROP_RE = /^(state|states|status|interaction)$/i;

export function findStateProperty(props: Record<string, { values: string[] }> | undefined): string | null {
  if (!props) return null;
  return Object.keys(props).find(k => STATE_PROP_RE.test(k)) ?? null;
}

function parse(name: string): Array<[string, string]> {
  if (!name.includes('=')) return [];
  return name.split(',').map(p => p.split('=').map(x => x.trim()) as [string, string]).filter(p => p.length === 2 && p[0]);
}

/** Variant name with `prop` set to `value` (replaced if present, appended otherwise) */
export function withState(name: string, prop: string, value: string): string {
  const parts = parse(name);
  const i = parts.findIndex(([k]) => k === prop);
  if (i >= 0) parts[i] = [prop, value];
  else parts.push([prop, value]);
  return parts.map(([k, v]) => `${k}=${v}`).join(', ');
}

const BASE_RE = /^(default|enabled|rest|normal|idle)$/i;

/** Index of the variant to copy: the default/enabled/rest one, else the first */
export function pickBaseIndex(names: string[], prop: string | null): number {
  if (prop) {
    const i = names.findIndex(n => parse(n).some(([k, v]) => k === prop && BASE_RE.test(v)));
    if (i >= 0) return i;
  }
  return 0;
}

const STATE_WORDS: Record<StateName, string[]> = {
  Hover: ['hover', 'hovered'],
  Focus: ['focus', 'focused'],
  Pressed: ['pressed', 'active'],
  Disabled: ['disabled'],
};

/** Token names to try for `state`, given the token bound in the default variant */
export function stateTokenCandidates(varName: string, state: StateName): string[] {
  const words = STATE_WORDS[state];
  const segs = varName.split('/');
  if (BASE_RE.test(segs[segs.length - 1])) {
    const stem = segs.slice(0, -1).join('/');
    return words.map(w => `${stem}/${w}`);
  }
  return words.flatMap(w => [`${varName}/${w}`, `${varName}-${w}`]);
}
