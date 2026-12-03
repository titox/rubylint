import { buildPlatformContext, type ContextDeps } from './context';
import { evaluatePlatform } from './engine';
import { HIG_RULES } from './hig-rules';
import { M3_RULES } from './m3-rules';
import { WEB_RULES } from './web-rules';
import type { PlatformGuidelinesResult } from './types';

export type { ContextDeps } from './context';
export * from './types';

/** Evaluate all guideline sets (the UI picker decides which are shown) against one shared context */
export async function runPlatformGuidelines(node: SceneNode, states: string[], deps: ContextDeps): Promise<PlatformGuidelinesResult> {
  const ctx = await buildPlatformContext(node, states, deps);
  return {
    hig: evaluatePlatform('hig', HIG_RULES, ctx),
    m3: evaluatePlatform('m3', M3_RULES, ctx),
    web: evaluatePlatform('web', WEB_RULES, ctx),
  };
}

/** Dark appearance from variant names/properties or bound variable collections */
export async function detectDarkMode(node: SceneNode, variableIds: string[]): Promise<boolean> {
  const DARK = /dark/i;
  if (node.type === 'COMPONENT_SET') {
    if (node.children.some(c => DARK.test(c.name))) return true;
    try {
      const props = node.variantGroupProperties;
      if (Object.keys(props).some(k => props[k].values.some(v => DARK.test(v)))) return true;
    } catch { /* broken component set: fall through */ }
  }
  // A bound variable often aliases another collection (e.g. a one-mode component
  // collection → semantics with Light/Dark), so follow VARIABLE_ALIAS values up
  // to 4 levels. Visited variable ids stop alias loops.
  const MAX_ALIAS_DEPTH = 4;
  const seenCollections = new Set<string>();
  const visited = new Set<string>();
  const hasDark = async (id: string, depth: number): Promise<boolean> => {
    if (visited.has(id)) return false;
    visited.add(id);
    const variable = await figma.variables.getVariableByIdAsync(id);
    if (!variable) return false;
    if (!seenCollections.has(variable.variableCollectionId)) {
      seenCollections.add(variable.variableCollectionId);
      const collection = await figma.variables.getVariableCollectionByIdAsync(variable.variableCollectionId);
      if (collection && collection.modes.some(m => DARK.test(m.name))) return true;
    }
    if (depth >= MAX_ALIAS_DEPTH) return false;
    for (const value of Object.values(variable.valuesByMode || {})) {
      const v = value as any;
      if (v && typeof v === 'object' && v.type === 'VARIABLE_ALIAS' && typeof v.id === 'string') {
        if (await hasDark(v.id, depth + 1)) return true;
      }
    }
    return false;
  };
  for (const id of variableIds.slice(0, 50)) {
    if (await hasDark(id, 0)) return true;
  }
  return false;
}

export async function localTextStyleFonts(): Promise<string[]> {
  const styles = await figma.getLocalTextStylesAsync();
  return [...new Set(styles.map(s => s.fontName.family))];
}
