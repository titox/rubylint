import { classifyInteractive } from '../states/expected';
import type { BoxInfo, LayoutInfo, PaintInfo, PlatformContext, RadiusInfo, TextCaseValue, TextInfo } from './types';

/**
 * Figma-backed dependencies, injected so the walker can be unit-tested with
 * plain objects.
 */
export interface ContextDeps {
  isInteractive(node: SceneNode, states: string[]): boolean;
  /** Contrast of a text node against its nearest background, or why it can't be measured */
  contrastFor(text: TextNode): number | null | { reason: string };
  /** Variable ids are those bound anywhere in the component */
  hasDarkMode(node: SceneNode, variableIds: string[]): Promise<boolean>;
  brandFonts(): Promise<string[]>;
}

const ICON_TYPES = new Set(['VECTOR', 'BOOLEAN_OPERATION', 'INSTANCE']);
const BOX_TYPES = new Set(['FRAME', 'COMPONENT', 'INSTANCE']);

export async function buildPlatformContext(node: SceneNode, states: string[], deps: ContextDeps): Promise<PlatformContext> {
  const isSet = node.type === 'COMPONENT_SET';
  const texts: TextInfo[] = [];
  const icons: BoxInfo[] = [];
  const paints: PaintInfo[] = [];
  const layouts: LayoutInfo[] = [];
  const radii: RadiusInfo[] = [];
  const sizedBoxes: BoxInfo[] = [];
  const variableIds = new Set<string>();

  const notes: string[] = [];
  const owner: any = node.type === 'COMPONENT' && (node as any).parent?.type === 'COMPONENT_SET' ? (node as any).parent : node;
  for (const d of [owner.description, owner !== node ? (node as any).description : '']) if (typeof d === 'string' && d.trim()) notes.push(d);

  const isRootLike = (n: any) => n === node || (isSet && n.parent === node);

  const visit = (n: any): void => {
    if (n.visible === false) return;
    const skipSelf = isSet && n === node;
    collectAnnotations(n, notes); // the set's own fill/size is canvas, not design

    if (!skipSelf && n !== node && isIcon(n)) {
      icons.push(box(n));
      return; // vectors inside an icon are not separate findings
    }

    if (!skipSelf) {
      collectPaints(n, paints, variableIds);
      if (n.type === 'TEXT') texts.push(...textInfos(n, deps));
      if (BOX_TYPES.has(n.type)) sizedBoxes.push({ ...box(n), gridWidth: isFixed(n.layoutSizingHorizontal), gridHeight: isFixed(n.layoutSizingVertical) });
      if (n.layoutMode && n.layoutMode !== 'NONE') {
        layouts.push({
          nodeId: n.id, name: n.name, width: n.width,
          paddingLeft: n.paddingLeft ?? 0, paddingRight: n.paddingRight ?? 0,
          paddingTop: n.paddingTop ?? 0, paddingBottom: n.paddingBottom ?? 0,
          itemSpacing: n.itemSpacing ?? 0, isRoot: isRootLike(n),
          spaceBetween: n.primaryAxisAlignItems === 'SPACE_BETWEEN',
        });
      }
      const radius = typeof n.cornerRadius === 'number' ? n.cornerRadius
        : typeof n.topLeftRadius === 'number' ? n.topLeftRadius : 0;
      if (radius > 0) radii.push({ nodeId: n.id, name: n.name, radius, height: n.height });
    }

    if (Array.isArray(n.children)) for (const c of n.children) visit(c);
  };
  visit(node);

  let hitArea: BoxInfo | null = box(node);
  if (isSet) {
    const variants = ((node as any).children as any[]).filter(c => c.visible !== false);
    hitArea = variants.length
      ? box(variants.reduce((a, b) => (Math.min(b.width, b.height) < Math.min(a.width, a.height) ? b : a)))
      : null;
  }

  const [hasDarkMode, brandFonts] = await Promise.all([
    safe(() => deps.hasDarkMode(node, [...variableIds]), false),
    safe(() => deps.brandFonts(), [] as string[]),
  ]);

  return {
    rootName: node.name,
    rootNodeId: node.id,
    isInteractive: deps.isInteractive(node, states),
    states: states.map(s => s.toLowerCase()),
    hitArea, texts, icons, paints, layouts, radii, sizedBoxes,
    hasDarkMode, brandFonts,
    rootKind: classifyInteractive(owner.name),
    ariaNotes: notes.join('\n'),
  };
}

