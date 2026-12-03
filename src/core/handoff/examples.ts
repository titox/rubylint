/** Which variants to picture for each state, and which variable modes make the dark example. */
import { canonicalState } from '../states/expected';

const STATE_PROP = /^(state|states|status|interaction)$/i;
const BASE = /^(default|enabled|rest|normal|idle)$/i;

function parse(name: string): Array<[string, string]> {
  if (!name.includes('=')) return [];
  return name.split(',').map(p => p.split('=').map(x => x.trim()) as [string, string]).filter(p => p.length === 2 && !!p[0]);
}

/** The default variant plus one variant per recognised state, all sharing the default's other properties */
export function pickStateVariants(names: string[]): { base: string; states: Record<string, string> } {
  const parsed = names.map(n => ({ n, parts: parse(n) }));
  const prop = parsed.flatMap(p => p.parts.map(([k]) => k)).find(k => STATE_PROP.test(k));
  if (!prop) return { base: names[0], states: {} };
  const valueOf = (parts: Array<[string, string]>) => (parts.find(([k]) => k === prop) || [, ''])[1];
  const others = (parts: Array<[string, string]>) => parts.filter(([k]) => k !== prop).map(([k, v]) => `${k}=${v}`).join(',');
  const base = parsed.find(p => BASE.test(valueOf(p.parts))) || parsed[0];
  const states: Record<string, string> = {};
  for (const p of parsed) {
    if (p === base || others(p.parts) !== others(base.parts)) continue;
    const c = canonicalState(valueOf(p.parts));
    if (c && !states[c]) states[c] = p.n;
  }
  return { base: base.n, states };
}

export function darkModeTargets(
  collections: Array<{ id: string; modes: Array<{ modeId: string; name: string }> }>,
  usedCollectionIds: string[]
): Array<{ collectionId: string; modeId: string }> {
  const used = new Set(usedCollectionIds);
  return collections.filter(c => used.has(c.id)).flatMap(c => {
    const dark = c.modes.find(m => /dark/i.test(m.name));
    return dark ? [{ collectionId: c.id, modeId: dark.modeId }] : [];
  });
}
