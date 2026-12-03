import { findStateProperty, pickBaseIndex, stateTokenCandidates, withState, type StateName } from './plan';

export interface StateRequest { state: StateName; mode: 'styled' | 'plain' }

export interface StateResult {
  state: StateName;
  success: boolean;
  message: string;
  nodeId?: string;
}

interface VarLike { id: string; name: string; variableCollectionId: string; resolvedType?: string }

/** Figma calls, injected so the builder can be tested with plain objects */
export interface StateDeps {
  getVariable(id: string): Promise<VarLike | null>;
  localColorVariables(): Promise<VarLike[]>;
  bindColor(paint: any, variable: VarLike): any;
  combineAsVariants(component: any): any;
}

const RUBY_FOCUS = { r: 0xf1 / 255, g: 0x2a / 255, b: 0x49 / 255 };
const GAP = 24;

/**
 * Add the requested states to the component set that owns `node` (converting a
 * lone component into a set). Each state is a copy of the default variant;
 * 'styled' also swaps tokens to their state counterparts, dims Disabled and
 * rings Focus.
 */
export async function createMissingStates(node: any, requests: StateRequest[], deps: StateDeps): Promise<StateResult[]> {
  const fail = (message: string) => requests.map(r => ({ state: r.state, success: false, message }));
  if (!node) return fail('Component not found');
  if (node.type === 'INSTANCE') return fail('Select the main component, not an instance, to add states');

  let set: any;
  if (node.type === 'COMPONENT_SET') set = node;
  else if (node.type === 'COMPONENT' && node.parent && node.parent.type === 'COMPONENT_SET') set = node.parent;
  else if (node.type === 'COMPONENT') {
    const original = node.name;
    node.name = 'State=Default';
    set = deps.combineAsVariants(node);
    set.name = original;
  } else return fail('States can only be added to a component or component set');

  let props: Record<string, { values: string[] }> | undefined;
  try { props = set.variantGroupProperties; } catch { props = undefined; }
  let prop = findStateProperty(props);
  if (!prop) {
    prop = 'State';
    for (const child of set.children) child.name = withState(child.name, prop, 'Default');
  }

  const variants: any[] = set.children.filter((c: any) => c.type === 'COMPONENT');
  if (variants.length === 0) return fail('Component set has no variants');
  const bases = basesPerCombination(variants, prop);
  const existing = new Set(variants.map(v => v.name));
  const vars = await deps.localColorVariables();

  const results: StateResult[] = [];
  for (const req of requests) {
    const made: any[] = [];
    const details: StyleDetail[] = [];
    for (const base of bases) {
      const name = withState(base.name, prop, req.state);
      if (existing.has(name)) continue;
      const copy = base.clone();
      set.appendChild(copy);
      copy.name = name;
      existing.add(name);
      place(set, copy, base);
      made.push(copy);
      details.push(req.mode === 'styled' ? await style(copy, req.state, vars, deps) : { text: 'plain copy — restyle it' });
    }
    if (!made.length) {
      results.push({ state: req.state, success: true, message: `${req.state} already exists` });
      continue;
    }
    const where = made.length === 1 ? made[0].name : `${made.length} variants`;
    results.push({ state: req.state, success: true, message: `Added ${req.state} to ${made.length === 1 ? '1 variant' : where} (${made.length === 1 ? where + ', ' : ''}${summarise(req.state, details)})`, nodeId: made[0].id });
  }
  return results;
}

/** One base per combination of the non-state properties: its default/enabled variant, else its first */
function basesPerCombination(variants: any[], prop: string): any[] {
  const groups = new Map<string, any[]>();
  for (const v of variants) {
    const key = withState(v.name, prop, '*');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(v);
  }
  return [...groups.values()].map(g => g[pickBaseIndex(g.map(v => v.name), prop)]);
}

interface StyleDetail { text: string; swapped?: number }

function summarise(state: StateName, details: StyleDetail[]): string {
  if (details.every(d => d.swapped === undefined)) return details[0].text;
  const total = details.reduce((n, d) => n + (d.swapped ?? 0), 0);
  const without = details.filter(d => !d.swapped).length;
  const word = state.toLowerCase();
  if (!total) return `plain copy — no ${word} tokens found, restyle it`;
  const base = `${total} colour${total !== 1 ? 's' : ''} switched to ${word} tokens`;
  return without ? `${base}; ${without} variant${without !== 1 ? 's' : ''} had no ${word} tokens — restyle ${without !== 1 ? 'them' : 'it'}` : base;
}

function place(set: any, copy: any, base: any): void {
  if (set.layoutMode && set.layoutMode !== 'NONE') return; // auto-layout set positions it
  const sameRow = set.children.filter((c: any) => c !== copy && Math.abs(c.y - base.y) < Math.max(1, base.height / 2));
  const right = Math.max(...sameRow.map((c: any) => c.x + c.width));
  copy.x = right + GAP;
  copy.y = base.y;
  const needW = copy.x + copy.width + GAP;
  const needH = copy.y + copy.height + GAP;
  if (typeof set.resizeWithoutConstraints === 'function' && (needW > set.width || needH > set.height)) {
    set.resizeWithoutConstraints(Math.max(set.width, needW), Math.max(set.height, needH));
  }
}

async function style(copy: any, state: StateName, vars: VarLike[], deps: StateDeps): Promise<StyleDetail> {
  if (state === 'Disabled') {
    copy.opacity = 0.4;
    return { text: 'at 40% opacity' };
  }
  if (state === 'Focus') {
    const ring = vars.find(v => /focus/i.test(v.name) && /(ring|border|outline|stroke)/i.test(v.name))
      ?? vars.find(v => /focus/i.test(v.name));
    const paint = { type: 'SOLID', color: RUBY_FOCUS };
    copy.strokes = [ring ? deps.bindColor(paint, ring) : paint];
    copy.strokeWeight = 2;
    copy.strokeAlign = 'OUTSIDE';
    return { text: ring ? `with a 2px ${ring.name} ring` : 'with a 2px #F12A49 ring (no focus token found)' };
  }
  // Hover / Pressed: swap each bound colour to its state token
  const byKey = new Map(vars.map(v => [`${v.variableCollectionId}|${v.name}`, v]));
  let swapped = 0;
  const visit = async (n: any) => {
    for (const key of ['fills', 'strokes']) {
      const list = n[key];
      if (!Array.isArray(list)) continue;
      let changed = false;
      const next = [];
      for (const p of list) {
        const id = p && p.boundVariables && p.boundVariables.color && p.boundVariables.color.id;
        const current = id ? await deps.getVariable(id) : null;
        const target = current && stateTokenCandidates(current.name, state)
          .map(c => byKey.get(`${current.variableCollectionId}|${c}`)).find(Boolean);
        if (target) { next.push(deps.bindColor(p, target)); changed = true; swapped++; } else next.push(p);
      }
      if (changed) n[key] = next;
    }
    if (Array.isArray(n.children)) for (const c of n.children) await visit(c);
  };
  await visit(copy);
  return { text: '', swapped };
}
