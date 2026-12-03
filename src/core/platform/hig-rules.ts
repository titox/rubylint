import type { PlatformRule } from './types';
import { isAllCaps, offenders, round } from './text-utils';
import { NA, contrastResult } from './text-utils';

const HIG = 'https://developer.apple.com/design/human-interface-guidelines/';
const DYNAMIC_TYPE = [34, 28, 22, 20, 17, 16, 15, 13, 12, 11];
const SF_FONT_RE = /^(SF Pro|SF Pro Text|SF Pro Display|SF Compact|New York)\b/i;

const hasText = (ctx: { texts: unknown[] }) => ctx.texts.length > 0;

export const HIG_RULES: PlatformRule[] = [
  {
    id: 'hig.touch-target', platform: 'hig', title: 'Touch target ≥ 44×44pt',
    naReason: NA.notInteractive,
    guidelineUrl: HIG + 'accessibility',
    applies: ctx => ctx.isInteractive && !!ctx.hitArea,
    check: ctx => {
      const a = ctx.hitArea!;
      const min = Math.min(a.width, a.height);
      const size = `${Math.round(a.width)}×${Math.round(a.height)}pt`;
      if (min >= 44) return { status: 'pass', suggestion: `Hit area ${size}` };
      return { status: min >= 24 ? 'warning' : 'fail', nodeId: a.nodeId, suggestion: `Hit area ${size} is below 44×44pt` };
    },
  },
  {
    id: 'hig.contrast', platform: 'hig', title: 'Text contrast ≥ 4.5:1 (3:1 large)',
    naReason: NA.noText,
    guidelineUrl: HIG + 'accessibility',
    applies: hasText,
    check: ctx => contrastResult(ctx.texts, 18, 14),
  },
  {
    id: 'hig.type-scale', platform: 'hig', title: 'Font sizes on Dynamic Type scale',
    naReason: NA.noText,
    guidelineUrl: HIG + 'typography',
    applies: hasText,
    check: ctx => {
      const bad = ctx.texts.filter(t => !DYNAMIC_TYPE.includes(Math.round(t.fontSize)));
      if (bad.length === 0) return { status: 'pass', suggestion: 'All sizes match Dynamic Type' };
      return offenders(bad, 'warning', 'text layers off the Dynamic Type scale', t => `${round(t.fontSize)}pt`);
    },
  },
  {
    id: 'hig.min-text', platform: 'hig', title: 'Body ≥ 17pt, nothing < 11pt',
    naReason: NA.noText,
    guidelineUrl: HIG + 'typography',
    applies: hasText,
    check: ctx => {
      const tiny = ctx.texts.filter(t => t.fontSize < 11);
      if (tiny.length) return offenders(tiny, 'fail', 'text layers below 11pt', t => `${round(t.fontSize)}pt`);
      const largest = ctx.texts.reduce((m, t) => (t.fontSize > m.fontSize ? t : m));
      if (largest.fontSize < 17) return { status: 'warning', nodeId: largest.nodeId, suggestion: `Largest text is ${round(largest.fontSize)}pt; iOS body text is 17pt` };
      return { status: 'pass', suggestion: 'Text sizes are readable' };
    },
  },
  {
    id: 'hig.font', platform: 'hig', title: 'Uses SF Pro (system font)',
    naReason: NA.noText,
    guidelineUrl: HIG + 'typography',
    applies: hasText,
    check: ctx => {
      const bad = ctx.texts.filter(t => !SF_FONT_RE.test(t.fontFamily));
      if (bad.length === 0) return { status: 'pass', suggestion: 'All text uses San Francisco / New York' };
      return offenders(bad, 'warning', 'text layers not using SF Pro', t => t.fontFamily);
    },
  },
  {
    id: 'hig.states', platform: 'hig', title: 'Pressed and Disabled states',
    naReason: NA.notInteractive,
    guidelineUrl: HIG + 'buttons',
    applies: ctx => ctx.isInteractive,
    check: ctx => {
      const missing: string[] = [];
      if (!ctx.states.some(s => s === 'pressed' || s === 'highlighted')) missing.push('Pressed');
      if (!ctx.states.includes('disabled')) missing.push('Disabled');
      if (missing.length === 0) return { status: 'pass', suggestion: 'Pressed and Disabled states present' };
      return { status: missing.length === 2 ? 'fail' : 'warning', nodeId: ctx.rootNodeId, suggestion: `Missing state: ${missing.join(', ')}`, missingStates: missing };
    },
  },
  {
    id: 'hig.dark-mode', platform: 'hig', title: 'Dark Mode appearance',
    guidelineUrl: HIG + 'dark-mode',
    applies: () => true,
    check: ctx => ctx.hasDarkMode
      ? { status: 'pass', suggestion: 'Dark appearance found' }
      : { status: 'warning', nodeId: ctx.rootNodeId, suggestion: 'No Dark variant or Dark variable mode found' },
  },
  {
    id: 'hig.margins', platform: 'hig', title: 'Layout margins ≥ 16pt',
    naReason: 'No container ≥ 320pt wide',
    guidelineUrl: HIG + 'layout',
    applies: ctx => ctx.layouts.some(l => l.isRoot && l.width >= 320),
    check: ctx => {
      const bad = ctx.layouts.filter(l => l.isRoot && l.width >= 320 && (l.paddingLeft < 16 || l.paddingRight < 16));
      if (bad.length === 0) return { status: 'pass', suggestion: 'Side margins are at least 16pt' };
      return offenders(bad, 'warning', 'containers with side margins below 16pt', l => `${round(l.paddingLeft)}/${round(l.paddingRight)}pt`);
    },
  },
  {
    id: 'hig.icon-size', platform: 'hig', title: 'Icons 17–28pt (SF Symbols range)',
    naReason: NA.noIcons,
    guidelineUrl: HIG + 'sf-symbols',
    applies: ctx => ctx.icons.length > 0,
    check: ctx => {
      const bad = ctx.icons.filter(i => { const s = Math.max(i.width, i.height); return s < 17 || s > 28; });
      if (bad.length === 0) return { status: 'pass', suggestion: 'Icon sizes fit SF Symbols scales' };
      return offenders(bad, 'warning', 'icons outside 17–28pt', i => `${Math.round(i.width)}×${Math.round(i.height)}`);
    },
  },
  {
    id: 'hig.label-case', platform: 'hig', title: 'No ALL-CAPS labels',
    naReason: NA.noText,
    guidelineUrl: HIG + 'typography',
    applies: hasText,
    check: ctx => {
      const bad = ctx.texts.filter(isAllCaps);
      if (bad.length === 0) return { status: 'pass', suggestion: 'Labels use title or sentence case' };
      return offenders(bad, 'warning', 'labels in ALL CAPS', t => `"${t.characters.slice(0, 24)}"`);
    },
  },
  {
    id: 'hig.color-tokens', platform: 'hig', title: 'Colours use variables or styles',
    naReason: NA.noColours,
    guidelineUrl: HIG + 'color',
    applies: ctx => ctx.paints.length > 0,
    check: ctx => {
      const bad = ctx.paints.filter(p => !p.bound);
      if (bad.length === 0) return { status: 'pass', suggestion: 'All colours are tokenised' };
      return offenders(bad, 'warning', 'hard-coded colours', () => 'fill/stroke');
    },
  },
  {
    id: 'hig.control-height', platform: 'hig', title: 'Standard control heights',
    naReason: 'Not a button, nav bar or tab bar',
    guidelineUrl: HIG + 'buttons',
    applies: ctx => !!ctx.hitArea && controlTarget(ctx.rootName) !== null,
    check: ctx => {
      const t = controlTarget(ctx.rootName)!;
      const h = ctx.hitArea!.height;
      const ok = t.exact ? Math.abs(h - t.height) <= 1 : h >= t.height;
      if (ok) return { status: 'pass', suggestion: `${t.label} height ${Math.round(h)}pt` };
      return { status: 'warning', nodeId: ctx.hitArea!.nodeId, suggestion: `${t.label} is ${Math.round(h)}pt tall; expected ${t.exact ? '' : '≥ '}${t.height}pt` };
    },
  },
];

function controlTarget(name: string): { label: string; height: number; exact: boolean } | null {
  if (/tab ?bar/i.test(name)) return { label: 'Tab bar', height: 49, exact: true };
  if (/nav(igation)? ?bar/i.test(name)) return { label: 'Navigation bar', height: 44, exact: true };
  if (/button|btn/i.test(name)) return { label: 'Button', height: 44, exact: false };
  return null;
}
