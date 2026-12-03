/** Instance-swap properties carry component keys (40-char hashes); turn them into something a person can read. */

type Prop = { name: string; values: string[]; default: string };
type Def = { type: string; defaultValue?: unknown; preferredValues?: unknown[] };

export async function readableSwapProperties(
  props: Prop[],
  defs: Record<string, Def> | undefined,
  nameOf: (nodeId: string) => Promise<string | null>
): Promise<Prop[]> {
  if (!defs) return props;
  const swaps = new Map<string, Def>();
  for (const [key, def] of Object.entries(defs)) {
    if (def && def.type === 'INSTANCE_SWAP') swaps.set(key.split('#')[0].trim().toLowerCase(), def);
  }
  if (!swaps.size) return props;
  return Promise.all(props.map(async p => {
    const def = swaps.get(p.name.trim().toLowerCase());
    if (!def) return p;
    const count = Array.isArray(def.preferredValues) ? def.preferredValues.length : 0;
    const noun = /icon/i.test(p.name) ? 'icon' : 'option';
    const values = [count ? `Instance swap · ${count} preferred ${noun}${count !== 1 ? 's' : ''}` : 'Instance swap · any component'];
    const name = typeof def.defaultValue === 'string' ? await nameOf(def.defaultValue).catch(() => null) : null;
    return { name: p.name, values, default: name || 'Component instance' };
  }));
}