function collectAnnotations(n: any, out: string[]): void {
  const list = safeSync(() => n.annotations as any[] | undefined, undefined);
  if (!Array.isArray(list)) return;
  for (const a of list) {
    const text = a && (a.labelMarkdown || a.label);
    if (typeof text === 'string' && text.trim()) out.push(text);
  }
}

function box(n: any): BoxInfo {
  return { nodeId: n.id, name: n.name, width: n.width, height: n.height };
}

function isIcon(n: any): boolean {
  if (!ICON_TYPES.has(n.type)) return false;
  if (/icon/i.test(n.name)) return true;
  return n.width <= 32 && n.height <= 32 && Math.abs(n.width - n.height) <= 2;
}

function collectPaints(n: any, out: PaintInfo[], variableIds: Set<string>): void {
  const groups: Array<[any, any, string]> = [[n.fills, n.fillStyleId, 'fills'], [n.strokes, n.strokeStyleId, 'strokes']];
  for (const [list, styleId, key] of groups) {
    if (!Array.isArray(list)) continue;
    const styled = typeof styleId === 'string' && styleId !== '';
    const nodeBound = !!(n.boundVariables && n.boundVariables[key]);
    for (const p of list) {
      if (!p || p.type !== 'SOLID' || p.visible === false) continue;
      const varId = p.boundVariables?.color?.id;
      if (varId) variableIds.add(varId);
      out.push({ nodeId: n.id, name: n.name, bound: styled || nodeBound || !!varId });
    }
  }
}

function textInfos(n: any, deps: ContextDeps): TextInfo[] {
  const measured = safeSync<number | null | { reason: string }>(() => deps.contrastFor(n), null);
  const contrast = typeof measured === 'number' ? measured : null;
  const contrastReason = measured && typeof measured === 'object' ? measured.reason : undefined;
  const make = (characters: string, fontSize: unknown, fontName: any, textCase: unknown): TextInfo | null => {
    if (typeof fontSize !== 'number' || !fontName || typeof fontName.family !== 'string') return null;
    return {
      nodeId: n.id, name: n.name, characters, fontSize,
      fontFamily: fontName.family, fontStyle: fontName.style ?? '',
      textCase: (typeof textCase === 'string' ? textCase : 'ORIGINAL') as TextCaseValue,
      contrast,
      ...(contrastReason ? { contrastReason } : {}),
    };
  };
  if (typeof n.fontSize === 'number' && typeof n.fontName?.family === 'string') {
    const one = make(n.characters ?? '', n.fontSize, n.fontName, n.textCase);
    return one ? [one] : [];
  }
  if (typeof n.getStyledTextSegments !== 'function') return [];
  const segs = safeSync(() => n.getStyledTextSegments(['fontName', 'fontSize', 'textCase']) as any[], []);
  return segs.map(s => make(s.characters, s.fontSize, s.fontName, s.textCase)).filter((x): x is TextInfo => x !== null);
}

async function safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try { return await fn(); } catch { return fallback; }
}
function safeSync<T>(fn: () => T, fallback: T): T {
  try { return fn(); } catch { return fallback; }
}

/** Undefined (not in auto-layout) or FIXED means the designer chose the size */
function isFixed(sizing: unknown): boolean {
  return sizing !== 'HUG' && sizing !== 'FILL';
}
