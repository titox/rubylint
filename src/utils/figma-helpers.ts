/// <reference types="@figma/plugin-typings" />

import { ValidNodeType } from '../types';

/**
 * Validate if an API key looks like a valid Claude API key
 */
export function isValidApiKeyFormat(apiKey: string): boolean {
  const trimmedKey = apiKey.trim();
  // Claude API keys typically start with 'sk-ant-' and are longer
  return trimmedKey.length > 40 && trimmedKey.startsWith('sk-ant-');
}

/**
 * Validate if a node is suitable for analysis
 */
export function isValidNodeForAnalysis(node: SceneNode): boolean {
  const validTypes: ValidNodeType[] = ['FRAME', 'COMPONENT', 'COMPONENT_SET', 'INSTANCE', 'GROUP'];

  // Check if it's a valid type
  if (!validTypes.includes(node.type as ValidNodeType)) {
    return false;
  }

  // Special check for component sets - always allow them for analysis
  if (node.type === 'COMPONENT_SET') {
    // Component sets are always valid for analysis, even if they have errors
    // The error handling is done in the component-analyzer when accessing properties
    return true;
  }

  return true;
}

/**
 * Convert RGB values to hex color string
 */
export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number): string => {
    const hex = Math.round(n * 255).toString(16);
    return hex.length === 1 ? '0' + hex : hex;
  };
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

// ---------------------------------------------------------------------------
// Variable id → Variable lookup cache
//
// Token extraction calls getVariableName/getVariableValue once per bound
// variable per node; the same variable ids repeat heavily across a component
// tree. Cache the async lookups for the duration of an extraction run.
// Promises are cached (rather than resolved values) so concurrent lookups for
// the same id share a single figma.variables.getVariableByIdAsync call.
// ---------------------------------------------------------------------------
const variableByIdCache = new Map<string, Promise<Variable | null>>();

/**
 * Clear the variable id → Variable lookup cache.
 * Call at the start of a fresh extraction so renamed/edited variables are
 * picked up, while lookups within a single extraction stay cached.
 */
export function clearVariableLookupCache(): void {
  variableByIdCache.clear();
}

/**
 * Cached wrapper around figma.variables.getVariableByIdAsync.
 * Errors resolve to null (matching previous per-call catch behavior).
 */
function getVariableByIdCached(variableId: string): Promise<Variable | null> {
  let cached = variableByIdCache.get(variableId);
  if (!cached) {
    cached = figma.variables.getVariableByIdAsync(variableId).catch((error) => {
      console.warn('Could not access variable:', variableId, error);
      return null;
    });
    variableByIdCache.set(variableId, cached);
  }
  return cached;
}

/**
 * Safely get variable name by ID using async method
 */
export async function getVariableName(variableId: string): Promise<string | null> {
  const variable = await getVariableByIdCached(variableId);
  return variable ? variable.name : null;
}

/**
 * Safely get variable value for display (returns resolved value when possible)
 */
export async function getVariableValue(variableId: string, node?: SceneNode): Promise<string | null> {
  try {
    const variable = await getVariableByIdCached(variableId);
    if (!variable) return null;

    // Try to resolve the variable value for the current node
    if (node && variable.resolveForConsumer) {
      try {
        const resolved = variable.resolveForConsumer(node);
        if (resolved && typeof resolved.value === 'object' && 'r' in resolved.value) {
          // It's a color value
          const color = resolved.value as { r: number; g: number; b: number };
          return rgbToHex(color.r, color.g, color.b);
        } else if (resolved && resolved.value !== undefined) {
          // Other value types
          return String(resolved.value);
        }
      } catch (resolveError) {
        console.warn('Could not resolve variable value:', resolveError);
      }
    }

    // Fallback to variable name if resolution fails
    return variable.name;
  } catch (error) {
    console.warn('Could not access variable:', variableId, error);
    return null;
  }
}

