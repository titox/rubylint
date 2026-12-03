/** Figma side of the HTML handoff: pictures (default, states, dark mode, anatomy) and code snippets. */
import { extractActualComponentProperties } from '../core/component-analyzer';
import { classifyInteractive } from '../core/states/expected';
import { buildSnippets } from '../core/handoff/snippets';
import { pickStateVariants, darkModeTargets } from '../core/handoff/examples';
import { layoutCallouts } from '../core/handoff/anatomy';

export interface HandoffAssets {
  hero: string | null;
  states: Record<string, string>;
  dark: { light: string; dark: string } | null;
  anatomy: { image: string; parts: string[] } | null;
  snippets: { react: string; html: string } | null;
  errors: string[];
}

const MAX_STATE_IMAGES = 8;
const ANNOTATION = { r: 0.976, g: 0.451, b: 0.086 }; // orange, distinct from Ruby red (Curtis: annotations in their own colour)

async function png(node: SceneNode): Promise<string> {
  const bytes = await node.exportAsync({ format: 'PNG', constraint: { type: 'SCALE', value: 2 } });
  return `data:image/png;base64,${figma.base64Encode(bytes)}`;
}

function collectionIdsUsed(node: SceneNode, out: Set<string>, varIds: Set<string>): void {
  const anyNode = node as any;
  for (const key of ['fills', 'strokes']) {
    const list = anyNode[key];
    if (Array.isArray(list)) for (const p of list) { const id = p?.boundVariables?.color?.id; if (id) varIds.add(id); }
  }
  if ('children' in node) for (const c of node.children) collectionIdsUsed(c as SceneNode, out, varIds);
}