const MAX_ALIAS_DEPTH = 4;
// Border widths include per-side strokes (strokeTopWeight…); fontWeight is matched by PLAIN_PROPS first
const PX_PROPS = /padding|spacing|width|height|radius|stroke\w*weight|fontsize|paragraph/i;
const PLAIN_PROPS = /opacity|fontweight/i;

/**
 * Raw value of a variable for the node's active mode, following
 * VARIABLE_ALIAS links up to 4 levels (visited ids stop loops). null when
 * it can't be resolved.
 */
export async function resolveVariableRawValue(variableId: string, node?: SceneNode): Promise<{ value: any; resolvedType: string } | null> {
  // Figma resolves modes and aliases itself when it can
  try {
    const variable = await getVariableByIdCached(variableId);
    if (!variable) return null;
    if (node && typeof variable.resolveForConsumer === 'function') {
      const r = variable.resolveForConsumer(node);
      if (r && r.value !== undefined && !(r.value && typeof r.value === 'object' && (r.value as any).type === 'VARIABLE_ALIAS')) {
        return { value: r.value, resolvedType: r.resolvedType };
      }
    }
  } catch { /* fall through to the manual chain */ }

  const visited = new Set<string>();
  let id = variableId;
  for (let depth = 0; depth <= MAX_ALIAS_DEPTH; depth++) {
    if (visited.has(id)) return null;
    visited.add(id);
    const variable = await getVariableByIdCached(id);
    if (!variable) return null;
    const modes = variable.valuesByMode || {};
    const active = (node as any)?.resolvedVariableModes?.[variable.variableCollectionId];
    let modeId: string | undefined = active && active in modes ? active : undefined;
    if (!modeId) {
      try {
        const collection = await figma.variables.getVariableCollectionByIdAsync(variable.variableCollectionId);
        if (collection && collection.defaultModeId in modes) modeId = collection.defaultModeId;
      } catch { /* use the first mode below */ }
    }
    if (!modeId) modeId = Object.keys(modes)[0];
    const value: any = modeId !== undefined ? (modes as any)[modeId] : undefined;
    if (value === undefined || value === null) return null;
    if (typeof value === 'object' && value.type === 'VARIABLE_ALIAS') {
      id = value.id;
      continue;
    }
    return { value, resolvedType: variable.resolvedType };
  }
  return null; // deeper than 4 aliases
}

/** Unit for a bound property: px for sizes/spacing/radii/strokes, % or px from the node for line height and letter spacing */
export function unitForProperty(propertyName: string, node?: SceneNode): string {
  const p = propertyName.toLowerCase();
  if (p === 'lineheight' || p === 'letterspacing') {
    const unit = (node as any)?.[propertyName]?.unit;
    return unit === 'PERCENT' ? '%' : unit === 'PIXELS' ? 'px' : '';
  }
  if (p === 'opacity') return '%';
  if (PLAIN_PROPS.test(p)) return '';
  return PX_PROPS.test(p) ? 'px' : '';
}

const FONT_WEIGHTS: Record<string, number> = {
  thin: 100, extralight: 200, light: 300, regular: 400, medium: 500,
  semibold: 600, bold: 700, extrabold: 800, black: 900,
};

/** "Medium" → "Medium (500)"; "Bold Italic" → "Bold Italic (700)"; other text unchanged */
export function fontWeightLabel(name: string): string {
  const key = name.replace(/italic/i, '').replace(/[\s_-]/g, '').toLowerCase();
  const weight = FONT_WEIGHTS[key];
  return weight ? `${name} (${weight})` : name;
}

/** A resolved token value: display text, its unit, and the CSS number when it differs (opacity) */
export interface TokenValue { value: string; unit: string; valueCss?: number }

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Format a raw variable value for a bound property */
export function formatVariableValue(raw: unknown, propertyName: string, node?: SceneNode): TokenValue | null {
  if (raw && typeof raw === 'object' && 'r' in (raw as any)) {
    const c = raw as { r: number; g: number; b: number };
    return { value: rgbToHex(c.r, c.g, c.b), unit: 'hex' };
  }
  if (typeof raw === 'number') {
    const unit = unitForProperty(propertyName, node);
    if (propertyName.toLowerCase() === 'opacity') {
      // Opacity shows as a percentage; values above 1 are already percentages
      const decimal = raw > 1 ? raw / 100 : raw;
      return { value: `${round2(decimal * 100)}%`, unit, valueCss: round2(decimal) };
    }
    return { value: `${round2(raw)}${unit}`, unit };
  }
  if (typeof raw === 'string') {
    const p = propertyName.toLowerCase();
    return { value: p === 'fontweight' || p === 'fontstyle' ? fontWeightLabel(raw) : raw, unit: '' };
  }
  if (typeof raw === 'boolean') return { value: String(raw), unit: '' };
  return null;
}

/** Value, unit and CSS value of a bound variable; null when unresolved — never the name */
export async function resolveVariableToken(variableId: string, propertyName: string, node?: SceneNode): Promise<TokenValue | null> {
  const resolved = await resolveVariableRawValue(variableId, node);
  return resolved ? formatVariableValue(resolved.value, propertyName, node) : null;
}

/** Display text only (see resolveVariableToken) */
export async function resolveVariableDisplayValue(variableId: string, propertyName: string, node?: SceneNode): Promise<string | null> {
  const token = await resolveVariableToken(variableId, propertyName, node);
  return token ? token.value : null;
}

/**
 * Safely get style name by ID using async method
 */
export async function getStyleName(styleId: string): Promise<string | null> {
  try {
    const style = await figma.getStyleByIdAsync(styleId);
    return style ? style.name : null;
  } catch (error) {
    console.warn('Could not access style:', styleId, error);
    return null;
  }
}

/**
 * Send a message to the UI
 */
export function sendMessageToUI(type: string, data?: any): void {
  try {
    figma.ui.postMessage({ type, data });
  } catch (error) {
    console.error('Failed to send message to UI:', error);
  }
}

/**
 * Get the main component from a node (follows instance chains)
 * Now uses async API to avoid documentAccess errors
 */
export async function getMainComponentAsync(node: SceneNode): Promise<ComponentNode | null> {
  if (node.type === 'INSTANCE') {
    const instance = node as InstanceNode;
    try {
      return await instance.getMainComponentAsync();
    } catch (error) {
      console.warn('Could not access main component:', error);
      return null;
    }
  } else if (node.type === 'COMPONENT') {
    return node as ComponentNode;
  }
  return null;
}

/**
 * Traverse node tree and collect all child nodes
 */
export function getAllChildNodes(node: SceneNode): SceneNode[] {
  const nodes: SceneNode[] = [node];

  if ('children' in node) {
    for (const child of node.children) {
      nodes.push(...getAllChildNodes(child));
    }
  }

  return nodes;
}

/**
 * Check if a node has text content
 */
export function hasTextContent(node: SceneNode): boolean {
  if (node.type === 'TEXT') {
    return true;
  }

  if ('children' in node) {
    return node.children.some(child => hasTextContent(child));
  }

  return false;
}

/**
 * Extract text content from a node tree
 */
export function extractTextContent(node: SceneNode): string[] {
  const textContent: string[] = [];

  if (node.type === 'TEXT') {
    const textNode = node as TextNode;
    if (textNode.characters) {
      textContent.push(textNode.characters);
    }
  }

  if ('children' in node) {
    for (const child of node.children) {
      textContent.push(...extractTextContent(child));
    }
  }

  return textContent;
}

/**
 * Find a layer by name in a node tree
 */
export function findLayerByName(node: SceneNode, targetName: string): SceneNode | null {
  if (node.name === targetName) {
    return node;
  }

  if ('children' in node) {
    for (const child of node.children) {
      const found = findLayerByName(child, targetName);
      if (found) {
        return found;
      }
    }
  }

  return null;
}