export async function buildHandoffAssets(nodeId: string): Promise<HandoffAssets> {
  const result: HandoffAssets = { hero: null, states: {}, dark: null, anatomy: null, snippets: null, errors: [] };
  let node = await figma.getNodeByIdAsync(nodeId);
  if (node && node.type === 'INSTANCE') node = await (node as InstanceNode).getMainComponentAsync();
  if (!node) { result.errors.push('Component not found'); return result; }
  const owner: BaseNode = node.type === 'COMPONENT' && node.parent?.type === 'COMPONENT_SET' ? node.parent : node;

  // Pick the default variant and one variant per state
  let base: ComponentNode | null = null;
  const stateNodes: Record<string, ComponentNode> = {};
  if (owner.type === 'COMPONENT_SET') {
    const variants = owner.children.filter(c => c.type === 'COMPONENT') as ComponentNode[];
    const pick = pickStateVariants(variants.map(v => v.name));
    base = variants.find(v => v.name === pick.base) || variants[0] || null;
    for (const [state, name] of Object.entries(pick.states).slice(0, MAX_STATE_IMAGES)) {
      const v = variants.find(x => x.name === name);
      if (v) stateNodes[state] = v;
    }
  } else if (owner.type === 'COMPONENT') {
    base = owner as ComponentNode;
  }
  if (!base) { result.errors.push('Not a component'); return result; }

  try { result.hero = await png(base); } catch (e) { result.errors.push(`Default image: ${String(e)}`); }
  for (const [state, v] of Object.entries(stateNodes)) {
    try { result.states[state] = await png(v); } catch { /* skip that state */ }
  }

  // Light / dark: an instance with the dark mode forced on each collection that has one
  const temps: SceneNode[] = [];
  try {
    const varIds = new Set<string>();
    collectionIdsUsed(base, new Set(), varIds);
    // Follow aliases (component tokens → semantic → primitive) so a dark mode upstream is found
    const collectionIds = new Set<string>();
    const seen = new Set<string>();
    let frontier = [...varIds].slice(0, 60);
    for (let depth = 0; depth < 4 && frontier.length; depth++) {
      const next: string[] = [];
      for (const id of frontier) {
        if (seen.has(id)) continue;
        seen.add(id);
        const v = await figma.variables.getVariableByIdAsync(id);
        if (!v) continue;
        collectionIds.add(v.variableCollectionId);
        for (const val of Object.values(v.valuesByMode)) {
          if (val && typeof val === 'object' && (val as any).type === 'VARIABLE_ALIAS') next.push((val as any).id);
        }
      }
      frontier = next.slice(0, 120);
    }
    const collections = (await Promise.all([...collectionIds].map(id => figma.variables.getVariableCollectionByIdAsync(id))))
      .filter((c): c is VariableCollection => !!c);
    const targets = darkModeTargets(collections.map(c => ({ id: c.id, modes: c.modes })), [...collectionIds]);
    if (targets.length && result.hero) {
      const inst = base.createInstance();
      temps.push(inst);
      inst.x = base.absoluteBoundingBox ? base.absoluteBoundingBox.x : 0;
      inst.y = (base.absoluteBoundingBox ? base.absoluteBoundingBox.y : 0) - inst.height - 4000;
      for (const t of targets) {
        const col = collections.find(c => c.id === t.collectionId);
        if (col) inst.setExplicitVariableModeForCollection(col, t.modeId);
      }
      const darkPng = await png(inst);
      // Identical pictures mean this component's colours don't change in dark mode: nothing to show
      if (darkPng !== result.hero) result.dark = { light: result.hero, dark: darkPng };
    }
  } catch (e) {
    result.errors.push(`Dark mode: ${e instanceof Error ? e.message : String(e)}`);
  }

  // Anatomy: the default variant with numbered orange callouts on its main parts
  try {
    await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
    await figma.loadFontAsync({ family: 'Inter', style: 'Semi Bold' });
    const inst = base.createInstance();
    let partsRoot: SceneNode = inst;
    while ('children' in partsRoot && partsRoot.children.length === 1 && 'children' in partsRoot.children[0]) partsRoot = partsRoot.children[0];
    const kids = ('children' in partsRoot ? partsRoot.children : []).filter(c => c.visible).slice(0, 8);
    const instBox = inst.absoluteTransform;
    const parts = [{ name: 'container', x: 0, y: 0, width: inst.width, height: inst.height }].concat(kids.map(k => {
      const t = k.absoluteTransform;
      return { name: k.name, x: t[0][2] - instBox[0][2], y: t[1][2] - instBox[1][2], width: k.width, height: k.height };
    }));
    if (parts.length >= 2) {
      const PAD = 170, TOP = 32;
      const frame = figma.createFrame();
      temps.push(frame);
      frame.name = 'RubyLint anatomy (temporary)';
      frame.fills = [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }];
      const callouts = layoutCallouts(parts, { width: inst.width, height: inst.height }, { gap: 28, labelHeight: 22 });
      const lowest = Math.max(inst.height, ...callouts.map(c => c.labelY + 22));
      frame.resizeWithoutConstraints(inst.width + PAD * 2, lowest + TOP * 2);
      frame.x = (base.absoluteBoundingBox ? base.absoluteBoundingBox.x : 0);
      frame.y = (base.absoluteBoundingBox ? base.absoluteBoundingBox.y : 0) - frame.height - 8000;
      frame.appendChild(inst);
      inst.x = PAD; inst.y = TOP;
      for (const c of callouts) {
        const ax = PAD + c.anchorX, ay = TOP + c.anchorY;
        const lx = PAD + c.labelX, ly = TOP + c.labelY + 11;
        const line = figma.createVector();
        line.vectorPaths = [{ windingRule: 'NONZERO', data: `M ${lx} ${ly} L ${ax} ${ay}` }];
        line.strokes = [{ type: 'SOLID', color: ANNOTATION }];
        line.strokeWeight = 1;
        frame.appendChild(line);
        const dot = figma.createEllipse();
        dot.resize(6, 6); dot.x = ax - 3; dot.y = ay - 3;
        dot.fills = [{ type: 'SOLID', color: ANNOTATION }];
        frame.appendChild(dot);
        const badge = figma.createEllipse();
        badge.resize(20, 20);
        badge.fills = [{ type: 'SOLID', color: ANNOTATION }];
        badge.x = c.side === 'left' ? lx - 20 : lx; badge.y = ly - 10;
        frame.appendChild(badge);
        const num = figma.createText();
        num.fontName = { family: 'Inter', style: 'Semi Bold' }; num.fontSize = 11; num.characters = String(c.number);
        num.fills = [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }];
        num.textAlignHorizontal = 'CENTER'; num.resize(20, num.height);
        num.x = badge.x; num.y = ly - num.height / 2;
        frame.appendChild(num);
        const label = figma.createText();
        label.fontName = { family: 'Inter', style: 'Regular' }; label.fontSize = 12; label.characters = c.name.slice(0, 22);
        label.fills = [{ type: 'SOLID', color: { r: 0.2, g: 0.2, b: 0.2 } }];
        label.x = c.side === 'left' ? badge.x - label.width - 6 : badge.x + 26; label.y = ly - label.height / 2;
        frame.appendChild(label);
      }
      result.anatomy = { image: await png(frame), parts: callouts.map(c => c.name) };
    } else {
      inst.remove();
    }
  } catch (e) {
    result.errors.push(`Anatomy: ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    for (const t of temps) { try { if (!t.removed) t.remove(); } catch { /* already gone */ } }
  }

  // Code snippets
  try {
    const properties = await extractActualComponentProperties(owner as SceneNode, owner as SceneNode);
    result.snippets = buildSnippets({ componentName: owner.name, kind: classifyInteractive(owner.name), properties });
  } catch (e) {
    result.errors.push(`Snippets: ${e instanceof Error ? e.message : String(e)}`);
  }
  return result;
}