/**
 * Rename a layer by finding it by current name
 */
export function renameLayer(rootNode: SceneNode, currentName: string, newName: string): boolean {
  const layer = findLayerByName(rootNode, currentName);
  if (layer) {
    layer.name = newName;
    return true;
  }
  return false;
}

/**
 * Check if a color meets WCAG contrast requirements
 */
export function checkColorContrast(foreground: string, background: string): 'pass' | 'fail' | 'unknown' {
  // Basic contrast check - could be enhanced with proper WCAG calculation
  if (foreground === background) {
    return 'fail';
  }

  // For now, return unknown - real implementation would calculate luminance ratios
  return 'unknown';
}

/**
 * Generate semantic token name from value and context
 */
export function generateSemanticTokenName(
  value: string | number,
  type: 'color' | 'spacing' | 'typography' | 'effect' | 'border',
  nodeType?: string,
  context: Record<string, any> = {}
): string {
  const nodePrefix = nodeType ? nodeType.toLowerCase() : 'component';

  switch (type) {
    case 'color':
      if (typeof value === 'string' && value.startsWith('#')) {
        if (value.toLowerCase() === '#000000' || value.toLowerCase() === '#000') {
          return 'semantic-color-text-primary';
        }
        if (value.toLowerCase() === '#ffffff' || value.toLowerCase() === '#fff') {
          return 'semantic-color-background-primary';
        }
        return `semantic-color-${nodePrefix}-primary`;
      }
      return `semantic-color-${value}`;

    case 'spacing':
      const numValue = typeof value === 'number' ? value : parseInt(value.toString());
      if (numValue % 8 === 0) {
        return `spacing-${numValue / 8}x-${numValue}px`;
      } else if (numValue % 4 === 0) {
        return `spacing-${numValue / 4}x-${numValue}px`;
      }
      return `spacing-custom-${numValue}px`;

    case 'typography':
      return `text-${nodePrefix}-${value}`;

    case 'effect':
      if (context.shadowType) {
        return `shadow-${context.shadowType}-${nodePrefix}`;
      }
      return `effect-${nodePrefix}-${value}`;

    case 'border':
      return `radius-${nodePrefix}-${value}`;

    default:
      return `token-${type}-${value}`;
  }
}

/**
 * Generate a descriptive path for a node to help with debugging
 */
export function getNodePath(node: SceneNode): string {
  const path: string[] = [];
  let currentNode: BaseNode | null = node;

  while (currentNode && currentNode.type !== 'DOCUMENT') {
    if (currentNode.type === 'PAGE') {
      break; // Don't include page in the path
    }

    // For component variants, include the variant properties
    if (currentNode.type === 'COMPONENT' && currentNode.parent?.type === 'COMPONENT_SET') {
      // Extract variant name (e.g., "Hover, Checked=True, Focus=True")
      path.unshift(`${currentNode.name}`);
    } else {
      path.unshift(currentNode.name);
    }

    currentNode = currentNode.parent;
  }

  return path.join(' → ');
}

/**
 * Generate a concise description for debugging context
 */
export function getDebugContext(node: SceneNode): { path: string; description: string } {
  const path = getNodePath(node);

  // Create a user-friendly description
  let description = `Found in "${node.name}"`;

  // If it's part of a component variant, be more specific
  if (node.parent?.type === 'COMPONENT_SET' ||
      (node.parent && node.parent.parent?.type === 'COMPONENT_SET')) {
    description = `Found in variant: "${node.name}"`;
  } else if (path.includes('→')) {
    // Show the immediate parent context for nested elements
    const pathParts = path.split(' → ');
    if (pathParts.length > 1) {
      description = `Found in "${pathParts[pathParts.length - 1]}" (${pathParts[pathParts.length - 2]})`;
    }
  }

  return { path, description };
}
